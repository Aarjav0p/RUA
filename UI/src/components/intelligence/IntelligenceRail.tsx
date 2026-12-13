import { Activity, Clock3, Radio } from "lucide-react";

import { LatencyChart } from "@/components/intelligence/LatencyChart";
import { MemoryCard } from "@/components/intelligence/MemoryCard";
import { MetricCard } from "@/components/intelligence/MetricCard";
import { ModelCard } from "@/components/intelligence/ModelCard";
import { Panel } from "@/components/primitives/Panel";
import { StatusDot } from "@/components/primitives/StatusDot";
import type { DashboardSnapshot } from "@/types/dashboard";

interface IntelligenceRailProps {
  snapshot: DashboardSnapshot;
}

export function IntelligenceRail({ snapshot }: IntelligenceRailProps) {
  const metrics = Object.fromEntries(
    snapshot.metrics.map((metric) => [metric.id, metric]),
  );

  return (
    <div className="space-y-4">
      <Panel title="Session" description="Live assistant state">
        <div className="flex items-center justify-between rounded-2xl border border-border bg-surface-soft p-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-success" aria-hidden="true" />
            <StatusDot label="Operational" tone="online" />
          </div>
          <span className="font-mono text-xs">{snapshot.session.uptimeHours}h</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] text-muted-foreground">Messages</p>
            <p className="mt-1 font-mono text-lg">{snapshot.session.messageCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Avg. latency</p>
            <p className="mt-1 font-mono text-lg">
              {snapshot.session.averageLatencySeconds}s
            </p>
          </div>
        </div>
      </Panel>

      <MetricCard metric={metrics.messages} />
      <MetricCard metric={metrics.latency} />

      <Panel title="Response Rhythm" description="Recent response latency">
        <LatencyChart points={metrics.latency.points} />
        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Clock3 className="h-3.5 w-3.5 text-cyan" aria-hidden="true" />
            p50 1.6s
          </span>
          <span className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-primary-soft" aria-hidden="true" />
            p95 2.9s
          </span>
        </div>
      </Panel>

      <MemoryCard memory={snapshot.memory} />
      <ModelCard model={snapshot.model} />
      <MetricCard metric={metrics.tokens} />
    </div>
  );
}
