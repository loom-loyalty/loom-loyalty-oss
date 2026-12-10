import type { Story } from "../story.js";

/** A small story: two personas, history over ten weeks, one moment. */
export function sampleStory(): Story {
  const visits = (persona: string, weeks: number[]) =>
    weeks.map((week, i) => ({
      persona,
      at: `-${week * 7 + i}d`,
      eventTypeCode: "purchase",
      data: { amount: 10 + i },
    }));
  return {
    format: "loom-loyalty-seed.v1",
    story: "sample",
    personas: [
      {
        key: "dana",
        firstName: "Dana",
        lastName: "Advisor",
        email: "dana@example.com",
        phone: "+15555550101",
      },
      {
        key: "maria",
        firstName: "Maria",
        lastName: "Member",
        email: "maria@example.com",
        phone: "+15555550102",
      },
    ],
    events: [...visits("dana", [12, 10, 8, 6, 4, 2]), ...visits("maria", [11, 9, 7, 5, 3, 1])],
    moments: [
      {
        name: "dana-plan-completed",
        description: "Dana completes a plan",
        sameMonthAsAnchor: false,
        events: [{ persona: "dana", eventTypeCode: "purchase", data: { amount: 250 } }],
        report: [{ persona: "dana", currencyCode: "points", unit: "points", targetCode: "gold" }],
      },
    ],
  };
}
