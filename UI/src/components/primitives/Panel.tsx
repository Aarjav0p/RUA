import { useId, type HTMLAttributes, type ReactNode } from "react";

import { cn } from "@/lib/cn";

interface PanelProps extends HTMLAttributes<HTMLElement> {
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function Panel({
  title,
  description,
  action,
  className,
  children,
  ...props
}: PanelProps) {
  const generatedId = useId();
  const titleId = title ? `${props.id ?? `panel-${generatedId}`}-title` : undefined;

  return (
    <section
      aria-labelledby={titleId}
      className={cn("dashboard-card p-4", className)}
      {...props}
    >
      {title ? (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-xs font-semibold uppercase tracking-[0.12em] text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
