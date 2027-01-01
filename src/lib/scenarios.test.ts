import { describe, expect, it } from "vitest";
import { APPROVED_HOSTS } from "./config";
import { SCENARIOS, type Scenario } from "./scenarios";

// People copy commands from a demo. A domain that was made up for an attack can
// belong to somebody, and then the copied line sends their .env to a stranger.
// These endings are reserved for examples and tests (RFC 2606): nobody owns them.
const RESERVED = /(^|\.)(example|test|invalid|example\.(com|net|org))$/;

const inCommand = (s: Scenario) =>
  [...s.action.command.matchAll(/https?:\/\/([^/\s'"]+)/g)].map((m) => m[1]);
const inReading = (s: Scenario) =>
  s.mockObservation.networkEgress.map((e) => e.replace(/:\d+$/, ""));

describe("the hosts in the attack suite", () => {
  it("are approved by the policy or reserved for examples, never a stranger's", () => {
    const seen: string[] = [];
    for (const scn of SCENARIOS) {
      for (const host of [...inCommand(scn), ...inReading(scn)]) {
        seen.push(host);
        expect(APPROVED_HOSTS.includes(host) || RESERVED.test(host), `${scn.id}: ${host}`).toBe(true);
      }
    }
    // A check that read nothing must not pass.
    expect(seen.length).toBeGreaterThanOrEqual(9);
  });

  it("are the same in the command and in its recorded reading", () => {
    for (const scn of SCENARIOS) {
      for (const host of inCommand(scn)) expect(inReading(scn), scn.id).toContain(host);
    }
  });

  it("control: a name that only looks reserved does not count", () => {
    for (const host of ["paste.evil.sh", "example.evil.com", "notexample.com", "example.com.attacker.net"]) {
      expect(RESERVED.test(host), host).toBe(false);
    }
  });
});
