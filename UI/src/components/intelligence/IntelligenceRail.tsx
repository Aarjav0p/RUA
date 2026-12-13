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
  const { assistantState, p50LatencySeconds, p95LatencySeconds } =
    snapshot.session;
  const p50 = p50LatencySeconds ?? snapshot.session.averageLatencySeconds;
  const p95 = p95LatencySeconds ?? snapshot.session.averageLatencySeconds;

  const statusLabel =
    assistantState === "offline"
      ? "Offline"
      : assistantState === "thinking"
        ? "Thinking"
        : assistantState === "replying"
          ? "Replying"
          : "Operational";

  const statusTone =
    assistantState === "offline"
      ? "offline"
      : assistantState === "thinking" || assistantState === "replying"
        ? "thinking"
        : "online";

  return (
    <div className="space-y-4">
      <Panel title="Session" description="Live assistant state">
        <div className="flex items-center justify-between rounded-2xl border border-border bg-surface-soft p-3">
          <div className="flex items-center gap-2">
            <Radio
              className={
                assistantState === "offline"
                  ? "h-4 w-4 text-danger"
                  : assistantState === "thinking" || assistantState === "replying"
                    ? "h-4 w-4 text-amber"
                    : "h-4 w-4 text-success"
              }
              aria-hidden="true"
            />
            <StatusDot
              label={statusLabel}
              tone={statusTone}
              pulse={assistantState === "thinking" || assistantState === "replying"}
            />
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

      {metrics.messages ? <MetricCard metric={metrics.messages} /> : null}
      {metrics.latency ? <MetricCard metric={metrics.latency} /> : null}

      {metrics.latency ? (
        <Panel title="Response Rhythm" description="Recent response latency">
          <LatencyChart points={metrics.latency.points} />
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5 text-cyan" aria-hidden="true" />
              p50 {p50}s
            </span>
            <span className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-primary-soft" aria-hidden="true" />
              p95 {p95}s
            </span>
          </div>
        </Panel>
      ) : null}

      <MemoryCard memory={snapshot.memory} />
      <ModelCard model={snapshot.model} />
      {metrics.tokens ? <MetricCard metric={metrics.tokens} /> : null}
    </div>
  );
}
