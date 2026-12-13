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
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-amber transition-colors hover:bg-amber/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
      >
        <Waypoints
          className={cn(
            "h-3.5 w-3.5",
            isStreaming && "motion-safe:animate-pulse",
          )}
          aria-hidden="true"
        />
        {label}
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
            initial={reducedMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="relative mt-1 border-l border-amber/35 pl-4 text-sm leading-6 text-muted-foreground">
              <span
                className={cn(
                  "absolute -left-1 top-2 h-2 w-2 rounded-full bg-amber shadow-[0_0_12px_rgba(243,183,91,0.45)]",
                  isStreaming && "motion-safe:animate-pulse",
                )}
              />
              <p className="font-mono text-[10px] tracking-[0.14em] text-amber/80">
                {isStreaming ? "LIVE TRACE · STREAMING" : "LIVE TRACE"}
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
