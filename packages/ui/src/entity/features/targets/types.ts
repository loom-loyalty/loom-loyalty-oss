/**
 * Target Feature Types
 *
 * Centralized type definitions for the targets feature.
 * Keeps types in a dedicated file per CLAUDE.md guidelines.
 */

import type { UIEntitySchema } from "@loom-loyalty/schema";
import type { CreateTarget, ResponseTargetData } from "@loom-loyalty/sdk";

import type { FormFieldError } from "../../../forms/field-errors.js";
import type { FormSheetError } from "../../../forms/form-sheet.js";
import type { DurationPeriodValue } from "../../format-duration-period.js";

/**
 * Localized string type - a map of language codes to string values.
 */
export type LocalizedString = Record<string, string>;

/**
 * Form data for target creation/editing.
 * Uses a flat structure with conditional fields based on target type.
 */
export interface TargetFormData {
  name: string;
  code: string;
  description: LocalizedString;
  programIds: string[];
  type: string;
  scope: string;

  // Completion-specific
  completionTargetTypeCode: string;

  // Counter-specific
  counterTargetTypeCode: string;
  targetValue?: number;
  cappingTarget: boolean;
  numberOfCycles?: number;
  numberOfCyclesToAchieve?: number;
  cyclesMustBeConsecutive: boolean;
  carryOverToNextCycle: boolean;
  growthTargetOperator: string;
  growthTargetOperand?: number;
  growthTargetAlgorithm: string;

  // Milestone-specific
  milestoneTargetTypeCode: string;
  milestoneItems: Array<{ targetId: string; order: number }>;

  // X of Y-specific
  xofYTargetTypeCode: string;
  xofYTargetValue?: number;
  xofYItemTargetIds: string[];

  // Extended
  extendedFields?: Record<string, unknown>;
}

/**
 * Props for the TargetFormSheet component.
 */
export interface TargetFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initialData?: ResponseTargetData;
  onSubmit: (data: CreateTarget) => Promise<void>;
  isSubmitting?: boolean;
  /** Error to display; a `describeError` result also shows its support reference */
  error?: FormSheetError | null;
  /** Server field errors; each shows under its field, the rest with `error` */
  fieldErrors?: readonly FormFieldError[];
  schema?: UIEntitySchema;
  extendedFields?: string[];
  /** All targets for sub-target resolution in milestone/xofy pickers */
  allTargets?: ResponseTargetData[];
  /** Whether all targets are still loading for milestone/xofy pickers */
  allTargetsLoading?: boolean;
  /** Whether loading all targets failed before milestone/xofy pickers received every target */
  allTargetsError?: boolean;
  /**
   * Keep the code from `initialData` in create mode, for a target something
   * else already refers to by code (a drafted rule's addCounterData).
   */
  lockCode?: boolean;
  /**
   * "compact" asks for a name and a number only, for creating a target from
   * inside another sheet; "More options" expands the full form in place.
   * Create mode only. Defaults to "full".
   */
  variant?: "full" | "compact";
  /** What a compact create starts from. Defaults to "counter". */
  preset?: TargetCreatePreset;
  /** Programs a compact create belongs to (the rule's programs). */
  defaultProgramIds?: string[];
  /** IANA zone a limit preset's day or week resets in (the organization's zone). */
  defaultTimeZone?: string;
}

/**
 * Starting points for a compact target create: a counter to reach, a capping
 * counter that stops a rule for the member until the day or week resets, or a
 * completion target.
 */
export type TargetCreatePreset = "counter" | "daily-limit" | "weekly-limit" | "completion";

/**
 * Standard target fields - these have rich UI components
 */
