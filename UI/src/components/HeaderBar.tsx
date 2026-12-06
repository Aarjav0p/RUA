import { Brain, Database, Moon, Sun } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ColorScheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";

interface HeaderBarProps {
  status: "online" | "offline";
  isThinking: boolean;
  scheme: ColorScheme;
  onToggleTheme: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  showThoughts: boolean;
  onToggleThoughts: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  factCount: number;
}

function AmbientMotionIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="10"
        r="5"
        stroke="currentColor"
        strokeWidth="1.5"
        className={cn(
          "transition-colors",
          active ? "text-[var(--primary-soft)]" : "text-muted-foreground"
        )}
      />
      <circle
        cx="12.5"
        cy="10"
        r="4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        className={cn(
          "transition-colors",
          active ? "text-[var(--accent-orange)]" : "text-muted-foreground/60"
        )}
      />
      {!active && (
        <path
          d="M4 16L16 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="text-muted-foreground"
        />
      )}
    </svg>
  );
}

function RuaEmblem() {
  return (
    <svg
      viewBox="0 0 28 28"
      className="h-6 w-6 sm:h-7 sm:w-7"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="11.5"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-border"
      />
      <path
        d="M14 2.5A11.5 11.5 0 0 1 25.5 14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-primary"
      />
      <circle
        cx="14"
        cy="14"
        r="5.5"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-muted-foreground"
      />
      <circle cx="14" cy="14" r="2.2" className="fill-[var(--accent-orange)]" />
    </svg>
  );
}

export function HeaderBar({
  status,
  isThinking,
  scheme,
  onToggleTheme,
  ambientEnabled,
  onToggleAmbient,
  showThoughts,
  onToggleThoughts,
  drawerOpen,
  onToggleDrawer,
  factCount,
}: HeaderBarProps) {
  const statusLabel =
    status === "offline"
      ? "Offline"
      : isThinking
        ? "Thinking"
        : "Online";

  const dotColor =
    status === "offline"
      ? "bg-[var(--status-offline)]"
      : isThinking
        ? "bg-[var(--status-thinking)] motion-safe:animate-pulse"
        : "bg-[var(--status-online)]";

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/82 px-2.5 backdrop-blur-md sm:px-5">
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <RuaEmblem />
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-[0.12em] text-foreground sm:tracking-[0.14em]">
              RUA
            </span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Personal Aide
            </span>
          </div>
        </div>

        <Badge
          variant={
            status === "offline"
              ? "destructive"
              : isThinking
                ? "orange"
                : "outline"
          }
          className="h-6 px-2 text-xs font-medium sm:px-2.5"
        >
          <span
            className={cn("h-1.5 w-1.5 rounded-full", dotColor)}
            aria-hidden="true"
          />
          <span role="status" aria-atomic="true">
            {statusLabel}
          </span>
        </Badge>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
        <Button
          id="ambient-motion-toggle"
          type="button"
          variant={ambientEnabled ? "ghost" : "outline"}
          size="icon"
          onClick={onToggleAmbient}
          aria-pressed={ambientEnabled}
          aria-label="Ambient background motion"
          title={
            ambientEnabled
              ? "Pause ambient background motion"
              : "Resume ambient background motion"
          }
          className="h-11 w-9 sm:w-11"
        >
          <AmbientMotionIcon active={ambientEnabled} />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleTheme}
          aria-label={
            scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={scheme === "dark" ? "Light mode" : "Dark mode"}
          className="h-11 w-9 sm:w-11"
        >
          {scheme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>

        <Button
          type="button"
          variant={showThoughts ? "secondary" : "outline"}
          onClick={onToggleThoughts}
          aria-pressed={showThoughts}
          aria-label={
            showThoughts
              ? "Collapse all chain of thought blocks"
              : "Expand all chain of thought blocks"
          }
          title={
            showThoughts
              ? "Thoughts expanded (click to collapse all)"
              : "Thoughts collapsed (click to expand all)"
          }
          className="h-11 w-9 px-0 sm:w-auto sm:gap-2 sm:px-3"
        >
          <Brain
            className={cn(
              "h-4 w-4",
              showThoughts
                ? "text-[var(--primary-soft)]"
                : "text-muted-foreground"
            )}
            aria-hidden="true"
          />
          <span className="hidden text-xs font-medium sm:inline">Thoughts</span>
        </Button>

        <Button
          type="button"
          variant={drawerOpen ? "secondary" : "outline"}
          onClick={onToggleDrawer}
          aria-expanded={drawerOpen}
          aria-controls="memory-drawer"
          aria-label="Toggle Memory Inspector"
          className="h-11 gap-1 px-2 sm:gap-2 sm:px-3"
        >
          <Database
            className="h-4 w-4 text-[var(--accent-orange)]"
            aria-hidden="true"
          />
          <span className="hidden text-xs font-medium sm:inline">Memory</span>
          <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-xs leading-none text-muted-foreground tabular-nums">
            {factCount}
          </span>
        </Button>
      </div>
    </header>
  );
}
