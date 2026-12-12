import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ActionTypePicker } from "./action-type-picker";

describe("ActionTypePicker", () => {
  it("finds Send Notification when searching notif", async () => {
    const user = userEvent.setup();
    render(<ActionTypePicker onSelect={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Add action" }));
    await user.type(screen.getByPlaceholderText("Search actions..."), "notif");

    expect(screen.getByText("Send Notification")).toBeInTheDocument();
  });
});

describe("ActionTypePicker hidden action types", () => {
  async function openPicker(hidden?: readonly string[]) {
    const { ExpressionContextProvider } = await import("./expression-context");
    const user = userEvent.setup();
    render(
      <ExpressionContextProvider hiddenActionTypes={hidden}>
        <ActionTypePicker onSelect={vi.fn()} />
      </ExpressionContextProvider>
    );
    await user.click(screen.getByRole("button", { name: "Add action" }));
  }

  it("offers Issue Next Best Offer when nothing is hidden", async () => {
    await openPicker();
    expect(screen.getByText("Issue Next Best Offer")).toBeInTheDocument();
  });

  it("leaves out a hidden action, and the category it empties", async () => {
    await openPicker(["issueNextBestOffer"]);
    expect(screen.queryByText("Issue Next Best Offer")).not.toBeInTheDocument();
    expect(screen.queryByText("Personalization")).not.toBeInTheDocument();
    expect(screen.getByText("Send Notification")).toBeInTheDocument();
  });
});
