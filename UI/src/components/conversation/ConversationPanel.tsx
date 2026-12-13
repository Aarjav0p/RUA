import { BrainCircuit, MessageSquareText } from "lucide-react";
import { useState } from "react";

import { Composer } from "@/components/conversation/Composer";
import { MessageThread } from "@/components/conversation/MessageThread";
import { StatusDot } from "@/components/primitives/StatusDot";
import type { AssistantState, ChatMessage } from "@/types/dashboard";

interface ConversationPanelProps {
  messages: ChatMessage[];
  assistantState: AssistantState;
}

export function ConversationPanel({
  messages,
  assistantState,
}: ConversationPanelProps) {
  const [localMessages, setLocalMessages] = useState(messages);

  function send(message: string) {
    setLocalMessages((current) => [
      ...current,
      {
        id: `local-${current.length + 1}`,
        role: "user",
        content: message,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
    ]);
  }

  return (
    <section aria-label="Conversation" className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-border bg-[rgba(7,10,18,0.72)] px-4 py-3 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary-soft">
              <MessageSquareText className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-sm font-semibold">Current Thread</h1>
              <StatusDot
                label={`${localMessages.length} messages · ${assistantState}`}
                tone={assistantState === "offline" ? "offline" : "online"}
                pulse={assistantState === "thinking"}
              />
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-3 py-1.5 text-[11px] text-primary-soft sm:inline-flex">
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            Memory linked
          </span>
        </div>
      </div>
      <div className="flex-1">
        <MessageThread messages={localMessages} />
      </div>
      <div className="sticky bottom-0 z-10 bg-gradient-to-t from-background via-background/95 to-transparent px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-8 sm:px-8 sm:pb-5">
        <div className="mx-auto max-w-3xl">
          <Composer onSend={send} />
        </div>
      </div>
    </section>
  );
}
