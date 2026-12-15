import {
  buildChatClientContext,
  type ChatClientContext,
} from "@/lib/location";
import type {
  DashboardSnapshot,
  EpisodicMessage,
  RetrievedFact,
  StoredFact,
} from "@/types/dashboard";

const TOKEN_STORAGE_KEY = "rua-access-token";
const LOGGED_OUT_KEY = "rua-logged-out";

export interface MemoryQueryResponse {
  facts: StoredFact[];
  retrieved_facts: RetrievedFact[];
  retrieval_error: string | null;
  recent_history: EpisodicMessage[];
  query: string | null;
}

export interface StreamDonePayload {
  reply: string;
  thinking?: string | null;
  retrieved_facts: RetrievedFact[];
  latency_seconds?: number;
  counts?: {
    message_count: number;
    fact_count: number;
  };
}

export interface StreamHandlers {
  onThinkingDelta: (delta: string) => void;
  onContentDelta: (delta: string) => void;
  onDone: (payload: StreamDonePayload) => void;
  onError: (message: string) => void;
}

export class ApiError extends Error {
  status: number;
  authRequired: boolean;

  constructor(
    message: string,
    status: number,
    authRequired = false,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ApiError";
    this.status = status;
    this.authRequired = authRequired;
  }
}

export function getStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setStoredToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (trimmed) {
      localStorage.setItem(TOKEN_STORAGE_KEY, trimmed);
      localStorage.removeItem(LOGGED_OUT_KEY);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.setItem(LOGGED_OUT_KEY, "1");
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

/** True after an explicit logout, until a token unlocks the app again. */
export function wasLoggedOut(): boolean {
  try {
    return localStorage.getItem(LOGGED_OUT_KEY) !== null;
  } catch {
    return false;
  }
}

/** Move a `#token=…` link fragment into localStorage and clean the URL. */
export function captureTokenFromHash(): void {
  const prefix = "#token=";
  if (!window.location.hash.startsWith(prefix)) return;

  try {
    const token = decodeURIComponent(
      window.location.hash.slice(prefix.length),
    ).trim();
    if (token) setStoredToken(token);
  } catch {
    // Ignore malformed token fragments.
  }
  window.history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search,
  );
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const token = getStoredToken();
  if (token) {
    headers.set("X-RUA-Token", token);
  }
  return headers;
}

async function readErrorPayload(response: Response): Promise<{
  error?: string;
  auth_required?: boolean;
}> {
  try {
    return (await response.json()) as {
      error?: string;
      auth_required?: boolean;
    };
  } catch {
    return {};
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<T> {
  const signal = init.signal
    ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetch(path, {
    ...init,
    headers: buildHeaders(init.headers),
    signal,
  });

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    throw new ApiError(
      payload.error ?? `Request failed (${response.status})`,
      response.status,
      Boolean(payload.auth_required || response.status === 401),
    );
  }

  return (await response.json()) as T;
}

export function fetchDashboard(signal?: AbortSignal): Promise<DashboardSnapshot> {
  return requestJson<DashboardSnapshot>("/api/dashboard", { signal });
}

export function fetchMemory(options?: {
  query?: string;
  includeRetrieval?: boolean;
  signal?: AbortSignal;
}): Promise<MemoryQueryResponse> {
  const params = new URLSearchParams();
  if (options?.query?.trim()) {
    params.set("q", options.query.trim());
  }
  if (options?.includeRetrieval) {
    params.set("include_retrieval", "1");
  }
  const suffix = params.toString();
  const path = suffix ? `/api/memory?${suffix}` : "/api/memory";
  return requestJson<MemoryQueryResponse>(path, { signal: options?.signal });
}

export function clearMemory(): Promise<{ cleared: boolean }> {
  return requestJson<{ cleared: boolean }>("/api/memory", { method: "DELETE" });
}

function dispatchSseFrame(rawFrame: string, handlers: StreamHandlers): void {
  const lines = rawFrame.split(/\r?\n/);
  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return;

  const parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
  switch (eventName) {
    case "thinking":
      handlers.onThinkingDelta(String(parsed.delta ?? ""));
      break;
    case "content":
      handlers.onContentDelta(String(parsed.delta ?? ""));
      break;
    case "done":
      handlers.onDone(parsed as unknown as StreamDonePayload);
      break;
    case "error":
      handlers.onError(String(parsed.error ?? "Streaming error."));
      break;
  }
}

export async function streamChat(
  message: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
  clientContext?: ChatClientContext,
): Promise<void> {
  const resolvedContext = clientContext ?? buildChatClientContext();
  const response = await fetch("/api/chat/stream", {
    method: "POST",
    headers: buildHeaders({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    }),
    body: JSON.stringify({
      message,
      clientContext: resolvedContext,
    }),
    signal,
  });

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    throw new ApiError(
      payload.error ?? `Stream request failed (${response.status})`,
      response.status,
      Boolean(payload.auth_required || response.status === 401),
    );
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  const wrappedHandlers: StreamHandlers = {
    onThinkingDelta: handlers.onThinkingDelta,
    onContentDelta: handlers.onContentDelta,
    onDone: (payload) => {
      completed = true;
      handlers.onDone(payload);
    },
    onError: (errMsg) => {
      completed = true;
      handlers.onError(errMsg);
    },
  };

  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
    }
    if (done) {
      buffer += decoder.decode();
    }

    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = done ? "" : (frames.pop() ?? "");

    for (const frame of frames) {
      if (frame.trim()) {
        dispatchSseFrame(frame, wrappedHandlers);
      }
    }

    if (done) break;
  }

  if (!completed) {
    handlers.onError("Response stream closed before completion.");
  }
}
