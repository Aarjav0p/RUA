import { Activity, Clock3, PanelRightOpen } from "lucide-react";
import { useEffect, useState } from "react";

import { IconButton } from "@/components/primitives/IconButton";
import { StatusDot } from "@/components/primitives/StatusDot";
import { SignalCore } from "@/components/SignalCore";
import { formatUptimeLabel } from "@/lib/format";
import type { AssistantState } from "@/types/dashboard";

interface AppHeaderProps {
  assistantState: AssistantState;
  uptimeHours?: number;
  uptimeSeconds?: number;
  showIntelligenceTrigger: boolean;
  onOpenIntelligence: () => void;
  intelligenceTriggerRef: React.RefObject<HTMLButtonElement | null>;
}

function getSessionTime() {
  return new Intl.DateTimeFormat([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function AppHeader({
  assistantState,
  uptimeHours = 0,
  uptimeSeconds,
  showIntelligenceTrigger,
  onOpenIntelligence,
  intelligenceTriggerRef,
}: AppHeaderProps) {
  const [sessionTime, setSessionTime] = useState(getSessionTime);
  const online = assistantState !== "offline";
  const statusLabel =
    assistantState === "offline"
      ? "Offline"
      : assistantState === "thinking"
        ? "Thinking"
        : assistantState === "replying"
          ? "Replying"
          : "Online";
  const tone =
    !online
      ? "offline"
      : assistantState === "thinking" || assistantState === "replying"
        ? "thinking"
        : "online";

  useEffect(() => {
    const interval = window.setInterval(() => setSessionTime(getSessionTime()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <header
      aria-label="Flight Director command strip"
      className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-[#111116] px-3 sm:px-4"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <SignalCore state={assistantState} size="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-[0.14em] text-foreground">
              RUA
            </span>
            <span className="hidden h-3 w-px bg-border sm:block" aria-hidden="true" />
            <span className="hidden font-mono text-[9px] tracking-[0.16em] text-subtle md:inline">
              FLIGHT DIRECTOR
            </span>
          </div>
          <StatusDot
            label={statusLabel}
            tone={tone}
            pulse={assistantState === "thinking" || assistantState === "replying"}
          />
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-3">
        <div className="hidden items-center gap-2 border-r border-border pr-3 lg:flex">
          <Clock3 className="h-3.5 w-3.5 text-subtle" aria-hidden="true" />
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {sessionTime}
          </span>
        </div>
        <span
          role="status"
          aria-label="Session uptime"
          className="hidden items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground sm:inline-flex"
        >
          <Activity
            className={online ? "h-3.5 w-3.5 text-success" : "h-3.5 w-3.5 text-danger"}
            aria-hidden="true"
          />
          {formatUptimeLabel(uptimeHours, uptimeSeconds)}
        </span>
        {showIntelligenceTrigger ? (
          <IconButton
            ref={intelligenceTriggerRef}
            label="Open intelligence"
            onClick={onOpenIntelligence}
            className="border border-border bg-surface-raised hover:bg-surface-soft"
          >
            <PanelRightOpen className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>
    </header>
  );
}
