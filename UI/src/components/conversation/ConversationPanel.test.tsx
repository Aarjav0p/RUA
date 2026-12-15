import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ChatMessage } from "@/types/dashboard";

import { ConversationPanel } from "./ConversationPanel";

describe("ConversationPanel", () => {
  it("keeps the conversation free of redundant operational chrome", () => {
    const messages: ChatMessage[] = [
      {
        id: "assistant-1",
        role: "assistant",
        content: "Ready when you are, sir.",
        timestamp: "10:00",
      },
    ];

    render(
      <ConversationPanel
        messages={messages}
        assistantState="idle"
        onSend={vi.fn()}
      />,
    );

    expect(screen.getByRole("feed", { name: "Conversation" })).toBeInTheDocument();
    expect(screen.queryByText("CURRENT CONVERSATION")).not.toBeInTheDocument();
    expect(screen.queryByText("Memory linked")).not.toBeInTheDocument();
  });
});
