export type MessageRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  thinking?: string | null;
  thinkingDurationMs?: number;
  isStreaming?: boolean;
  isThinkingStreaming?: boolean;
  createdAt?: string;
  isError?: boolean;
}

export interface MemoryFact {
  id: number;
  fact: string;
  source_message_id?: number | null;
  created_at?: string;
  distance?: number;
}

export interface HistoryRecord {
  role: MessageRole;
  content: string;
}

export interface MemorySnapshot {
  facts: MemoryFact[];
  retrieved_facts: MemoryFact[];
  retrieval_error?: string | null;
  recent_history: HistoryRecord[];
  query: string | null;
}

export interface ServerHealth {
  status: "online" | "offline";
  model: string;
  embedding_model: string;
  api_key_configured: boolean;
  message_count?: number;
  fact_count?: number;
}

export interface ChatResponse {
  reply: string;
  thinking?: string | null;
  retrieved_facts: MemoryFact[];
}

export interface SessionInfo {
  role: "owner" | "guest";
  label?: string;
  expires_at?: string;
  remaining_seconds?: number;
}

export interface GuestTokenRecord {
  id: number;
  label: string;
  token: string;
  expires_at: string;
  created_at: string;
  remaining_seconds: number;
}

export interface GuestTokenListResponse {
  tokens: GuestTokenRecord[];
  server_now: string;
}

export interface GuestTokenCreateResponse {
  token: string;
  record: GuestTokenRecord;
}
