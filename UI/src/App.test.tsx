import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("App", () => {
  it("renders the complete conversation dashboard", () => {
    render(<App />);

    expect(
      screen.getByRole("region", { name: "Conversation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Review my priorities for this week and tell me what deserves attention first."),
    ).toBeInTheDocument();
  });
});
