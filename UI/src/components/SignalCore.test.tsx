import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SignalCore } from "./SignalCore";

describe("SignalCore", () => {
  it.each(["idle", "thinking", "replying", "offline"] as const)(
    "exposes the %s state in text",
    (state) => {
      const { container } = render(<SignalCore state={state} />);

      expect(screen.getByText(state)).toBeInTheDocument();
      expect(container.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    },
  );
});
