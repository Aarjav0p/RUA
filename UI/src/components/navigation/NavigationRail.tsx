import {
  Brain,
  ChartNoAxesCombined,
  MessageSquare,
  Settings,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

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
  const reducedMotion = useReducedMotion();

  return (
    <motion.nav
      layout
      aria-label="Primary navigation"
      className="hidden h-dvh w-[76px] shrink-0 flex-col items-center border-r border-border bg-[rgba(7,10,18,0.72)] px-3 py-4 backdrop-blur-xl md:flex min-[1440px]:w-56"
      transition={{
        layout: { duration: reducedMotion ? 0 : 0.2, ease: "easeOut" },
      }}
    >
      <div className="mb-8 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[rgba(124,108,255,0.35)] bg-primary/15 text-sm font-bold tracking-[0.14em] text-primary-soft shadow-[0_0_34px_rgba(124,108,255,0.18)]">
        RUA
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
              onClick={() => onDestinationChange(id)}
              className={cn(
                "group relative grid h-11 w-11 min-[1440px]:w-full min-[1440px]:grid-cols-[44px_1fr] min-[1440px]:place-items-center min-[1440px]:justify-start min-[1440px]:px-2 min-[1440px]:text-left rounded-2xl transition-[background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft active:scale-[0.98]",
                active
                  ? "bg-primary/18 text-primary-soft"
                  : "text-muted-foreground hover:bg-surface-soft hover:text-foreground",
              )}
            >
              {active ? (
                <span className="absolute -left-3 h-6 w-0.5 rounded-full bg-primary-soft shadow-[0_0_14px_var(--primary)]" />
              ) : null}
              <Icon className="h-5 w-5 min-[1440px]:col-start-1 min-[1440px]:row-start-1" aria-hidden="true" />
              <span className="pointer-events-none absolute left-[52px] z-50 hidden rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-xs text-foreground shadow-panel group-hover:block group-focus-visible:block min-[1440px]:hidden">
                {label}
              </span>
              <span className="hidden min-[1440px]:col-start-2 min-[1440px]:row-start-1 min-[1440px]:block">
                {label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="font-mono text-[10px] tracking-[0.18em] text-subtle">AI-01</div>
    </motion.nav>
  );
}
