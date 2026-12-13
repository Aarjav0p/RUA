import { Brain, Database, TrendingUp } from "lucide-react";

import { Panel } from "@/components/primitives/Panel";
import type { MemorySnapshot } from "@/types/dashboard";

interface MemoryCardProps {
  memory: MemorySnapshot;
}

export function MemoryCard({ memory }: MemoryCardProps) {
  return (
    <Panel title="Memory" description="Episodic and semantic recall">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-surface-soft p-3">
          <Database className="h-4 w-4 text-primary-soft" aria-hidden="true" />
          <p className="mt-3 font-mono text-xl font-semibold">{memory.factCount}</p>
          <p className="text-[11px] text-muted-foreground">Durable facts</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface-soft p-3">
          <Brain className="h-4 w-4 text-cyan" aria-hidden="true" />
          <p className="mt-3 font-mono text-xl font-semibold">
            {memory.episodicMessageCount}
          </p>
          <p className="text-[11px] text-muted-foreground">Episodic window</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-surface-soft px-3 py-2.5">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <TrendingUp className="h-4 w-4 text-success" aria-hidden="true" />
          Weekly growth
        </span>
        <span className="font-mono text-xs text-success">+{memory.growthPercent}%</span>
      </div>
    </Panel>
  );
}
