import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  size?: "default" | "icon";
}

export function Button({
  className,
  variant = "primary",
  size = "default",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-semibold transition-[background-color,color,border-color,transform] duration-150 disabled:pointer-events-none disabled:opacity-45",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]",
        variant === "primary" &&
          "bg-primary text-white shadow-[0_10px_30px_rgba(124,108,255,0.22)] hover:bg-[#8b7dff]",
        variant === "secondary" &&
          "border border-border bg-surface-raised text-foreground hover:bg-[rgba(35,43,68,0.94)]",
        variant === "ghost" &&
          "text-muted-foreground hover:bg-surface-soft hover:text-foreground",
        size === "default" && "min-h-11 px-4 text-sm",
        size === "icon" && "h-11 w-11",
        className,
      )}
      {...props}
    />
  );
}
