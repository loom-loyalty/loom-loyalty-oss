import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Badge } from "../../../primitives/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../../../primitives/card";

export type OfferMarginStatus = "held" | "clears";

export interface OfferMarginCheckItem {
  /** e.g. "25% off any drink" */
  name: string;
  status: OfferMarginStatus;
  /** Why, in plain words, e.g. "Below your floor" or "About +$0.40 margin per member a month" */
  detail: string;
}

export interface OfferMarginCheckProps {
  title: string;
  /** The floor itself, e.g. "Margin floor 30%" */
  floorLabel: string;
  /** Who set it and how to override, e.g. "Set by your team · override with a note" */
  floorDetail?: string;
  offers: OfferMarginCheckItem[];
  className?: string;
}

const STATUS = {
  held: { label: "Held", variant: "warning" },
  clears: { label: "Clears", variant: "success" },
} as const;

/**
 * Suggested offers checked against the team's margin floor: an offer below the
 * floor is held, not dropped, and the team can override it. Presentational
 * only: the caller supplies the floor and each offer's result.
 */
export function OfferMarginCheck({
  title,
  floorLabel,
  floorDetail,
  offers,
  className,
}: OfferMarginCheckProps): ReactNode {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader variant="brand">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="border-border bg-muted/40 flex items-baseline justify-between gap-3 rounded-md border px-4 py-3">
          <p className="text-foreground text-sm font-semibold">{floorLabel}</p>
          {floorDetail && <p className="text-muted-foreground text-xs">{floorDetail}</p>}
        </div>
        <ul className="divide-border border-border divide-y rounded-md border">
          {offers.map((offer) => {
            const status = STATUS[offer.status];
            return (
              <li key={offer.name} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-foreground text-sm font-semibold">{offer.name}</p>
                  <p className="text-muted-foreground text-xs">{offer.detail}</p>
                </div>
                <Badge variant={status.variant} dot>
                  {status.label}
                </Badge>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
