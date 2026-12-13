import { AlertCircle, BrainCircuit, MessageSquareText } from "lucide-react";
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
  const isBusy =
    assistantState === "thinking" || assistantState === "replying";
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
      <div className="sticky top-0 z-10 border-b border-border bg-[rgba(7,10,18,0.72)] px-4 py-3 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary-soft">
              <MessageSquareText className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-sm font-semibold">Current Thread</h1>
              <StatusDot
                label={`${messages.length} messages · ${assistantState}`}
                tone={statusTone}
                pulse={assistantState === "thinking" || assistantState === "replying"}
              />
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-3 py-1.5 text-[11px] text-primary-soft sm:inline-flex">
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
      <div className="sticky bottom-0 z-10 bg-gradient-to-t from-background via-background/95 to-transparent px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-8 sm:px-8 sm:pb-5">
        <div className="mx-auto max-w-3xl space-y-2.5">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-2xl border border-danger/35 bg-danger/10 px-4 py-2.5 text-xs text-danger"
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
