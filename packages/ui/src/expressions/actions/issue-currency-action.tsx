/**
 * Issue Program Currency Action Component
 *
 * Most complex action: amount config, program & currency, target integration,
 * scheduling, and synchronous execution toggle.
 */

import { memo, useCallback, useId, useMemo, type ReactNode } from "react";

import { DatePicker } from "../../forms/date-picker.js";
import { ProgramCurrencyField } from "../../forms/program-currency-field/index.js";
import { ProgramField } from "../../forms/program-field/index.js";
import { useProgramField } from "../../forms/program-field/use-program-field.js";
import { Input } from "../../primitives/input.js";
import { Label } from "../../primitives/label.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../primitives/select.js";
import { Switch } from "../../primitives/switch.js";
import { FieldsetLegend } from "../components/fieldset-legend.js";
import { useExpressionContext, type IssueRecipientGroupType } from "../expression-context.js";
import { JsonPathInput } from "../inputs/json-path-input";
import { PreOperationSelector } from "../inputs/pre-operation-selector";
import type { ActionComponentProps, IssueProgramCurrencyAction, PreOperation } from "../types";
import { RoundingFields } from "./rounding-fields.js";

type IssueCurrencyData = IssueProgramCurrencyAction["issueProgramCurrency"];
type IssueRecipientData = NonNullable<IssueCurrencyData["recipient"]>;

const MEMBER = "MEMBER";
const MEMBER_GROUP = "MEMBER_GROUP";

/**
 * "Give points to": the member, or the member's group of one type, with what happens when the
 * member has no such group. Shown while the caller offers group types (its flag is on), or when
 * the action already pays a group, so a stored choice is never hidden.
 */
