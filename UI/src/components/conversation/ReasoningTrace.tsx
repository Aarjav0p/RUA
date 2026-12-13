import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Waypoints } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { cn } from "@/lib/cn";

interface ReasoningTraceProps {
  reasoning: string;
  isStreaming?: boolean;
  defaultExpanded?: boolean;
}

export function ReasoningTrace({
  reasoning,
  isStreaming = false,
  defaultExpanded = false,
}: ReasoningTraceProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const contentId = useId();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (defaultExpanded) {
      setExpanded(true);
    }
  }, [defaultExpanded]);

  const label = isStreaming
    ? "Thinking..."
    : expanded
      ? "Hide reasoning"
      : "Show reasoning";

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded((current) => !current)}
        className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-xs font-semibold text-attention transition-colors hover:bg-attention/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-attention"
      >
        <Waypoints
          className={cn(
            "h-3.5 w-3.5",
            isStreaming && "motion-safe:animate-pulse",
          )}
          aria-hidden="true"
        />
        {isStreaming ? (
          <span className="font-mono text-[10px] tracking-[0.12em]">
            REASONING TRACE · LIVE
          </span>
        ) : null}
        <span>{label}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 transition-transform duration-200",
            expanded && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            id={contentId}
            initial={reducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="relative mt-1 border-l border-attention/40 pl-4 text-sm leading-6 text-muted-foreground">
              <span
                className={cn(
                  "absolute -left-1 top-2 h-2 w-2 rounded-full bg-attention",
                  isStreaming && "motion-safe:animate-pulse",
                )}
              />
              <p className="font-mono text-[10px] tracking-[0.14em] text-attention/85">
                {isStreaming ? "LIVE TRACE · STREAMING" : "REASONING TRACE"}
              </p>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {reasoning}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
