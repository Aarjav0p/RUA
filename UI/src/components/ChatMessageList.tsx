import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";

import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { ThinkingBlock } from "@/components/ThinkingBlock";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types";

interface ChatMessageListProps {
  messages: ChatMessage[];
  isLoadingHistory: boolean;
  isThinking: boolean;
  showThoughts: boolean;
  onQuickPrompt: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  "What do you remember about me so far?",
  "Summarize our recent conversation context.",
  "Help me organize my priorities for today.",
];

function timeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning, sir.";
  if (hour < 18) return "Good afternoon, sir.";
  return "Good evening, sir.";
}

export function ChatMessageList({
  messages,
  isLoadingHistory,
  isThinking,
  showThoughts,
  onQuickPrompt,
}: ChatMessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const didInitialScrollRef = useRef(false);
  const lastMessage = messages[messages.length - 1];
  const lastContentLen = lastMessage?.content.length ?? 0;
  const lastThinkingLen = lastMessage?.thinking?.length ?? 0;

  useEffect(() => {
    if (isLoadingHistory || messages.length === 0) return;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isActivelyStreaming = Boolean(lastMessage?.isStreaming);
    const instant =
      !didInitialScrollRef.current || prefersReducedMotion || isActivelyStreaming;
    didInitialScrollRef.current = true;
    endRef.current?.scrollIntoView({
      behavior: instant ? "auto" : "smooth",
      block: "end",
    });
  }, [
    isLoadingHistory,
    messages.length,
    isThinking,
    lastContentLen,
    lastThinkingLen,
    lastMessage?.isStreaming,
  ]);

  if (isLoadingHistory) {
    return (
      <div className="flex flex-1 items-center justify-center px-4">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="flex gap-1" aria-hidden="true">
            <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
            <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
            <span className="rua-typing-dot h-2 w-2 rounded-full bg-[var(--accent-orange)]" />
          </span>
          <span>Restoring session context...</span>
        </div>
      </div>
    );
  }

  const hasLiveStreamCard = Boolean(lastMessage?.isStreaming);

  return (
    <div className="rua-scroller flex-1 overflow-y-auto overscroll-contain px-3 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        {messages.length === 0 ? (
          <section
            aria-label="Welcome"
            className="my-auto flex flex-col items-center justify-center py-12 text-center sm:py-20"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card/85 backdrop-blur-sm">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[var(--accent-orange)]"
                aria-hidden="true"
              />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {timeGreeting()}
            </h1>
            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground">
              RUA is ready with persistent episodic and semantic memory. Ask a question or pick up where you left off.
            </p>
            <div className="mt-8 flex w-full max-w-xl flex-wrap justify-center gap-2.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  data-starter-prompt=""
                  onClick={() => onQuickPrompt(prompt)}
                  className="min-h-11 rounded-xl border border-border bg-card/82 backdrop-blur-sm px-4 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            <h1 className="sr-only">RUA Conversation</h1>
            {messages.map((message) => {
              if (message.role === "user") {
                return (
                  <div key={message.id} className="rua-msg-enter flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-border bg-secondary/90 px-4 py-2.5 text-[15px] leading-relaxed text-secondary-foreground sm:max-w-[78%]">
                      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {message.content}
                      </p>
                    </div>
                  </div>
                );
              }

              if (message.isError) {
                return (
                  <div
                    key={message.id}
                    role="alert"
                    className="rua-msg-enter flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-[var(--destructive-text)]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p className="leading-relaxed [overflow-wrap:anywhere]">
                      {message.content}
                    </p>
                  </div>
                );
              }

              const hasThinking = Boolean(message.thinking?.trim());
              const waitingForFirstToken =
                message.isStreaming && !hasThinking && !message.content;

              return (
                <article
                  key={message.id}
                  aria-label="RUA response"
                  className="rua-msg-enter flex flex-col gap-2 py-1"
                >
                  <div className="rua-assistant-marker flex items-center gap-2">
                    <span
                      className={cn(
                        "h-2.5 w-2.5 rounded-full",
                        message.isStreaming
                          ? "bg-[var(--accent-orange)] motion-safe:animate-pulse"
                          : "bg-[var(--status-online)]"
                      )}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold tracking-wider text-muted-foreground">
                      RUA
                    </span>
                  </div>

                  {hasThinking && message.thinking && (
                    <ThinkingBlock
                      thinking={message.thinking}
                      isStreaming={Boolean(message.isThinkingStreaming)}
                      durationMs={message.thinkingDurationMs}
                      defaultOpen={showThoughts}
                    />
                  )}

                  {waitingForFirstToken ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center gap-3 py-1 text-sm text-muted-foreground"
                    >
                      <span className="flex items-center gap-1.5" aria-hidden="true">
                        <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
                        <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
                        <span className="rua-typing-dot h-2 w-2 rounded-full bg-[var(--accent-orange)]" />
                      </span>
                      <span className="text-xs font-medium">
                        RUA is thinking...
                      </span>
                    </div>
                  ) : message.content ? (
                    <div className="max-w-[62ch] text-foreground">
                      <MarkdownRenderer content={message.content} />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </>
        )}

        {isThinking && !hasLiveStreamCard && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 self-start py-1 text-sm text-muted-foreground"
          >
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
              <span className="rua-typing-dot h-2 w-2 rounded-full bg-primary" />
              <span className="rua-typing-dot h-2 w-2 rounded-full bg-[var(--accent-orange)]" />
            </span>
            <span className="text-xs font-medium">
              RUA is composing a response...
            </span>
          </div>
        )}

        <div ref={endRef} className="h-1" />
      </div>
    </div>
  );
}
