import { ArrowUp, Mic, Paperclip } from "lucide-react";
import { useState, type KeyboardEvent } from "react";

import { IconButton } from "@/components/primitives/IconButton";
import { cn } from "@/lib/cn";

interface ComposerProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function Composer({ onSend, disabled = false }: ComposerProps) {
  const [value, setValue] = useState("");
  const trimmed = value.trim();

  function send() {
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div className="rounded-[var(--radius-feature)] border border-border bg-[rgba(15,20,34,0.9)] p-2 shadow-[0_18px_60px_rgba(0,0,0,0.35)] backdrop-blur-xl focus-within:border-primary/50 focus-within:shadow-[0_0_0_3px_rgba(124,108,255,0.12),0_18px_60px_rgba(0,0,0,0.35)]">
      <label htmlFor="rua-message" className="visually-hidden">
        Message RUA
      </label>
      <textarea
        id="rua-message"
        value={value}
        rows={1}
        disabled={disabled}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask RUA to plan, reason, or remember…"
        className="max-h-40 min-h-11 w-full resize-none bg-transparent px-3 py-2.5 text-sm leading-5 text-foreground outline-none placeholder:text-subtle disabled:opacity-50"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <IconButton
            label="Attach file"
            disabled
            className="h-11 w-11"
          >
            <Paperclip className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Use microphone"
            disabled
            className="h-11 w-11"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <span className="hidden font-mono text-[10px] tracking-[0.08em] text-subtle sm:inline">
            ENTER TO SEND · SHIFT+ENTER FOR NEW LINE
          </span>
        </div>
        <button
          type="button"
          aria-label="Send message"
          disabled={!trimmed || disabled}
          onClick={send}
          className={cn(
            "grid h-11 w-11 place-items-center rounded-2xl bg-primary text-white shadow-[0_8px_26px_rgba(124,108,255,0.28)] transition-[background-color,transform,opacity] duration-150 hover:bg-[#8b7dff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft active:scale-[0.96] disabled:pointer-events-none disabled:opacity-35",
          )}
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
