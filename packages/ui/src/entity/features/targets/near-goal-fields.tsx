import type { ReactNode } from "react";

import { WithFieldError } from "../../../forms/field-errors.js";
import { Input } from "../../../primitives/input.js";
import { Label } from "../../../primitives/label.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../primitives/select.js";
import {
  NEAR_GOAL_TYPE_OPTIONS,
  type NearGoalFieldsProps,
  type NearGoalSetting,
  type NearGoalType,
} from "./types.js";

/** Select can't hold an empty value, so "Don't nudge" travels as this sentinel. */
const NONE = "NONE";

/** The fields a counter target sends for its near-goal setting: both, or none when there is no nudge. */
export function nearGoalPayload(
  setting: NearGoalSetting
): { nearGoalType: NearGoalType; nearGoalValue: number } | Record<string, never> {
  return setting.type && setting.value != null
    ? { nearGoalType: setting.type, nearGoalValue: setting.value }
    : {};
}

/**
 * Whether saving removes a setting the target had. An update leaves an omitted field unchanged, so a removed nudge
 * is cleared separately (DELETE /targets/{id}/near-goal).
 */
export function nearGoalRemoved(
  before: object | undefined,
  after: Record<string, unknown>
): boolean {
  const had = before && "nearGoalType" in before ? before.nearGoalType : undefined;
  return !!had && !after.nearGoalType;
}

/**
 * Whether the target's stored nudge would make this save fail, so it has to be cleared first: the API checks the
 * stored setting against a capping target or a goal lowered to the amount left. Otherwise the save goes first, so a
 * failed save leaves the nudge in place.
 */
export function nearGoalBlocksUpdate(
  before: object | undefined,
  after: Record<string, unknown>
): boolean {
  if (!before || !("nearGoalType" in before) || !before.nearGoalType) return false;
  if (after.cappingTarget === true) return true;
  const amount = "nearGoalValue" in before ? Number(before.nearGoalValue) : NaN;
  const goal = after.targetValue == null ? NaN : Number(after.targetValue);
  return before.nearGoalType === "AMOUNT_REMAINING" && amount >= goal;
}

/** What the setting means for this goal, in the member's terms: "at 320 of 400". */
function nearGoalHint(setting: NearGoalSetting, targetValue?: number): string {
  if (!setting.type || setting.value == null || !targetValue) {
    return "A rule on the target's near-goal event can message the member, once per cycle.";
  }
  const at =
    setting.type === "AMOUNT_REMAINING"
      ? targetValue - setting.value
      : (targetValue * setting.value) / 100;
  return `Members are nudged once per cycle when they reach ${at} of ${targetValue}. A rule on the target's near-goal event sends the message.`;
}

/** The "Nudge when close" setting of a counter target. Empty means no nudge. */
export function NearGoalFields({
  value,
  onChange,
  targetValue,
  disabled,
}: NearGoalFieldsProps): ReactNode {
  const isPercent = value.type === "PERCENT_REACHED";
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="near-goal-type">Nudge when close</Label>
        <WithFieldError field="nearGoalType" value={value.type}>
          {(fe) => (
            <Select
              value={value.type || NONE}
              onValueChange={(next) =>
                onChange({
                  type: next === NONE ? "" : (next as NearGoalType),
                  value: next === NONE ? undefined : value.value,
                })
              }
              disabled={disabled}
            >
              <SelectTrigger {...fe.inputProps} id="near-goal-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NEAR_GOAL_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value || NONE} value={opt.value || NONE}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </WithFieldError>
      </div>
      {value.type && (
        <div className="space-y-2">
          <Label htmlFor="near-goal-value">{isPercent ? "Percent reached" : "Amount left"}</Label>
          <WithFieldError field="nearGoalValue">
            {(fe) => (
              <Input
                {...fe.inputProps}
                id="near-goal-value"
                type="number"
                data-widget="text-input"
                min={0}
                step="any"
                value={value.value ?? ""}
                onChange={(e) =>
                  onChange({
                    type: value.type,
                    value: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder="e.g. 80"
                disabled={disabled}
              />
            )}
          </WithFieldError>
        </div>
      )}
      <p className="text-muted-foreground text-xs">{nearGoalHint(value, targetValue)}</p>
    </div>
  );
}
