/**
 * Issue Next Best Offer Action Component
 *
 * The author lists the candidates (coupon offers, external offers and promotions,
 * picked from one search), an optional goal and model, a minimum confidence, and an
 * optional fallback chosen from the candidates. Rule-only: flow editors never offer it.
 */

import {
  NEXT_BEST_OFFER_MAX_GOAL_LENGTH,
  type NextBestOfferCandidate,
} from "@loom-loyalty/schema/expressions";
import { X } from "lucide-react";
import { memo, useCallback, useId, useMemo, useState, type ReactNode } from "react";

import { EntitySelectBox, type EntityOption } from "../../forms/entity-select-box";
import { useOfferField } from "../../forms/offer-field/use-offer-field.js";
import { useTargetField } from "../../forms/target-field/use-target-field.js";
import { Badge } from "../../primitives/badge.js";
import { Button } from "../../primitives/button.js";
import { Input } from "../../primitives/input.js";
import { Label } from "../../primitives/label.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../primitives/select.js";
import { Textarea } from "../../primitives/textarea.js";
import type { ActionComponentProps, IssueNextBestOfferAction } from "../types";
import {
  candidateCode,
  candidateId,
  candidateKey,
  candidateKindLabel,
  removeCandidate,
  sameCandidate,
  validateNextBestOffer,
} from "./next-best-offer-candidates";

type NextBestOfferData = IssueNextBestOfferAction["issueNextBestOffer"];

const MODEL_LABELS: Record<string, string> = {
  "clef-flash": "Clef Flash (faster)",
  clef: "Clef (more thorough)",
};
const DEFAULT_MODEL = "clef-flash";

