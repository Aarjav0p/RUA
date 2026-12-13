import { lazy, Suspense, useState } from "react";

import { DashboardView } from "@/components/dashboard/DashboardView";
import { AppShell } from "@/components/layout/AppShell";
import { mockDashboard } from "@/data/mockDashboard";
import type { DashboardDestination } from "@/types/dashboard";

const IntelligenceRail = lazy(() =>
  import("@/components/intelligence").then((module) => ({
    default: module.IntelligenceRail,
  })),
);

export function App() {
  const [destination, setDestination] =
    useState<DashboardDestination>("conversation");

  return (
    <AppShell
      assistantState={mockDashboard.session.assistantState}
      destination={destination}
      onDestinationChange={setDestination}
      conversation={
        <DashboardView snapshot={mockDashboard} destination={destination} />
      }
      intelligence={
        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-soft" />
          }
        >
          <IntelligenceRail snapshot={mockDashboard} />
        </Suspense>
      }
    />
  );
}
