import { describe, expect, it } from "vitest";

import { parseStory } from "./story.js";
import { sampleStory } from "./test-support/story-fixture.js";

describe("loom-loyalty-seed.v1", () => {
  it("accepts a well-formed story", () => {
    expect(parseStory(sampleStory()).story).toBe("sample");
  });

  it("I5: refuses a persona email outside example.com and a phone that is not a 555 number", () => {
    const story = sampleStory();
    story.personas[0]!.email = "dana@gmail.com";
    story.personas[1]!.phone = "+13125550102".replace("555", "867");
    expect(() => parseStory(story)).toThrow(
      /personas\.0\.email[\s\S]*personas\.1\.phone|personas\.1\.phone[\s\S]*personas\.0\.email/
    );
  });

  it("refuses an event or moment that names an unknown persona, and duplicate keys", () => {
    const story = sampleStory();
    story.events.push({ persona: "nobody", at: "-3d", eventTypeCode: "purchase", data: {} });
    story.personas.push({ ...story.personas[0]! });
    expect(() => parseStory(story)).toThrow(/nobody[\s\S]*dana|dana[\s\S]*nobody/);
  });

  it("refuses a date that is not relative days before the anchor", () => {
    const story = sampleStory();
    story.events[0]!.at = "2026-01-01";
    expect(() => parseStory(story)).toThrow(/at/);
  });
});
