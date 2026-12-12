import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Badge } from "../primitives/badge";
import { Card, CardContent } from "../primitives/card";

export interface HoldoutGroup {
  /** e.g. "Got the offer" */
  label: string;
  /** e.g. "95% of members" */
  detail?: string;
  /** The measured value for the group, already in the card's unit */
  value: number;
}

export interface HoldoutResultCardProps {
  /** Short context line, e.g. "Offer results · after 6 weeks" */
  eyebrow?: string;
  title: string;
  /** What the values measure, e.g. "Margin per member a month" */
  measureLabel: string;
  treatment: HoldoutGroup;
  holdout: HoldoutGroup;
  /** The difference, as the reader should see it, e.g. "+$0.38" */
  liftLabel: string;
  /** What the lift means, e.g. "margin per member a month, after rewards and offer cost" */
  liftDetail: string;
  /** Formats each group's value. */
  formatValue: (value: number) => string;
  /** A badge beside the title, e.g. "Illustrative" for sample figures */
  badge?: string;
  /** The lift scaled to the whole group, e.g. "About $4,300 a month across the 2,304 who got it" */
  rollupLabel?: string;
  className?: string;
}

/**
 * An offer's result against a hold-out: the group that got it, the group that
 * didn't, and the difference between them. Presentational only: the caller
 * supplies the measured values and the lift.
 */
export function HoldoutResultCard({
  eyebrow,
  title,
  measureLabel,
  treatment,
  holdout,
  liftLabel,
  liftDetail,
  formatValue,
  badge,
  rollupLabel,
  className,
}: HoldoutResultCardProps): ReactNode {
  const max = Math.max(Math.abs(treatment.value), Math.abs(holdout.value)) || 1;
  // The result's styling follows its direction: a loss against the hold-out never shows as a win.
  const lift = treatment.value - holdout.value;
  const groups = [
    { group: treatment, fill: "bg-primary" },
    { group: holdout, fill: "bg-muted-foreground/40" },
  ];

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="space-y-5 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            {eyebrow && (
              <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                {eyebrow}
              </p>
            )}
            <h2 className="text-foreground text-xl leading-snug font-semibold">{title}</h2>
          </div>
          {badge && <Badge variant="warning">{badge}</Badge>}
        </div>
        <div className="space-y-3">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            {measureLabel}
          </p>
          {groups.map(({ group, fill }) => (
            <div
              key={group.label}
              className="grid grid-cols-1 gap-1.5 sm:grid-cols-[11rem_1fr_5rem] sm:items-center sm:gap-4"
            >
              <div className="min-w-0">
                <p className="text-foreground text-sm font-medium">{group.label}</p>
                {group.detail && <p className="text-muted-foreground text-xs">{group.detail}</p>}
              </div>
              <div className="bg-muted/40 relative h-8 rounded-md" aria-hidden="true">
                <div
                  className={cn("absolute inset-y-1 left-0 rounded-sm", fill)}
                  style={{ width: `${(Math.abs(group.value) / max) * 100}%` }}
                />
              </div>
              <p className="text-foreground font-mono text-sm tabular-nums sm:text-right">
                {formatValue(group.value)}
              </p>
            </div>
          ))}
        </div>
        <div
          className={cn(
            "border-border flex items-baseline gap-3 rounded-lg border p-4",
            lift > 0 && "bg-status-active-bg",
            lift < 0 && "bg-status-error-bg",
            lift === 0 && "bg-muted/40"
          )}
        >
          <span
            className={cn(
              "font-mono text-3xl font-semibold tabular-nums",
              lift > 0 && "text-status-active-fg",
              lift < 0 && "text-status-error-fg",
              lift === 0 && "text-foreground"
            )}
          >
            {liftLabel}
          </span>
          <span className="text-foreground text-sm">{liftDetail}</span>
        </div>
        {rollupLabel && <p className="text-muted-foreground text-sm">{rollupLabel}</p>}
      </CardContent>
    </Card>
  );
}
