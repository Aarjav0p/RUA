import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { DashboardView } from "@/components/dashboard/DashboardView";
import { AppShell } from "@/components/layout/AppShell";
import { UnlockScreen } from "@/components/UnlockScreen";
import {
  ApiError,
  clearMemory,
  fetchDashboard,
  fetchMemory,
  getStoredToken,
  setStoredToken,
  streamChat,
  wasLoggedOut,
} from "@/lib/api";
import {
  buildChatClientContext,
  getLocationSharingPreference,
  queryGeolocationPermission,
  requestBrowserLocation,
  setLocationSharingPreference,
  type ClientLocationState,
} from "@/lib/location";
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
  const [locked, setLocked] = useState(
    () => Boolean(getStoredToken()) || wasLoggedOut(),
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [hasStoredToken, setHasStoredToken] = useState(() =>
    Boolean(getStoredToken()),
  );
  const initialLockedRef = useRef(locked);
  const [locationState, setLocationState] = useState<ClientLocationState>({
    status: "not_shared",
  });
  const locationStateRef = useRef<ClientLocationState>(locationState);
  locationStateRef.current = locationState;
  const factRefreshTimerRef = useRef<number | null>(null);

  const lockForAuthFailure = useCallback((hadToken: boolean) => {
    if (hadToken) setStoredToken("");
    setHasStoredToken(false);
    setLocked(true);
    setAuthError(hadToken ? "That token was not accepted." : null);
    setAssistantState("offline");
  }, []);

  const loadDashboard = useCallback(
    async (options?: {
      signal?: AbortSignal;
      background?: boolean;
    }): Promise<boolean> => {
      try {
        const next = await fetchDashboard(options?.signal);
        setSnapshot(next);
        setAssistantState(next.session.assistantState);
        setConversationError(null);
        setLocked(false);
        setAuthError(null);
        return true;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return false;
        }
        if (error instanceof ApiError && error.authRequired) {
          lockForAuthFailure(Boolean(getStoredToken()));
          return false;
        }
        if (options?.background) {
          return false;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Unable to reach the RUA backend server.";
        setConversationError(message);
        setAssistantState("offline");
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [lockForAuthFailure],
  );

  useEffect(() => {
    if (initialLockedRef.current) {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadDashboard({ signal: controller.signal });
    return () => {
      controller.abort();
      if (factRefreshTimerRef.current !== null) {
        window.clearTimeout(factRefreshTimerRef.current);
      }
    };
  }, [loadDashboard]);

  useEffect(() => {
    let active = true;
    async function syncInitialLocation() {
      const pref = getLocationSharingPreference();
      if (pref === "disabled") return;
      const perm = await queryGeolocationPermission();
      if (!active) return;
      if (perm === "denied") {
        setLocationState({
          status: "denied",
          errorMessage: "Location permission was denied in your browser.",
        });
        return;
      }
      if (perm === "granted" || (perm === null && pref === "enabled")) {
        const next = await requestBrowserLocation();
        if (active) {
          setLocationState(next);
        }
      }
    }
    void syncInitialLocation();
    return () => {
      active = false;
    };
  }, []);

  const handleRequestLocation = useCallback(async () => {
    if (locationStateRef.current.status === "requesting") return;
    setLocationState((current) => ({ ...current, status: "requesting", errorMessage: undefined }));
    const next = await requestBrowserLocation();
    setLocationSharingPreference(next.status === "granted" ? "enabled" : null);
    setLocationState(next);
  }, []);

  const handleDisableLocation = useCallback(() => {
    setLocationSharingPreference("disabled");
    setLocationState({ status: "not_shared" });
  }, []);

  const handleToggleLocation = useCallback(() => {
    if (locationStateRef.current.status === "granted") {
      handleDisableLocation();
      return;
    }
    void handleRequestLocation();
  }, [handleDisableLocation, handleRequestLocation]);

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
        await streamChat(
          prompt,
          {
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
        },
        undefined,
        buildChatClientContext(locationStateRef.current),
      );
      } catch (error) {
        if (error instanceof ApiError && error.authRequired) {
          lockForAuthFailure(Boolean(getStoredToken()));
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
    [assistantState, loadDashboard, lockForAuthFailure],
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

  const handleUnlock = useCallback(
    async (token: string) => {
      const trimmed = token.trim();
      if (!trimmed) return;

      setIsUnlocking(true);
      setAuthError(null);
      setStoredToken(trimmed);
      setHasStoredToken(true);
      setIsLoading(true);
      try {
        const loaded = await loadDashboard();
        if (!loaded && getStoredToken()) {
          setAuthError("Cannot reach the RUA server. Try again.");
        }
      } finally {
        setIsUnlocking(false);
      }
    },
    [loadDashboard],
  );

  const handleUnlockSaved = useCallback(() => {
    const saved = getStoredToken();
    if (saved) void handleUnlock(saved);
  }, [handleUnlock]);

  const handleLogout = useCallback(() => {
    setStoredToken("");
    setHasStoredToken(false);
    setAuthError(null);
    setLocked(true);
    setDestination("conversation");
    setSnapshot(INITIAL_SNAPSHOT);
    setConversationError(null);
    setAssistantState("offline");
  }, []);

  const handleSaveToken = useCallback(
    async (token: string) => {
      if (!token.trim()) {
        handleLogout();
        return;
      }
      await handleUnlock(token);
    },
    [handleLogout, handleUnlock],
  );

  const liveSnapshot: DashboardSnapshot = {
    ...snapshot,
    session: {
      ...snapshot.session,
      assistantState,
    },
  };

  if (locked) {
    return (
      <UnlockScreen
        hasStoredToken={hasStoredToken}
        error={authError}
        isUnlocking={isUnlocking}
        onUnlock={(token) => void handleUnlock(token)}
        onUnlockSaved={handleUnlockSaved}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  return (
    <AppShell
      assistantState={assistantState}
      destination={destination}
      onDestinationChange={setDestination}
      onLogout={handleLogout}
      conversation={
        <DashboardView
          snapshot={liveSnapshot}
          destination={destination}
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
          isOffline={assistantState === "offline"}
          conversationError={conversationError}
          onSearchMemory={handleSearchMemory}
          onClearMemory={handleClearMemory}
          onRefreshDashboard={async () => {
            await loadDashboard();
          }}
          memoryBusy={memoryBusy}
          hasStoredToken={hasStoredToken}
          onSaveToken={handleSaveToken}
          locationState={locationState}
          onToggleLocation={handleToggleLocation}
          onRefreshLocation={() => void handleRequestLocation()}
          onDisableLocation={handleDisableLocation}
        />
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
