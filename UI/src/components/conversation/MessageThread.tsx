import { motion, useReducedMotion } from "motion/react";

import { ReasoningTrace } from "@/components/conversation/ReasoningTrace";
import { SignalCore } from "@/components/SignalCore";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/types/dashboard";

interface MessageThreadProps {
  messages: ChatMessage[];
}

export function MessageThread({ messages }: MessageThreadProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10">
      {messages.map((message) => {
        const assistant = message.role === "assistant";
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
                  <SignalCore state="idle" size="sm" />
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
                "text-[15px] leading-7 text-foreground/90",
                assistant
                  ? "pr-6 sm:pr-16"
                  : "rounded-[var(--radius-card)] border border-border bg-surface-raised px-4 py-3",
              )}
            >
              {message.content}
            </div>
            {assistant && message.reasoning ? (
              <ReasoningTrace reasoning={message.reasoning} />
            ) : null}
            <time className="mt-2 block font-mono text-[10px] text-subtle">
              {message.timestamp}
            </time>
          </motion.article>
        );
      })}
    </div>
  );
}
