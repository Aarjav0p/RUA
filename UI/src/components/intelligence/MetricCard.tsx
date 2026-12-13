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
  const trend = metric.points.length > 0 ? metric.points.join(" → ") : "No samples";

  return (
    <article className="dashboard-card min-w-0 p-3.5 [contain-intrinsic-size:auto_150px] [content-visibility:auto]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {metric.label}
          </h3>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums tracking-[-0.04em] text-foreground">
            {formatMetricValue(metric.value)}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-[999px] px-2 py-1 font-mono text-[10px] tabular-nums",
            positive && "bg-success/10 text-success",
            negative && "bg-attention/10 text-attention",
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
      <p className="mt-1.5 break-words font-mono text-[10px] leading-4 text-subtle">
        Trend {trend}
      </p>
      {metric.status ? (
        <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{metric.status}</p>
      ) : null}
    </article>
  );
}
