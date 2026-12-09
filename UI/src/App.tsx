import { useCallback, useEffect, useRef, useState } from "react";

import {
  AmbientBackdrop,
  type AmbientEventKind,
  type AmbientPhase,
  type AmbientPulseEvent,
} from "@/components/AmbientBackdrop";
import { ChatMessageList } from "@/components/ChatMessageList";
import { Composer } from "@/components/Composer";
import { GuestAccessPanel } from "@/components/GuestAccessPanel";
import { HeaderBar } from "@/components/HeaderBar";
import { MemoryDrawer } from "@/components/MemoryDrawer";
import { ScatterOverlay } from "@/components/ScatterOverlay";
import { Sidebar } from "@/components/Sidebar";
import { UnlockScreen } from "@/components/UnlockScreen";
import type { ScatterSnapshot } from "@/components/DottedSphere";
import { useAmbientMotion } from "@/hooks/useAmbientMotion";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useSidebar } from "@/hooks/useSidebar";
import { useTheme } from "@/hooks/useTheme";
import {
  ApiError,
  clearMemory,
  fetchHealth,
  fetchMemory,
  fetchMessages,
  fetchSession,
  streamMessage,
} from "@/lib/api";
import { clearAccessToken, getAccessToken, wasLoggedOut } from "@/lib/auth";
import type {
  ChatMessage,
  MemorySnapshot,
  ServerHealth,
  SessionInfo,
} from "@/types";

