import {
  Brain,
  ChartNoAxesCombined,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { IconButton } from "@/components/primitives/IconButton";
import { cn } from "@/lib/cn";
import type { DashboardDestination } from "@/types/dashboard";

const destinations = [
  { id: "conversation", label: "Chat", icon: MessageSquare },
  { id: "memory", label: "Memory", icon: Brain },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

interface WorkspaceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destination: DashboardDestination;
  onDestinationChange: (destination: DashboardDestination) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  intelligence: ReactNode;
}

export function WorkspaceDrawer({
  open,
  onOpenChange,
  destination,
  onDestinationChange,
  triggerRef,
  intelligence,
}: WorkspaceDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      setVisible(true);
      window.requestAnimationFrame(() => closeRef.current?.focus());
    } else if (!open) {
      setVisible(false);
    }
  }, [open]);

  function requestClose() {
    setVisible(false);
    onOpenChange(false);
  }

  function handleNativeClose() {
    setVisible(false);
    onOpenChange(false);
    triggerRef.current?.focus();
  }

  function handleDialogClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) requestClose();
  }

  return (
    <dialog
      ref={dialogRef}
      id="workspace-drawer"
      data-side="left"
      aria-labelledby="workspace-drawer-title"
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/65"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={handleNativeClose}
      onClick={handleDialogClick}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        requestClose();
      }}
    >
      <AnimatePresence
        initial={false}
        onExitComplete={() => {
          const dialog = dialogRef.current;
          if (dialog?.open) dialog.close();
        }}
      >
        {visible ? (
          <motion.div
            className="absolute inset-y-0 left-0 w-[min(92vw,360px)] overflow-y-auto border-r border-border bg-surface p-4 shadow-panel"
            initial={reducedMotion ? false : { opacity: 0, x: -36 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -36 }}
            transition={{
              type: reducedMotion ? "tween" : "spring",
              duration: reducedMotion ? 0 : undefined,
              stiffness: 340,
              damping: 32,
            }}
          >
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="text-xs text-muted-foreground">RUA workspace</p>
                <h2 id="workspace-drawer-title" className="mt-1 text-base font-semibold">
                  Workspace
                </h2>
              </div>
              <IconButton
                ref={closeRef}
                label="Close workspace"
                onClick={requestClose}
                className="border border-border bg-surface-raised"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </IconButton>
            </div>

            <nav aria-label="Workspace navigation" className="mt-4 grid gap-1">
              {destinations.map(({ id, label, icon: Icon }) => {
                const active = destination === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      onDestinationChange(id);
                      requestClose();
                    }}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft",
                      active
                        ? "bg-primary/12 text-primary-soft"
                        : "text-muted-foreground hover:bg-surface-raised hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </nav>

            <section aria-labelledby="system-overview-title" className="mt-6">
              <h3 id="system-overview-title" className="text-xs font-semibold text-muted-foreground">
                System Overview
              </h3>
              <div className="mt-3">{intelligence}</div>
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </dialog>
  );
}
