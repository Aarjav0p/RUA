import { cn } from "@/lib/cn";

interface StatusDotProps {
  label: string;
  tone?: "online" | "thinking" | "offline";
  pulse?: boolean;
}

export function StatusDot({
  label,
  tone = "online",
  pulse = false,
}: StatusDotProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 text-xs text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          tone === "online" && "bg-success",
          tone === "thinking" && "bg-amber",
          tone === "offline" && "bg-danger",
          pulse && "motion-safe:animate-pulse",
        )}
      />
      <span>{label}</span>
    </span>
  );
}
