import { describe, expect, it } from "vitest";

import { resolveAt } from "./dates.js";

describe("relative dates", () => {
  it("counts days back from the anchor, at noon UTC unless a time is given", () => {
    expect(resolveAt("-45d", "2026-12-08").toISOString()).toBe("2026-10-24T12:00:00.000Z");
    expect(resolveAt("-45d 14:30", "2026-12-08").toISOString()).toBe("2026-10-24T14:30:00.000Z");
    expect(resolveAt("0d", "2026-12-08").toISOString()).toBe("2026-12-08T12:00:00.000Z");
  });

  it("refuses anything else", () => {
    expect(() => resolveAt("+3d", "2026-12-08")).toThrow();
    expect(() => resolveAt("-3d 25:00", "2026-12-08")).toThrow();
    expect(() => resolveAt("-3d", "12/08/2026")).toThrow();
  });
});
