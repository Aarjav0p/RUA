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
      <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-raised p-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary/10 text-primary-soft">
          <Cpu className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="break-words text-xs font-semibold leading-5 [overflow-wrap:anywhere]">
            {model.name}
          </p>
          <p className="mt-0.5 break-words font-mono text-[10px] leading-4 text-muted-foreground [overflow-wrap:anywhere]">
            {subtitle}
          </p>
        </div>
      </div>
      <dl className="mt-3 space-y-3">
        <div>
          <div className="mb-1.5 flex justify-between text-[11px] text-muted-foreground">
            <dt>Context used</dt>
            <dd className="font-mono tabular-nums">{contextPercent}%</dd>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-soft">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${contextPercent}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 text-xs">
          <dt className="flex items-center gap-2 text-muted-foreground">
            <Box className="h-4 w-4" aria-hidden="true" />
            Tokens used
          </dt>
          <dd className="font-mono tabular-nums">{formatMetricValue(model.tokenCount)}</dd>
        </div>
      </dl>
    </Panel>
  );
}
