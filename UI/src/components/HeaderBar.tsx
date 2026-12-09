import { LogOut, Moon, PanelLeft, Sun } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DottedSphere } from "@/components/DottedSphere";
import type { ColorScheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import type { RefObject } from "react";

interface HeaderBarProps {
  status: "online" | "offline";
  isThinking: boolean;
  sidebarOpen: boolean;
  isDesktop: boolean;
  toggleRef: RefObject<HTMLButtonElement | null>;
  onToggleSidebar: () => void;
  scheme: ColorScheme;
  onToggleTheme: () => void;
  onLogout: () => void;
  ambientEnabled: boolean;
}

export function HeaderBar({
  status,
  isThinking,
  sidebarOpen,
  isDesktop,
  toggleRef,
  onToggleSidebar,
  scheme,
  onToggleTheme,
  onLogout,
  ambientEnabled,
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

      <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-3">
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

        {!isDesktop && !sidebarOpen ? (
          <div
            className="rua-signal-mark h-7 w-7 shrink-0"
            data-state={
              status === "offline"
                ? "offline"
                : isThinking
                  ? "thinking"
                  : "online"
            }
            aria-hidden="true"
          >
            <DottedSphere
              dotCount={72}
              interactive={false}
              paused={!ambientEnabled}
            />
          </div>
        ) : null}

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

      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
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

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleTheme}
          aria-label={
            scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={
            scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          className="h-11 w-11"
        >
          {scheme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onLogout}
          aria-label="Log out"
          title="Log out"
          className="h-11 w-11 text-muted-foreground hover:text-destructive"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </header>
  );
}
