import {
  Activity,
  Database,
  Gauge,
  Globe,
  KeyRound,
  MoonStar,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { ConversationPanel } from "@/components/conversation/ConversationPanel";
import { MetricGrid } from "@/components/dashboard/MetricGrid";
import { ActivityChart } from "@/components/intelligence/ActivityChart";
import { LatencyChart } from "@/components/intelligence/LatencyChart";
import { MemoryCard } from "@/components/intelligence/MemoryCard";
import { MetricCard } from "@/components/intelligence/MetricCard";
import { ModelCard } from "@/components/intelligence/ModelCard";
import { Button } from "@/components/primitives/Button";
import { Panel } from "@/components/primitives/Panel";
import { cn } from "@/lib/cn";
import type {
  DashboardDestination,
  DashboardSnapshot,
  MetricSnapshot,
} from "@/types/dashboard";

interface DashboardViewProps {
  snapshot: DashboardSnapshot;
  destination: DashboardDestination;
  onSendMessage?: (message: string) => void;
  isLoading?: boolean;
  isOffline?: boolean;
  conversationError?: string | null;
  onSearchMemory?: (query: string) => Promise<void>;
  onClearMemory?: () => Promise<void>;
  onRefreshDashboard?: () => Promise<void>;
  memoryBusy?: boolean;
  hasStoredToken?: boolean;
  onSaveToken?: (token: string) => Promise<void>;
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

function ConversationDestination({
  snapshot,
  onSendMessage,
  isLoading,
  isOffline,
  conversationError,
}: {
  snapshot: DashboardSnapshot;
  onSendMessage?: (message: string) => void;
  isLoading?: boolean;
  isOffline?: boolean;
  conversationError?: string | null;
}) {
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
        onSend={onSendMessage}
        isLoading={isLoading}
        isOffline={isOffline}
        errorMessage={conversationError}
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

function MemoryDestination({
  snapshot,
  onSearchMemory,
  onClearMemory,
  memoryBusy = false,
}: {
  snapshot: DashboardSnapshot;
  onSearchMemory?: (query: string) => Promise<void>;
  onClearMemory?: () => Promise<void>;
  memoryBusy?: boolean;
}) {
  const [searchQuery, setSearchQuery] = useState(snapshot.memory.query ?? "");
  const [confirmClear, setConfirmClear] = useState(false);

  const facts = snapshot.memory.facts ?? [];
  const retrievedFacts = snapshot.memory.retrievedFacts ?? [];
  const recentHistory = snapshot.memory.recentHistory ?? [];
  const accuracy = snapshot.memory.retrievalAccuracyPercent;

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onSearchMemory) {
      await onSearchMemory(searchQuery);
    }
  }

  async function handleConfirmClear() {
    if (!onClearMemory) return;
    await onClearMemory();
    setConfirmClear(false);
    setSearchQuery("");
  }

  return (
    <section
      aria-label="Memory overview"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Memory"
        description="Live durable facts, six-message episodic context, and semantic vector recall backed by Postgres and pgvector."
      />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <MemoryCard memory={snapshot.memory} />
        <Panel title="Retrieval quality" description="Semantic recall health">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-success/10 font-mono text-xl font-semibold text-success">
              {accuracy}%
            </span>
            <div>
              <p className="text-sm font-semibold">Top-three accuracy</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {retrievedFacts.length > 0
                  ? `Top semantic match computed across ${facts.length} stored facts.`
                  : "Run a recall search or send a prompt to inspect semantic match scores."}
              </p>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface-soft p-3 text-xs text-muted-foreground">
            <Database
              className="h-4 w-4 shrink-0 text-primary-soft"
              aria-hidden="true"
            />
            <span>
              {snapshot.memory.factCount} durable facts with{" "}
              {snapshot.memory.episodicMessageCount} episodic turns available.
            </span>
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricCard metric={metricById(snapshot.metrics, "memory")} />
          <MetricCard metric={metricById(snapshot.metrics, "retrieval")} />
        </div>
        <ModelCard model={snapshot.model} />
      </div>

      {onSearchMemory ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel
            title="Semantic Vector Search"
            description="Query 2048-dim pgvector embeddings stored in memory_facts"
            action={
              onClearMemory && snapshot.memory.factCount + snapshot.session.messageCount > 0 ? (
                confirmClear ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      className="min-h-9 px-3 text-xs"
                      disabled={memoryBusy}
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="secondary"
                      className="min-h-9 border-danger/40 bg-danger/15 px-3 text-xs text-danger hover:bg-danger/25"
                      disabled={memoryBusy}
                      onClick={handleConfirmClear}
                    >
                      Confirm clear
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    className="min-h-9 shrink-0 whitespace-nowrap px-3 text-xs text-muted-foreground hover:text-danger"
                    disabled={memoryBusy}
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear memory
                  </Button>
                )
              ) : null
            }
          >
            <search>
              <form onSubmit={handleSearch} className="flex gap-2">
                <label htmlFor="memory-search-input" className="visually-hidden">
                  Search semantic memory
                </label>
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    id="memory-search-input"
                    name="q"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Test semantic recall query..."
                    autoComplete="off"
                    spellCheck={false}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-soft pr-3 pl-9 text-sm text-foreground placeholder:text-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
                  />
                </div>
                <Button type="submit" variant="secondary" disabled={memoryBusy}>
                  Match
                </Button>
              </form>
            </search>

            {snapshot.memory.retrievalError ? (
              <p role="alert" className="mt-3 text-xs text-danger">
                {snapshot.memory.retrievalError}
              </p>
            ) : null}

            <div className="mt-4 space-y-2">
              {retrievedFacts.length > 0 ? (
                retrievedFacts.map((fact) => (
                  <div
                    key={`ret-${fact.id}`}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-amber/30 bg-amber/8 px-3.5 py-2.5"
                  >
                    <p className="text-xs leading-5 text-foreground">{fact.fact}</p>
                    <span className="shrink-0 font-mono text-[11px] text-amber">
                      d={fact.distance.toFixed(3)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="rounded-2xl border border-border bg-surface-soft px-3.5 py-3 text-xs text-muted-foreground">
                  {facts.length === 0
                    ? "No stored facts yet. Send a message so background fact extraction populates pgvector."
                    : "Enter a query above and click Match to inspect nearest vector matches."}
                </p>
              )}
            </div>
          </Panel>

          <Panel
            title="Stored Facts & Episodic Window"
            description={`${facts.length} durable facts · ${recentHistory.length} recent turns injected into prompt context`}
          >
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {facts.length === 0 && recentHistory.length === 0 ? (
                <p className="rounded-2xl border border-border bg-surface-soft px-3.5 py-3 text-xs text-muted-foreground">
                  Postgres tables are ready and empty.
                </p>
              ) : null}
              {facts.map((fact) => (
                <div
                  key={`fact-${fact.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-soft px-3.5 py-2.5"
                >
                  <span className="text-xs leading-5 text-foreground">
                    {fact.fact}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-subtle">
                    #{fact.id}
                  </span>
                </div>
              ))}
              {recentHistory.length > 0 ? (
                <div className="pt-2">
                  <p className="mb-1.5 font-mono text-[10px] tracking-[0.14em] text-muted-foreground">
                    RECENT EPISODIC WINDOW ({recentHistory.length})
                  </p>
                  <div className="space-y-1.5">
                    {recentHistory.map((item, index) => (
                      <p
                        key={`hist-${index}`}
                        className="truncate rounded-xl border border-border/70 bg-surface-soft px-3 py-1.5 text-xs text-muted-foreground"
                      >
                        <strong className="font-semibold text-foreground/90">
                          {item.role === "user" ? "You" : "RUA"}:
                        </strong>{" "}
                        {item.content}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </Panel>
        </div>
      ) : null}
    </section>
  );
}

function AnalyticsDestination({ snapshot }: { snapshot: DashboardSnapshot }) {
  const messageMetric = metricById(snapshot.metrics, "messages");
  const latencyMetric = metricById(snapshot.metrics, "latency");
  const p50 = snapshot.session.p50LatencySeconds ?? snapshot.session.averageLatencySeconds;
  const p95 = snapshot.session.p95LatencySeconds ?? snapshot.session.averageLatencySeconds;

  return (
    <section
      aria-label="Analytics overview"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Analytics"
        description="Operational signals for message volume, live turn latency, token budget, and semantic memory growth."
      />
      <MetricGrid metrics={snapshot.metrics} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Message volume" description="Recorded conversation trend">
          <ActivityChart label="Messages" points={messageMetric.points} />
          <p className="mt-3 text-xs text-muted-foreground">
            {messageMetric.value > 0
              ? `${messageMetric.value} messages persisted (${messageMetric.status ?? "active window"}).`
              : "No turns persisted yet in this workspace."}
          </p>
        </Panel>
        <Panel title="Response latency" description="Measured turn latency">
          <LatencyChart points={latencyMetric.points} />
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>p50 {p50}s</span>
            <span>p95 {p95}s</span>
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
  tone = "default",
}: {
  icon: typeof Palette;
  label: string;
  value: string;
  description: string;
  tone?: "default" | "success" | "warning";
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border py-4 last:border-b-0">
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
          tone === "success"
            ? "bg-success/12 text-success"
            : tone === "warning"
              ? "bg-amber/12 text-amber"
              : "bg-primary/12 text-primary-soft",
        )}
      >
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

function SettingsDestination({
  snapshot,
  onRefreshDashboard,
  hasStoredToken = false,
  onSaveToken,
}: {
  snapshot: DashboardSnapshot;
  onRefreshDashboard?: () => Promise<void>;
  hasStoredToken?: boolean;
  onSaveToken?: (token: string) => Promise<void>;
}) {
  const [tokenInput, setTokenInput] = useState("");
  const [savingToken, setSavingToken] = useState(false);

  const settings = snapshot.settings;
  const dataSourceLabel = settings
    ? settings.postgresOnline
      ? "Postgres + pgvector"
      : "Database offline"
    : "Deterministic prototype";

  const nimStatus = settings
    ? settings.nvidiaConfigured
      ? "Connected"
      : "Key missing"
    : "Standby";

  const searchStatus = settings
    ? settings.webSearchConfigured
      ? "Enabled (Context.dev)"
      : "Key missing"
    : "Standby";

  async function handleTokenSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onSaveToken) return;
    setSavingToken(true);
    try {
      await onSaveToken(tokenInput);
      setTokenInput("");
    } finally {
      setSavingToken(false);
    }
  }

  return (
    <section
      aria-label="Settings"
      className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8"
    >
      <DestinationHeader
        title="Settings"
        description="Runtime telemetry, model connectivity, and access configuration for this RUA workspace."
      />
      <Panel
        title="Interface preferences"
        description="Connected runtime configuration"
        action={
          onRefreshDashboard ? (
            <Button
              variant="secondary"
              className="min-h-9 px-3 text-xs"
              onClick={() => void onRefreshDashboard()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          ) : null
        }
      >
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
          value={dataSourceLabel}
          tone={settings?.postgresOnline ? "success" : "default"}
          description={`Storage backend: ${snapshot.model.embeddingModel ?? "nvidia/nemotron-3.5-embed-1b"} (${snapshot.model.embeddingDimensions ?? 2048}-dim embeddings).`}
        />
        <SettingRow
          icon={Activity}
          label="NVIDIA NIM Inference"
          value={nimStatus}
          tone={settings?.nvidiaConfigured ? "success" : "warning"}
          description={`Active chat model: ${snapshot.model.name}.`}
        />
        <SettingRow
          icon={Globe}
          label="Live Web Search"
          value={searchStatus}
          tone={settings?.webSearchConfigured ? "success" : "warning"}
          description="Tool-call integration for current external facts via plugins/tools.py."
        />
        <SettingRow
          icon={Sparkles}
          label="Assistant session"
          value="Always on"
          description="RUA remains active continuously without an application shutdown control."
        />
      </Panel>

      {onSaveToken ? (
        <Panel
          title="Owner Access Token"
          description={
            settings?.authRequired
              ? "Server requires X-RUA-Token for protected API routes."
              : "Optional access token stored locally in this browser."
          }
          className="mt-4"
        >
          <form onSubmit={handleTokenSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="settings-access-token" className="visually-hidden">
              RUA Access Token
            </label>
            <div className="relative flex-1">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="settings-access-token"
                name="token"
                type="password"
                autoComplete="current-password"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                placeholder={
                  hasStoredToken
                    ? "Enter replacement access token..."
                    : "Enter RUA_ACCESS_TOKEN if configured..."
                }
                className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-soft pr-3 pl-9 text-sm text-foreground placeholder:text-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
              />
            </div>
            <Button type="submit" disabled={savingToken || !tokenInput.trim()}>
              {savingToken ? "Saving..." : "Apply token"}
            </Button>
            {hasStoredToken ? (
              <Button
                type="button"
                variant="secondary"
                disabled={savingToken}
                onClick={() => void onSaveToken("")}
              >
                Clear token
              </Button>
            ) : null}
          </form>
        </Panel>
      ) : null}
    </section>
  );
}

export function DashboardView({
  snapshot,
  destination,
  onSendMessage,
  isLoading,
  isOffline,
  conversationError,
  onSearchMemory,
  onClearMemory,
  onRefreshDashboard,
  memoryBusy,
  hasStoredToken,
  onSaveToken,
}: DashboardViewProps) {
  switch (destination) {
    case "memory":
      return (
        <MemoryDestination
          snapshot={snapshot}
          onSearchMemory={onSearchMemory}
          onClearMemory={onClearMemory}
          memoryBusy={memoryBusy}
        />
      );
    case "analytics":
      return <AnalyticsDestination snapshot={snapshot} />;
    case "settings":
      return (
        <SettingsDestination
          snapshot={snapshot}
          onRefreshDashboard={onRefreshDashboard}
          hasStoredToken={hasStoredToken}
          onSaveToken={onSaveToken}
        />
      );
    case "conversation":
    default:
      return (
        <ConversationDestination
          snapshot={snapshot}
          onSendMessage={onSendMessage}
          isLoading={isLoading}
          isOffline={isOffline}
          conversationError={conversationError}
        />
      );
  }
}
