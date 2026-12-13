import { motion, useReducedMotion } from "motion/react";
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
  const hasInlineIntelligence = useMediaQuery("(min-width: 1180px)");
  const reducedMotion = useReducedMotion();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <motion.div
      className="flex h-dvh min-h-0 overflow-hidden bg-background"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.22, ease: "easeOut" }}
    >
      <div
        className="flex h-full min-h-0 w-full"
        inert={drawerOpen ? true : undefined}
      >
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-[var(--radius-control)] bg-primary px-3 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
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
                aria-label="Systems overview"
                className="w-[288px] shrink-0 overflow-y-auto border-l border-border bg-[#15151a] p-3"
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
    </motion.div>
  );
}
