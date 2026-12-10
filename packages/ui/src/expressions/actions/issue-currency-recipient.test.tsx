// "Give points to" on Issue Program Currency: hidden unless the caller offers group types
// (its flag is on) or the action already pays a group; choosing the group sets type + fallback.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { ExpressionContextProvider } from "../expression-context";

vi.mock("../../forms/program-field/index.js", () => ({ ProgramField: () => null }));
vi.mock("../../forms/program-currency-field/index.js", () => ({
  ProgramCurrencyField: () => null,
}));
vi.mock("../../forms/program-field/use-program-field.js", () => ({
  useProgramField: () => ({ programs: [], findProgram: () => undefined }),
}));

const { IssueCurrencyActionComponent } = await import("./issue-currency-action");

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

const BASE = {
  defaultResult: 100,
  isFixedAmount: true,
  programCode: "P",
  programCurrencyCode: "PTS",
};
const TYPES = [
  { code: "DEALER", name: "Dealer" },
  { code: "REGION", name: "Region" },
];

describe("IssueCurrencyActionComponent — Give points to", () => {
  it("is hidden when the caller offers no group types and the action pays the member", () => {
    render(<IssueCurrencyActionComponent value={BASE as never} onChange={vi.fn()} />);
    expect(screen.queryByRole("group", { name: "Give points to" })).not.toBeInTheDocument();
  });

  it("stays visible for a stored group recipient even with the flag off", () => {
    render(
      <IssueCurrencyActionComponent
        value={
          {
            ...BASE,
            recipient: {
              type: "MEMBER_GROUP",
              customerGroupTypeCode: "DEALER",
              fallback: "MEMBER",
            },
          } as never
        }
        onChange={vi.fn()}
      />
    );
    expect(screen.getByRole("group", { name: "Give points to" })).toBeInTheDocument();
    expect(screen.getByLabelText("Group type")).toHaveTextContent("DEALER");
    expect(screen.getByLabelText("If the member has no group of this type")).toHaveTextContent(
      "Give the points to the member"
    );
  });

  it("choosing the member's group sets the first type and SKIP", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExpressionContextProvider issueRecipientGroupTypes={TYPES}>
        <IssueCurrencyActionComponent value={BASE as never} onChange={onChange} />
      </ExpressionContextProvider>
    );
    await user.click(screen.getByLabelText("Recipient"));
    await user.click(await screen.findByRole("option", { name: "The member's group" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: { type: "MEMBER_GROUP", customerGroupTypeCode: "DEALER", fallback: "SKIP" },
      })
    );
  });

  it("choosing the member again sends an explicit MEMBER recipient", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExpressionContextProvider issueRecipientGroupTypes={TYPES}>
        <IssueCurrencyActionComponent
          value={
            {
              ...BASE,
              recipient: {
                type: "MEMBER_GROUP",
                customerGroupTypeCode: "REGION",
                fallback: "SKIP",
              },
            } as never
          }
          onChange={onChange}
        />
      </ExpressionContextProvider>
    );
    await user.click(screen.getByLabelText("Recipient"));
    await user.click(await screen.findByRole("option", { name: "The member" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: { type: "MEMBER" } })
    );
  });

  it("can't pick the group when the flag is on but no group types exist", () => {
    render(
      <ExpressionContextProvider issueRecipientGroupTypes={[]}>
        <IssueCurrencyActionComponent value={BASE as never} onChange={vi.fn()} />
      </ExpressionContextProvider>
    );
    expect(screen.getByLabelText("Recipient")).toBeDisabled();
  });
});
