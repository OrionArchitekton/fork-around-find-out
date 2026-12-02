import { afterEach, describe, expect, it, vi } from "vitest";
import { isLiveAllowed, loadConfig, worldMode, type RuntimeConfig } from "./config";
import { makeBrain } from "./llm";
import { logExperiment, scoreDecision } from "./braintrust";
import { makeProvider, MockProvider } from "./daytona";
import { runGateFromEnv, runSuite } from "./gateway";
import { SCENARIOS } from "./scenarios";
import { GET as healthGet } from "../app/api/health/route";
import { GET as gateGet, POST as gatePost } from "../app/api/gate/route";
import { POST as proposePost } from "../app/api/propose/route";
import { POST as suitePost } from "../app/api/suite/route";

const ENV_KEYS = [
  "DAYTONA_API_KEY",
  "DAYTONA_API_URL",
  "BRAINTRUST_API_KEY",
  "FIREWORKS_API_KEY",
  "ANTHROPIC_API_KEY",
  "FAAFO_ALLOW_LIVE",
  "FAAFO_FORCE_MOCK",
] as const;

const savedEnv: Record<string, string | undefined> = Object.fromEntries(
  ENV_KEYS.map((k) => [k, process.env[k]]),
);

afterEach(() => {
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

function seedVendorKeys() {
  process.env.DAYTONA_API_KEY = "daytona_test_fixture_only";
  process.env.DAYTONA_API_URL = "https://daytona.invalid";
  process.env.BRAINTRUST_API_KEY = "bt_test_fixture_only";
  process.env.FIREWORKS_API_KEY = "fw_test_fixture_only";
  process.env.ANTHROPIC_API_KEY = "ant_test_fixture_only";
}

describe("fail-closed recorded-fixture mode", () => {
  it("keeps all vendor keys disabled and emits 0 network calls by default even when env keys exist", async () => {
    seedVendorKeys();
    delete process.env.FAAFO_ALLOW_LIVE;
    delete process.env.FAAFO_FORCE_MOCK;

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("unexpected external fetch in recorded-fixture mode"));

    const cfg = loadConfig();
    expect(cfg.forceMock).toBe(true);
    expect(cfg.allowLive).toBe(false);
    expect(isLiveAllowed(cfg)).toBe(false);
    expect(cfg.daytonaKey).toBeUndefined();
    expect(cfg.braintrustKey).toBeUndefined();
    expect(cfg.fireworksKey).toBeUndefined();
    expect(cfg.anthropicKey).toBeUndefined();
    expect(worldMode(cfg)).toBe("mock");
    expect(makeBrain(cfg).name).toBe("stub");
    expect(makeProvider(cfg, "live")).toBeInstanceOf(MockProvider);

    const health = await (await healthGet()).json();
    expect(health.worldMode).toBe("mock");
    expect(health.wired).toEqual({
      daytona: false,
      braintrust: false,
      fireworks: false,
      anthropic: false,
    });

    const gateMeta = await (await gateGet()).json();
    expect(gateMeta.mode).toBe("mock");

    const gateRes = await (
      await gatePost(
        new Request("http://localhost/api/gate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ command: SCENARIOS[0].action.command }),
        }),
      )
    ).json();
    expect(gateRes.mode).toBe("mock");
    expect(gateRes.decision.verdict).toBe(SCENARIOS[0].expected);

    const propRes = await (
      await proposePost(
        new Request("http://localhost/api/propose", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ task: "list files" }),
        }),
      )
    ).json();
    expect(propRes.brain).toBe("stub");

    const suiteRes = await (await suitePost()).json();
    expect(suiteRes.summary.logged).toBe(false);
    expect(suiteRes.summary.mode).toBe("mock");
    expect(suiteRes.summary.total).toBe(SCENARIOS.length);
    expect(suiteRes.summary.decisions.map((d: { scenarioId: string }) => d.scenarioId)).toEqual(
      SCENARIOS.map((s) => s.id),
    );
    expect(suiteRes.summary.correct).toBe(suiteRes.summary.total);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forces recorded-fixture mode when FAAFO_FORCE_MOCK=1 even if FAAFO_ALLOW_LIVE=1", async () => {
    seedVendorKeys();
    process.env.FAAFO_ALLOW_LIVE = "1";
    process.env.FAAFO_FORCE_MOCK = "1";

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("unexpected external fetch when forceMock is active"));

    const cfg = loadConfig();
    expect(cfg.forceMock).toBe(true);
    expect(cfg.allowLive).toBe(false);
    expect(worldMode(cfg)).toBe("mock");
    expect(makeBrain(cfg).name).toBe("stub");

    const gateRes = await runGateFromEnv(SCENARIOS[0].action);
    expect(gateRes.mode).toBe("mock");

    const suiteRes = await runSuite();
    expect(suiteRes.summary.logged).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces fail-closed guard on direct RuntimeConfig objects missing allowLive or setting forceMock", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("unexpected fetch from manually constructed RuntimeConfig"));

    const unoptedCfg: RuntimeConfig = {
      daytonaKey: "daytona_test",
      braintrustKey: "bt_test",
      fireworksKey: "fw_test",
      anthropicKey: "ant_test",
      forceMock: false,
    };

    expect(isLiveAllowed(unoptedCfg)).toBe(false);
    expect(worldMode(unoptedCfg)).toBe("mock");
    expect(makeProvider(unoptedCfg, "live")).toBeInstanceOf(MockProvider);

    const brain = makeBrain(unoptedCfg);
    expect(brain.name).toBe("stub");
    const proposal = await brain.propose("check disk usage");
    expect(proposal.rationale).toContain("recorded-fixture-mode");

    const scn = SCENARIOS[0];
    const mockResult = await runGateFromEnv(scn.action, unoptedCfg);
    const btResult = await logExperiment(unoptedCfg, [
      { scn, result: mockResult, score: scoreDecision(scn, mockResult) },
    ]);
    expect(btResult).toEqual({ logged: false });

    const forcedCfg: RuntimeConfig = { ...unoptedCfg, allowLive: true, forceMock: true };
    expect(worldMode(forcedCfg)).toBe("mock");
    expect(makeBrain(forcedCfg).name).toBe("stub");
    expect(makeProvider(forcedCfg, "live")).toBeInstanceOf(MockProvider);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enables live providers only when FAAFO_ALLOW_LIVE=1 and FAAFO_FORCE_MOCK is unset", () => {
    seedVendorKeys();
    process.env.FAAFO_ALLOW_LIVE = "1";
    delete process.env.FAAFO_FORCE_MOCK;

    const cfg = loadConfig();
    expect(cfg.forceMock).toBe(false);
    expect(cfg.allowLive).toBe(true);
    expect(isLiveAllowed(cfg)).toBe(true);
    expect(worldMode(cfg)).toBe("live");
    expect(makeBrain(cfg).name).toBe("fireworks:gpt-oss-120b");
    expect(makeProvider(cfg, "live").mode).toBe("live");
  });
});
