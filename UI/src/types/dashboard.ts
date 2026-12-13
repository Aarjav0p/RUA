export type AssistantState = "idle" | "thinking" | "replying" | "offline";

export type DashboardDestination =
  | "conversation"
  | "memory"
  | "analytics"
  | "settings";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string | null;
  timestamp: string;
  createdAt?: string;
  isStreaming?: boolean;
  isThinkingStreaming?: boolean;
  isError?: boolean;
}

export interface MetricSnapshot {
  id: string;
  label: string;
  value: number;
  delta: number;
  points: number[];
  status?: string;
}

export interface SessionSnapshot {
  assistantState: AssistantState;
  messageCount: number;
  averageLatencySeconds: number;
  p50LatencySeconds?: number;
  p95LatencySeconds?: number;
  uptimeHours: number;
  uptimeSeconds?: number;
}

export interface StoredFact {
  id: number;
  fact: string;
  source_message_id?: number | null;
  created_at?: string;
}

export interface RetrievedFact {
  id: number;
  fact: string;
  distance: number;
}

export interface EpisodicMessage {
  role: "user" | "assistant";
  content: string;
}

export interface MemorySnapshot {
  factCount: number;
  episodicMessageCount: number;
  growthPercent: number;
  retrievalAccuracyPercent: number;
  facts?: StoredFact[];
  retrievedFacts?: RetrievedFact[];
  retrievalError?: string | null;
  recentHistory?: EpisodicMessage[];
  query?: string | null;
}

export interface ModelSnapshot {
  name: string;
  embeddingModel?: string;
  embeddingDimensions?: number;
  contextUsed: number;
  contextLimit: number;
  tokenCount: number;
}

export interface RuntimeSettingsSnapshot {
  postgresOnline: boolean;
  nvidiaConfigured: boolean;
  webSearchConfigured: boolean;
  authRequired: boolean;
  authenticated: boolean;
  alwaysOn: boolean;
}

export interface DashboardSnapshot {
  messages: ChatMessage[];
  metrics: MetricSnapshot[];
  session: SessionSnapshot;
  memory: MemorySnapshot;
  model: ModelSnapshot;
  settings?: RuntimeSettingsSnapshot;
}