export const NextBestOfferActionComponent = memo(function NextBestOfferActionComponent({
  value,
  onChange,
  disabled,
  className,
}: ActionComponentProps<NextBestOfferData>): ReactNode {
  const pickerId = useId();
  const goalId = useId();
  const modelId = useId();
  const confidenceId = useId();
  const fallbackId = useId();
  const problemsId = useId();

  const [seenNames, setSeenNames] = useState<ReadonlyMap<string, string>>(() => new Map());
  const offerField = useOfferField();
  const targetField = useTargetField();
  const candidates = useMemo(() => value.candidates ?? [], [value.candidates]);

  const update = useCallback(
    (partial: Partial<NextBestOfferData>) => onChange({ ...value, ...partial }),
    [value, onChange]
  );

  /** Every offer and promotion the search found, as candidates. */
  const searchable = useMemo<NextBestOfferCandidate[]>(() => {
    const offers = offerField.offers.map((offer): NextBestOfferCandidate =>
      offer.type === "EXTERNAL"
        ? { kind: "EXTERNAL_OFFER", externalOfferId: offer.offerId, offerCode: offer.code }
        : { kind: "COUPON_OFFER", couponOfferId: offer.offerId, offerCode: offer.code }
    );
    // `targets` keeps every promotion loaded so far; `options` holds the ones the current
    // search shows (id: targetId, else code), so narrow promotions by it as offers narrow.
    const visible = new Set(targetField.options.map((option) => option.id));
    const promotions = targetField.targets
      .filter((target) => visible.has(target.targetId ?? target.code ?? ""))
      .map((target): NextBestOfferCandidate => ({
        kind: "TARGET",
        targetId: target.targetId ?? undefined,
        targetCode: target.code ?? undefined,
      }));
    return [...offers, ...promotions];
  }, [offerField.offers, targetField.targets, targetField.options]);

  /** The record's name in the lists loaded now (the current search's results), if any. */
  const listedName = useCallback(
    (candidate: NextBestOfferCandidate): string | undefined => {
      const id = candidateId(candidate);
      const code = candidateCode(candidate);
      const record =
        candidate.kind === "TARGET"
          ? targetField.targets.find((t) => (id && t.targetId === id) || (code && t.code === code))
          : offerField.offers.find((o) => (id && o.offerId === id) || (code && o.code === code));
      return record?.name ?? undefined;
    },
    [offerField.offers, targetField.targets]
  );

  // Remember each candidate's name once seen, so a search that hides its record
  // doesn't turn the name back into a code. Adjusted during render (React's pattern for
  // state derived from props); it only sets state when a new name turns up.
  const newlySeen = candidates.flatMap((candidate) => {
    const name = listedName(candidate);
    const key = candidateKey(candidate);
    return name && seenNames.get(key) !== name ? [[key, name] as const] : [];
  });
  if (newlySeen.length > 0) setSeenNames(new Map([...seenNames, ...newlySeen]));

  const nameOf = useCallback(
    (candidate: NextBestOfferCandidate): string =>
      // A deleted record still shows by code, else id; an unknown kind says so (its badge names the kind).
      listedName(candidate) ??
      seenNames.get(candidateKey(candidate)) ??
      candidateCode(candidate) ??
      candidateId(candidate) ??
      "Unknown candidate",
    [listedName, seenNames]
  );

  const optionFor = useCallback(
    (candidate: NextBestOfferCandidate): EntityOption => ({
      id: `${candidate.kind}:${candidateId(candidate) ?? candidateCode(candidate) ?? ""}`,
      name: nameOf(candidate),
      secondaryText: [candidateKindLabel(candidate.kind), candidateCode(candidate)]
        .filter(Boolean)
        .join(" · "),
    }),
    [nameOf]
  );

  const addOptions = useMemo(
    () =>
      searchable
        .filter((option) => !candidates.some((c) => sameCandidate(c, option)))
        .map(optionFor),
    [searchable, candidates, optionFor]
  );

  const handleSearch = useCallback(
    (search: string) => {
      offerField.setSearchValue(search);
      targetField.setSearchValue(search);
    },
    [offerField, targetField]
  );

  const handleAdd = useCallback(
    (optionId: string) => {
      const picked = searchable.find((candidate) => optionFor(candidate).id === optionId);
      if (picked) update({ candidates: [...candidates, picked] });
    },
    [searchable, optionFor, candidates, update]
  );

  const handleRemove = useCallback(
    (index: number) => onChange(removeCandidate(value, index)),
    [value, onChange]
  );

  const fallbackOptions = useMemo(() => candidates.map(optionFor), [candidates, optionFor]);
  const handleFallback = useCallback(
    (optionId: string) => {
      const picked = candidates.find((candidate) => optionFor(candidate).id === optionId);
      if (picked) {
        update({ fallbackOffer: picked });
      } else {
        const { fallbackOffer: _cleared, ...rest } = value;
        onChange(rest as NextBestOfferData);
      }
    },
    [candidates, optionFor, update, value, onChange]
  );

  const handleConfidence = useCallback(
    (raw: string) => {
      if (raw.trim() === "") {
        const { minConfidence: _cleared, ...rest } = value;
        onChange(rest as NextBestOfferData);
        return;
      }
      update({ minConfidence: Number(raw) });
    },
    [value, onChange, update]
  );

  const problems = validateNextBestOffer(value);
  const confidenceInvalid =
    value.minConfidence !== undefined &&
    (Number.isNaN(value.minConfidence) || value.minConfidence < 0 || value.minConfidence > 1);

  return (
    <div className={className}>
      <div className="space-y-3">
        <div>
          <Label htmlFor={pickerId} className="mb-1.5 block text-xs">
            Candidates
          </Label>
          <ul aria-label="Candidates" className="mb-2 space-y-1.5">
            {candidates.map((candidate, index) => {
              const name = nameOf(candidate);
              return (
                <li
                  key={`${candidateKey(candidate)}-${index}`}
                  className="border-border flex min-h-11 items-center gap-2 rounded-md border px-2 py-1"
                >
                  <span className="text-foreground min-w-0 flex-1 truncate text-sm">{name}</span>
                  <Badge variant={candidate.kind === "TARGET" ? "info" : "secondary"}>
                    {candidateKindLabel(candidate.kind)}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Remove ${name}`}
                    disabled={disabled}
                    onClick={() => handleRemove(index)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
          <EntitySelectBox
            id={pickerId}
            aria-describedby={problemsId}
            entityLabel="Candidate"
            entityType="NEXT_BEST_OFFER_CANDIDATE"
            options={addOptions}
            value=""
            onValueChange={handleAdd}
            searchValue={offerField.searchValue}
            onSearchChange={handleSearch}
            isLoading={offerField.isLoading || targetField.isLoading}
            placeholder="Add an offer or promotion..."
            disabled={disabled}
          />
        </div>

        <div>
          <Label htmlFor={goalId} className="mb-1.5 block text-xs">
            Goal (optional)
          </Label>
          <Textarea
            id={goalId}
            value={value.goal ?? ""}
            maxLength={NEXT_BEST_OFFER_MAX_GOAL_LENGTH}
            onChange={(event) => update({ goal: event.target.value || undefined })}
            placeholder="For example: bring lapsed members back for a second visit"
            disabled={disabled}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={modelId} className="mb-1.5 block text-xs">
              Model
            </Label>
            <Select
              value={value.model ?? DEFAULT_MODEL}
              onValueChange={(model) => update({ model: model as NextBestOfferData["model"] })}
              disabled={disabled}
            >
              <SelectTrigger id={modelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MODEL_LABELS).map(([model, label]) => (
                  <SelectItem key={model} value={model}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={confidenceId} className="mb-1.5 block text-xs">
              Minimum confidence
            </Label>
            <Input
              id={confidenceId}
              type="number"
              inputMode="decimal"
              min={0}
              max={1}
              step={0.05}
              value={value.minConfidence ?? ""}
              onChange={(event) => handleConfidence(event.target.value)}
              placeholder="0 to 1"
              disabled={disabled}
              aria-invalid={confidenceInvalid || undefined}
              aria-describedby={problemsId}
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <Label htmlFor={fallbackId} className="text-xs">
              Fallback (optional)
            </Label>
            {value.fallbackOffer ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 text-xs"
                onClick={() => handleFallback("")}
                disabled={disabled}
              >
                Clear fallback
              </Button>
            ) : null}
          </div>
          <EntitySelectBox
            id={fallbackId}
            aria-describedby={problemsId}
            entityLabel="Fallback"
            entityType="NEXT_BEST_OFFER_CANDIDATE"
            options={fallbackOptions}
            value={value.fallbackOffer ? optionFor(value.fallbackOffer).id : ""}
            onValueChange={handleFallback}
            placeholder="Used when the model can't choose"
            disabled={disabled || candidates.length === 0}
          />
        </div>

        {/* Always mounted, so a problem that appears later is announced. */}
        <div id={problemsId} role="status" aria-label="Problems with this action">
          {problems.length > 0 ? (
            <ul className="text-destructive space-y-0.5 text-xs">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
});
