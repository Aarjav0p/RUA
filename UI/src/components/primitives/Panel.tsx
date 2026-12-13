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
      className={cn("dashboard-card p-5", className)}
      {...props}
    >
      {title ? (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-sm font-semibold tracking-[-0.01em]">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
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
