import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { planSeed } from "./plan.js";
import type { Story } from "./story.js";
import { sampleStory } from "./test-support/story-fixture.js";

const ANCHOR = "2026-12-08";

describe("planSeed", () => {
  it("keys each persona's customer and events by story and persona, in date order", () => {
    const plan = planSeed(sampleStory(), ANCHOR);
    const dana = plan.find((p) => p.persona.key === "dana")!;
    expect(dana.externalId).toBe("sample:dana");
    expect(dana.submissions.map((s) => s.key)).toEqual(
      dana.submissions.map((_, i) => `sample:dana:${i + 1}`)
    );
    const times = dana.submissions.map((s) => s.eventDateTime);
    expect([...times].sort()).toEqual(times);
  });

  it("I4: the plan is the same whatever order the story lists its events in, and on every run", () => {
    const base = sampleStory();
    const expected = JSON.stringify(planSeed(base, ANCHOR));
    fc.assert(
      fc.property(fc.shuffledSubarray(base.events, { minLength: base.events.length }), (events) => {
        const shuffled: Story = { ...base, events, personas: [...base.personas].reverse() };
        expect(JSON.stringify(planSeed(shuffled, ANCHOR))).toBe(expected);
        expect(JSON.stringify(planSeed(shuffled, ANCHOR))).toBe(expected);
      })
    );
  });

  it("S7: within a persona, submissions never go backwards in time, for any events", () => {
    const event = fc.record({
      persona: fc.constantFrom("dana", "maria"),
      at: fc
        .tuple(fc.integer({ min: 0, max: 120 }), fc.integer({ min: 0, max: 23 }))
        .map(([d, h]) => `-${d}d ${String(h).padStart(2, "0")}:00`),
      eventTypeCode: fc.constantFrom("purchase", "visit"),
      data: fc.record({ amount: fc.integer({ min: 1, max: 500 }) }),
    });
    fc.assert(
      fc.property(fc.array(event, { maxLength: 40 }), (events) => {
        for (const persona of planSeed({ ...sampleStory(), events }, ANCHOR)) {
          const times = persona.submissions.map((s) => s.eventDateTime);
          expect([...times].sort()).toEqual(times);
        }
      })
    );
  });
});
