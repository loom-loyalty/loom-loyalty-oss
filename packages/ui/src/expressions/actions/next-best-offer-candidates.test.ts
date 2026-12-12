import { describe, expect, it } from "vitest";

import {
  candidateKey,
  candidateKindLabel,
  removeCandidate,
  sameCandidate,
  validateNextBestOffer,
} from "./next-best-offer-candidates";

const coupon = (code: string) => ({
  kind: "COUPON_OFFER",
  offerCode: code,
  couponOfferId: `cofr_${code}`,
});
const promo = (code: string) => ({ kind: "TARGET", targetCode: code, targetId: `etgt_${code}` });

describe("next best offer candidates", () => {
  it("labels each known kind, and an unknown one by its raw kind", () => {
    expect(candidateKindLabel("COUPON_OFFER")).toBe("Coupon offer");
    expect(candidateKindLabel("EXTERNAL_OFFER")).toBe("External offer");
    expect(candidateKindLabel("TARGET")).toBe("Promotion");
    expect(candidateKindLabel("BUNDLE")).toBe("BUNDLE");
  });

  it("keys a candidate by kind and code, else kind and id", () => {
    expect(candidateKey(coupon("A"))).toBe("COUPON_OFFER:A");
    expect(candidateKey({ kind: "TARGET", targetId: "etgt_1" })).toBe("TARGET:etgt_1");
    // An offer and a promotion with one code are different candidates.
    expect(candidateKey(coupon("X"))).not.toBe(candidateKey(promo("X")));
    // A kind this Hub doesn't know has no code or id field it can read: key on its
    // contents, so two different ones aren't taken for a duplicate (verification finding).
    const bundle = (code: string) =>
      ({ kind: "BUNDLE", bundleCode: code }) as unknown as Parameters<typeof candidateKey>[0];
    expect(candidateKey(bundle("B1"))).not.toBe(candidateKey(bundle("B2")));
    expect(candidateKey(bundle("B1"))).toBe(candidateKey(bundle("B1")));
    expect(validateNextBestOffer({ candidates: [bundle("B1"), bundle("B2")] })).toEqual([]);
  });

  it("matches a fallback to its candidate by code or by id", () => {
    expect(sameCandidate(coupon("A"), { kind: "COUPON_OFFER", offerCode: "A" })).toBe(true);
    expect(sameCandidate(promo("P"), { kind: "TARGET", targetId: "etgt_P" })).toBe(true);
    expect(sameCandidate(coupon("A"), promo("A"))).toBe(false);
  });

  describe("validateNextBestOffer (E2)", () => {
    it("needs at least 2 candidates", () => {
      expect(validateNextBestOffer({ candidates: [coupon("A")] })).toContain(
        "Add at least 2 candidates."
      );
      expect(validateNextBestOffer({ candidates: [coupon("A"), promo("P")] })).toEqual([]);
    });

    it("allows at most 50", () => {
      const many = Array.from({ length: 51 }, (_, i) => coupon(`C${i}`));
      expect(validateNextBestOffer({ candidates: many })).toContain("Use at most 50 candidates.");
    });

    it("refuses a duplicate candidate", () => {
      expect(validateNextBestOffer({ candidates: [coupon("A"), coupon("A")] })).toContain(
        "Each candidate can be added only once."
      );
    });

    it("refuses a fallback that isn't a candidate", () => {
      expect(
        validateNextBestOffer({ candidates: [coupon("A"), promo("P")], fallbackOffer: coupon("Z") })
      ).toContain("The fallback must be one of the candidates.");
    });

    it("accepts a confidence of exactly 0 or 1, and refuses one outside", () => {
      const base = { candidates: [coupon("A"), promo("P")] };
      expect(validateNextBestOffer({ ...base, minConfidence: 0 })).toEqual([]);
      expect(validateNextBestOffer({ ...base, minConfidence: 1 })).toEqual([]);
      expect(validateNextBestOffer({ ...base, minConfidence: 1.2 })).toContain(
        "Minimum confidence must be between 0 and 1."
      );
    });
  });

  it("removing the fallback's candidate clears the fallback", () => {
    const next = removeCandidate(
      { candidates: [coupon("A"), promo("P"), coupon("B")], fallbackOffer: coupon("A") },
      0
    );
    expect(next.candidates).toEqual([promo("P"), coupon("B")]);
    expect(next.fallbackOffer).toBeUndefined();
  });

  it("removing another candidate keeps the fallback", () => {
    const next = removeCandidate(
      { candidates: [coupon("A"), promo("P")], fallbackOffer: coupon("A") },
      1
    );
    expect(next.fallbackOffer).toEqual(coupon("A"));
  });
});
