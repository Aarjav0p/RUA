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
        "signal-core relative inline-grid place-items-center",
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
        <defs>
          <linearGradient id={`signal-${state}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--cyan)" />
            <stop offset="0.55" stopColor="var(--primary)" />
            <stop offset="1" stopColor="var(--primary-soft)" />
          </linearGradient>
        </defs>
        <circle
          cx="24"
          cy="24"
          r="16"
          fill="none"
          stroke={`url(#signal-${state})`}
          strokeWidth="1.5"
          opacity="0.28"
          className="signal-ring signal-ring--outer"
        />
        <circle
          cx="24"
          cy="24"
          r="10"
          fill="none"
          stroke={`url(#signal-${state})`}
          strokeWidth="2"
          opacity="0.9"
          className="signal-ring signal-ring--inner"
        />
        <circle cx="24" cy="24" r="3" fill="var(--cyan)" />
      </svg>
    </span>
  );
}
