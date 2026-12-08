import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Brain,
  Cpu,
  History,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { cn } from "@/lib/utils";
import type { MemorySnapshot, ServerHealth } from "@/types";

interface MemoryDrawerProps {
  open: boolean;
  onClose: () => void;
  memory: MemorySnapshot | null;
  health: ServerHealth | null;
  isLoading: boolean;
  onRefresh: (query?: string) => void;
  onClear: () => Promise<void>;
}

export function MemoryDrawer({
  open,
  onClose,
  memory,
  health,
  isLoading,
  onRefresh,
  onClear,
}: MemoryDrawerProps) {
  const isDesktop = useIsDesktop();
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!isDesktop) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      closeButtonRef.current?.focus();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (!isDesktop) {
        previousFocusRef.current?.focus();
      }
    };
  }, [open, isDesktop, onClose]);

  if (!open) {
    return null;
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onRefresh(searchQuery);
  }

  async function handleClear() {
    setIsClearing(true);
    setClearError(null);
    try {
      await onClear();
      setConfirmClear(false);
    } catch (err) {
      setClearError(
        err instanceof Error ? err.message : "Could not clear memory."
      );
    } finally {
      setIsClearing(false);
    }
  }

  const facts = memory?.facts ?? [];
  const retrieved = memory?.retrieved_facts ?? [];
  const recentHistory = memory?.recent_history ?? [];

  const panel = (
    <aside
      id="memory-drawer"
      role={!isDesktop ? "dialog" : undefined}
      aria-modal={!isDesktop ? true : undefined}
      aria-label="Memory Inspector"
      className={cn(
        "flex h-full flex-col border-l border-border bg-card text-card-foreground",
        isDesktop
          ? "rua-drawer-fade w-88 shrink-0 xl:w-96"
          : "rua-drawer-enter fixed inset-y-0 right-0 z-50 h-dvh w-[min(22rem,88dvw)] shadow-xl"
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2">
          <Brain
            className="h-4 w-4 text-[var(--accent-orange)]"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold tracking-tight">
            Memory Inspector
          </h2>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onRefresh(searchQuery)}
            aria-label="Refresh memory"
            title="Refresh memory"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                isLoading && "motion-safe:animate-spin"
              )}
              aria-hidden="true"
            />
          </Button>
          <Button
            ref={closeButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close memory inspector"
            title="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="border-b border-border px-4 py-3">
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <label htmlFor="memory-recall-query" className="sr-only">
            Test semantic recall query
          </label>
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="memory-recall-query"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Test semantic recall..."
              className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary" className="h-9">
            Match
          </Button>
        </form>
      </div>

      <div className="rua-scroller flex-1 overflow-y-auto overscroll-contain p-4">
        <Tabs defaultValue="facts">
          <TabsList>
            <TabsTrigger value="facts">
              <span className="tabular-nums">Facts ({facts.length})</span>
            </TabsTrigger>
            <TabsTrigger value="context">
              <span className="tabular-nums">Context ({recentHistory.length})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="facts" className="space-y-4">
            {memory?.retrieval_error && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 p-2.5 text-xs leading-relaxed text-[var(--destructive-text)]"
              >
                Semantic lookup unavailable: {memory.retrieval_error}
              </div>
            )}

            {retrieved.length > 0 && (
              <section
                aria-label="Retrieved semantic facts"
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-orange-text)]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Retrieved Context
                  </span>
                  {memory?.query && (
                    <span className="max-w-[10rem] truncate text-xs text-muted-foreground">
                      “{memory.query}”
                    </span>
                  )}
                </div>

                <ul className="space-y-2">
                  {retrieved.map((item) => (
                    <li
                      key={`ret-${item.id}`}
                      className="rounded-xl border border-[var(--accent-orange)]/40 bg-[var(--accent-orange)]/10 p-3 text-xs leading-relaxed text-foreground"
                    >
                      <p className="[overflow-wrap:anywhere]">{item.fact}</p>
                      {typeof item.distance === "number" && (
                        <p className="mt-1.5 font-mono text-xs text-[var(--accent-orange-text)] tabular-nums">
                          distance: {item.distance.toFixed(4)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="Stored durable facts" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  Stored in Postgres
                </span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {facts.length} total
                </span>
              </div>

              {facts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs leading-relaxed text-muted-foreground">
                  No durable personal facts stored yet. Mention preferences, projects, or goals in chat and RUA will remember them automatically.
                </div>
              ) : (
                <ul className="space-y-2">
                  {facts.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-border bg-secondary/70 p-3 text-xs leading-relaxed"
                    >
                      <p className="text-foreground [overflow-wrap:anywhere]">
                        {item.fact}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-xs text-muted-foreground tabular-nums">
                        <span>#{item.id}</span>
                        {item.created_at && <span>{item.created_at}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </TabsContent>

          <TabsContent value="context" className="space-y-4">
            <section aria-label="Recent episodic messages" className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Episodic Window (Last 6)</span>
              </div>

              {recentHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No recent messages recorded yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {recentHistory.map((item, idx) => (
                    <li
                      key={`${item.role}-${idx}`}
                      className="rounded-xl border border-border bg-secondary/70 p-3 text-xs"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <Badge
                          variant={item.role === "assistant" ? "outline" : "secondary"}
                          className="h-5 px-2 text-xs font-semibold uppercase"
                        >
                          {item.role}
                        </Badge>
                      </div>
                      <p className="line-clamp-4 leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                        {item.content}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {health && (
              <section
                aria-label="Runtime configuration"
                className="space-y-2 rounded-xl border border-border bg-secondary/60 p-3 text-xs"
              >
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Cpu
                    className="h-3.5 w-3.5 text-[var(--primary-soft)]"
                    aria-hidden="true"
                  />
                  <span>Runtime</span>
                </div>
                <dl className="space-y-1.5 font-mono text-xs">
                  <div className="flex flex-col">
                    <dt className="font-sans text-muted-foreground">Model</dt>
                    <dd className="truncate text-foreground" title={health.model}>
                      {health.model}
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="font-sans text-muted-foreground">
                      Embeddings
                    </dt>
                    <dd
                      className="truncate text-foreground"
                      title={health.embedding_model}
                    >
                      {health.embedding_model}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <dt className="font-sans text-muted-foreground">API Key</dt>
                    <dd
                      className={
                        health.api_key_configured
                          ? "text-[var(--primary-soft)]"
                          : "text-[var(--destructive-text)]"
                      }
                    >
                      {health.api_key_configured ? "Configured" : "Missing"}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <div className="shrink-0 border-t border-border p-3">
        {confirmClear ? (
          <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3">
            <p className="text-xs leading-relaxed text-foreground">
              Delete every message and durable fact? This cannot be undone.
            </p>
            {clearError && (
              <p role="alert" className="text-xs text-[var(--destructive-text)]">
                {clearError}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleClear}
                disabled={isClearing}
                className="h-8 flex-1"
              >
                {isClearing ? "Clearing..." : "Delete everything"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setConfirmClear(false);
                  setClearError(null);
                }}
                disabled={isClearing}
                className="h-8 flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmClear(true)}
            disabled={isClearing}
            className="h-9 w-full gap-2 text-[var(--destructive-text)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear all memory
          </Button>
        )}
      </div>
    </aside>
  );

  if (isDesktop) {
    return panel;
  }

  return (
    <div className="fixed inset-0 z-40">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="rua-backdrop-enter fixed inset-0 bg-black/60"
      />
      {panel}
    </div>
  );
}
