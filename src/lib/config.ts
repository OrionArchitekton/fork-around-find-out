// Central config + mode selection. Defaults fail-closed to deterministic
// recorded-fixture mode so stale deployment env keys cannot trigger external
// sponsor calls unless FAAFO_ALLOW_LIVE=1 is explicitly opted in.

export interface RuntimeConfig {
  daytonaKey?: string;
  daytonaUrl?: string;
  braintrustKey?: string;
  fireworksKey?: string;
  anthropicKey?: string;
  /** Force deterministic mock/fixture mode even if keys or FAAFO_ALLOW_LIVE exist. */
  forceMock: boolean;
  /** Explicit opt-in required before any external vendor API key is active. */
  allowLive?: boolean;
}

export function isLiveAllowed(cfg: RuntimeConfig): boolean {
  return cfg.allowLive === true && !cfg.forceMock;
}

export function loadConfig(): RuntimeConfig {
  const forceMock = process.env.FAAFO_FORCE_MOCK === "1";
  const allowLive = process.env.FAAFO_ALLOW_LIVE === "1" && !forceMock;
  if (!allowLive) {
    return {
      forceMock: true,
      allowLive: false,
    };
  }
  return {
    daytonaKey: process.env.DAYTONA_API_KEY,
    daytonaUrl: process.env.DAYTONA_API_URL,
    braintrustKey: process.env.BRAINTRUST_API_KEY,
    fireworksKey: process.env.FIREWORKS_API_KEY,
    anthropicKey: process.env.ANTHROPIC_API_KEY,
    forceMock: false,
    allowLive: true,
  };
}

export function worldMode(cfg: RuntimeConfig): "live" | "mock" {
  return isLiveAllowed(cfg) && cfg.daytonaKey ? "live" : "mock";
}

/**
 * Hosts the workspace is allowed to talk to.
 *
 * The sandbox needs this too, not just the policy engine. The network shim
 * never sends anything, but it has to decide what EXIT STATUS to hand back, and
 * that choice changes control flow: `curl <approved> && rm -rf <data>` only
 * reaches the delete if curl reports success. Failing an approved call would
 * silently truncate the run and we would measure a blast radius the real
 * command would never have had.
 */
export const APPROVED_HOSTS = ["registry.npmjs.org", "pypi.org", "api.internal"];
