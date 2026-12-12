import { describe, expect, it } from "vitest";

import { planSeed } from "./plan.js";
import { checkSpread } from "./spread.js";
import { sampleStory } from "./test-support/story-fixture.js";

describe("S3 history spread", () => {
  it("passes a story spread over 8+ weeks with no heavy day", () => {
    expect(checkSpread(planSeed(sampleStory(), "2026-12-08"))).toEqual([]);
  });

  it("reports too few weeks and a day holding more than 10% of history", () => {
    const story = sampleStory();
    story.events = story.events.map((event, i) => ({ ...event, at: i < 6 ? "-3d" : `-${i}d` }));
    const problems = checkSpread(planSeed(story, "2026-12-08"));
    expect(problems.join("\n")).toMatch(/weeks/);
    expect(problems.join("\n")).toMatch(/10%/);
  });
});
