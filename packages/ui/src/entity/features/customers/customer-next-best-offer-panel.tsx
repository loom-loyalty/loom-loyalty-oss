/**
 * Customer Next Best Offer Panel
 *
 * The member's Next Best Offer decisions, newest first: when, which rule, the
 * winner and what happened. A row opens a Sheet with every candidate, its
 * eligibility and its raw and adjusted scores. The caller fetches and resolves
 * names; this component only lays them out.
 */

import { formatDateTime } from "@loom-loyalty/core";
import type { NextBestOfferDecisionResponse } from "@loom-loyalty/sdk";
import type { ReactNode } from "react";

import { Badge } from "../../../primitives/badge.js";
import { Button } from "../../../primitives/button.js";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../../../primitives/sheet.js";
import { Skeleton } from "../../../primitives/skeleton.js";
import { describeNextBestOfferOutcome, nextBestOfferKindLabel } from "./next-best-offer-outcome.js";

export type NextBestOfferDecisionListState =
  | { status: "loading" }
  | { status: "error"; onRetry: () => void }
  | {
      status: "ready";
      decisions: NextBestOfferDecisionResponse[];
      /** Zero-based, as the API pages. */
      page: number;
      totalPages: number;
      onPageChange: (page: number) => void;
    };

export type NextBestOfferDecisionDetailState =
  | { status: "loading" }
  | { status: "error"; onRetry: () => void }
  | { status: "ready"; decision: NextBestOfferDecisionResponse };

export interface CustomerNextBestOfferPanelProps {
  list: NextBestOfferDecisionListState;
  /** The decision open in the Sheet, if any. */
  selectedId?: string;
  /** Opens a decision, or closes the Sheet with `undefined`. */
  onSelect: (nextBestOfferDecisionId: string | undefined) => void;
  detail?: NextBestOfferDecisionDetailState;
  /** An offer's or promotion's display name by kind and code (or id); undefined shows the code. */
  candidateName: (kind?: string, code?: string, id?: string) => string | undefined;
  /** A rule's display name by id. */
  ruleName: (eventRuleId?: string) => string | undefined;
}

/** The decision's outcome in words, from the same phrasing as the event detail. */
function outcomeText(decision: NextBestOfferDecisionResponse): string {
  if (decision.status === "PENDING" || decision.status === "DECIDED") return "Deciding";
  return describeNextBestOfferOutcome({
    outcome: decision.outcome,
    chosenKind: decision.winner?.kind,
    skipped: decision.skippedReason,
    issueFailureReason: decision.issueFailureReason,
  });
}

function percent(value?: number): string {
  return value == null ? "—" : `${Math.round(value * 100)}%`;
}

