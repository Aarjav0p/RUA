import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MetricCard } from "./MetricCard";

describe("MetricCard", () => {
  it("renders a direct trend summary for the instrument row", () => {
    render(
      <MetricCard
        metric={{
          id: "messages",
          label: "Messages",
          value: 42,
          delta: 12.5,
          points: [18, 24, 42],
          status: "12 this session",
        }}
      />,
    );

    expect(screen.getByText("Trend 18 → 24 → 42")).toBeInTheDocument();
  });

  it("renders the metric label, value, delta, and status", () => {
    render(
      <MetricCard
        metric={{
          id: "messages",
          label: "Messages",
          value: 42,
          delta: 12.5,
          points: [18, 24, 42],
          status: "12 this session",
        }}
      />,
    );

    expect(screen.getByText("Messages")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("+12.5%")).toBeInTheDocument();
    expect(screen.getByText("12 this session")).toBeInTheDocument();
  });

  it("keeps a negative delta understandable without color", () => {
    render(
      <MetricCard
        metric={{
          id: "latency",
          label: "Latency",
          value: 1.8,
          delta: -8.2,
          points: [2.4, 1.8],
        }}
      />,
    );

    expect(screen.getByText("-8.2%")).toBeInTheDocument();
  });
});
