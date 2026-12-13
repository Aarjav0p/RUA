import { KeyRound } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { DashboardView } from "@/components/dashboard/DashboardView";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/primitives/Button";
import { Panel } from "@/components/primitives/Panel";
import {
  ApiError,
  clearMemory,
  fetchDashboard,
  fetchMemory,
  getStoredToken,
  setStoredToken,
  streamChat,
} from "@/lib/api";
import type {
  AssistantState,
  ChatMessage,
  DashboardDestination,
  DashboardSnapshot,
} from "@/types/dashboard";

const IntelligenceRail = lazy(() =>
  import("@/components/intelligence").then((module) => ({
    default: module.IntelligenceRail,
  })),
);

const INITIAL_SNAPSHOT: DashboardSnapshot = {
  messages: [],
  metrics: [
    { id: "messages", label: "Messages", value: 0, delta: 0, points: [0], status: "0 this session" },
    { id: "latency", label: "Avg. latency", value: 0, delta: 0, points: [0], status: "Awaiting live turn" },
    { id: "tokens", label: "Tokens used", value: 0, delta: 0, points: [0], status: "0% context window" },
    { id: "memory", label: "Durable facts", value: 0, delta: 0, points: [0], status: "0 in last 7d" },
    { id: "uptime", label: "Session uptime", value: 0, delta: 0, points: [0], status: "Connecting" },
    { id: "retrieval", label: "Retrieval match", value: 0, delta: 0, points: [0], status: "Semantic recall ready" },
  ],
  session: {
    assistantState: "idle",
    messageCount: 0,
    averageLatencySeconds: 0,
    p50LatencySeconds: 0,
    p95LatencySeconds: 0,
    uptimeHours: 0,
    uptimeSeconds: 0,
  },
  memory: {
    factCount: 0,
    episodicMessageCount: 0,
    growthPercent: 0,
    retrievalAccuracyPercent: 0,
    facts: [],
    retrievedFacts: [],
    recentHistory: [],
    query: null,
  },
  model: {
    name: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    embeddingModel: "nvidia/nemotron-3.5-embed-1b",
    embeddingDimensions: 2048,
    contextUsed: 0,
    contextLimit: 131072,
    tokenCount: 0,
  },
};

