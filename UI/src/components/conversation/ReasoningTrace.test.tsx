import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ReasoningTrace } from "./ReasoningTrace";

describe("ReasoningTrace", () => {
  it("labels the active reasoning channel", () => {
    render(<ReasoningTrace reasoning="Comparing available options." isStreaming />);

    expect(screen.getByText("REASONING TRACE · LIVE")).toBeInTheDocument();
  });

  it("exposes and updates the disclosure state", async () => {
    const user = userEvent.setup();
    render(<ReasoningTrace reasoning="Considering priorities and dependencies." />);
    const button = screen.getByRole("button", { name: "Show reasoning" });

    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    expect(
      screen.getByRole("button", { name: "Hide reasoning" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText("Considering priorities and dependencies."),
    ).toBeInTheDocument();
  });
});
