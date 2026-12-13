import { AlertCircle, BrainCircuit, Radio } from "lucide-react";
import { useEffect, useRef } from "react";

import { Composer } from "@/components/conversation/Composer";
import { MessageThread } from "@/components/conversation/MessageThread";
import { StatusDot } from "@/components/primitives/StatusDot";
import type { AssistantState, ChatMessage } from "@/types/dashboard";

interface ConversationPanelProps {
  messages: ChatMessage[];
  assistantState: AssistantState;
  onSend?: (message: string) => void;
  isLoading?: boolean;
  isOffline?: boolean;
  errorMessage?: string | null;
}

export function ConversationPanel({
  messages,
  assistantState,
  onSend = () => undefined,
  isLoading = false,
  isOffline = false,
  errorMessage = null,
}: ConversationPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const didInitialScrollRef = useRef(false);
  const isBusy = assistantState === "thinking" || assistantState === "replying";
  const lastMessage = messages[messages.length - 1];
  const lastLen =
    (lastMessage?.content.length ?? 0) + (lastMessage?.reasoning?.length ?? 0);

  useEffect(() => {
    if (isLoading || messages.length === 0) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const instant =
      !didInitialScrollRef.current ||
      prefersReduced ||
      Boolean(lastMessage?.isStreaming);
    didInitialScrollRef.current = true;
    bottomRef.current?.scrollIntoView?.({
      behavior: instant ? "auto" : "smooth",
      block: "end",
    });
  }, [isLoading, messages.length, lastLen, lastMessage?.isStreaming]);

  const statusTone =
    assistantState === "offline"
      ? "offline"
      : assistantState === "thinking" || assistantState === "replying"
        ? "thinking"
        : "online";

  return (
    <section aria-label="Conversation" className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-border bg-[#111116] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-control)] border border-primary/35 bg-primary/10 text-primary-soft">
              <Radio className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xs font-semibold tracking-[0.08em] text-foreground">
                CURRENT CONVERSATION
              </h1>
              <StatusDot
                label={`${messages.length} messages · ${assistantState}`}
                tone={statusTone}
                pulse={isBusy}
              />
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-[var(--radius-control)] border border-success/25 bg-success/8 px-2.5 py-1.5 text-[11px] text-success sm:inline-flex">
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            Memory linked
          </span>
        </div>
      </div>

      <div className="flex-1">
        <MessageThread
          messages={messages}
          assistantState={assistantState}
          isLoading={isLoading}
          onQuickPrompt={onSend}
        />
        <div ref={bottomRef} className="h-px" />
      </div>

      <div className="sticky bottom-0 z-10 border-t border-border bg-background/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-4">
        <div className="mx-auto max-w-3xl space-y-2.5">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-danger/35 bg-danger/10 px-3 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
          <Composer
            onSend={onSend}
            disabled={isBusy}
            isOffline={isOffline || assistantState === "offline"}
          />
        </div>
      </div>
    </section>
  );
}
