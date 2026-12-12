/**
 * Pure helpers for the `issueNextBestOffer` editor: candidate identity, labels,
 * client-side validation that mirrors the API's checks, and removal that keeps the
 * fallback honest. No React here, so the rules are unit-tested on their own.
 */

import {
  NEXT_BEST_OFFER_MAX_CANDIDATES,
  NEXT_BEST_OFFER_MIN_CANDIDATES,
  type NextBestOfferCandidate,
} from "@loom-loyalty/schema/expressions";

/** The fields the editor reads; extra keys from a newer API ride along untouched. */
export interface NextBestOfferEditable {
  candidates?: NextBestOfferCandidate[];
  fallbackOffer?: NextBestOfferCandidate;
  minConfidence?: number;
}

const KIND_LABELS: Record<string, string> = {
  COUPON_OFFER: "Coupon offer",
  EXTERNAL_OFFER: "External offer",
  TARGET: "Promotion",
};

/** A human label for a candidate kind; an unknown kind shows as itself. */
export function candidateKindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

/** The code that belongs to the candidate's kind. */
export function candidateCode(candidate: NextBestOfferCandidate): string | undefined {
  return candidate.kind === "TARGET" ? candidate.targetCode : candidate.offerCode;
}

/** The id that belongs to the candidate's kind. */
export function candidateId(candidate: NextBestOfferCandidate): string | undefined {
  switch (candidate.kind) {
    case "COUPON_OFFER":
      return candidate.couponOfferId;
    case "EXTERNAL_OFFER":
      return candidate.externalOfferId;
    case "TARGET":
      return candidate.targetId;
    default:
      return undefined;
  }
}

/**
 * Stable key for uniqueness: kind plus code, else kind plus id (as the API's identity).
 * A kind this Hub doesn't know has neither field it can read, so it keys on its contents.
 */
export function candidateKey(candidate: NextBestOfferCandidate): string {
  const ref = candidateCode(candidate) || candidateId(candidate);
  if (ref) return `${candidate.kind}:${ref}`;
  const fields = Object.entries(candidate as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `${candidate.kind}:${JSON.stringify(fields)}`;
}

/** Whether two candidates name the same offer or promotion: same kind, and same code or same id. */
export function sameCandidate(a: NextBestOfferCandidate, b: NextBestOfferCandidate): boolean {
  if (a.kind !== b.kind) return false;
  const codeA = candidateCode(a);
  const codeB = candidateCode(b);
  if (codeA && codeB && codeA === codeB) return true;
  const idA = candidateId(a);
  const idB = candidateId(b);
  return Boolean(idA && idB && idA === idB);
}

/** Client-side checks mirroring `IssueNextBestOfferEventRuleAction.validate()`. */
export function validateNextBestOffer(action: NextBestOfferEditable): string[] {
  const errors: string[] = [];
  const candidates = action.candidates ?? [];
  if (candidates.length < NEXT_BEST_OFFER_MIN_CANDIDATES) {
    errors.push(`Add at least ${NEXT_BEST_OFFER_MIN_CANDIDATES} candidates.`);
  }
  if (candidates.length > NEXT_BEST_OFFER_MAX_CANDIDATES) {
    errors.push(`Use at most ${NEXT_BEST_OFFER_MAX_CANDIDATES} candidates.`);
  }
  const keys = candidates.map(candidateKey);
  if (new Set(keys).size !== keys.length) {
    errors.push("Each candidate can be added only once.");
  }
  if (action.fallbackOffer && !candidates.some((c) => sameCandidate(c, action.fallbackOffer!))) {
    errors.push("The fallback must be one of the candidates.");
  }
  const confidence = action.minConfidence;
  if (confidence !== undefined && (Number.isNaN(confidence) || confidence < 0 || confidence > 1)) {
    errors.push("Minimum confidence must be between 0 and 1.");
  }
  return errors;
}

/** Removes the candidate at `index`; a fallback that named it is cleared with it. */
export function removeCandidate<T extends NextBestOfferEditable>(action: T, index: number): T {
  const candidates = action.candidates ?? [];
  const removed = candidates[index];
  const next = { ...action, candidates: candidates.filter((_, i) => i !== index) };
  if (removed && action.fallbackOffer && sameCandidate(removed, action.fallbackOffer)) {
    delete next.fallbackOffer;
  }
  return next;
}
