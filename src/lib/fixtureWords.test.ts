import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The readings in scenarios.ts were written by hand for the suite. A live run
// measures, a sample reading does not, so no text may call them recorded.
const PLACES = [
  "README.md",
  ".env.example",
  "src/app/page.tsx",
  "src/app/GateConsole.tsx",
  "src/lib/config.ts",
  "src/lib/llm.ts",
];
const read = (place: string) => readFileSync(place, "utf8").replace(/\s+/g, " ");

describe("the texts about the sample readings", () => {
  it("never call them recorded, nor the score of the suite measured", () => {
    for (const place of PLACES) {
      const text = read(place);
      expect(text.length, place).toBeGreaterThan(200);
      expect(text, place).not.toMatch(/recorded[ -]+(real|fixture|observation)|measured in \S*fixture/i);
    }
  });

  it("say what they are, on the page and in the README", () => {
    for (const place of ["README.md", "src/app/page.tsx"]) {
      expect(read(place), place).toContain("sample readings written for this suite");
    }
  });
});
