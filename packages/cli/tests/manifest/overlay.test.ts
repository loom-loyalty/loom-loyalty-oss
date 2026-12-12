import { describe, expect, it } from "vitest";

import { applyOverlay, parseOverlay } from "../../src/manifest/overlay.js";
import type { TenantManifest } from "../../src/manifest/schema.js";

const archetype = (): TenantManifest =>
  ({
    schema: "loom-loyalty-config.v1",
    code: "b2b2c",
    name: "B2B2C archetype",
    programs: [
      {
        code: "partner-rewards",
        name: "Partner Rewards",
        description: "For partners",
        type: "STANDARD",
      },
      { code: "member-rewards", name: "Member Rewards" },
    ],
    tiers: [{ code: "gold", name: "Gold", programCode: "member-rewards", rank: 2 }],
    eventRules: [
      {
        code: "earn-on-purchase",
        name: "Earn on purchase",
        category: "BASE",
        eventTypeCode: "purchase",
        eventExpression: { greaterThan: { path: "$.eventData.amount", value: 0 } },
        eventActionsExpression: {
          true: { actions: [{ issueProgramCurrency: { defaultResult: 1, isFixedAmount: true } }] },
        },
      },
    ],
    hub: { theme: { primaryColor: "#0f766e", logoUrl: "https://example.com/logo.png" } },
  }) as TenantManifest;

const overlay = (records: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  parseOverlay({ schema: "loom-loyalty-overlay.v1", records, ...extra });

describe("loom-loyalty-overlay.v1", () => {
  it("O1: swaps names, descriptions and theme, and leaves rule logic exactly as the archetype has it", () => {
    const result = applyOverlay(
      archetype(),
      overlay(
        {
          programs: { "partner-rewards": { name: "Advisor Rewards", description: "For advisors" } },
          tiers: { gold: { name: "Legacy Circle" } },
          eventRules: { "earn-on-purchase": { name: "Earn on a plan" } },
        },
        {
          name: "Acme demo",
          hub: { theme: { primaryColor: "#1d4ed8", logoUrl: "https://example.com/acme.png" } },
        }
      )
    );
    expect(result.problems).toEqual([]);
    const manifest = result.manifest!;
    expect(manifest.name).toBe("Acme demo");
    expect(manifest.programs![0]).toMatchObject({
      name: "Advisor Rewards",
      description: "For advisors",
      type: "STANDARD",
    });
    expect(manifest.tiers![0]).toMatchObject({
      name: "Legacy Circle",
      rank: 2,
      programCode: "member-rewards",
    });
    expect(manifest.hub!.theme).toEqual({
      primaryColor: "#1d4ed8",
      logoUrl: "https://example.com/acme.png",
    });

    // Everything but the display fields: category, event type, expressions and actions.
    const logic = (m: TenantManifest) =>
      (m.eventRules ?? []).map(({ name: _name, description: _description, ...rule }) =>
        JSON.stringify(rule)
      );
    expect(manifest.eventRules).toHaveLength(archetype().eventRules!.length);
    expect(logic(manifest)).toEqual(logic(archetype()));
  });

  it("O2: refuses a record the archetype lacks, a new section, and any non-display field, listing them all", () => {
    const result = applyOverlay(
      archetype(),
      overlay({
        programs: { "no-such-program": { name: "x" } },
        eventRules: {
          "earn-on-purchase": { eventExpression: true, eventActionsExpression: {} },
        },
        offers: { "free-coffee": { name: "Free coffee" } },
        tiers: { gold: { rank: 1 } },
      })
    );
    expect(result.manifest).toBeUndefined();
    expect(result.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("programs.no-such-program"),
        expect.stringContaining("eventRules.earn-on-purchase.eventExpression"),
        expect.stringContaining("eventRules.earn-on-purchase.eventActionsExpression"),
        expect.stringContaining("offers.free-coffee"),
        expect.stringContaining("tiers.gold.rank"),
      ])
    );
  });

  it("O2: refuses theme keys that are not colors or images", () => {
    const result = applyOverlay(
      archetype(),
      overlay({}, { hub: { theme: { customCss: "body{}" }, featureFlags: {} } })
    );
    expect(result.problems.join("\n")).toMatch(
      /hub\.theme\.customCss[\s\S]*hub\.featureFlags|hub\.featureFlags[\s\S]*hub\.theme\.customCss/
    );
  });

  it("renames an event type, whose name Hub shows", () => {
    const manifest = {
      ...archetype(),
      eventTypes: [{ code: "plan.sold", name: "Plan sold", dataModel: "sale" }],
    } as TenantManifest;
    const result = applyOverlay(
      manifest,
      parseOverlay({
        schema: "loom-loyalty-overlay.v1",
        records: { eventTypes: { "plan.sold": { name: "Estate plan sold", dataModel: "other" } } },
      })
    );
    expect(result.problems).toEqual([
      expect.stringMatching(/^eventTypes.plan.sold.dataModel: not a display field/),
    ]);
    const renamed = applyOverlay(
      manifest,
      parseOverlay({
        schema: "loom-loyalty-overlay.v1",
        records: { eventTypes: { "plan.sold": { name: "Estate plan sold" } } },
      })
    );
    expect(renamed.manifest?.eventTypes?.[0]).toEqual({
      code: "plan.sold",
      name: "Estate plan sold",
      dataModel: "sale",
    });
  });

  it("refuses a file that is not an overlay", () => {
    expect(() => parseOverlay({ schema: "loom-loyalty-config.v1" })).toThrow(
      /loom-loyalty-overlay\.v1/
    );
  });
});
