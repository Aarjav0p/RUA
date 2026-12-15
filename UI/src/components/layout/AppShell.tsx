import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";

import { AppHeader } from "@/components/layout/AppHeader";
import { WorkspaceDrawer } from "@/components/layout/WorkspaceDrawer";
import type {
  AssistantState,
  DashboardDestination,
} from "@/types/dashboard";

interface AppShellProps {
  assistantState: AssistantState;
  destination: DashboardDestination;
  onDestinationChange: (destination: DashboardDestination) => void;
  conversation: ReactNode;
  intelligence: ReactNode;
  onLogout?: () => void;
}

export function AppShell({
  assistantState,
  destination,
  onDestinationChange,
  conversation,
  intelligence,
  onLogout,
}: AppShellProps) {
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();

  return (
    <div className="h-dvh min-h-0 overflow-hidden bg-background">
      <div
        className="flex h-full min-h-0 w-full"
      >
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-[var(--radius-control)] bg-primary px-3 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to main content
        </a>
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            assistantState={assistantState}
            workspaceOpen={workspaceOpen}
            onOpenWorkspace={() => setWorkspaceOpen(true)}
            workspaceTriggerRef={triggerRef}
            onLogout={onLogout}
          />
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <main
              id="main-content"
              tabIndex={-1}
              className="min-w-0 flex-1 overflow-y-auto focus:outline-none"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={destination}
                  className="min-h-full"
                  initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.2,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {conversation}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>
      </div>
      <WorkspaceDrawer
        open={workspaceOpen}
        onOpenChange={setWorkspaceOpen}
        destination={destination}
        onDestinationChange={onDestinationChange}
        triggerRef={triggerRef}
        intelligence={intelligence}
      />
    </div>
  );
}
