import { cn } from "@/lib/cn";
import type { AssistantState } from "@/types/dashboard";

interface SignalCoreProps {
  state: AssistantState;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const stateLabel: Record<AssistantState, string> = {
  idle: "idle",
  thinking: "thinking",
  replying: "replying",
  offline: "offline",
};

export function SignalCore({
  state,
  size = "md",
  className,
}: SignalCoreProps) {
  return (
    <span
      className={cn(
        "signal-core relative inline-grid place-items-center transition-[color,filter] duration-300",
        state === "idle" && "text-primary",
        state === "thinking" && "text-amber",
        state === "replying" && "text-attention",
        state === "offline" && "text-danger",
        size === "sm" && "h-7 w-7",
        size === "md" && "h-10 w-10",
        size === "lg" && "h-16 w-16",
        className,
      )}
      data-state={state}
    >
      <span className="visually-hidden">{stateLabel[state]}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        className="h-full w-full overflow-visible"
      >
        <circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.18" />
        <circle cx="24" cy="24" r="12" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.42" />
        <circle cx="24" cy="24" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M24 3V45M3 24H45" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.22" />
        <path d="M24 12L28.5 27L24 36L19.5 27Z" fill="currentColor" opacity="0.9" />
        <circle cx="24" cy="24" r="2" fill="var(--background)" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </span>
  );
}
