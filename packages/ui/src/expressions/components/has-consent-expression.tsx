/**
 * Has Consent Expression Component (event-only, api#1836 slice 3b)
 *
 * True when the member's latest consent record for the channel is an opt-in. Purpose is MARKETING, the only purpose
 * the API knows today, so the editor offers the channel alone and keeps whatever purpose the condition already has.
 */

import { CONSENT_CHANNELS } from "@loom-loyalty/schema/expressions";
import { memo, useId, type ReactNode } from "react";

import { Label } from "../../primitives/label.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../primitives/select.js";
import type { ExpressionComponentProps, HasConsentExpression } from "../types";
import { consentChannelName, consentPurposeName } from "../utils.js";

type HasConsentData = HasConsentExpression["hasConsent"];

export const HasConsentExpressionComponent = memo(function HasConsentExpressionComponent({
  value,
  onChange,
  disabled,
  mode,
  className,
}: ExpressionComponentProps<HasConsentData>): ReactNode {
  const fieldId = useId();
  const hintId = useId();
  const purpose = consentPurposeName(value.purpose);

  if (mode === "display") {
    return (
      <div className={className}>
        <span className="text-muted-foreground text-xs">
          Opted in to {consentChannelName(value.channel)} {purpose}
        </span>
      </div>
    );
  }

  // A channel saved by a newer client stays selectable, so opening the rule never clears it.
  const channels: string[] = [...CONSENT_CHANNELS];
  if (value.channel && !channels.includes(value.channel)) channels.push(value.channel);

  return (
    <div className={className}>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId} className="block text-xs">
          Channel
        </Label>
        <Select
          value={value.channel || undefined}
          // The API derives the path from channel and purpose, so a path echoed from the old channel is dropped.
          onValueChange={(channel) => {
            const { path: _path, ...rest } = value;
            onChange({ ...rest, channel });
          }}
          disabled={disabled}
        >
          <SelectTrigger
            id={fieldId}
            aria-describedby={hintId}
            className="min-h-11 text-xs sm:min-h-8"
          >
            <SelectValue placeholder="Select channel..." />
          </SelectTrigger>
          <SelectContent>
            {channels.map((channel) => (
              <SelectItem key={channel} value={channel}>
                {consentChannelName(channel, true)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p id={hintId} className="text-muted-foreground text-xs">
          True when the member&apos;s latest {purpose} choice for this channel is an opt-in. No
          consent record counts as not opted in.
        </p>
      </div>
    </div>
  );
});
