import { describe, expect, it } from "vitest";

import { runSeed, SeedRefusedError } from "./engine.js";
import { runMoment } from "./moment.js";
import { FakeSeedApi } from "./test-support/fake-api.js";
import { sampleStory } from "./test-support/story-fixture.js";

const fast = { today: "2026-12-08", sleep: async () => {} };

describe("runMoment", () => {
  it("S4: submits exactly the moment's events and prints the change in plain words", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    const before = api.events.length;
    const result = await runMoment(api, sampleStory(), "dana-plan-completed", fast);
    expect(api.events.length - before).toBe(1);
    expect(result.lines).toEqual(["Dana: +250 points, 325 / 2,000 to Gold"]);
  });

  it("S4: waits for the points to post before saying what changed", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    api.ledgerLag = 2;
    const result = await runMoment(api, sampleStory(), "dana-plan-completed", fast);
    expect(result.lines).toEqual(["Dana: +250 points, 325 / 2,000 to Gold"]);
  });

  it("S4: says when a moment's event changed nothing", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    api.finalStatus = (key) => (key.includes(":moment:") ? "SKIPPED" : "PROCESSED");
    const result = await runMoment(api, sampleStory(), "dana-plan-completed", {
      ...fast,
      reportPolls: 0,
    });
    expect(result.lines.at(-1)).toBe("purchase for dana ended SKIPPED: it changed nothing.");
  });

  it("S5: refuses a moment already run, and one whose month has rolled over, submitting nothing", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    await runMoment(api, sampleStory(), "dana-plan-completed", fast);
    const count = api.events.length;
    await expect(runMoment(api, sampleStory(), "dana-plan-completed", fast)).rejects.toThrow(
      /already ran/
    );

    const story = sampleStory();
    story.moments![0]!.name = "monthly";
    story.moments![0]!.sameMonthAsAnchor = true;
    await expect(
      runMoment(api, story, "monthly", { ...fast, today: "2027-01-02" })
    ).rejects.toThrow(/month/);
    expect(api.events.length).toBe(count);
  });

  it("refuses a moment whose event types the organization lacks, sending nothing", async () => {
    const api = new FakeSeedApi();
    await runSeed(api, sampleStory(), fast);
    const count = api.events.length;
    api.eventTypes = new Set();
    await expect(runMoment(api, sampleStory(), "dana-plan-completed", fast)).rejects.toThrow(
      /treadle apply/
    );
    expect(api.events.length).toBe(count);
  });

  it("refuses before seeding, an unknown moment, and a non-demo organization", async () => {
    const api = new FakeSeedApi();
    await expect(runMoment(api, sampleStory(), "dana-plan-completed", fast)).rejects.toThrow(
      /seed/
    );
    await runSeed(api, sampleStory(), fast);
    await expect(runMoment(api, sampleStory(), "nope", fast)).rejects.toThrow(/nope/);
    api.tier = "TURNKEY";
    await expect(runMoment(api, sampleStory(), "dana-plan-completed", fast)).rejects.toBeInstanceOf(
      SeedRefusedError
    );
  });
});