export function CustomerNextBestOfferPanel({
  list,
  selectedId,
  onSelect,
  detail,
  candidateName,
  ruleName,
}: CustomerNextBestOfferPanelProps): ReactNode {
  const nameOf = (kind?: string, code?: string, id?: string) =>
    candidateName(kind, code, id) ?? code ?? "Unknown candidate";

  return (
    <div className="space-y-3">
      <DecisionList list={list} nameOf={nameOf} ruleName={ruleName} onSelect={onSelect} />
      <Sheet open={selectedId != null} onOpenChange={(open) => !open && onSelect(undefined)}>
        <SheetContent side="right" className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Next best offer decision</SheetTitle>
            <SheetDescription>What the model chose for this member, and why.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {detail ? <DecisionDetail detail={detail} nameOf={nameOf} ruleName={ruleName} /> : null}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DecisionList({
  list,
  nameOf,
  ruleName,
  onSelect,
}: {
  list: NextBestOfferDecisionListState;
  nameOf: (kind?: string, code?: string, id?: string) => string;
  ruleName: (eventRuleId?: string) => string | undefined;
  onSelect: (id: string | undefined) => void;
}): ReactNode {
  if (list.status === "loading") {
    return (
      <div
        className="space-y-2"
        data-testid="nbo-list-loading"
        role="status"
        aria-label="Loading decisions"
        aria-busy="true"
      >
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }
  if (list.status === "error") {
    return <InlineError message="Decisions could not be loaded." onRetry={list.onRetry} />;
  }
  if (list.decisions.length === 0) {
    // Past the first page (rows deleted since it was opened), keep a way back.
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground text-sm">
          No next best offer decisions for this member yet.
        </p>
        {list.page > 0 ? <Pager list={list} /> : null}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table aria-label="Next best offer decisions" className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-border border-b text-left text-xs">
              <th scope="col" className="py-2 pr-4 font-medium">
                When
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Rule
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Winner
              </th>
              <th scope="col" className="py-2 font-medium">
                Outcome
              </th>
            </tr>
          </thead>
          <tbody>
            {list.decisions.map((decision) => {
              const winner = decision.winner;
              const name = winner
                ? nameOf(winner.kind, winner.code, winner.offerId ?? winner.targetId)
                : null;
              return (
                <tr
                  key={decision.nextBestOfferDecisionId}
                  className="border-border border-b align-top"
                >
                  <td className="text-muted-foreground py-2 pr-4 whitespace-nowrap">
                    {decision.createdDateTime ? (
                      <time dateTime={decision.createdDateTime}>
                        {formatDateTime(decision.createdDateTime)}
                      </time>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-2 pr-4">{ruleName(decision.eventRuleId) ?? "A rule"}</td>
                  <td className="py-2 pr-4">
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto min-h-11 p-0 text-left"
                      onClick={() => onSelect(decision.nextBestOfferDecisionId)}
                    >
                      {/* A prefix, not an aria-label, so the name keeps everything shown. */}
                      <span className="sr-only">Open decision:</span>{" "}
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{name ?? "No winner"}</span>
                        {winner?.kind ? (
                          <Badge variant={winner.kind === "TARGET" ? "info" : "secondary"}>
                            {nextBestOfferKindLabel(winner.kind)}
                          </Badge>
                        ) : null}
                      </span>
                    </Button>
                  </td>
                  <td className="py-2">{outcomeText(decision)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {list.totalPages > 1 || list.page > 0 ? <Pager list={list} /> : null}
    </div>
  );
}

function Pager({
  list,
}: {
  list: Extract<NextBestOfferDecisionListState, { status: "ready" }>;
}): ReactNode {
  return (
    <nav aria-label="Decision pages" className="flex items-center justify-end gap-3">
      <Button
        variant="outline"
        size="sm"
        className="min-h-11"
        disabled={list.page <= 0}
        onClick={() => list.onPageChange(list.page - 1)}
        aria-label="Previous page"
      >
        Previous
      </Button>
      <span aria-live="polite" className="text-muted-foreground text-xs">
        Page {list.page + 1} of {Math.max(list.totalPages, list.page + 1)}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="min-h-11"
        disabled={list.page >= list.totalPages - 1}
        onClick={() => list.onPageChange(list.page + 1)}
        aria-label="Next page"
      >
        Next
      </Button>
    </nav>
  );
}

function DecisionDetail({
  detail,
  nameOf,
  ruleName,
}: {
  detail: NextBestOfferDecisionDetailState;
  nameOf: (kind?: string, code?: string, id?: string) => string;
  ruleName: (eventRuleId?: string) => string | undefined;
}): ReactNode {
  if (detail.status === "loading") {
    return (
      <div
        className="space-y-2"
        data-testid="nbo-detail-loading"
        role="status"
        aria-label="Loading decision"
        aria-busy="true"
      >
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (detail.status === "error") {
    return <InlineError message="This decision could not be loaded." onRetry={detail.onRetry} />;
  }
  const decision = detail.decision;
  const winner = decision.winner;
  const candidates = decision.candidates ?? [];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Winner</dt>
          <dd className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-foreground font-medium">
              {winner
                ? nameOf(winner.kind, winner.code, winner.offerId ?? winner.targetId)
                : "No winner"}
            </span>
            {winner?.kind ? (
              <Badge variant={winner.kind === "TARGET" ? "info" : "secondary"}>
                {nextBestOfferKindLabel(winner.kind)}
              </Badge>
            ) : null}
            {decision.reason === "fallback" ? <Badge variant="outline">Fallback</Badge> : null}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Outcome</dt>
          <dd className="text-foreground mt-0.5">{outcomeText(decision)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Rule</dt>
          <dd className="text-foreground mt-0.5">{ruleName(decision.eventRuleId) ?? "A rule"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Model</dt>
          <dd className="text-foreground mt-0.5">
            {decision.model ?? "—"}
            {decision.latencyMs != null ? (
              <span className="text-muted-foreground"> · {decision.latencyMs} ms</span>
            ) : null}
          </dd>
        </div>
      </dl>

      {candidates.length > 0 ? (
        <div className="overflow-x-auto">
          <table aria-label="Candidates" className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-border border-b text-left text-xs">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Candidate
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Eligibility
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Score
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Adjusted
                </th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((candidate, index) => (
                <tr
                  key={`${candidate.kind}:${candidate.code}:${index}`}
                  className="border-border border-b"
                >
                  <td className="py-2 pr-3">
                    <span className="flex flex-wrap items-center gap-2">
                      <span>{nameOf(candidate.kind, candidate.code)}</span>
                      {candidate.kind ? (
                        <span className="text-muted-foreground text-xs">
                          {nextBestOfferKindLabel(candidate.kind)}
                        </span>
                      ) : null}
                      {candidate.chosen ? <Badge variant="success">Chosen</Badge> : null}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    {candidate.eligible === false
                      ? `Dropped${candidate.droppedReason ? `: ${candidate.droppedReason}` : ""}`
                      : "Eligible"}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {percent(candidate.probability)}
                  </td>
                  <td className="py-2 text-right font-mono">
                    {percent(candidate.adjustedProbability)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">No candidate scores were recorded.</p>
      )}
    </div>
  );
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }): ReactNode {
  return (
    <div className="flex items-center gap-3">
      <p role="alert" className="text-destructive text-sm">
        {message}
      </p>
      <Button variant="outline" size="sm" className="min-h-11" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
