import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockDashboard } from "@/data/mockDashboard";

import { IntelligenceRail } from "./IntelligenceRail";

describe("IntelligenceRail", () => {
  it("exposes session, latency, context, memory, and model telemetry", () => {
    const longModelName = "nvidia/nemotron-super-long-production-model-identifier-2048";
    render(
      <IntelligenceRail
        snapshot={{
          ...mockDashboard,
          model: { ...mockDashboard.model, name: longModelName },
        }}
      />,
    );

    expect(screen.getByText("Operational")).toBeInTheDocument();
    expect(screen.getByText("Response latency")).toBeInTheDocument();
    expect(screen.getByText("Context used")).toBeInTheDocument();
    expect(within(screen.getByText("Memory").closest("section")!).getByText("Durable facts")).toBeInTheDocument();
    const model = screen.getByText(longModelName);
    expect(model).toBeInTheDocument();
    expect(model).not.toHaveClass("truncate");
  });
});
