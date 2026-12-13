import {
  Activity,
  Database,
  Gauge,
  MoonStar,
  Palette,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { ConversationPanel } from "@/components/conversation/ConversationPanel";
import { MetricGrid } from "@/components/dashboard/MetricGrid";
import { ActivityChart } from "@/components/intelligence/ActivityChart";
import { LatencyChart } from "@/components/intelligence/LatencyChart";
import { MemoryCard } from "@/components/intelligence/MemoryCard";
import { ModelCard } from "@/components/intelligence/ModelCard";
import { Panel } from "@/components/primitives/Panel";
import type {
  DashboardDestination,
  DashboardSnapshot,
  MetricSnapshot,
} from "@/types/dashboard";

interface DashboardViewProps {
  snapshot: DashboardSnapshot;
  destination: DashboardDestination;
}

function metricById(metrics: MetricSnapshot[], id: string) {
  const metric = metrics.find((item) => item.id === id);
  if (!metric) {
    throw new Error(`Missing dashboard metric: ${id}`);
  }
  return metric;
}

function DestinationHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        {description}
      </p>
    </header>
  );
}

function ConversationDestination({ snapshot }: { snapshot: DashboardSnapshot }) {
  const supportingMetrics = [
    metricById(snapshot.metrics, "messages"),
    metricById(snapshot.metrics, "latency"),
    metricById(snapshot.metrics, "memory"),
  ];

  return (
    <div className="min-h-full">
      <ConversationPanel
        messages={snapshot.messages}
        assistantState={snapshot.session.assistantState}
      />
      <section
        aria-label="Conversation metrics"
        className="mx-auto max-w-3xl px-4 pb-8 sm:px-8 min-[1181px]:hidden"
      >
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">
              Session signals
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Live metrics that support the current conversation.
            </p>
          </div>
          <Gauge className="h-5 w-5 text-primary-soft" aria-hidden="true" />
        </div>
        <MetricGrid metrics={supportingMetrics} />
      </section>
    </div>
  );
}

function MemoryDestination({ snapshot }: { snapshot: DashboardSnapshot }) {
  return (
    <section
      aria-label="Memory overview"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Memory"
        description="A compact view of durable facts, episodic recall, and retrieval quality across the current workspace."
      />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <MemoryCard memory={snapshot.memory} />
        <Panel title="Retrieval quality" description="Semantic recall health">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-success/10 font-mono text-xl font-semibold text-success">
              94%
            </span>
            <div>
              <p className="text-sm font-semibold">Top-three accuracy</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Retrieval consistently surfaces the most relevant remembered facts.
              </p>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface-soft p-3 text-xs text-muted-foreground">
            <Database className="h-4 w-4 shrink-0 text-primary-soft" aria-hidden="true" />
            <span>128 durable facts with 42 episodic turns available.</span>
          </div>
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <MetricGrid
          metrics={[
            metricById(snapshot.metrics, "memory"),
            metricById(snapshot.metrics, "retrieval"),
          ]}
        />
        <ModelCard model={snapshot.model} />
      </div>
    </section>
  );
}

function AnalyticsDestination({ snapshot }: { snapshot: DashboardSnapshot }) {
  const messageMetric = metricById(snapshot.metrics, "messages");
  const latencyMetric = metricById(snapshot.metrics, "latency");

  return (
    <section
      aria-label="Analytics overview"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Analytics"
        description="Operational signals for message volume, response rhythm, token use, and memory retrieval."
      />
      <MetricGrid metrics={snapshot.metrics} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Message volume" description="Six-session trend">
          <ActivityChart label="Messages" points={messageMetric.points} />
          <p className="mt-3 text-xs text-muted-foreground">
            Conversation activity increased 12.5% over the measured window.
          </p>
        </Panel>
        <Panel title="Response latency" description="Recent response time">
          <LatencyChart points={latencyMetric.points} />
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>p50 1.6s</span>
            <span>p95 2.9s</span>
          </div>
        </Panel>
      </div>
    </section>
  );
}

function SettingRow({
  icon: Icon,
  label,
  value,
  description,
}: {
  icon: typeof Palette;
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border py-4 last:border-b-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary-soft">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold">{label}</h3>
          <span className="text-xs text-foreground">{value}</span>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  );
}

function SettingsDestination() {
  return (
    <section
      aria-label="Settings"
      className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Settings"
        description="Prototype preferences for this frontend foundation. Backend and account controls are intentionally outside the current scope."
      />
      <Panel title="Interface preferences" description="Current frontend state">
        <SettingRow
          icon={Palette}
          label="Theme"
          value="Aurora Dark"
          description="The visual system is fixed to the approved dark aurora palette."
        />
        <SettingRow
          icon={MoonStar}
          label="Reduced motion"
          value="System preference"
          description="Spatial animation is disabled when the operating system requests reduced motion."
        />
        <SettingRow
          icon={ShieldCheck}
          label="Data source"
          value="Deterministic prototype"
          description="Dashboard values are local fixtures and no request leaves the browser."
        />
        <SettingRow
          icon={Sparkles}
          label="Assistant session"
          value="Always on"
          description="The prototype reflects RUA's always-on operating model without a shutdown control."
        />
      </Panel>
      <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-card)] border border-success/20 bg-success/8 p-4">
        <Activity className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
        <p className="text-xs leading-5 text-muted-foreground">
          Prototype settings are read-only until live account and persistence services are connected.
        </p>
      </div>
    </section>
  );
}

export function DashboardView({ snapshot, destination }: DashboardViewProps) {
  switch (destination) {
    case "memory":
      return <MemoryDestination snapshot={snapshot} />;
    case "analytics":
      return <AnalyticsDestination snapshot={snapshot} />;
    case "settings":
      return <SettingsDestination />;
    case "conversation":
    default:
      return <ConversationDestination snapshot={snapshot} />;
  }
}
