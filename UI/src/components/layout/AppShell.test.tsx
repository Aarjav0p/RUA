import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AppShell } from "./AppShell";

describe("AppShell", () => {
  it("renders a minimal chat header without persistent navigation", () => {
    render(
      <AppShell
        assistantState="idle"
        destination="conversation"
        onDestinationChange={vi.fn()}
        conversation={<div>Conversation content</div>}
        intelligence={<div>Intelligence content</div>}
      />,
    );

    expect(screen.getByRole("banner", { name: "RUA" })).toBeInTheDocument();
    expect(screen.getByText("RUA")).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Open workspace" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", "workspace-drawer");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("opens the workspace menu and changes destination", async () => {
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

    await user.click(screen.getByRole("button", { name: "Open workspace" }));

    const workspace = screen.getByRole("dialog", { name: "Workspace" });
    expect(workspace.tagName).toBe("DIALOG");
    expect(workspace).toHaveAttribute("data-side", "left");
    expect(
      screen.getByRole("button", { name: "Open workspace" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(within(workspace).getByRole("button", { name: "Chat" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(workspace).getByRole("button", { name: "Memory" })).toBeInTheDocument();
    expect(within(workspace).getByRole("button", { name: "Analytics" })).toBeInTheDocument();
    expect(within(workspace).getByRole("button", { name: "Settings" })).toBeInTheDocument();
    expect(within(workspace).getByText("System Overview")).toBeInTheDocument();

    await user.click(within(workspace).getByRole("button", { name: "Analytics" }));
    expect(onDestinationChange).toHaveBeenCalledWith("analytics");
  });

  it("contains workspace focus, closes on Escape, and restores the trigger", async () => {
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

    const trigger = screen.getByRole("button", { name: "Open workspace" });
    await user.click(trigger);

    const drawer = screen.getByRole("dialog", { name: "Workspace" });
    expect(within(drawer).getByRole("button", { name: "Close workspace" })).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Workspace" }),
      ).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