export function App() {
  const [destination, setDestination] =
    useState<DashboardDestination>("conversation");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(INITIAL_SNAPSHOT);
  const [isLoading, setIsLoading] = useState(true);
  const [assistantState, setAssistantState] = useState<AssistantState>("idle");
  const [conversationError, setConversationError] = useState<string | null>(
    null,
  );
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [hasStoredToken, setHasStoredToken] = useState(() =>
    Boolean(getStoredToken()),
  );
  const factRefreshTimerRef = useRef<number | null>(null);

  const loadDashboard = useCallback(
    async (options?: { signal?: AbortSignal; background?: boolean }) => {
      try {
        const next = await fetchDashboard(options?.signal);
        setSnapshot(next);
        setAssistantState(next.session.assistantState);
        setConversationError(null);
        setAuthRequired(false);
        setAuthError(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (error instanceof ApiError && error.authRequired) {
          setAuthRequired(true);
          setAuthError(error.message);
          setAssistantState("offline");
          return;
        }
        if (options?.background) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Unable to reach the RUA backend server.";
        setConversationError(message);
        setAssistantState("offline");
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard({ signal: controller.signal });
    return () => {
      controller.abort();
      if (factRefreshTimerRef.current !== null) {
        window.clearTimeout(factRefreshTimerRef.current);
      }
    };
  }, [loadDashboard]);

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const prompt = rawText.trim();
      if (
        !prompt ||
        assistantState === "thinking" ||
        assistantState === "replying" ||
        assistantState === "offline"
      ) {
        return;
      }

      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      const userMessage: ChatMessage = {
        id: `local-user-${now}`,
        role: "user",
        content: prompt,
        createdAt,
        timestamp: "",
      };
      const assistantId = `local-assistant-${now}`;
      const placeholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        reasoning: "",
        createdAt,
        timestamp: "",
        isStreaming: true,
        isThinkingStreaming: true,
      };

      setSnapshot((current) => ({
        ...current,
        messages: [...current.messages, userMessage, placeholder],
      }));
      setAssistantState("thinking");
      setConversationError(null);

      try {
        await streamChat(prompt, {
          onThinkingDelta: (delta) => {
            setAssistantState("thinking");
            setSnapshot((current) => ({
              ...current,
              messages: current.messages.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      reasoning: `${msg.reasoning ?? ""}${delta}`,
                      isThinkingStreaming: true,
                    }
                  : msg,
              ),
            }));
          },
          onContentDelta: (delta) => {
            setAssistantState("replying");
            setSnapshot((current) => ({
              ...current,
              messages: current.messages.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: `${msg.content}${delta}`,
                      isThinkingStreaming: false,
                    }
                  : msg,
              ),
            }));
          },
          onDone: (result) => {
            setSnapshot((current) => ({
              ...current,
              messages: current.messages.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: result.reply,
                      reasoning: result.thinking ?? msg.reasoning ?? null,
                      isStreaming: false,
                      isThinkingStreaming: false,
                    }
                  : msg,
              ),
            }));
            setAssistantState("idle");

            void loadDashboard({ background: true });
            if (factRefreshTimerRef.current !== null) {
              window.clearTimeout(factRefreshTimerRef.current);
            }
            factRefreshTimerRef.current = window.setTimeout(() => {
              void loadDashboard({ background: true });
            }, 1800);
          },
          onError: (errorMsg) => {
            setConversationError(errorMsg);
            setSnapshot((current) => ({
              ...current,
              messages: current.messages.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: errorMsg,
                      reasoning: null,
                      isStreaming: false,
                      isThinkingStreaming: false,
                      isError: true,
                    }
                  : msg,
              ),
            }));
            setAssistantState("idle");
          },
        });
      } catch (error) {
        if (error instanceof ApiError && error.authRequired) {
          setAuthRequired(true);
          setAuthError(error.message);
          setAssistantState("offline");
          return;
        }
        const errorText =
          error instanceof Error ? error.message : "Failed to reach RUA server.";
        setConversationError(errorText);
        setSnapshot((current) => ({
          ...current,
          messages: current.messages.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: errorText,
                  reasoning: null,
                  isStreaming: false,
                  isThinkingStreaming: false,
                  isError: true,
                }
              : msg,
          ),
        }));
        setAssistantState("idle");
      }
    },
    [assistantState, loadDashboard],
  );

  const handleSearchMemory = useCallback(async (query: string) => {
    setMemoryBusy(true);
    try {
      const result = await fetchMemory({
        query,
        includeRetrieval: true,
      });
      setSnapshot((current) => ({
        ...current,
        memory: {
          ...current.memory,
          factCount: result.facts.length,
          episodicMessageCount: result.recent_history.length,
          facts: result.facts,
          retrievedFacts: result.retrieved_facts,
          retrievalError: result.retrieval_error,
          recentHistory: result.recent_history,
          query: result.query,
        },
      }));
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Memory lookup failed.";
      setSnapshot((current) => ({
        ...current,
        memory: {
          ...current.memory,
          retrievalError: msg,
        },
      }));
    } finally {
      setMemoryBusy(false);
    }
  }, []);

  const handleClearMemory = useCallback(async () => {
    setMemoryBusy(true);
    try {
      await clearMemory();
      await loadDashboard();
    } finally {
      setMemoryBusy(false);
    }
  }, [loadDashboard]);

  const handleSaveToken = useCallback(
    async (token: string) => {
      setStoredToken(token);
      setHasStoredToken(Boolean(token.trim()));
      setIsLoading(true);
      await loadDashboard();
    },
    [loadDashboard],
  );

  async function handleUnlockSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tokenInput.trim()) return;
    await handleSaveToken(tokenInput);
    setTokenInput("");
  }

  const liveSnapshot: DashboardSnapshot = {
    ...snapshot,
    session: {
      ...snapshot.session,
      assistantState,
    },
  };

  return (
    <AppShell
      assistantState={assistantState}
      uptimeHours={liveSnapshot.session.uptimeHours}
      uptimeSeconds={liveSnapshot.session.uptimeSeconds}
      destination={destination}
      onDestinationChange={setDestination}
      conversation={
        authRequired ? (
          <section
            aria-label="Unlock RUA"
            className="mx-auto flex min-h-full max-w-md items-center px-4 py-12"
          >
            <Panel
              title="Owner Access Required"
              description="Enter your configured RUA_ACCESS_TOKEN to unlock this instance."
              className="w-full"
            >
              <form onSubmit={handleUnlockSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="unlock-token"
                    className="mb-1.5 block text-xs font-medium text-muted-foreground"
                  >
                    Access token
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      id="unlock-token"
                      name="token"
                      type="password"
                      required
                      autoComplete="current-password"
                      aria-invalid={authError ? "true" : undefined}
                      value={tokenInput}
                      onChange={(event) => setTokenInput(event.target.value)}
                      placeholder="Enter RUA_ACCESS_TOKEN"
                      className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-soft pr-3 pl-9 text-sm text-foreground placeholder:text-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
                    />
                  </div>
                </div>
                {authError ? (
                  <p role="alert" className="text-xs text-danger">
                    {authError}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!tokenInput.trim()}
                >
                  Unlock RUA
                </Button>
              </form>
            </Panel>
          </section>
        ) : (
          <DashboardView
            snapshot={liveSnapshot}
            destination={destination}
            onSendMessage={handleSendMessage}
            isLoading={isLoading}
            isOffline={assistantState === "offline"}
            conversationError={conversationError}
            onSearchMemory={handleSearchMemory}
            onClearMemory={handleClearMemory}
            onRefreshDashboard={() => loadDashboard()}
            memoryBusy={memoryBusy}
            hasStoredToken={hasStoredToken}
            onSaveToken={handleSaveToken}
          />
        )
      }
      intelligence={
        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-[var(--radius-card)] border border-border bg-surface-soft" />
          }
        >
          <IntelligenceRail snapshot={liveSnapshot} />
        </Suspense>
      }
    />
  );
}