function RecipientFields({
  recipient,
  groupTypes,
  onChange,
  disabled,
}: {
  recipient: IssueRecipientData | undefined;
  groupTypes: readonly IssueRecipientGroupType[] | undefined;
  onChange: (recipient: IssueRecipientData | undefined) => void;
  disabled?: boolean;
}): ReactNode {
  const payeeId = useId();
  const typeId = useId();
  const fallbackId = useId();
  const paysGroup = recipient?.type === MEMBER_GROUP;
  const types = groupTypes ?? [];
  // A stored type the list doesn't hold (or no list at all) still shows as itself.
  const typeOptions =
    recipient?.customerGroupTypeCode &&
    !types.some((t) => t.code === recipient.customerGroupTypeCode)
      ? [...types, { code: recipient.customerGroupTypeCode, name: recipient.customerGroupTypeCode }]
      : types;

  return (
    <fieldset className="border-border bg-card space-y-3 rounded-lg border p-3">
      <FieldsetLegend>Give points to</FieldsetLegend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={payeeId} className="mb-1.5 block text-xs">
            Recipient
          </Label>
          <Select
            value={paysGroup ? MEMBER_GROUP : MEMBER}
            onValueChange={(value) =>
              onChange(
                value === MEMBER_GROUP
                  ? {
                      type: MEMBER_GROUP,
                      customerGroupTypeCode: types[0]?.code,
                      fallback: "SKIP",
                    }
                  : // Leaving a group payout says MEMBER outright: the API keeps a stored group recipient
                    // that an update omits, or refuses the change, so an omitted one can't switch it back.
                    paysGroup
                    ? { type: MEMBER }
                    : recipient
              )
            }
            disabled={disabled || (!paysGroup && types.length === 0)}
          >
            <SelectTrigger id={payeeId} className="text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MEMBER}>The member</SelectItem>
              <SelectItem value={MEMBER_GROUP}>The member&apos;s group</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {paysGroup && (
          <div>
            <Label htmlFor={typeId} className="mb-1.5 block text-xs">
              Group type
            </Label>
            <Select
              value={recipient?.customerGroupTypeCode ?? ""}
              onValueChange={(customerGroupTypeCode) =>
                onChange({ ...recipient, customerGroupTypeCode })
              }
              disabled={disabled}
            >
              <SelectTrigger id={typeId} className="text-xs">
                <SelectValue placeholder="Select group type..." />
              </SelectTrigger>
              <SelectContent>
                {typeOptions.map((type) => (
                  <SelectItem key={type.code} value={type.code}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {paysGroup && (
        <div>
          <Label htmlFor={fallbackId} className="mb-1.5 block text-xs">
            If the member has no group of this type
          </Label>
          <Select
            value={recipient?.fallback ?? "SKIP"}
            onValueChange={(fallback) => onChange({ ...recipient, fallback })}
            disabled={disabled}
          >
            <SelectTrigger id={fallbackId} className="text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SKIP">Give nothing</SelectItem>
              <SelectItem value="MEMBER">Give the points to the member</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        {paysGroup
          ? "The points go to the group's shared wallet and show who earned them. To split points, add a second action for the member."
          : "The member the event is for gets the points."}
      </p>
    </fieldset>
  );
}

export const IssueCurrencyActionComponent = memo(function IssueCurrencyActionComponent({
  value,
  onChange,
  disabled,
  className,
  presentation = "card",
}: ActionComponentProps<IssueCurrencyData>): ReactNode {
  const { findProgram, programs } = useProgramField();
  const { issueRecipientGroupTypes } = useExpressionContext();
  const showRecipient =
    issueRecipientGroupTypes !== undefined || value.recipient?.type === MEMBER_GROUP;
  const amountId = useId();
  const capId = useId();
  const programId = useId();
  const currencyCodeId = useId();
  const pendingDateId = useId();
  const expiryDateId = useId();

  const update = useCallback(
    (partial: Partial<IssueCurrencyData>) => onChange({ ...value, ...partial }),
    [value, onChange]
  );

  const handleProgramChange = useCallback(
    (programId: string) => {
      const program = findProgram(programId);
      // The currency picker is scoped to the selected program (ProgramCurrencyField's
      // `programId` prop) — a currency chosen under a different program is not
      // guaranteed valid here, so clear it and require a fresh selection rather
      // than silently keeping a stale/mismatched code (adversarial review finding).
      update({
        programId: program?.programId ?? program?.code,
        programCode: program?.code ?? undefined,
        programCurrencyCode: undefined,
      });
    },
    [update, findProgram]
  );

  // Resolve current programCode to a programId for the select
  const selectedProgramId = useMemo(() => {
    if (!value.programCode) return "";
    const program = programs.find((p) => p.code === value.programCode);
    return program ? (program.programId ?? program.code) : "";
  }, [value.programCode, programs]);

  return (
    <div className={className}>
      <div className="space-y-3">
        {/* Amount Configuration */}
        <fieldset className="border-border bg-card space-y-3 rounded-lg border p-3">
          <FieldsetLegend
            trailing={
              <label className="flex items-center gap-2">
                <Label className="text-xs">Fixed amount</Label>
                <Switch
                  checked={value.isFixedAmount}
                  onCheckedChange={(v) => update({ isFixedAmount: v })}
                  disabled={disabled}
                />
              </label>
            }
          >
            Amount Configuration
          </FieldsetLegend>
          {value.isFixedAmount ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor={amountId} className="mb-1.5 block text-xs">
                  Amount
                </Label>
                <Input
                  id={amountId}
                  type="number"
                  value={value.defaultResult}
                  onChange={(e) => update({ defaultResult: Number(e.target.value) })}
                  disabled={disabled}
                  className="text-xs"
                />
              </div>
              <div>
                <Label htmlFor={capId} className="mb-1.5 block text-xs">
                  Cap (optional)
                </Label>
                <Input
                  id={capId}
                  type="number"
                  value={value.cappedResult ?? ""}
                  onChange={(e) =>
                    update({
                      cappedResult: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  placeholder="Maximum amount"
                  disabled={disabled}
                  className="text-xs"
                />
              </div>
            </div>
          ) : (
            <>
              <JsonPathInput
                value={value.path ?? ""}
                onChange={(path) => update({ path })}
                label="Amount Path"
                disabled={disabled}
                presentation={presentation}
              />
              <PreOperationSelector
                value={value.preOperation}
                onChange={(preOperation: PreOperation | undefined) => update({ preOperation })}
                disabled={disabled}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={amountId} className="mb-1.5 block text-xs">
                    Default Amount
                  </Label>
                  <Input
                    id={amountId}
                    type="number"
                    value={value.defaultResult}
                    onChange={(e) => update({ defaultResult: Number(e.target.value) })}
                    disabled={disabled}
                    className="text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor={capId} className="mb-1.5 block text-xs">
                    Cap (optional)
                  </Label>
                  <Input
                    id={capId}
                    type="number"
                    value={value.cappedResult ?? ""}
                    onChange={(e) =>
                      update({
                        cappedResult: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    placeholder="Maximum amount"
                    disabled={disabled}
                    className="text-xs"
                  />
                </div>
              </div>
            </>
          )}
          <RoundingFields value={value} onChange={update} disabled={disabled} />
        </fieldset>

        {/* Program & Currency */}
        <fieldset className="border-border bg-card space-y-3 rounded-lg border p-3">
          <FieldsetLegend>Program & Currency</FieldsetLegend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={programId} className="mb-1.5 block text-xs">
                Program
              </Label>
              <ProgramField
                id={programId}
                value={selectedProgramId}
                onValueChange={handleProgramChange}
                placeholder="Select program..."
                disabled={disabled}
                className="text-xs"
              />
            </div>
            <div>
              <Label htmlFor={currencyCodeId} className="mb-1.5 block text-xs">
                Currency Code
              </Label>
              <ProgramCurrencyField
                id={currencyCodeId}
                value={value.programCurrencyCode}
                onValueChange={(programCurrencyCode) => update({ programCurrencyCode })}
                programId={selectedProgramId || undefined}
                placeholder={selectedProgramId ? "Select currency..." : "Select a program first"}
                disabled={disabled || !selectedProgramId}
                className="text-xs"
              />
            </div>
          </div>
        </fieldset>

        {showRecipient && (
          <RecipientFields
            recipient={value.recipient}
            groupTypes={issueRecipientGroupTypes}
            onChange={(recipient) => update({ recipient })}
            disabled={disabled}
          />
        )}

        {/* Scheduling */}
        <fieldset className="border-border bg-card space-y-3 rounded-lg border p-3">
          <FieldsetLegend>Scheduling</FieldsetLegend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={pendingDateId} className="mb-1.5 block text-xs">
                Pending Date (optional)
              </Label>
              <DatePicker
                id={pendingDateId}
                value={value.pendingDate ?? ""}
                onChange={(pendingDate) => update({ pendingDate })}
                placeholder="Select pending date"
                disabled={disabled}
                className="text-xs"
              />
            </div>
            <div>
              <Label htmlFor={expiryDateId} className="mb-1.5 block text-xs">
                Expiry Date (optional)
              </Label>
              <DatePicker
                id={expiryDateId}
                value={value.expiryDate ?? ""}
                onChange={(expiryDate) => update({ expiryDate })}
                placeholder="Select expiry date"
                disabled={disabled}
                className="text-xs"
              />
            </div>
          </div>
        </fieldset>

        {/* Execution */}
        <div className="bg-card rounded-md p-2">
          <label className="flex items-center gap-2">
            <Switch
              checked={value.synchronous ?? false}
              onCheckedChange={(v) => update({ synchronous: v })}
              disabled={disabled}
            />
            <Label className="text-xs">Synchronous execution</Label>
          </label>
        </div>
      </div>
    </div>
  );
});
