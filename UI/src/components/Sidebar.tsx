import { useEffect, useRef, useState } from "react";
import {
  Brain,
  Database,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Pause,
  Play,
  Sun,
  X,
} from "lucide-react";

import { DottedSphere } from "@/components/DottedSphere";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useModalFocus } from "@/hooks/useModalFocus";
import type { ColorScheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import type { SessionInfo } from "@/types";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  session: SessionInfo | null;
  memoryOpen: boolean;
  onOpenMemory: () => void;
  memoryTriggerRef: React.RefObject<HTMLButtonElement | null>;
  guestAccessOpen: boolean;
  onOpenGuestAccess: () => void;
  guestAccessTriggerRef: React.RefObject<HTMLButtonElement | null>;
  scheme: ColorScheme;
  onToggleTheme: () => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  showThoughts: boolean;
  onToggleThoughts: () => void;
  onLogout: () => void;
  signalState: "online" | "thinking" | "offline";
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}

function formatCountdown(seconds: number): string {
  if (seconds <= 0) return "expired";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(remaining)}`;
  }
  return `${pad(minutes)}:${pad(remaining)}`;
}

/** Tick a remaining-seconds value down once per second. */
function useCountdown(seconds: number | undefined): number {
  const [remaining, setRemaining] = useState(seconds ?? 0);

  useEffect(() => {
    setRemaining(seconds ?? 0);
  }, [seconds]);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return remaining;
}

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
  session,
  memoryOpen,
  onOpenMemory,
  memoryTriggerRef,
  guestAccessOpen,
  onOpenGuestAccess,
  guestAccessTriggerRef,
  scheme,
  onToggleTheme,
  ambientEnabled,
  onToggleAmbient,
  showThoughts,
  onToggleThoughts,
  onLogout,
  signalState,
  returnFocusRef,
}: SidebarProps) {
  const isDesktop = useIsDesktop();
  const isGuest = session?.role === "guest";
  const isExpanded = isDesktop && !collapsed;
  const guestRemaining = useCountdown(
    session?.role === "guest" ? session.remaining_seconds : undefined
  );
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  useModalFocus({
    open: !isDesktop && mobileOpen,
    onClose: onMobileClose,
    closeOnEscape: !guestAccessOpen,
    trapFocus: !guestAccessOpen,
    containerRef: mobilePanelRef,
    initialFocusRef: mobileCloseRef,
    returnFocusRef,
  });

  const showLabels = isExpanded || (!isDesktop && mobileOpen);

  const panel = (
    <div
      id="rua-sidebar"
      className={cn(
        "flex h-full flex-col gap-1 border-r border-border/70 bg-card/40 backdrop-blur-sm",
        isDesktop ? "shrink-0" : "h-dvh w-[min(17rem,84dvw)] shadow-xl"
      )}
      style={isDesktop ? { width: collapsed ? 64 : 264 } : undefined}
    >
      <div className="flex h-14 shrink-0 items-center gap-2 px-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            if (isDesktop) {
              onToggle();
            } else {
              onMobileClose();
            }
          }}
          aria-expanded={isDesktop ? isExpanded : true}
          aria-controls="rua-sidebar"
          aria-label={
            isDesktop
              ? showLabels
                ? "Collapse sidebar"
                : "Expand sidebar"
              : "Close sidebar"
          }
          title={
            isDesktop
              ? showLabels
                ? "Collapse sidebar"
                : "Expand sidebar"
              : "Close sidebar"
          }
          className="h-11 w-11"
        >
          <div
            className="rua-signal-mark h-7 w-7"
            data-state={signalState}
            aria-hidden="true"
          >
            <DottedSphere
              dotCount={72}
              interactive={false}
              paused={!ambientEnabled}
            />
          </div>
        </Button>
        {showLabels ? (
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-[0.14em] text-foreground">
              RUA
            </span>
            <span className="text-xs text-muted-foreground">Personal Aide</span>
          </div>
        ) : null}
        {!isDesktop ? (
          <Button
            ref={mobileCloseRef}
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMobileClose}
            aria-label="Close navigation"
            title="Close navigation"
            className="ml-auto h-11 w-11"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">
        {isGuest ? (
          <div className="px-1 pt-1">
            <p className="px-2 pb-1 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
              Session
            </p>
            <div className="rounded-xl border border-border/70 bg-background/50 p-3">
              <div className="flex items-center gap-2">
                <Badge variant="orange" className="px-2 py-0.5 text-[0.65rem]">
                  Guest session
                </Badge>
              </div>
              <p className="mt-2 truncate text-sm font-medium text-foreground">
                {session?.label ?? "Guest"}
              </p>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                {formatCountdown(guestRemaining)}
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="px-2 pt-1 pb-1 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
              Workspace
            </p>
            <SidebarItem
              icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}
              label="Chat"
              showLabel={showLabels}
              onClick={onMobileClose}
            />
            <SidebarItem
              icon={
                <Database
                  className="h-4 w-4 text-[var(--accent-orange)]"
                  aria-hidden="true"
                />
              }
              label="Memory"
              showLabel={showLabels}
              active={memoryOpen}
              ariaExpanded={memoryOpen}
              controls="memory-drawer"
              buttonRef={memoryTriggerRef}
              onClick={() => {
                onOpenMemory();
                onMobileClose();
              }}
            />

            <p className="px-2 pt-3 pb-1 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
              Access
            </p>
            <SidebarItem
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              label="Guest access"
              showLabel={showLabels}
              active={guestAccessOpen}
              ariaExpanded={guestAccessOpen}
              controls="guest-access-panel"
              buttonRef={guestAccessTriggerRef}
              onClick={() => {
                onOpenGuestAccess();
              }}
            />
          </>
        )}
      </nav>

      <div className="flex shrink-0 flex-col gap-1 border-t border-border/70 px-2 py-2">
        <SidebarItem
          icon={
            ambientEnabled ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )
          }
          label={ambientEnabled ? "Pause ambience" : "Resume ambience"}
          showLabel={showLabels}
          active={ambientEnabled}
          onClick={onToggleAmbient}
        />
        <SidebarItem
          icon={
            scheme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )
          }
          label={scheme === "dark" ? "Light mode" : "Dark mode"}
          showLabel={showLabels}
          onClick={onToggleTheme}
        />
        <SidebarItem
          icon={
            <Brain
              className={cn(
                "h-4 w-4",
                showThoughts
                  ? "text-[var(--primary-soft)]"
                  : "text-muted-foreground"
              )}
              aria-hidden="true"
            />
          }
          label="Thoughts"
          showLabel={showLabels}
          active={showThoughts}
          ariaPressed={showThoughts}
          onClick={onToggleThoughts}
        />
        <SidebarItem
          icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          label="Log out"
          showLabel={showLabels}
          onClick={onLogout}
        />
      </div>
    </div>
  );

  if (!isDesktop) {
    if (!mobileOpen) return null;
    return (
      <>
        <div
          className="rua-backdrop-enter fixed inset-0 z-40 bg-background/70 backdrop-blur-sm"
          onClick={onMobileClose}
          aria-hidden="true"
        />
        <div
          ref={mobilePanelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          inert={guestAccessOpen || undefined}
          className="rua-drawer-enter fixed inset-y-0 left-0 z-50"
        >
          {panel}
        </div>
      </>
    );
  }

  return panel;
}

interface SidebarItemProps {
  icon: React.ReactNode;
  label: string;
  showLabel: boolean;
  active?: boolean;
  ariaExpanded?: boolean;
  ariaPressed?: boolean;
  controls?: string;
  onClick: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
}

function SidebarItem({
  icon,
  label,
  showLabel,
  active = false,
  ariaExpanded,
  ariaPressed,
  controls,
  onClick,
  buttonRef,
}: SidebarItemProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      data-active={active ? "true" : undefined}
      title={label}
      aria-label={showLabel ? undefined : label}
      aria-expanded={ariaExpanded}
      aria-pressed={ariaPressed}
      aria-controls={controls}
      className={cn(
        "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors motion-reduce:transition-none",
        "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "bg-muted/70 text-foreground"
      )}
    >
      {icon}
      {showLabel ? <span className="truncate">{label}</span> : null}
    </button>
  );
}
