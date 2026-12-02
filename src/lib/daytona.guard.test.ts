import { describe, expect, it, vi } from "vitest";

// Records any attempt to construct the Daytona client. The direct-construction
// guard must refuse before the SDK is even imported.
const sdkConstructed = vi.fn();
vi.mock("@daytonaio/sdk", () => {
  class Daytona {
    constructor(...args: unknown[]) {
      sdkConstructed(...args);
    }
  }
  return { Daytona, default: { Daytona } };
});

import { LiveDaytonaProvider } from "./daytona";

describe("LiveDaytonaProvider direct construction", () => {
  const action = { tool: "shell" as const, command: "ls", rationale: "list" };

  it("fails closed without the live opt-in even when a Daytona key is supplied", async () => {
    const provider = new LiveDaytonaProvider({ daytonaKey: "daytona_test", forceMock: false });
    const obs = await provider.runInFork(action);
    expect(obs.measurementComplete).toBe(false);
    expect(sdkConstructed).not.toHaveBeenCalled();
  });

  it("fails closed when forceMock is set even with allowLive", async () => {
    const provider = new LiveDaytonaProvider({
      daytonaKey: "daytona_test",
      forceMock: true,
      allowLive: true,
    });
    const obs = await provider.runInFork(action);
    expect(obs.measurementComplete).toBe(false);
    expect(sdkConstructed).not.toHaveBeenCalled();
  });
});
