import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AssistantState, ChatMessage } from "@/types/dashboard";

import { ConversationPanel } from "./ConversationPanel";

function makeMessage(
  id: string,
  role: ChatMessage["role"],
  content: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return { id, role, content, timestamp: "", ...extra };
}

function createScroller() {
  const scroller = document.createElement("main");
  scroller.style.overflowY = "auto";
  document.body.appendChild(scroller);

  let scrollHeight = 1000;
  let clientHeight = 400;
  let scrollTop = 0;

  Object.defineProperty(scroller, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(scroller, "clientHeight", {
    configurable: true,
    get: () => clientHeight,
  });
  Object.defineProperty(scroller, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value;
    },
  });

  const scrollTo = vi.fn((options: ScrollToOptions = {}) => {
    scrollTop = Math.max(
      0,
      Math.min(options.top ?? 0, scrollHeight - clientHeight),
    );
  });
  Object.defineProperty(scroller, "scrollTo", {
    configurable: true,
    value: scrollTo,
  });

  return {
    scroller,
    scrollTo,
    setScrollHeight(next: number) {
      scrollHeight = next;
    },
    setScrollTop(next: number) {
      scrollTop = next;
    },
    scrollByUser(next: number) {
      scrollTop = next;
      act(() => {
        scroller.dispatchEvent(new Event("scroll"));
      });
    },
  };
}

function mountPanel(
  initialMessages: ChatMessage[],
  initialAssistantState: AssistantState = "idle",
) {
  const fixture = createScroller();
  const renderPanel = (
    messages: ChatMessage[],
    assistantState: AssistantState = initialAssistantState,
  ) => (
    <ConversationPanel
      messages={messages}
      assistantState={assistantState}
      onSend={vi.fn()}
    />
  );
  const utils = render(renderPanel(initialMessages), {
    container: fixture.scroller,
  });
  return {
    ...fixture,
    ...utils,
    rerenderPanel: (
      messages: ChatMessage[],
      assistantState: AssistantState = initialAssistantState,
    ) => utils.rerender(renderPanel(messages, assistantState)),
  };
}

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

  it("scrolls the scroll container to its true bottom", () => {
    const fixture = mountPanel([
      makeMessage("u1", "user", "Question"),
      makeMessage("a1", "assistant", "Answer"),
    ]);

    expect(fixture.scrollTo).toHaveBeenCalledWith({
      top: 600,
      behavior: "auto",
    });
    expect(fixture.scroller.scrollTop).toBe(600);
  });

  it("follows streaming updates while the reader stays at the bottom", () => {
    const fixture = mountPanel([
      makeMessage("u1", "user", "Question"),
      makeMessage("a1", "assistant", "First", { isStreaming: true }),
    ]);
    expect(fixture.scrollTo).toHaveBeenCalledTimes(1);

    fixture.setScrollHeight(1300);
    fixture.rerenderPanel(
      [
        makeMessage("u1", "user", "Question"),
        makeMessage("a1", "assistant", "First and more", { isStreaming: true }),
      ],
      "replying",
    );

    expect(fixture.scrollTo).toHaveBeenCalledTimes(2);
    expect(fixture.scrollTo).toHaveBeenLastCalledWith({
      top: 900,
      behavior: "auto",
    });
    expect(fixture.scroller.scrollTop).toBe(900);
  });

  it("stops following after the reader scrolls up and resumes at the bottom", () => {
    const fixture = mountPanel([
      makeMessage("u1", "user", "Question"),
      makeMessage("a1", "assistant", "First", { isStreaming: true }),
    ]);
    expect(fixture.scrollTo).toHaveBeenCalledTimes(1);

    fixture.scrollByUser(100);

    fixture.setScrollHeight(1300);
    fixture.rerenderPanel(
      [
        makeMessage("u1", "user", "Question"),
        makeMessage("a1", "assistant", "First and more", { isStreaming: true }),
      ],
      "replying",
    );
    expect(fixture.scrollTo).toHaveBeenCalledTimes(1);
    expect(fixture.scroller.scrollTop).toBe(100);

    fixture.scrollByUser(900);
    fixture.setScrollHeight(1500);
    fixture.rerenderPanel(
      [
        makeMessage("u1", "user", "Question"),
        makeMessage("a1", "assistant", "First and even more", { isStreaming: true }),
      ],
      "replying",
    );
    expect(fixture.scrollTo).toHaveBeenCalledTimes(2);
    expect(fixture.scrollTo).toHaveBeenLastCalledWith({
      top: 1100,
      behavior: "auto",
    });
  });

  it("re-engages following when the reader sends a new message", () => {
    const fixture = mountPanel([
      makeMessage("u1", "user", "Question"),
      makeMessage("a1", "assistant", "Answer"),
    ]);
    expect(fixture.scrollTo).toHaveBeenCalledTimes(1);

    fixture.scrollByUser(100);
    fixture.setScrollHeight(1400);
    fixture.rerenderPanel(
      [
        makeMessage("u1", "user", "Question"),
        makeMessage("a1", "assistant", "Answer"),
        makeMessage("u2", "user", "Next question"),
        makeMessage("a2", "assistant", "", { isStreaming: true }),
      ],
      "thinking",
    );

    expect(fixture.scrollTo).toHaveBeenCalledTimes(2);
    expect(fixture.scrollTo).toHaveBeenLastCalledWith({
      top: 1000,
      behavior: "auto",
    });
  });
});
