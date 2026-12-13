import {
  Brain,
  ChartNoAxesCombined,
  MessageSquare,
  Settings,
} from "lucide-react";

import { cn } from "@/lib/cn";
import type { DashboardDestination } from "@/types/dashboard";

const destinations = [
  { id: "conversation", label: "Chat", icon: MessageSquare },
  { id: "memory", label: "Memory", icon: Brain },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

interface MobileNavigationProps {
  destination: DashboardDestination;
  onDestinationChange: (destination: DashboardDestination) => void;
}

export function MobileNavigation({
  destination,
  onDestinationChange,
}: MobileNavigationProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(64px+env(safe-area-inset-bottom))] grid-cols-4 border-t border-border bg-[#111116] px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {destinations.map(({ id, label, icon: Icon }) => {
        const active = destination === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-current={active ? "page" : undefined}
            onClick={() => onDestinationChange(id)}
            className={cn(
              "relative flex min-h-11 flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft",
              active ? "text-primary-soft" : "text-muted-foreground",
            )}
          >
            {active ? (
              <span className="absolute top-0 h-0.5 w-7 rounded-full bg-primary" aria-hidden="true" />
            ) : null}
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
