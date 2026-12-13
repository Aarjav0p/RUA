import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ActivityChart } from "./ActivityChart";

describe("ActivityChart", () => {
  it("provides a textual summary of chart values", () => {
    render(
      <ActivityChart
        label="Messages"
        points={[18, 24, 42]}
        color="var(--primary)"
      />,
    );

    expect(
      screen.getByRole("img", {
        name: "Messages: 18, 24, and 42. Latest value 42.",
      }),
    ).toBeInTheDocument();
  });
});
