import type {
  ChatMessage,
  ChatResponse,
  GuestTokenCreateResponse,
  GuestTokenListResponse,
  MemorySnapshot,
  ServerHealth,
  SessionInfo,
} from "@/types";
import { getAccessToken } from "@/lib/auth";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { "X-RUA-Token": token } : {};
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...init?.headers,
    },
    ...init,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload && typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }
  return payload as T;
}

export async function fetchHealth(): Promise<ServerHealth> {
  return requestJson<ServerHealth>("/api/health");
}

export async function fetchSession(): Promise<SessionInfo> {
  return requestJson<SessionInfo>("/api/session");
}

export async function fetchTokens(): Promise<GuestTokenListResponse> {
  return requestJson<GuestTokenListResponse>("/api/tokens");
}

export async function createGuestToken(input: {
  label?: string;
  ttl_minutes?: number;
}): Promise<GuestTokenCreateResponse> {
  return requestJson<GuestTokenCreateResponse>("/api/tokens", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function revokeGuestToken(id: number): Promise<void> {
  await requestJson<{ revoked: boolean }>(`/api/tokens/${id}`, {
    method: "DELETE",
  });
}

export async function fetchMessages(limit = 80): Promise<ChatMessage[]> {
  const data = await requestJson<{
    messages: Array<{
      id: number;
      role: "user" | "assistant";
      content: string;
      thinking?: string | null;
      created_at?: string;
    }>;
  }>(`/api/messages?limit=${limit}`);

  return data.messages.map((item) => ({
    id: `db-${item.id}`,
    role: item.role,
    content: item.content,
    thinking: item.thinking ?? null,
    createdAt: item.created_at,
  }));
}

export async function fetchMemory(options?: {
  query?: string;
  includeRetrieval?: boolean;
}): Promise<MemorySnapshot> {
  const params = new URLSearchParams();
  if (options?.query?.trim()) {
    params.set("q", options.query.trim());
  }
  if (options?.includeRetrieval) {
    params.set("include_retrieval", "1");
  }
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return requestJson<MemorySnapshot>(`/api/memory${suffix}`);
}

export async function clearMemory(): Promise<void> {
  await requestJson<{ cleared: boolean }>("/api/memory", { method: "DELETE" });
}

export interface StreamHandlers {
  onThinkingDelta: (delta: string) => void;
  onContentDelta: (delta: string) => void;
  onDone: (response: ChatResponse) => void;
  onError: (message: string) => void;
}

export async function streamMessage(
  message: string,
  handlers: StreamHandlers
): Promise<void> {
  const response = await fetch("/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ message }),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail =
      payload && typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedTerminalEvent = false;

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;

    if (eventName === "thinking" && typeof payload.delta === "string") {
      handlers.onThinkingDelta(payload.delta);
    } else if (eventName === "content" && typeof payload.delta === "string") {
      handlers.onContentDelta(payload.delta);
    } else if (eventName === "done") {
      receivedTerminalEvent = true;
      handlers.onDone(payload as unknown as ChatResponse);
    } else if (eventName === "error") {
      receivedTerminalEvent = true;
      const errMsg =
        typeof payload.error === "string"
          ? payload.error
          : "Streaming error occurred.";
      handlers.onError(errMsg);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const block = buffer.slice(0, separatorIndex).trim();
      buffer = buffer.slice(separatorIndex + 2);
      if (block) {
        processBlock(block);
      }
      separatorIndex = buffer.indexOf("\n\n");
    }
  }

  const remainder = (buffer + decoder.decode()).replace(/\r\n/g, "\n").trim();
  if (remainder) {
    processBlock(remainder);
  }

  if (!receivedTerminalEvent) {
    throw new Error("Connection closed before RUA completed the response.");
  }
}