export function App() {
  const { scheme, toggleTheme } = useTheme();
  const { ambientEnabled, toggleAmbientMotion, isPageVisible } =
    useAmbientMotion();
  const isDesktop = useIsDesktop();
  const { collapsed: sidebarCollapsed, toggle: toggleSidebar } = useSidebar();
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const [guestAccessOpen, setGuestAccessOpen] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isThinking, setIsThinking] = useState(false);
  const [showThoughts, setShowThoughts] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [memory, setMemory] = useState<MemorySnapshot | null>(null);
  const [isLoadingMemory, setIsLoadingMemory] = useState(false);
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [needsUnlock, setNeedsUnlock] = useState(
    () => getAccessToken() !== null || wasLoggedOut()
  );
  const [unlockMessage, setUnlockMessage] = useState<string | null>(null);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [scatter, setScatter] = useState<ScatterSnapshot | null>(null);
  const [isSendingBeat, setIsSendingBeat] = useState(false);
  const [ambientPulse, setAmbientPulse] = useState<AmbientPulseEvent | null>(
    null
  );
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const guestAccessTriggerRef = useRef<HTMLButtonElement>(null);
  const memoryTriggerRef = useRef<HTMLButtonElement>(null);
  const pulseSeqRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  const sendingTimerRef = useRef<number | null>(null);

  const triggerAmbientPulse = useCallback((...kinds: AmbientEventKind[]) => {
    pulseSeqRef.current += 1;
    setAmbientPulse({ kinds, seq: pulseSeqRef.current });
  }, []);

  const loadMemory = useCallback(
    async (options?: {
      query?: string;
      includeRetrieval?: boolean;
      pulseOnLoad?: boolean;
    }) => {
      setIsLoadingMemory(true);
      try {
        const snapshot = await fetchMemory(options);
        setMemory(snapshot);
        if (options?.pulseOnLoad) {
          triggerAmbientPulse("memory");
        }
      } catch {
        // Keep last known memory snapshot if server is offline.
      } finally {
        setIsLoadingMemory(false);
      }
    },
    [triggerAmbientPulse]
  );

  useEffect(() => {
    // A saved token means the shell is a locked screen; unlocking loads the data.
    if (needsUnlock) {
      setIsLoadingHistory(false);
      return;
    }

    let active = true;

    async function bootstrap() {
      try {
        const sessionData = await fetchSession();
        const isGuest = sessionData.role === "guest";
        const [healthData, historyMessages, memoryData] = await Promise.all([
          fetchHealth(),
          fetchMessages(),
          isGuest ? Promise.resolve(null) : fetchMemory(),
        ]);
        if (!active) return;
        setSession(sessionData);
        setHealth(healthData);
        setMessages(historyMessages);
        setMemory(memoryData);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          if (session?.role === "guest") {
            setUnlockMessage("This guest link has expired.");
          }
          setNeedsUnlock(true);
          return;
        }
        setHealth((prev) =>
          prev
            ? { ...prev, status: "offline" }
            : {
                status: "offline",
                model: "unavailable",
                embedding_model: "unavailable",
                api_key_configured: false,
                message_count: 0,
                fact_count: 0,
              }
        );
      } finally {
        if (active) {
          setIsLoadingHistory(false);
        }
      }
    }

    bootstrap();
    return () => {
      active = false;
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      if (sendingTimerRef.current !== null) {
        window.clearTimeout(sendingTimerRef.current);
      }
    };
  }, []);

  const handleAuthenticated = useCallback(async () => {
    const sessionData = await fetchSession();
    const isGuest = sessionData.role === "guest";
    const [healthData, historyMessages, memoryData] = await Promise.all([
      fetchHealth(),
      fetchMessages(),
      isGuest ? Promise.resolve(null) : fetchMemory(),
    ]);
    setSession(sessionData);
    setHealth(healthData);
    setMessages(historyMessages);
    setMemory(memoryData);
  }, []);

  const handleClearMemory = useCallback(async () => {
    await clearMemory();
    setMessages([]);
    setMemory(null);
    setHealth((prev) =>
      prev ? { ...prev, message_count: 0, fact_count: 0 } : prev
    );
    await loadMemory({ includeRetrieval: false, pulseOnLoad: true });
  }, [loadMemory]);

  const handleLogout = useCallback(() => {
    clearAccessToken();
    setScatter(null);
    setNeedsUnlock(true);
  }, []);

  const closeMobileSidebar = useCallback(() => {
    setSidebarMobileOpen(false);
  }, []);

  const closeGuestAccess = useCallback(() => {
    setGuestAccessOpen(false);
  }, []);

  const closeMemory = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (!justUnlocked) return;
    const timer = window.setTimeout(() => setJustUnlocked(false), 900);
    return () => window.clearTimeout(timer);
  }, [justUnlocked]);

  const submitPrompt = useCallback(
    async (rawText: string) => {
      const prompt = rawText.trim();
      if (!prompt || isThinking || health?.status === "offline") {
        return;
      }

      const now = Date.now();
      const userMessage: ChatMessage = {
        id: `local-user-${now}`,
        role: "user",
        content: prompt,
      };
      const assistantId = `local-assistant-${now}`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        thinking: "",
        isStreaming: true,
        isThinkingStreaming: true,
      };

      setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
      setInput("");
      setIsThinking(true);
      if (sendingTimerRef.current !== null) {
        window.clearTimeout(sendingTimerRef.current);
      }
      setIsSendingBeat(true);
      sendingTimerRef.current = window.setTimeout(() => {
        setIsSendingBeat(false);
      }, 380);
      triggerAmbientPulse("send");

      let thinkingStartedAt: number | null = null;
      let thinkingFinishedAt: number | null = null;
      let replyStarted = false;

      try {
        await streamMessage(prompt, {
          onThinkingDelta: (delta) => {
            if (thinkingStartedAt === null) {
              thinkingStartedAt = performance.now();
            }
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      thinking: `${msg.thinking ?? ""}${delta}`,
                      isThinkingStreaming: true,
                    }
                  : msg
              )
            );
          },
          onContentDelta: (delta) => {
            if (!replyStarted && delta.length > 0) {
              replyStarted = true;
              if (sendingTimerRef.current !== null) {
                window.clearTimeout(sendingTimerRef.current);
              }
              setIsSendingBeat(false);
              triggerAmbientPulse("reply_start");
            }
            if (thinkingStartedAt !== null && thinkingFinishedAt === null) {
              thinkingFinishedAt = performance.now();
            }
            const durationMs =
              thinkingStartedAt !== null && thinkingFinishedAt !== null
                ? thinkingFinishedAt - thinkingStartedAt
                : undefined;

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: `${msg.content}${delta}`,
                      isThinkingStreaming: false,
                      thinkingDurationMs: msg.thinkingDurationMs ?? durationMs,
                    }
                  : msg
              )
            );
          },
          onDone: (result) => {
            if (thinkingStartedAt !== null && thinkingFinishedAt === null) {
              thinkingFinishedAt = performance.now();
            }
            const durationMs =
              thinkingStartedAt !== null && thinkingFinishedAt !== null
                ? thinkingFinishedAt - thinkingStartedAt
                : undefined;

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: result.reply,
                      thinking: result.thinking ?? msg.thinking ?? null,
                      isStreaming: false,
                      isThinkingStreaming: false,
                      thinkingDurationMs: msg.thinkingDurationMs ?? durationMs,
                    }
                  : msg
              )
            );

            if (sendingTimerRef.current !== null) {
              window.clearTimeout(sendingTimerRef.current);
            }
            setIsSendingBeat(false);

            if (result.retrieved_facts.length > 0) {
              triggerAmbientPulse("reply_done", "memory");
            } else {
              triggerAmbientPulse("reply_done");
            }

            setMemory((prev) =>
              prev
                ? {
                    ...prev,
                    retrieved_facts: result.retrieved_facts,
                    query: prompt,
                  }
                : prev
            );

            if (refreshTimerRef.current !== null) {
              window.clearTimeout(refreshTimerRef.current);
            }
            refreshTimerRef.current = window.setTimeout(() => {
              loadMemory({ includeRetrieval: false, pulseOnLoad: true });
            }, 1800);
          },
          onError: (errorMessage) => {
            if (sendingTimerRef.current !== null) {
              window.clearTimeout(sendingTimerRef.current);
            }
            setIsSendingBeat(false);
            triggerAmbientPulse("error");
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      content: errorMessage,
                      thinking: null,
                      isStreaming: false,
                      isThinkingStreaming: false,
                      isError: true,
                    }
                  : msg
              )
            );
          },
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          if (session?.role === "guest") {
            setUnlockMessage("This guest link has expired.");
          }
          setNeedsUnlock(true);
          return;
        }
        triggerAmbientPulse("error");
        const errorText =
          err instanceof Error ? err.message : "Failed to reach RUA server.";
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: errorText,
                  thinking: null,
                  isStreaming: false,
                  isThinkingStreaming: false,
                  isError: true,
                }
              : msg
          )
        );
      } finally {
        setIsThinking(false);
      }
    },
    [health?.status, isThinking, loadMemory, triggerAmbientPulse]
  );

  function handleToggleTheme() {
    toggleTheme();
    triggerAmbientPulse("theme");
  }

  function handleToggleDrawer() {
    const next = !drawerOpen;
    setDrawerOpen(next);
    if (next) {
      triggerAmbientPulse("memory");
      loadMemory({ includeRetrieval: true });
    }
  }

  const serverStatus = health?.status ?? "online";
  const mobileModalOpen =
    !isDesktop && (drawerOpen || sidebarMobileOpen || guestAccessOpen);
  const latestMessage = messages[messages.length - 1];
  const ambientPhase: AmbientPhase =
    serverStatus === "offline"
      ? "offline"
      : isSendingBeat
        ? "sending"
        : isThinking
          ? latestMessage &&
            latestMessage.role === "assistant" &&
            latestMessage.content.length > 0
            ? "replying"
            : "thinking"
          : "idle";

  if (needsUnlock) {
    return (
      <UnlockScreen
        onAuthenticated={handleAuthenticated}
        message={unlockMessage}
        onScatter={setScatter}
        onExited={() => {
          setNeedsUnlock(false);
          setUnlockMessage(null);
          setIsLoadingHistory(false);
          setJustUnlocked(true);
        }}
      />
    );
  }

  return (
    <div
      className={`relative isolate flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground ${
        justUnlocked ? "rua-chat-enter" : ""
      }`}
    >
      <AmbientBackdrop
        phase={ambientPhase}
        pulse={ambientPulse}
        drawerOpen={drawerOpen}
        ambientEnabled={ambientEnabled && isPageVisible}
      />

      <a
        href="#main-chat"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Skip to chat
      </a>

      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggle={toggleSidebar}
          mobileOpen={sidebarMobileOpen}
          onMobileClose={closeMobileSidebar}
          session={session}
          memoryOpen={drawerOpen}
          onOpenMemory={handleToggleDrawer}
          memoryTriggerRef={memoryTriggerRef}
          guestAccessOpen={guestAccessOpen}
          onOpenGuestAccess={() => setGuestAccessOpen(true)}
          guestAccessTriggerRef={guestAccessTriggerRef}
          ambientEnabled={ambientEnabled}
          onToggleAmbient={toggleAmbientMotion}
          showThoughts={showThoughts}
          onToggleThoughts={() => setShowThoughts((prev) => !prev)}
          signalState={
            serverStatus === "offline"
              ? "offline"
              : isThinking
                ? "thinking"
                : "online"
          }
          returnFocusRef={sidebarToggleRef}
        />

        <main
          id="main-chat"
          inert={mobileModalOpen || undefined}
          className="flex min-w-0 flex-1 flex-col"
        >
          <HeaderBar
            status={serverStatus}
            isThinking={isThinking}
            sidebarOpen={isDesktop ? !sidebarCollapsed : sidebarMobileOpen}
            isDesktop={isDesktop}
            toggleRef={sidebarToggleRef}
            onToggleSidebar={() => {
              if (isDesktop) {
                toggleSidebar();
              } else {
                setSidebarMobileOpen((open) => !open);
              }
            }}
            scheme={scheme}
            onToggleTheme={handleToggleTheme}
            onLogout={handleLogout}
            ambientEnabled={ambientEnabled}
          />

          <ChatMessageList
            messages={messages}
            isLoadingHistory={isLoadingHistory}
            isThinking={isThinking}
            showThoughts={showThoughts}
            onQuickPrompt={(prompt) => submitPrompt(prompt)}
          />

          <Composer
            value={input}
            onChange={setInput}
            onSend={() => submitPrompt(input)}
            disabled={isThinking}
            isOffline={serverStatus === "offline"}
          />
        </main>

        {session?.role !== "guest" ? (
          <MemoryDrawer
            open={drawerOpen}
            onClose={closeMemory}
            returnFocusRef={memoryTriggerRef}
            memory={memory}
            health={health}
            isLoading={isLoadingMemory}
            onRefresh={(query) =>
              loadMemory({ query, includeRetrieval: true, pulseOnLoad: true })
            }
            onClear={handleClearMemory}
          />
        ) : null}

        {session?.role === "owner" ? (
          <GuestAccessPanel
            open={guestAccessOpen}
            onClose={closeGuestAccess}
            returnFocusRef={guestAccessTriggerRef}
          />
        ) : null}
      </div>

      {scatter ? (
        <ScatterOverlay
          snapshot={scatter}
          onDone={() => setScatter(null)}
        />
      ) : null}
    </div>
  );
}

export default App;
