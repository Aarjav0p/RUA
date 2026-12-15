import {
  Activity,
  Database,
  Globe,
  KeyRound,
  LocateFixed,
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
import { ActivityChart } from "@/components/intelligence/ActivityChart";
import { LatencyChart } from "@/components/intelligence/LatencyChart";
import { MemoryCard } from "@/components/intelligence/MemoryCard";
import { ModelCard } from "@/components/intelligence/ModelCard";
import { Button } from "@/components/primitives/Button";
import { Panel } from "@/components/primitives/Panel";
import { cn } from "@/lib/cn";
import {
  getBrowserTimezone,
  type ClientLocationState,
  type GeolocationStatus,
} from "@/lib/location";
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
  locationState?: ClientLocationState;
  onToggleLocation?: () => void;
  onRefreshLocation?: () => void;
  onDisableLocation?: () => void;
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
    <header className="mb-5 border-b border-border pb-4">
      <p className="font-mono text-[9px] tracking-[0.18em] text-primary-soft">
        RUA / OPERATIONS
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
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
  locationStatus,
  onToggleLocation,
}: {
  snapshot: DashboardSnapshot;
  onSendMessage?: (message: string) => void;
  isLoading?: boolean;
  isOffline?: boolean;
  conversationError?: string | null;
  locationStatus?: GeolocationStatus;
  onToggleLocation?: () => void;
}) {
  return (
    <div className="min-h-full">
      <ConversationPanel
        messages={snapshot.messages}
        assistantState={snapshot.session.assistantState}
        onSend={onSendMessage}
        isLoading={isLoading}
        isOffline={isOffline}
        errorMessage={conversationError}
        locationStatus={locationStatus}
        onToggleLocation={onToggleLocation}
      />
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
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <DestinationHeader
        title="Memory"
        description="Live durable facts, six-message episodic context, and semantic vector recall backed by Postgres and pgvector."
      />
      <div className="grid gap-3 xl:grid-cols-[1fr_1fr_1.15fr]">
        <MemoryCard memory={snapshot.memory} />
        <Panel title="Retrieval quality" description="Semantic recall health">
          <div className="flex items-center gap-3">
            <span className="grid h-14 w-14 place-items-center rounded-[var(--radius-control)] border border-success/25 bg-success/10 font-mono text-xl font-semibold tabular-nums text-success">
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
          <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-control)] bg-surface-soft p-3 text-xs text-muted-foreground">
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
        <ModelCard model={snapshot.model} />
      </div>

      {onSearchMemory ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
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
                    className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] border border-attention/30 bg-attention/8 px-3.5 py-2.5"
                  >
                    <p className="text-xs leading-5 text-foreground">{fact.fact}</p>
                    <span className="shrink-0 font-mono text-[11px] text-attention">
                      d={fact.distance.toFixed(3)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="rounded-[var(--radius-control)] border border-border bg-surface-soft px-3.5 py-3 text-xs text-muted-foreground">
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
                <p className="rounded-[var(--radius-control)] border border-border bg-surface-soft px-3.5 py-3 text-xs text-muted-foreground">
                  Postgres tables are ready and empty.
                </p>
              ) : null}
              {facts.map((fact) => (
                <div
                  key={`fact-${fact.id}`}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface-soft px-3.5 py-2.5"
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
                        className="rounded-[10px] border border-border/70 bg-surface-soft px-3 py-1.5 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]"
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
  const tokenMetric = metricById(snapshot.metrics, "tokens");
  const p50 = snapshot.session.p50LatencySeconds ?? snapshot.session.averageLatencySeconds;
  const p95 = snapshot.session.p95LatencySeconds ?? snapshot.session.averageLatencySeconds;
  const sourceTimestamp = snapshot.messages.at(-1)?.createdAt;
  const sourceLabel = sourceTimestamp
    ? `Last activity ${new Date(sourceTimestamp).toLocaleString()}`
    : "Live workspace snapshot";

  return (
    <section
      aria-label="Analytics overview"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <DestinationHeader
        title="Analytics"
        description="Operational signals for message volume, live turn latency, token budget, and semantic memory growth."
      />
      <div className="mb-3 flex items-center justify-between gap-3 border-y border-border py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-subtle">
        <span>Source: live workspace</span>
        <span>{sourceLabel}</span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Message volume" description="Recorded conversation trend">
          <div className="grid gap-3 sm:grid-cols-[7rem_1fr] sm:items-center">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle">
                Messages
              </p>
              <p className="font-mono text-3xl font-semibold tabular-nums tracking-[-0.05em]">
                {messageMetric.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {messageMetric.value > 0
                  ? messageMetric.status ?? "active window"
                  : "No turns persisted yet"}
              </p>
            </div>
            <ActivityChart label="Messages" points={messageMetric.points} />
          </div>
        </Panel>
        <Panel title="Response latency" description="Measured turn latency">
          <div className="grid gap-3 sm:grid-cols-[7rem_1fr] sm:items-center">
            <div className="space-y-2">
              <p className="font-mono text-3xl font-semibold tabular-nums tracking-[-0.05em] text-attention">
                {latencyMetric.value}s
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                p50 {p50}s · p95 {p95}s
              </p>
            </div>
            <LatencyChart points={latencyMetric.points} />
          </div>
        </Panel>
        <Panel
          title="Context and tokens"
          description="Model budget telemetry"
          className="lg:col-span-2"
        >
          <div className="grid gap-3 sm:grid-cols-[7rem_1fr] sm:items-center">
            <div>
              <p className="font-mono text-3xl font-semibold tabular-nums tracking-[-0.05em]">
                {tokenMetric.value.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Tokens in active context</p>
            </div>
            <ActivityChart label="Context tokens" points={tokenMetric.points} />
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
  locationState = { status: "not_shared" },
  onRefreshLocation,
  onDisableLocation,
}: {
  snapshot: DashboardSnapshot;
  onRefreshDashboard?: () => Promise<void>;
  hasStoredToken?: boolean;
  onSaveToken?: (token: string) => Promise<void>;
  locationState?: ClientLocationState;
  onRefreshLocation?: () => void;
  onDisableLocation?: () => void;
}) {
  const [tokenInput, setTokenInput] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const browserTimezone = getBrowserTimezone();

  const locationStatusLabel =
    locationState.status === "granted" &&
    typeof locationState.latitude === "number" &&
    typeof locationState.longitude === "number"
      ? `Shared (${locationState.latitude.toFixed(2)}, ${locationState.longitude.toFixed(2)})`
      : locationState.status === "requesting"
        ? "Requesting..."
        : locationState.status === "denied"
          ? "Blocked in browser"
          : locationState.status === "unavailable" || locationState.status === "error"
            ? "Unavailable"
            : "Not shared";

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
      className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8"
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
          value="Focused Chat"
          description="The visual system uses the approved minimal conversation language."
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

      <Panel
        title="Location & Timezone"
        description="Client-side context sent with each turn so RUA stays accurate regardless of where the host server runs."
        className="mt-4"
      >
        <SettingRow
          icon={LocateFixed}
          label="Browser geolocation"
          value={locationStatusLabel}
          tone={
            locationState.status === "granted"
              ? "success"
              : locationState.status === "denied"
                ? "warning"
                : "default"
          }
          description={
            locationState.errorMessage ??
            `Timezone sent automatically: ${browserTimezone ?? "Unavailable"}. Precise browser coordinates are reverse-geocoded to your city only when you share location.`
          }
        />
        {onRefreshLocation ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={locationState.status === "requesting"}
              onClick={onRefreshLocation}
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              {locationState.status === "granted"
                ? "Refresh location"
                : locationState.status === "requesting"
                  ? "Requesting..."
                  : "Share precise location"}
            </Button>
            {locationState.status === "granted" && onDisableLocation ? (
              <Button
                type="button"
                variant="ghost"
                onClick={onDisableLocation}
              >
                Disable sharing
              </Button>
            ) : null}
          </div>
        ) : null}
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
  locationState,
  onToggleLocation,
  onRefreshLocation,
  onDisableLocation,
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
          locationState={locationState}
          onRefreshLocation={onRefreshLocation}
          onDisableLocation={onDisableLocation}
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
          locationStatus={locationState?.status}
          onToggleLocation={onToggleLocation}
        />
      );
  }
}
