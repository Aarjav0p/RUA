import { Activity, PanelRightOpen } from "lucide-react";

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

export function AppHeader({
  assistantState,
  uptimeHours = 0,
  uptimeSeconds,
  showIntelligenceTrigger,
  onOpenIntelligence,
  intelligenceTriggerRef,
}: AppHeaderProps) {
  const online = assistantState !== "offline";
  const statusLabel =
    assistantState === "offline"
      ? "RUA offline"
      : assistantState === "thinking"
        ? "RUA thinking"
        : assistantState === "replying"
          ? "RUA replying"
          : "RUA online";
  const tone =
    !online
      ? "offline"
      : assistantState === "thinking" || assistantState === "replying"
        ? "thinking"
        : "online";

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-[rgba(7,10,18,0.5)] px-4 backdrop-blur-lg sm:px-6 md:h-16">
      <div className="flex min-w-0 items-center gap-3">
        <SignalCore state={assistantState} size="sm" />
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold tracking-[0.12em] sm:hidden">
              RUA
            </span>
            <p className="hidden truncate text-sm font-semibold tracking-[0.08em] sm:block">
              PERSONAL INTELLIGENCE
            </p>
          </div>
          <StatusDot
            label={statusLabel}
            tone={tone}
            pulse={assistantState === "thinking" || assistantState === "replying"}
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-2 rounded-full border border-border bg-surface-soft px-3 py-2 font-mono text-[11px] text-muted-foreground sm:inline-flex">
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
            className="border border-border bg-surface-soft"
          >
            <PanelRightOpen className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>
    </header>
  );
}
