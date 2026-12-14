import { describe, expect, it } from "vitest";

import { applyOverlay, OVERLAY_SCHEMA, parseOverlay } from "./overlay.js";
import type { TenantManifest } from "./schema.js";

const manifest = {
  schema: "loom-loyalty-config.v1",
  code: "sample",
  name: "Sample",
  tiers: [{ code: "gold", name: "Gold" }],
  hub: { theme: { primaryColor: "#000000", radius: "4px" } },
} as unknown as TenantManifest;

describe("overlay (O1, O2)", () => {
  it("hides moments by name without changing the manifest (D2)", () => {
    const overlay = parseOverlay({
      schema: OVERLAY_SCHEMA,
      hiddenMoments: ["partner-reaches-gold"],
    });
    expect(overlay.hiddenMoments).toEqual(["partner-reaches-gold"]);
    expect(applyOverlay(manifest, overlay)).toEqual({ manifest, problems: [] });
  });

  it("refuses a hidden moment that isn't a moment name", () => {
    expect(() => parseOverlay({ schema: OVERLAY_SCHEMA, hiddenMoments: ["Not A Name"] })).toThrow(
      /hiddenMoments/
    );
  });

  it("keeps the hub theme's other keys when an overlay sets a color", () => {
    const result = applyOverlay(
      manifest,
      parseOverlay({ schema: OVERLAY_SCHEMA, hub: { theme: { primaryColor: "#1F4E5F" } } })
    );
    expect(result.manifest?.hub?.theme).toEqual({ primaryColor: "#1F4E5F", radius: "4px" });
  });

  it("refuses an unknown top-level key", () => {
    expect(() => parseOverlay({ schema: OVERLAY_SCHEMA, rules: [] })).toThrow(/rules/);
  });
});
