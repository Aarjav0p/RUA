import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { IconButton } from "@/components/primitives/IconButton";

interface IntelligenceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}

export function IntelligenceDrawer({
  open,
  onOpenChange,
  triggerRef,
  children,
}: IntelligenceDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
      triggerRef.current?.focus();
    };
  }, [open, onOpenChange, triggerRef]);

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            type="button"
            aria-label="Close intelligence overlay"
            className="fixed inset-0 z-50 cursor-default bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="intelligence-drawer-title"
            className="fixed inset-y-0 right-0 z-[60] w-[min(92vw,320px)] overflow-y-auto border-l border-border bg-[#15151a] p-4 shadow-panel"
            initial={reducedMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
          >
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div>
                <p className="font-mono text-[9px] tracking-[0.18em] text-primary-soft">
                  SYSTEM TELEMETRY
                </p>
                <h2 id="intelligence-drawer-title" className="mt-1 font-display text-base font-semibold">
                  Intelligence
                </h2>
              </div>
              <IconButton
                ref={closeRef}
                label="Close intelligence"
                onClick={() => onOpenChange(false)}
                className="border border-border bg-surface-raised"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </IconButton>
            </div>
            {children}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
