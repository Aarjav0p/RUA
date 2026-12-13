import type { DashboardSnapshot } from "@/types/dashboard";

export const mockDashboard: DashboardSnapshot = {
  messages: [
    {
      id: "message-1",
      role: "user",
      content:
        "Review my priorities for this week and tell me what deserves attention first.",
      timestamp: "09:42",
    },
    {
      id: "message-2",
      role: "assistant",
      content:
        "The launch brief is the clearest leverage point. It blocks two smaller items and has the only external deadline this week.",
      reasoning:
        "Prioritize work with dependencies and a fixed deadline. The launch brief gates both integrations, while the research notes can wait without blocking another task.",
      timestamp: "09:43",
    },
    {
      id: "message-3",
      role: "user",
      content: "What should I protect from interruption?",
      timestamp: "09:45",
    },
    {
      id: "message-4",
      role: "assistant",
      content:
        "Protect one uninterrupted ninety-minute block for the launch brief, then handle messages after that block. Keep the smaller decisions batched.",
      reasoning:
        "The brief benefits most from sustained context. Batch lower-cost coordination work so it does not fragment the critical thinking window.",
      timestamp: "09:46",
    },
  ],
  metrics: [
    {
      id: "messages",
      label: "Messages",
      value: 42,
      delta: 12.5,
      points: [18, 24, 21, 31, 35, 42],
      status: "12 this session",
    },
    {
      id: "latency",
      label: "Avg. latency",
      value: 1.8,
      delta: -8.2,
      points: [2.4, 2.1, 2.2, 1.9, 2, 1.8],
      status: "Target under 2.4s",
    },
    {
      id: "tokens",
      label: "Tokens used",
      value: 12400,
      delta: 18.2,
      points: [4, 6, 7, 9, 11, 12.4],
      status: "24.8% of daily allowance",
    },
    {
      id: "memory",
      label: "Memory growth",
      value: 86,
      delta: 4.1,
      points: [62, 65, 68, 73, 78, 86],
      status: "14 new facts",
    },
    {
      id: "uptime",
      label: "Session uptime",
      value: 7.4,
      delta: 0,
      points: [1, 2, 3, 4, 6, 7.4],
      status: "Healthy",
    },
    {
      id: "retrieval",
      label: "Retrieval accuracy",
      value: 94,
      delta: 2.4,
      points: [88, 90, 89, 92, 93, 94],
      status: "Top 3 semantic facts",
    },
  ],
  session: {
    assistantState: "idle",
    messageCount: 42,
    averageLatencySeconds: 1.8,
    uptimeHours: 7.4,
  },
  memory: {
    factCount: 128,
    episodicMessageCount: 42,
    growthPercent: 4.1,
    retrievalAccuracyPercent: 94,
  },
  model: {
    name: "Nemotron 3.5",
    contextUsed: 18400,
    contextLimit: 131072,
    tokenCount: 12400,
  },
};
