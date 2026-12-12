// H1, H2, H4: the customer profile's "Next best offer" tab lists decisions by name
// (never raw ids), opens one in a Sheet with the candidate table and scores, and
// shows Skeleton loading, an inline error with retry, and an empty state.

import type { NextBestOfferDecisionResponse } from "@loom-loyalty/sdk";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CustomerNextBestOfferPanel } from "./customer-next-best-offer-panel";

const issuedPromotion: NextBestOfferDecisionResponse = {
  nextBestOfferDecisionId: "nbod_1",
  eventRuleId: "erul_1",
  status: "ISSUED",
  outcome: "issued",
  reason: "clef",
  winner: { kind: "TARGET", code: "SUMMER", targetId: "etgt_1" },
  candidateCount: 2,
  createdDateTime: "2026-11-20T15:04:00Z",
};

const skipped: NextBestOfferDecisionResponse = {
  nextBestOfferDecisionId: "nbod_2",
  eventRuleId: "erul_1",
  status: "SKIPPED",
  outcome: "skipped",
  skippedReason: "disabled",
  candidateCount: 2,
  createdDateTime: "2026-11-19T10:00:00Z",
};

const names: Record<string, string> = {
  "TARGET:SUMMER": "Summer promo",
  "COUPON_OFFER:FREE_COFFEE": "Free coffee",
};

function renderPanel(overrides: Partial<Parameters<typeof CustomerNextBestOfferPanel>[0]> = {}) {
  const onSelect = vi.fn();
  render(
    <CustomerNextBestOfferPanel
      list={{
        status: "ready",
        decisions: [issuedPromotion, skipped],
        page: 0,
        totalPages: 1,
        onPageChange: vi.fn(),
      }}
      onSelect={onSelect}
      candidateName={(kind, code) => names[`${kind}:${code}`]}
      ruleName={(id) => (id === "erul_1" ? "Win back lapsed members" : undefined)}
      {...overrides}
    />
  );
  return onSelect;
}

describe("CustomerNextBestOfferPanel", () => {
  it("H1: lists decisions with the rule, the winner's name and kind, and the outcome, not raw ids", () => {
    renderPanel();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    const first = within(rows[0]!);
    expect(first.getByText("Win back lapsed members")).toBeInTheDocument();
    expect(first.getByText("Summer promo")).toBeInTheDocument();
    expect(first.getByText("Promotion")).toBeInTheDocument();
    expect(first.getByText("Registered")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Skipped: Next best offer is off")).toBeInTheDocument();
    expect(screen.queryByText(/nbod_|erul_|etgt_/)).not.toBeInTheDocument();
  });

  it("H1: a winner whose name isn't known shows its code", () => {
    renderPanel({ candidateName: () => undefined });
    expect(screen.getByText("SUMMER")).toBeInTheDocument();
  });

  it("H2: opening a row asks for that decision", () => {
    const onSelect = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Summer promo/ }));
    expect(onSelect).toHaveBeenCalledWith("nbod_1");
  });

  it("H2: the Sheet shows the outcome and every candidate with eligibility and scores", () => {
    renderPanel({
      selectedId: "nbod_1",
      detail: {
        status: "ready",
        decision: {
          ...issuedPromotion,
          model: "clef-flash",
          latencyMs: 412,
          candidates: [
            {
              kind: "TARGET",
              code: "SUMMER",
              eligible: true,
              chosen: true,
              probability: 0.62,
              adjustedProbability: 0.7,
            },
            {
              kind: "COUPON_OFFER",
              code: "FREE_COFFEE",
              eligible: false,
              droppedReason: "not_live",
            },
          ],
        },
      },
    });
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Registered")).toBeInTheDocument();
    const table = within(sheet).getByRole("table", { name: "Candidates" });
    const [, chosen, dropped] = within(table).getAllByRole("row");
    expect(within(chosen!).getByText("Summer promo")).toBeInTheDocument();
    expect(within(chosen!).getByText("Chosen")).toBeInTheDocument();
    expect(within(chosen!).getByText("62%")).toBeInTheDocument();
    expect(within(chosen!).getByText("70%")).toBeInTheDocument();
    expect(within(dropped!).getByText("Free coffee")).toBeInTheDocument();
    expect(within(dropped!).getByText("Dropped: not_live")).toBeInTheDocument();
    expect(within(sheet).getByText("clef-flash")).toBeInTheDocument();
  });

  it("H2: the Sheet loads with a Skeleton and announces it (review f20)", () => {
    renderPanel({ selectedId: "nbod_1", detail: { status: "loading" } });
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByTestId("nbo-detail-loading")).toBeInTheDocument();
    expect(sheet.getByRole("status", { name: "Loading decision" })).toBeInTheDocument();
  });

  it("H2: the Sheet shows an inline error with retry (review f24)", () => {
    const onRetry = vi.fn();
    renderPanel({ selectedId: "nbod_1", detail: { status: "error", onRetry } });
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByRole("alert")).toHaveTextContent("This decision could not be loaded.");
    fireEvent.click(sheet.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("H2: closing the Sheet clears the selection (review f24)", () => {
    const onSelect = renderPanel({ selectedId: "nbod_1", detail: { status: "loading" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /close/i }));
    expect(onSelect).toHaveBeenCalledWith(undefined);
  });

  it("H1: the row's accessible name includes everything it shows, the kind too (review f18)", () => {
    renderPanel();
    expect(
      screen.getByRole("button", { name: "Open decision: Summer promo Promotion" })
    ).toBeInTheDocument();
  });

  it("H1: pages with Previous and Next, zero-based (review f24)", () => {
    const onPageChange = vi.fn();
    renderPanel({
      list: { status: "ready", decisions: [issuedPromotion], page: 0, totalPages: 2, onPageChange },
    });
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("H1: an empty page past the first keeps the pager, so there is a way back (review f2)", () => {
    const onPageChange = vi.fn();
    renderPanel({
      list: { status: "ready", decisions: [], page: 2, totalPages: 2, onPageChange },
    });
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("H4: shows an empty state, not an error, when there are no decisions", () => {
    renderPanel({
      list: { status: "ready", decisions: [], page: 0, totalPages: 0, onPageChange: vi.fn() },
    });
    expect(
      screen.getByText("No next best offer decisions for this member yet.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("H4: loads with a Skeleton", () => {
    renderPanel({ list: { status: "loading" } });
    expect(screen.getByTestId("nbo-list-loading")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading decisions" })).toBeInTheDocument();
  });

  it("shows an inline error with retry", () => {
    const onRetry = vi.fn();
    renderPanel({ list: { status: "error", onRetry } });
    expect(screen.getByRole("alert")).toHaveTextContent("Decisions could not be loaded.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});
