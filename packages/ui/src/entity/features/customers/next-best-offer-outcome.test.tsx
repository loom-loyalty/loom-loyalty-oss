// E6 / D1: the event detail names the Next Best Offer winner, its kind and the
// outcome in words, never the raw decision keys.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NextBestOfferOutcome, nextBestOfferOutcomeOf } from "./next-best-offer-outcome";
import type { EntityNameMap } from "./types";

const names: EntityNameMap = {
  programs: new Map(),
  targets: new Map([["etgt_1", "Summer promo"]]),
  eventRules: new Map(),
  offers: new Map([["cofr_1", "Free coffee"]]),
};

describe("NextBestOfferOutcome", () => {
  it("names an issued offer winner and its kind", () => {
    render(
      <NextBestOfferOutcome
        outcome={{
          outcome: "issued",
          chosenKind: "COUPON_OFFER",
          chosenOfferCode: "FREE_COFFEE",
          chosenOfferId: "cofr_1",
        }}
        entityNames={names}
      />
    );
    expect(screen.getByText("Free coffee")).toBeInTheDocument();
    expect(screen.getByText("Coupon offer")).toBeInTheDocument();
    expect(screen.getByText("Issued")).toBeInTheDocument();
    expect(screen.queryByText(/chosenOfferCode|COUPON_OFFER/)).not.toBeInTheDocument();
  });

  it("names a promotion winner as registered", () => {
    render(
      <NextBestOfferOutcome
        outcome={{
          outcome: "issued",
          chosenKind: "TARGET",
          chosenOfferCode: "SUMMER",
          chosenTargetId: "etgt_1",
        }}
        entityNames={names}
      />
    );
    expect(screen.getByText("Summer promo")).toBeInTheDocument();
    expect(screen.getByText("Promotion")).toBeInTheDocument();
    expect(screen.getByText("Registered")).toBeInTheDocument();
  });

  it("falls back to the code when the name isn't known, and marks a fallback winner", () => {
    render(
      <NextBestOfferOutcome
        outcome={{
          outcome: "issued",
          chosenKind: "EXTERNAL_OFFER",
          chosenOfferCode: "GIFT_25",
          // The API's shape: reason "fallback", and fallback holds why (verification finding).
          reason: "fallback",
          fallback: "low_confidence",
        }}
      />
    );
    expect(screen.getByText("GIFT_25")).toBeInTheDocument();
    expect(screen.getByText("External offer")).toBeInTheDocument();
    expect(screen.getByText("Fallback")).toBeInTheDocument();
  });

  it("doesn't mark a winner the model chose as a fallback", () => {
    render(
      <NextBestOfferOutcome
        outcome={{
          outcome: "issued",
          chosenKind: "TARGET",
          chosenOfferCode: "SUMMER",
          reason: "clef",
        }}
      />
    );
    expect(screen.queryByText("Fallback")).not.toBeInTheDocument();
  });

  it.each([
    [{ outcome: "none_eligible" }, "No candidate was eligible"],
    [{ outcome: "skipped", skipped: "disabled" }, "Skipped: Next best offer is off"],
    [{ outcome: "skipped", skipped: "event_reversed" }, "Skipped: the event was reversed"],
    [
      { outcome: "issue_failed", chosenKind: "TARGET", issueFailureReason: "not_registered" },
      "Couldn't issue: the customer isn't in the program",
    ],
    [{ status: "PENDING" }, "Deciding"],
    // A newer API's outcome: finished, so never "Deciding" (review f5).
    [{ outcome: "rerouted" }, "Unknown outcome"],
  ])("says what happened: %o", (outcome, text) => {
    render(<NextBestOfferOutcome outcome={outcome} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("reads the outcome from an action's execution result, and nothing else", () => {
    expect(
      nextBestOfferOutcomeOf({ executionResult: { nextBestOffer: { outcome: "issued" } } })
    ).toEqual({
      outcome: "issued",
    });
    expect(nextBestOfferOutcomeOf({ executionResult: { issuedId: "x" } })).toBeUndefined();
    expect(nextBestOfferOutcomeOf({ executionResult: "nope" })).toBeUndefined();
    expect(nextBestOfferOutcomeOf({})).toBeUndefined();
  });
});
