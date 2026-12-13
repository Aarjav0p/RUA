import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AppShell } from "./AppShell";

describe("AppShell", () => {
  it("renders the Flight Director command strip and icon-only rail", () => {
    render(
      <AppShell
        assistantState="idle"
        uptimeHours={2}
        uptimeSeconds={7200}
        destination="conversation"
        onDestinationChange={vi.fn()}
        conversation={<div>Conversation content</div>}
        intelligence={<div>Intelligence content</div>}
      />,
    );

    expect(
      screen.getByRole("banner", { name: "Flight Director command strip" }),
    ).toBeInTheDocument();
    expect(screen.getByText("RUA")).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Session uptime" })).toHaveTextContent(
      "2h",
    );

    const navigation = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(within(navigation).queryByText("Conversation")).not.toBeInTheDocument();
    expect(
      within(navigation).getByRole("button", { name: "Conversation" }),
    ).toHaveAttribute("title", "Conversation");
  });

  it("exposes navigation semantics and changes destination", async () => {
    const user = userEvent.setup();
    const onDestinationChange = vi.fn();
    render(
      <AppShell
        assistantState="idle"
        destination="conversation"
        onDestinationChange={onDestinationChange}
        conversation={<div>Conversation content</div>}
        intelligence={<div>Intelligence content</div>}
      />,
    );

    const navigation = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(navigation).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "Conversation" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await user.click(within(navigation).getByRole("button", { name: "Analytics" }));
    expect(onDestinationChange).toHaveBeenCalledWith("analytics");
  });

  it("contains drawer focus, closes on Escape, and restores the trigger", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        assistantState="idle"
        destination="conversation"
        onDestinationChange={vi.fn()}
        conversation={<div>Conversation content</div>}
        intelligence={<div>Intelligence content</div>}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Open intelligence" });
    await user.click(trigger);

    const drawer = screen.getByRole("dialog", { name: "Intelligence" });
    expect(within(drawer).getByRole("button", { name: "Close intelligence" })).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Intelligence" }),
      ).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});
