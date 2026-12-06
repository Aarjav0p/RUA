import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

interface ThinkingBlockProps {
  thinking: string;
  isStreaming?: boolean;
  durationMs?: number;
  defaultOpen?: boolean;
}

function formatDuration(durationMs?: number): string {
  if (typeof durationMs !== "number" || durationMs <= 0) {
    return "Chain of Thought";
  }
  const seconds = durationMs / 1000;
  return seconds < 10
    ? `Chain of Thought · ${seconds.toFixed(1)}s`
    : `Chain of Thought · ${Math.round(seconds)}s`;
}

export function ThinkingBlock({
  thinking,
  isStreaming = false,
  durationMs,
  defaultOpen = false,
}: ThinkingBlockProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [defaultOpen]);

  useEffect(() => {
    if (isStreaming && isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thinking, isStreaming, isOpen]);

  function handleSummaryClick(event: MouseEvent<HTMLElement>) {
    event.preventDefault();
    setIsOpen((prev) => !prev);
  }

  const label = isStreaming ? "Thinking..." : formatDuration(durationMs);

  return (
    <details
      open={isOpen}
      onToggle={(event) => {
        const nativeOpen = event.currentTarget.open;
        if (nativeOpen !== isOpen) {
          setIsOpen(nativeOpen);
        }
      }}
      className="rua-thinking-details bg-transparent text-muted-foreground"
    >
      <summary
        onClick={handleSummaryClick}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            !isOpen && "-rotate-90",
            isStreaming && "text-[var(--accent-orange)]"
          )}
          aria-hidden="true"
        />
        <span className="tabular-nums">{label}</span>
      </summary>

      <div
        ref={scrollRef}
        className="rua-scroller max-h-64 overflow-y-auto pt-1 pl-5"
      >
        <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {thinking}
        </p>
      </div>
    </details>
  );
}
