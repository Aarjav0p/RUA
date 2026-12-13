import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { ActivityChart } from "@/components/intelligence/ActivityChart";
import { cn } from "@/lib/cn";
import { formatDelta, formatMetricValue } from "@/lib/format";
import type { MetricSnapshot } from "@/types/dashboard";

interface MetricCardProps {
  metric: MetricSnapshot;
}

export function MetricCard({ metric }: MetricCardProps) {
  const positive = metric.delta > 0;
  const negative = metric.delta < 0;
  const DeltaIcon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;

  return (
    <article className="dashboard-card min-w-0 p-4 [contain-intrinsic-size:auto_170px] [content-visibility:auto]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-medium text-muted-foreground">
            {metric.label}
          </h3>
          <p className="mt-1 font-mono text-2xl font-semibold tracking-[-0.05em] text-foreground">
            {formatMetricValue(metric.value)}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[10px]",
            positive && "bg-success/10 text-success",
            negative && "bg-cyan/10 text-cyan",
            metric.delta === 0 && "bg-surface-soft text-muted-foreground",
          )}
        >
          <DeltaIcon className="h-3 w-3" aria-hidden="true" />
          {formatDelta(metric.delta)}
        </span>
      </div>
      <div className="mt-2">
        <ActivityChart label={metric.label} points={metric.points} />
      </div>
      {metric.status ? (
        <p className="mt-1 truncate text-[11px] text-subtle">{metric.status}</p>
      ) : null}
    </article>
  );
}
