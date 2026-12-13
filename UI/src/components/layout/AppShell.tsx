import { useRef, useState, type ReactNode } from "react";

import { AppHeader } from "@/components/layout/AppHeader";
import { IntelligenceDrawer } from "@/components/layout/IntelligenceDrawer";
import { MobileNavigation } from "@/components/navigation/MobileNavigation";
import { NavigationRail } from "@/components/navigation/NavigationRail";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type {
  AssistantState,
  DashboardDestination,
} from "@/types/dashboard";

interface AppShellProps {
  assistantState: AssistantState;
  uptimeHours?: number;
  uptimeSeconds?: number;
  destination: DashboardDestination;
  onDestinationChange: (destination: DashboardDestination) => void;
  conversation: ReactNode;
  intelligence: ReactNode;
}

export function AppShell({
  assistantState,
  uptimeHours,
  uptimeSeconds,
  destination,
  onDestinationChange,
  conversation,
  intelligence,
}: AppShellProps) {
  const hasInlineIntelligence = useMediaQuery("(min-width: 1181px)");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden">
      <div
        className="flex h-full min-h-0 w-full"
        inert={drawerOpen ? true : undefined}
      >
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to main content
        </a>
        <NavigationRail
          destination={destination}
          onDestinationChange={onDestinationChange}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            assistantState={assistantState}
            uptimeHours={uptimeHours}
            uptimeSeconds={uptimeSeconds}
            showIntelligenceTrigger={!hasInlineIntelligence}
            onOpenIntelligence={() => setDrawerOpen(true)}
            intelligenceTriggerRef={triggerRef}
          />
          <div className="flex min-h-0 flex-1 overflow-hidden pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
            <main
              id="main-content"
              tabIndex={-1}
              className="min-w-0 flex-1 overflow-y-auto focus:outline-none"
            >
              {conversation}
            </main>
            {hasInlineIntelligence ? (
              <aside
                aria-label="Intelligence overview"
                className="w-[340px] shrink-0 overflow-y-auto border-l border-border bg-[rgba(7,10,18,0.38)] p-4"
              >
                {intelligence}
              </aside>
            ) : null}
          </div>
        </div>
        <MobileNavigation
          destination={destination}
          onDestinationChange={onDestinationChange}
        />
      </div>
      {!hasInlineIntelligence ? (
        <IntelligenceDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          triggerRef={triggerRef}
        >
          {intelligence}
        </IntelligenceDrawer>
      ) : null}
    </div>
  );
}
