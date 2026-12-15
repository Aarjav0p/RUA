import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { mockDashboard } from "@/data/mockDashboard";

import { DashboardView } from "./DashboardView";

describe("DashboardView", () => {
  it("keeps conversation as the primary destination", () => {
    render(
      <DashboardView
        snapshot={mockDashboard}
        destination="conversation"
      />,
    );

    expect(
      screen.getByRole("region", { name: "Conversation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Review my priorities for this week and tell me what deserves attention first."),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message RUA" })).toBeInTheDocument();
    expect(
      screen.getByRole("feed", { name: "Conversation" }),
    ).toBeInTheDocument();
  });

  it("shows a populated memory overview", () => {
    render(
      <DashboardView snapshot={mockDashboard} destination="memory" />,
    );

    const overview = screen.getByRole("region", { name: "Memory overview" });
    expect(within(overview).getAllByText("128").length).toBeGreaterThan(0);
    expect(within(overview).getByText("94%")).toBeInTheDocument();
    expect(within(overview).getAllByText("Durable facts").length).toBeGreaterThan(0);
  });

  it("focuses the intelligence module for analytics", () => {
    render(
      <DashboardView snapshot={mockDashboard} destination="analytics" />,
    );

    const analytics = screen.getByRole("region", { name: "Analytics overview" });
    expect(within(analytics).getByText("Messages")).toBeInTheDocument();
    expect(within(analytics).getByText("Response latency")).toBeInTheDocument();
  });

  it("shows the Focused Chat theme and motion preferences", () => {
    render(
      <DashboardView snapshot={mockDashboard} destination="settings" />,
    );

    const settings = screen.getByRole("region", { name: "Settings" });
    expect(within(settings).getByText("Theme")).toBeInTheDocument();
    expect(within(settings).getByText("Focused Chat")).toBeInTheDocument();
    expect(within(settings).getByText("Reduced motion")).toBeInTheDocument();
    expect(within(settings).getByText("System preference")).toBeInTheDocument();
  });

  it("shows location sharing status and controls in settings", async () => {
    const user = userEvent.setup();
    const onRefreshLocation = vi.fn();
    const onDisableLocation = vi.fn();

    render(
      <DashboardView
        snapshot={mockDashboard}
        destination="settings"
        locationState={{
          status: "granted",
          latitude: 26.9124,
          longitude: 75.7873,
        }}
        onRefreshLocation={onRefreshLocation}
        onDisableLocation={onDisableLocation}
      />,
    );

    const settings = screen.getByRole("region", { name: "Settings" });
    expect(within(settings).getByText("Location & Timezone")).toBeInTheDocument();
    expect(within(settings).getByText("Shared (26.91, 75.79)")).toBeInTheDocument();

    await user.click(within(settings).getByRole("button", { name: "Refresh location" }));
    expect(onRefreshLocation).toHaveBeenCalledTimes(1);

    await user.click(within(settings).getByRole("button", { name: "Disable sharing" }));
    expect(onDisableLocation).toHaveBeenCalledTimes(1);
  });
});
