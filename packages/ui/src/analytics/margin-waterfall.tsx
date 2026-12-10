import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Card, CardContent } from "../primitives/card";

export interface MarginWaterfallStep {
  /** What this line is, in plain words, e.g. "Cost of goods" */
  label: string;
  /** Signed amount. Deductions are negative. */
  amount: number;
  /** Where the number comes from, e.g. "Her redemption history × your cost per point" */
  basis?: string;
}

export interface MarginWaterfallProps {
  /** Short context line above the title, e.g. "Margin after rewards" */
  eyebrow?: string;
  title: string;
  /** The starting value, e.g. what the member spent */
  start: { label: string; amount: number; basis?: string };
  /** Each deduction (or addition), in order */
  steps: MarginWaterfallStep[];
  /** Label for the running total at the end, e.g. "After rewards" */
  totalLabel: string;
  /** Formats every amount. Defaults to whole US dollars. */
  formatAmount?: (amount: number) => string;
  /** Small print under the chart, e.g. "Sample data" */
  footnote?: string;
  /**
   * How many bars to show, counting the start bar, for a line-by-line reveal.
   * Hidden bars keep their space so the chart doesn't reflow. Defaults to all.
   */
  visibleBars?: number;
  className?: string;
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function defaultFormat(amount: number): string {
  // Intl renders a hyphen-minus; a true minus sign reads better beside figures.
  return usd.format(amount).replace("-", "−");
}

interface Bar {
  key: string;
  label: string;
  basis?: string;
  amount: number;
  from: number;
  to: number;
  kind: "start" | "down" | "up" | "total";
}

/**
 * One member's value as a waterfall: what they spent, each cost taken off in
 * order, and what is left. Bars float between the running totals, so a
 * negative result drops below the zero line. Presentational only: the caller
 * supplies every amount and its basis.
 */
export function MarginWaterfall({
  eyebrow,
  title,
  start,
  steps,
  totalLabel,
  formatAmount = defaultFormat,
  footnote,
  visibleBars,
  className,
}: MarginWaterfallProps): ReactNode {
  const bars: Bar[] = [
    {
      key: "start",
      label: start.label,
      basis: start.basis,
      amount: start.amount,
      from: 0,
      to: start.amount,
      kind: "start",
    },
  ];
  let running = start.amount;
  steps.forEach((step, i) => {
    const next = running + step.amount;
    bars.push({
      key: `step-${i}`,
      label: step.label,
      basis: step.basis,
      amount: step.amount,
      from: running,
      to: next,
      kind: step.amount < 0 ? "down" : "up",
    });
    running = next;
  });
  bars.push({
    key: "total",
    label: totalLabel,
    amount: running,
    from: 0,
    to: running,
    kind: "total",
  });

  const values = bars.flatMap((b) => [b.from, b.to]);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const pct = (v: number) => ((v - min) / span) * 100;
  const zero = pct(0);
  const negativeTotal = running < 0;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="space-y-5 pt-5">
        <div className="space-y-1">
          {eyebrow && (
            <p className="text-primary text-xs font-semibold tracking-wide uppercase">{eyebrow}</p>
          )}
          <h2 className="text-foreground text-xl leading-snug font-semibold">{title}</h2>
        </div>
        <div
          role="img"
          aria-label={`${title}: ${bars
            .slice(0, visibleBars ?? bars.length)
            .map((b) => `${b.label} ${formatAmount(b.amount)}`)
            .join(", ")}`}
          className="space-y-3"
        >
          {bars.map((bar, index) => {
            const hidden = visibleBars !== undefined && index >= visibleBars;
            const left = Math.min(pct(bar.from), pct(bar.to));
            const width = Math.abs(pct(bar.to) - pct(bar.from));
            const isTotal = bar.kind === "total";
            return (
              <div
                key={bar.key}
                aria-hidden={hidden || undefined}
                className={cn(
                  "grid grid-cols-1 gap-1.5 sm:grid-cols-[13rem_1fr_6.5rem] sm:items-center sm:gap-4",
                  isTotal && "border-border border-t pt-3",
                  hidden && "invisible"
                )}
              >
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-foreground text-sm",
                      isTotal ? "font-semibold" : "font-medium"
                    )}
                  >
                    {bar.label}
                  </p>
                  {bar.basis && (
                    <p className="text-muted-foreground text-xs leading-snug">{bar.basis}</p>
                  )}
                </div>
                <div className="bg-muted/40 relative h-8 rounded-md">
                  <div
                    aria-hidden="true"
                    className="bg-border absolute inset-y-0 w-px"
                    style={{ left: `${zero}%` }}
                  />
                  <div
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-y-1 rounded-sm",
                      bar.kind === "start" && "bg-primary",
                      bar.kind === "down" && "bg-warning",
                      bar.kind === "up" && "bg-success",
                      isTotal && (negativeTotal ? "bg-destructive" : "bg-success")
                    )}
                    style={{ left: `${left}%`, width: `${Math.max(width, 0.6)}%` }}
                  />
                </div>
                <p
                  className={cn(
                    "font-mono text-sm tabular-nums sm:text-right",
                    isTotal ? "text-base font-semibold" : "text-foreground",
                    isTotal && negativeTotal && "text-destructive"
                  )}
                >
                  {formatAmount(bar.amount)}
                </p>
              </div>
            );
          })}
        </div>
        {footnote && <p className="text-muted-foreground text-xs">{footnote}</p>}
      </CardContent>
    </Card>
  );
}
