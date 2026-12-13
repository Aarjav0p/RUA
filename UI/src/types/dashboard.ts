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
  reasoning?: string;
  timestamp: string;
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
  uptimeHours: number;
}

export interface MemorySnapshot {
  factCount: number;
  episodicMessageCount: number;
  growthPercent: number;
  retrievalAccuracyPercent: number;
}

export interface ModelSnapshot {
  name: string;
  contextUsed: number;
  contextLimit: number;
  tokenCount: number;
}

export interface DashboardSnapshot {
  messages: ChatMessage[];
  metrics: MetricSnapshot[];
  session: SessionSnapshot;
  memory: MemorySnapshot;
  model: ModelSnapshot;
}
