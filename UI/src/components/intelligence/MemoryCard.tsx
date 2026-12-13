import { Brain, Database, TrendingUp } from "lucide-react";

import { Panel } from "@/components/primitives/Panel";
import type { MemorySnapshot } from "@/types/dashboard";

interface MemoryCardProps {
  memory: MemorySnapshot;
}

export function MemoryCard({ memory }: MemoryCardProps) {
  return (
    <Panel title="Memory" description="Durable and episodic recall">
      <dl className="space-y-px overflow-hidden rounded-[var(--radius-control)] border border-border bg-border">
        <div className="flex items-center justify-between gap-3 bg-surface-raised px-3 py-2.5">
          <dt className="flex items-center gap-2 text-xs text-muted-foreground">
            <Database className="h-4 w-4 text-primary-soft" aria-hidden="true" />
            Durable facts
          </dt>
          <dd className="font-mono text-sm tabular-nums">{memory.factCount}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 bg-surface-raised px-3 py-2.5">
          <dt className="flex items-center gap-2 text-xs text-muted-foreground">
            <Brain className="h-4 w-4 text-cyan" aria-hidden="true" />
            Episodic turns
          </dt>
          <dd className="font-mono text-sm tabular-nums">
            {memory.episodicMessageCount}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 bg-surface-raised px-3 py-2.5">
          <dt className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="h-4 w-4 text-success" aria-hidden="true" />
            Weekly growth
          </dt>
          <dd className="font-mono text-sm tabular-nums text-success">
            +{memory.growthPercent}%
          </dd>
        </div>
      </dl>
    </Panel>
  );
}
