import { Check, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Badge } from "../primitives/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "../primitives/card";

export interface MeasureBinding {
  /** The field name as it arrives in the customer's data, e.g. "sub" */
  source: string;
  /** What Weave AI thinks it means, e.g. "Sales before discount" */
  meaning: string;
  /** How sure Weave AI is, e.g. "96% sure" */
  confidence?: string;
  /** A plain note, e.g. "Missing on 38% of sales" */
  note?: string;
  /** Marks a value Weave AI fills in rather than reads */
  estimated?: boolean;
}

export interface MeasureBindingCheck {
  /** e.g. "Adds up to the order total on 9,812 of 9,830 sales" */
  label: string;
  passed: boolean;
}

export interface MeasureBindingProposalProps {
  title: string;
  /** One line under the title, e.g. "New data source: POS export" */
  description?: string;
  bindings: MeasureBinding[];
  /** A reconciliation that shows the mapping adds up */
  check?: MeasureBindingCheck;
  /** Buttons, e.g. Edit and Confirm */
  actions?: ReactNode;
  className?: string;
}

/**
 * Weave AI's proposal for what each money field in a data source means, shown
 * with its confidence, what it will estimate, and a check that the numbers
 * add up. Nothing applies until the person confirms. Presentational only.
 */
export function MeasureBindingProposal({
  title,
  description,
  bindings,
  check,
  actions,
  className,
}: MeasureBindingProposalProps): ReactNode {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader variant="brand">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pt-4">
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
        <ul className="divide-border border-border divide-y rounded-md border">
          {bindings.map((binding) => (
            <li key={binding.source} className="space-y-1 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-foreground text-sm">
                  <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                    {binding.source}
                  </code>
                  <span aria-hidden="true" className="text-muted-foreground px-2">
                    →
                  </span>
                  <span className="sr-only"> means </span>
                  <span className="font-semibold">{binding.meaning}</span>
                </p>
                {binding.estimated ? (
                  <Badge variant="warning">Estimated</Badge>
                ) : binding.confidence ? (
                  <Badge variant="secondary">{binding.confidence}</Badge>
                ) : null}
              </div>
              {binding.note && <p className="text-muted-foreground text-xs">{binding.note}</p>}
            </li>
          ))}
        </ul>
        {check && (
          <p
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm",
              check.passed
                ? "bg-status-active-bg text-status-active-fg"
                : "bg-status-pending-bg text-status-pending-fg"
            )}
          >
            {check.passed ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {check.label}
          </p>
        )}
      </CardContent>
      {actions && <CardFooter className="justify-end gap-2">{actions}</CardFooter>}
    </Card>
  );
}
