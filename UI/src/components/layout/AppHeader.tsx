import { LogOut, Menu } from "lucide-react";

import { IconButton } from "@/components/primitives/IconButton";
import { StatusDot } from "@/components/primitives/StatusDot";
import type { AssistantState } from "@/types/dashboard";

interface AppHeaderProps {
  assistantState: AssistantState;
  workspaceOpen: boolean;
  onOpenWorkspace: () => void;
  workspaceTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onLogout?: () => void;
}

export function AppHeader({
  assistantState,
  workspaceOpen,
  onOpenWorkspace,
  workspaceTriggerRef,
  onLogout,
}: AppHeaderProps) {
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

  return (
    <header
      aria-label="RUA"
      className="flex h-16 shrink-0 items-center justify-between border-b border-border/70 bg-background/90 px-4 sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-3">
        <IconButton
          ref={workspaceTriggerRef}
          label="Open workspace"
          aria-expanded={workspaceOpen}
          aria-controls="workspace-drawer"
          onClick={onOpenWorkspace}
          className="border border-border bg-surface"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <div className="min-w-0">
          <span className="block text-sm font-semibold tracking-[0.16em] text-foreground">
            RUA
          </span>
          <StatusDot
            label={statusLabel}
            tone={tone}
            pulse={assistantState === "thinking" || assistantState === "replying"}
          />
        </div>
      </div>
      {onLogout ? (
        <IconButton
          label="Log out"
          onClick={onLogout}
          className="border border-border bg-surface"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
        </IconButton>
      ) : null}
    </header>
  );
}
