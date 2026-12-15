import { AlertCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { Composer } from "@/components/conversation/Composer";
import { MessageThread } from "@/components/conversation/MessageThread";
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

  return (
    <section aria-label="Conversation" className="flex min-h-full flex-col">
      <div className="flex-1">
        <MessageThread
          messages={messages}
          assistantState={assistantState}
          isLoading={isLoading}
          onQuickPrompt={onSend}
        />
        <div ref={bottomRef} className="h-px" />
      </div>

      <div className="sticky bottom-0 z-10 bg-background/95 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6">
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
