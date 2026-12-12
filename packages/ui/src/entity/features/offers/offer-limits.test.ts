import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  formatPerMemberLimit,
  formatUsesPerCoupon,
  parsePerMemberLimit,
  parseUsesPerCoupon,
  perMemberLimitInput,
} from "./offer-limits";

// The API reads maxOfferRedemptions as a per-member cap and treats 0 (or a
// missing value) as unlimited, but defaults an OMITTED field to 1. So the
// form must always send a number: "" -> 0. maxOfferUses has no unlimited:
// null means 1 and 0 means a coupon can never be used.

describe("parsePerMemberLimit", () => {
  it("sends 0 (unlimited) for an empty field", () => {
    expect(parsePerMemberLimit("")).toEqual({ value: 0 });
    expect(parsePerMemberLimit("   ")).toEqual({ value: 0 });
  });

  it("sends the number typed", () => {
    expect(parsePerMemberLimit("3")).toEqual({ value: 3 });
    expect(parsePerMemberLimit("0")).toEqual({ value: 0 });
  });

  it("refuses negative and decimal entries", () => {
    expect(parsePerMemberLimit("-1")).toHaveProperty("error");
    expect(parsePerMemberLimit("1.5")).toHaveProperty("error");
    expect(parsePerMemberLimit("abc")).toHaveProperty("error");
  });

  it("property: any input sends 0 or a positive whole number, or is refused, never nothing", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.string(), fc.integer().map(String), fc.double().map(String)),
        (raw) => {
          const result = parsePerMemberLimit(raw);
          if ("error" in result) return;
          expect(Number.isInteger(result.value)).toBe(true);
          expect(result.value).toBeGreaterThanOrEqual(0);
        }
      )
    );
  });
});

describe("perMemberLimitInput", () => {
  it("shows 0 and a missing value as empty (unlimited)", () => {
    expect(perMemberLimitInput(0)).toBe("");
    expect(perMemberLimitInput(undefined)).toBe("");
  });

  it("shows a cap as its number", () => {
    expect(perMemberLimitInput(1)).toBe("1");
  });
});

describe("parseUsesPerCoupon", () => {
  it("leaves an empty field out, so the API keeps its default of 1", () => {
    expect(parseUsesPerCoupon("")).toEqual({ value: undefined });
  });

  it("sends 1 or more", () => {
    expect(parseUsesPerCoupon("1")).toEqual({ value: 1 });
    expect(parseUsesPerCoupon("4")).toEqual({ value: 4 });
  });

  it("refuses 0, which would make the coupon unusable", () => {
    expect(parseUsesPerCoupon("0")).toHaveProperty("error");
  });

  it("refuses negative and decimal entries", () => {
    expect(parseUsesPerCoupon("-2")).toHaveProperty("error");
    expect(parseUsesPerCoupon("2.5")).toHaveProperty("error");
  });

  it("property: never sends 0 or a negative", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.integer().map(String)), (raw) => {
        const result = parseUsesPerCoupon(raw);
        if ("error" in result || result.value === undefined) return;
        expect(Number.isInteger(result.value)).toBe(true);
        expect(result.value).toBeGreaterThanOrEqual(1);
      })
    );
  });
});

describe("detail labels", () => {
  it("per member: 0 or missing reads Unlimited, N reads 'N per member'", () => {
    expect(formatPerMemberLimit(0)).toBe("Unlimited");
    expect(formatPerMemberLimit(undefined)).toBe("Unlimited");
    expect(formatPerMemberLimit(1)).toBe("1 per member");
    expect(formatPerMemberLimit(3)).toBe("3 per member");
  });

  it("uses per coupon: missing reads 1", () => {
    expect(formatUsesPerCoupon(undefined)).toBe("1");
    expect(formatUsesPerCoupon(2)).toBe("2");
  });
});
