import { describe, expect, it } from "vitest";

import { checkDemoAnalytics, checkSeededDemo, demoCheckResult } from "./check.js";
import { runSeed } from "./engine.js";
import { FakeSeedApi } from "./test-support/fake-api.js";
import { sampleStory } from "./test-support/story-fixture.js";

const noSleep = async () => {};

describe("demo check (C1)", () => {
  it("passes spread and contacts after a full seed", async () => {
    const api = new FakeSeedApi();
    const seeded = await runSeed(api, sampleStory(), { today: "2026-12-01", sleep: noSleep });
    const lines = await checkSeededDemo(api, sampleStory(), seeded.anchor);
    expect(lines.map((line) => [line.name, line.ok])).toEqual([
      ["spread", true],
      ["contacts", true],
      ["illustrative", true],
    ]);
  });

  it("lists every feature the story marks flag-off or roadmap, to label illustrative", async () => {
    const story = {
      ...sampleStory(),
      illustrative: [
        { feature: "Customer groups", why: "flag-off in production" },
        { feature: "Wallet passes", why: "roadmap" },
      ],
    };
    const line = (await checkSeededDemo(new FakeSeedApi(), story, "2026-12-01")).find(
      (l) => l.name === "illustrative"
    )!;
    expect(line.ok).toBe(true);
    expect(line.detail).toBe(
      "Label illustrative: Customer groups (flag-off in production); Wallet passes (roadmap)."
    );
  });

  it("says so when nothing needs the illustrative label", async () => {
    const line = (await checkSeededDemo(new FakeSeedApi(), sampleStory(), "2026-12-01")).find(
      (l) => l.name === "illustrative"
    )!;
    expect(line).toEqual({
      name: "illustrative",
      ok: true,
      detail: "Every feature in this demo is live: nothing to label illustrative.",
    });
  });

  it("names each persona the platform has no customer or contacts for", async () => {
    const api = new FakeSeedApi();
    const lines = await checkSeededDemo(api, sampleStory(), "2026-12-01");
    const contacts = lines.find((line) => line.name === "contacts")!;
    expect(contacts.ok).toBe(false);
    for (const persona of sampleStory().personas) {
      expect(contacts.detail).toContain(`${persona.firstName} ${persona.lastName}`);
    }
  });

  it("reads analytics as a pass only when the metric shows customers", async () => {
    const api = new FakeSeedApi();
    api.metric = 0;
    expect((await checkDemoAnalytics(api, "a", "b")).ok).toBe(false);
    api.metric = null;
    expect(await checkDemoAnalytics(api, "a", "b")).toMatchObject({
      ok: false,
      detail: "Analytics could not be read.",
    });
    api.metric = 12;
    expect((await checkDemoAnalytics(api, "a", "b")).ok).toBe(true);
  });

  it("never passes an empty check", () => {
    expect(demoCheckResult([]).passed).toBe(false);
  });

  it("passes only when every line passes", () => {
    expect(demoCheckResult([{ name: "spread", ok: true, detail: "" }]).passed).toBe(true);
    expect(
      demoCheckResult([
        { name: "spread", ok: true, detail: "" },
        { name: "analytics", ok: false, detail: "" },
      ]).passed
    ).toBe(false);
  });
});
