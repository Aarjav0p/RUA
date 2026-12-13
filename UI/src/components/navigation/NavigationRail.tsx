import {
  Brain,
  ChartNoAxesCombined,
  MessageSquare,
  Settings,
} from "lucide-react";

import { cn } from "@/lib/cn";
import type { DashboardDestination } from "@/types/dashboard";

const destinations = [
  { id: "conversation", label: "Conversation", icon: MessageSquare },
  { id: "memory", label: "Memory", icon: Brain },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

interface NavigationRailProps {
  destination: DashboardDestination;
  onDestinationChange: (destination: DashboardDestination) => void;
}

export function NavigationRail({
  destination,
  onDestinationChange,
}: NavigationRailProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="hidden h-dvh w-[72px] shrink-0 flex-col items-center border-r border-border bg-[#111116] px-2 py-3 md:flex"
    >
      <div className="mb-6 grid h-10 w-10 place-items-center rounded-[var(--radius-control)] border border-primary/45 bg-primary/10 font-display text-[10px] font-bold tracking-[0.12em] text-primary-soft">
        FD
      </div>
      <div className="flex flex-1 flex-col items-center gap-2">
        {destinations.map(({ id, label, icon: Icon }) => {
          const active = destination === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-current={active ? "page" : undefined}
              title={label}
              data-tooltip={label}
              onClick={() => onDestinationChange(id)}
              className={cn(
                "group relative grid h-11 w-11 place-items-center rounded-[var(--radius-control)] transition-[background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft active:scale-[0.98]",
                active
                  ? "bg-primary/12 text-primary-soft"
                  : "text-muted-foreground hover:bg-surface-soft hover:text-foreground",
              )}
            >
              {active ? (
                <span className="absolute -left-2 h-6 w-0.5 rounded-full bg-primary" />
              ) : null}
              <Icon className="h-5 w-5" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <div className="font-mono text-[9px] tracking-[0.16em] text-subtle">OPS-01</div>
    </nav>
  );
}
