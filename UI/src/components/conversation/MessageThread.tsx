import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import { ReasoningTrace } from "@/components/conversation/ReasoningTrace";
import { SignalCore } from "@/components/SignalCore";
import { cn } from "@/lib/cn";
import { formatMessageTimestamp } from "@/lib/format";
import type { AssistantState, ChatMessage } from "@/types/dashboard";

interface MessageThreadProps {
  messages: ChatMessage[];
  assistantState?: AssistantState;
  isLoading?: boolean;
  onQuickPrompt?: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  "What do you remember about me so far?",
  "Check the latest updates on NVIDIA Nemotron.",
  "Help me organize my top priorities today.",
];

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function renderInlineRichText(line: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenPattern = /(`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let matchIndex = 0;

  for (const match of line.matchAll(tokenPattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(line.slice(lastIndex, start));
    }

    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`${keyPrefix}-code-${matchIndex}`}
          className="rounded-md border border-border bg-surface-soft px-1.5 py-0.5 font-mono text-[13px] text-cyan"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHttpUrl(linkMatch[2].trim())) {
        nodes.push(
          <a
            key={`${keyPrefix}-link-${matchIndex}`}
            href={linkMatch[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-soft underline decoration-primary/45 underline-offset-3 transition-colors hover:text-cyan"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = start + token.length;
    matchIndex += 1;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [line];
}

function RichMessageText({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);
  if (blocks.length <= 1 && !content.includes("[") && !content.includes("`")) {
    return <span className="whitespace-pre-wrap">{content}</span>;
  }

  return (
    <div className="space-y-2.5 [overflow-wrap:anywhere]">
      {blocks.map((block, index) => (
        <p key={index} className="whitespace-pre-wrap">
          {renderInlineRichText(block, `p-${index}`)}
        </p>
      ))}
    </div>
  );
}

export function MessageThread({
  messages,
  assistantState = "idle",
  isLoading = false,
  onQuickPrompt,
}: MessageThreadProps) {
  const reducedMotion = useReducedMotion();

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12 sm:px-8"
      >
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <SignalCore state="thinking" size="sm" />
          <span>Synchronizing Postgres memory and session history…</span>
        </div>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col items-start px-4 py-12 sm:px-8 sm:py-16">
        <div className="mb-4 flex items-center gap-3">
          <SignalCore state={assistantState} size="md" />
          <div>
            <p className="text-base font-semibold tracking-[-0.02em] text-foreground">
              Standing by, sir.
            </p>
            <p className="text-xs text-muted-foreground">
              Persistent pgvector memory and live web search are ready.
            </p>
          </div>
        </div>
        {onQuickPrompt ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onQuickPrompt(prompt)}
                className="min-h-11 rounded-2xl border border-border bg-surface px-4 py-2 text-left text-xs font-medium text-foreground/90 transition-colors hover:border-primary/45 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10">
      {messages.map((message, index) => {
        const assistant = message.role === "assistant";
        const isLastAssistant = assistant && index === messages.length - 1;
        const signalState: AssistantState =
          isLastAssistant && message.isStreaming
            ? message.isThinkingStreaming
              ? "thinking"
              : "replying"
            : "idle";
        const displayTimestamp = formatMessageTimestamp(
          message.createdAt,
          message.timestamp,
        );
        const waitingFirstToken =
          assistant &&
          Boolean(message.isStreaming) &&
          !message.content &&
          !message.reasoning;

        return (
          <motion.article
            key={message.id}
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.28, ease: "easeOut" }}
            className={cn(
              "group relative",
              assistant ? "pr-6 sm:pr-16" : "pl-6 sm:pl-16",
            )}
          >
            <div
              className={cn(
                "mb-2 flex items-center gap-2",
                assistant ? "justify-start" : "justify-end",
              )}
            >
              {assistant ? (
                <>
                  <SignalCore state={signalState} size="sm" />
                  <span className="text-xs font-semibold tracking-[0.08em] text-primary-soft">
                    RUA
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground">
                    YOU
                  </span>
                  <span className="grid h-7 w-7 place-items-center rounded-full border border-border bg-surface-raised font-mono text-[9px] text-muted-foreground">
                    AV
                  </span>
                </>
              )}
            </div>
            <div
              className={cn(
                "text-[15px] leading-7",
                message.isError
                  ? "rounded-[var(--radius-card)] border border-danger/35 bg-danger/10 px-4 py-3 text-danger"
                  : assistant
                    ? "pr-6 text-foreground/90 sm:pr-16"
                    : "rounded-[var(--radius-card)] border border-border bg-surface-raised px-4 py-3 text-foreground/90",
              )}
            >
              {waitingFirstToken ? (
                <span
                  role="status"
                  aria-live="polite"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Thinking…
                </span>
              ) : (
                <RichMessageText content={message.content} />
              )}
            </div>
            {assistant && message.reasoning ? (
              <ReasoningTrace
                reasoning={message.reasoning}
                isStreaming={Boolean(message.isThinkingStreaming)}
              />
            ) : null}
            {displayTimestamp ? (
              <time className="mt-2 block font-mono text-[10px] text-subtle">
                {displayTimestamp}
              </time>
            ) : null}
          </motion.article>
        );
      })}
    </div>
  );
}
