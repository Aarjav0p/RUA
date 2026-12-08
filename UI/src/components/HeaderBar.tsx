import { PanelLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RefObject } from "react";

interface HeaderBarProps {
  status: "online" | "offline";
  isThinking: boolean;
  sidebarOpen: boolean;
  isDesktop: boolean;
  toggleRef: RefObject<HTMLButtonElement | null>;
  onToggleSidebar: () => void;
}

export function HeaderBar({
  status,
  isThinking,
  sidebarOpen,
  isDesktop,
  toggleRef,
  onToggleSidebar,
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
  const sidebarAction = sidebarOpen
    ? isDesktop
      ? "Collapse sidebar"
      : "Close sidebar"
    : isDesktop
      ? "Expand sidebar"
      : "Open sidebar";

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 px-2 sm:px-5">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-border/70 to-transparent" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <Button
          ref={toggleRef}
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-expanded={sidebarOpen}
          aria-controls="rua-sidebar"
          aria-label={sidebarAction}
          title={sidebarAction}
          className="h-11 w-9 sm:w-11"
        >
          <PanelLeft className="h-4 w-4" aria-hidden="true" />
        </Button>

        <div className="flex items-baseline gap-2">
          {isDesktop ? (
            <>
              <span className="text-sm font-semibold tracking-[0.12em] text-foreground sm:tracking-[0.14em]">
                COMMAND DECK
              </span>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                Personal Aide
              </span>
            </>
          ) : (
            <span className="text-sm font-semibold tracking-[0.12em] text-foreground sm:tracking-[0.14em]">
              RUA
            </span>
          )}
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
    </header>
  );
}