export const TARGET_STANDARD_FIELDS = [
  "name",
  "code",
  "type",
  "description",
  "targetId",
  "programIds",
  "scope",
  "durationPeriod",
  "completionTargetType",
  "completionTargetTypeCode",
  "counterTargetType",
  "counterTargetTypeCode",
  "targetValue",
  "cappingTarget",
  "numberOfCycles",
  "numberOfCyclesToAchieve",
  "cyclesMustBeConsecutive",
  "cycleDurationPeriod",
  "carryOverToNextCycle",
  "growthTargetOperator",
  "growthTargetOperand",
  "growthTargetAlgorithm",
  "milestoneTargetType",
  "milestoneTargetTypeCode",
  "items",
  "xofYTargetType",
  "xofYTargetTypeCode",
  "itemTargetIds",
  "enabledInEnvironments",
  "requiresRegistration",
  "retroAfterRegistration",
  "createdDateTime",
  "modifiedDateTime",
] as const;

/**
 * Filter state for the targets list.
 */
export interface TargetListFilters {
  search: string;
  typeFilter: string | null;
  scopeFilter: string | null;
}

/**
 * Target type options for select dropdowns and filters.
 */
export const TARGET_TYPE_OPTIONS = [
  { value: "COMPLETION", label: "Completion" },
  { value: "COUNTER", label: "Counter" },
  { value: "MILESTONE", label: "Milestone" },
  { value: "X_OF_Y", label: "X of Y" },
] as const;

/**
 * Human-readable labels for target types.
 */
export const TARGET_TYPE_LABELS: Record<string, string> = {
  COMPLETION: "Completion",
  COUNTER: "Counter",
  MILESTONE: "Milestone",
  X_OF_Y: "X of Y",
};

/**
 * Target scope options for select dropdowns and filters.
 */
export const TARGET_SCOPE_OPTIONS = [
  { value: "GLOBAL", label: "Global" },
  { value: "PROGRAM", label: "Program" },
  { value: "RULE", label: "Rule" },
  { value: "EVENT", label: "Event" },
] as const;

/**
 * Human-readable labels for target scopes.
 */
export const TARGET_SCOPE_LABELS: Record<string, string> = {
  GLOBAL: "Global",
  PROGRAM: "Program",
  RULE: "Rule",
  EVENT: "Event",
};

/**
 * Growth target operator options.
 */
export const GROWTH_OPERATOR_OPTIONS = [
  { value: "ADD", label: "Add" },
  { value: "SUBTRACT", label: "Subtract" },
  { value: "MULTIPLY", label: "Multiply" },
  { value: "DIVIDE", label: "Divide" },
] as const;

/**
 * Growth target algorithm options.
 */
export const GROWTH_ALGORITHM_OPTIONS = [
  { value: "MIN_LAST_CYCLE", label: "Minimum of Last Cycle" },
] as const;

/** How a counter target decides a member is close to its goal (`nearGoalType`). */
export type NearGoalType = "AMOUNT_REMAINING" | "PERCENT_REACHED";

/** Near-goal options; the empty value means no nudge. */
export const NEAR_GOAL_TYPE_OPTIONS = [
  { value: "", label: "Don't nudge" },
  { value: "AMOUNT_REMAINING", label: "Amount left to reach the goal" },
  { value: "PERCENT_REACHED", label: "Percent of the goal reached" },
] as const;

/** A counter target's near-goal setting as the form holds it: no type means no nudge. */
export interface NearGoalSetting {
  type: NearGoalType | "";
  value?: number;
}

export interface NearGoalFieldsProps {
  value: NearGoalSetting;
  onChange: (value: NearGoalSetting) => void;
  /** The cycle goal, so the hint can show what the setting means. */
  targetValue?: number;
  disabled?: boolean;
}

/**
 * A counter target's cycle window (`cycleDurationPeriod`). Same runtime shape as
 * the shared DurationPeriodValue, where `durationPeriodType` may be missing on old records.
 */
export type CycleWindow = DurationPeriodValue;

export interface CycleWindowFieldsProps {
  /** The cycle window being sent, or undefined when the target has none. */
  value?: CycleWindow;
  onChange: (value: CycleWindow | undefined) => void;
  /** Whether the target has an active window. Without one the engine runs a single, endless cycle. */
  hasActiveWindow?: boolean;
  disabled?: boolean;
}
