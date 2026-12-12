/**
 * The Next Best Offer result of one fired action, in words: the winner's name and
 * kind, and what happened. Reads `executionResult.nextBestOffer`, which the API
 * merges into the action once the decision runs (staff and API keys only; the
 * portal strips it).
 */

import type { ReactNode } from "react";

import { Badge } from "../../../primitives/badge.js";
import type { EntityNameMap } from "./types";

export type NextBestOfferOutcomeData = Record<string, unknown>;

const KIND_LABELS: Record<string, string> = {
  COUPON_OFFER: "Coupon offer",
  EXTERNAL_OFFER: "External offer",
  TARGET: "Promotion",
};

const SKIP_REASONS: Record<string, string> = {
  disabled: "Next best offer is off",
  event_reversed: "the event was reversed",
};

const FAILURE_REASONS: Record<string, string> = {
  not_registered: "the customer isn't in the program",
  promotion_unavailable: "the promotion isn't available",
};

const str = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value : undefined;

/** The action's `executionResult.nextBestOffer`, when it has one. */
export function nextBestOfferOutcomeOf(
  action: Record<string, unknown>
): NextBestOfferOutcomeData | undefined {
  const result = action.executionResult;
  if (!result || typeof result !== "object" || Array.isArray(result)) return undefined;
  const outcome = (result as Record<string, unknown>).nextBestOffer;
  return outcome && typeof outcome === "object" && !Array.isArray(outcome)
    ? (outcome as NextBestOfferOutcomeData)
    : undefined;
}

/** A plain-language label for a candidate kind; an unknown kind shows as itself. */
export function nextBestOfferKindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

/** What happened, in words. */
export function describeNextBestOfferOutcome(outcome: NextBestOfferOutcomeData): string {
  const kind = str(outcome.chosenKind);
  const value = str(outcome.outcome);
  // The API leaves the outcome out while the run is still in progress.
  if (!value) return "Deciding";
  switch (value) {
    case "issued":
      return kind === "TARGET" ? "Registered" : "Issued";
    case "none_eligible":
      return "No candidate was eligible";
    case "issue_failed": {
      const reason = str(outcome.issueFailureReason);
      return `Couldn't issue${reason ? `: ${FAILURE_REASONS[reason] ?? reason}` : ""}`;
    }
    case "skipped": {
      const reason = str(outcome.skipped);
      return `Skipped${reason ? `: ${SKIP_REASONS[reason] ?? reason}` : ""}`;
    }
    default:
      // A value from a newer API: the run finished, so never show it as in progress.
      return "Unknown outcome";
  }
}

/** The winner's name: from the name maps by id, else its code. */
export function nextBestOfferWinnerName(
  outcome: NextBestOfferOutcomeData,
  entityNames?: EntityNameMap
): string | undefined {
  const kind = str(outcome.chosenKind);
  const code = str(outcome.chosenOfferCode);
  if (kind === "TARGET") {
    const id = str(outcome.chosenTargetId);
    return (id && entityNames?.targets.get(id)) || code || id;
  }
  const id = str(outcome.chosenOfferId);
  return (id && entityNames?.offers?.get(id)) || code || id;
}

export function NextBestOfferOutcome({
  outcome,
  entityNames,
}: {
  outcome: NextBestOfferOutcomeData;
  entityNames?: EntityNameMap;
}): ReactNode {
  const kind = str(outcome.chosenKind);
  const winner = nextBestOfferWinnerName(outcome, entityNames);
  return (
    <div className="bg-muted/50 rounded-md px-3 py-2" data-slot="next-best-offer-outcome">
      <p className="text-muted-foreground text-xs font-medium">Next best offer</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {winner ? <span className="text-foreground text-sm font-semibold">{winner}</span> : null}
        {kind ? (
          <Badge variant={kind === "TARGET" ? "info" : "secondary"}>
            {nextBestOfferKindLabel(kind)}
          </Badge>
        ) : null}
        {str(outcome.reason) === "fallback" ? <Badge variant="outline">Fallback</Badge> : null}
        <span className="text-foreground text-sm">{describeNextBestOfferOutcome(outcome)}</span>
      </div>
    </div>
  );
}
