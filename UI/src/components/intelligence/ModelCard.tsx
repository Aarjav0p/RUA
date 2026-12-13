import { Box, Cpu } from "lucide-react";

import { Panel } from "@/components/primitives/Panel";
import { formatMetricValue } from "@/lib/format";
import type { ModelSnapshot } from "@/types/dashboard";

interface ModelCardProps {
  model: ModelSnapshot;
}

export function ModelCard({ model }: ModelCardProps) {
  const rawPercent =
    model.contextLimit > 0
      ? Math.round((model.contextUsed / model.contextLimit) * 100)
      : 0;
  const contextPercent = Math.max(0, Math.min(100, rawPercent));
  const subtitle = model.embeddingModel
    ? `NVIDIA NIM · ${model.embeddingDimensions ?? 2048}D PGVECTOR`
    : "NVIDIA NIM · REASONING HIGH";

  return (
    <Panel title="Active Model" description="Context and token telemetry">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-soft p-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary-soft">
          <Cpu className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{model.name}</p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {subtitle}
          </p>
        </div>
      </div>
      <div className="mt-3 space-y-3">
        <div>
          <div className="mb-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>Context used</span>
            <span className="font-mono">{contextPercent}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-soft">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-cyan"
              style={{ width: `${contextPercent}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Box className="h-4 w-4" aria-hidden="true" />
            Tokens used
          </span>
          <span className="font-mono">{formatMetricValue(model.tokenCount)}</span>
        </div>
      </div>
    </Panel>
  );
}
