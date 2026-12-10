import { describe, expect, it } from "vitest";

import { parseSeedArgs } from "../../src/commands/seed.js";

describe("treadle seed arguments", () => {
  it("takes a story file, and a moment name after `moment`", () => {
    expect(parseSeedArgs(["--story", "story.yaml", "--deployment", "staging"])).toMatchObject({
      story: "story.yaml",
      deployment: "staging",
    });
    expect(parseSeedArgs(["moment", "dana-plan-completed", "--story", "s.yaml"])).toMatchObject({
      story: "s.yaml",
      moment: "dana-plan-completed",
    });
  });

  it("refuses without a story, and a moment without a name", () => {
    expect(parseSeedArgs(["--deployment", "staging"])).toEqual({
      error: expect.stringMatching(/--story/),
    });
    expect(parseSeedArgs(["moment", "--story", "s.yaml"])).toEqual({
      error: expect.stringMatching(/moment/),
    });
  });
});
