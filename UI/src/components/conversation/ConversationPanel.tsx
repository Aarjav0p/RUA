import { AlertCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { Composer } from "@/components/conversation/Composer";
import { MessageThread } from "@/components/conversation/MessageThread";
import type { GeolocationStatus } from "@/lib/location";
import type { AssistantState, ChatMessage } from "@/types/dashboard";

interface ConversationPanelProps {
  messages: ChatMessage[];
  assistantState: AssistantState;
  onSend?: (message: string) => void;
  isLoading?: boolean;
  isOffline?: boolean;
  errorMessage?: string | null;
  locationStatus?: GeolocationStatus;
  onToggleLocation?: () => void;
}

const STICK_TO_BOTTOM_THRESHOLD_PX = 48;

function findScrollContainer(element: HTMLElement | null): HTMLElement | null {
  let current = element?.parentElement ?? null;
  while (current) {
    const { overflowY } = window.getComputedStyle(current);
    if (overflowY === "auto" || overflowY === "scroll") {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function isNearBottom(element: HTMLElement): boolean {
  return (
    element.scrollHeight - element.scrollTop - element.clientHeight <=
    STICK_TO_BOTTOM_THRESHOLD_PX
  );
}

export function ConversationPanel({
  messages,
  assistantState,
  onSend = () => undefined,
  isLoading = false,
  isOffline = false,
  errorMessage = null,
  locationStatus = "not_shared",
  onToggleLocation,
}: ConversationPanelProps) {
  const rootRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);
  const didInitialScrollRef = useRef(false);
  const stickToBottomRef = useRef(true);
  const lastAutoScrollTopRef = useRef(0);
  const previousUserCountRef = useRef<number | null>(null);
  const isBusy = assistantState === "thinking" || assistantState === "replying";
  const lastMessage = messages[messages.length - 1];
  const lastLen =
    (lastMessage?.content.length ?? 0) + (lastMessage?.reasoning?.length ?? 0);
  const userMessageCount = messages.reduce(
    (count, message) => (message.role === "user" ? count + 1 : count),
    0,
  );

  useEffect(() => {
    const scroller = findScrollContainer(rootRef.current);
    scrollerRef.current = scroller;
    if (!scroller) return;
    const handleScroll = () => {
      if (isNearBottom(scroller)) {
        stickToBottomRef.current = true;
      } else if (scroller.scrollTop < lastAutoScrollTopRef.current - 2) {
        stickToBottomRef.current = false;
      }
    };
    scroller.addEventListener("scroll", handleScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (isLoading || messages.length === 0) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const isInitial = !didInitialScrollRef.current;
    const previousUserCount = previousUserCountRef.current;
    const hasNewUserMessage =
      previousUserCount !== null && userMessageCount > previousUserCount;
    previousUserCountRef.current = userMessageCount;
    didInitialScrollRef.current = true;

    if (isInitial || hasNewUserMessage) {
      stickToBottomRef.current = true;
    }
    if (!stickToBottomRef.current) return;

    const top = scroller.scrollHeight - scroller.clientHeight;
    lastAutoScrollTopRef.current = top;
    scroller.scrollTo({ top, behavior: "auto" });
  }, [
    isLoading,
    messages.length,
    lastLen,
    lastMessage?.isStreaming,
    userMessageCount,
  ]);

  return (
    <section
      ref={rootRef}
      aria-label="Conversation"
      className="flex min-h-full flex-col"
    >
      <div className="flex-1">
        <MessageThread
          messages={messages}
          assistantState={assistantState}
          isLoading={isLoading}
          onQuickPrompt={onSend}
        />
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
            locationStatus={locationStatus}
            onToggleLocation={onToggleLocation}
          />
        </div>
      </div>
    </section>
  );
}
