import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, PowerOff } from "lucide-react";

import { Button } from "@/components/ui/button";

interface ComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSend: () => void;
  disabled: boolean;
  isOffline: boolean;
}

export function Composer({
  value,
  onChange,
  onSend,
  disabled,
  isOffline,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = Boolean(value.trim()) && !disabled && !isOffline;

  // Auto-grow fallback when CSS `field-sizing: content` is unsupported.
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    if (typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content")) {
      return;
    }
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 180)}px`;
  }, [value]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    // Guard IME composition confirmation (including Safari keyCode 229).
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (!event.repeat && canSend) {
      onSend();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSend) {
      onSend();
    }
  }

  return (
    <div className="shrink-0 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4">
      <div className="mx-auto w-full max-w-3xl">
        {isOffline && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2.5 rounded-xl border border-[var(--accent-orange)]/40 bg-[var(--accent-orange)]/10 px-3.5 py-2.5 text-xs text-[var(--accent-orange-text)] sm:text-sm"
          >
            <PowerOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              RUA can't reach the server. Start{" "}
              <code className="font-mono font-medium">python UI/server.py</code>,
              then reload this page.
            </span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rua-command-surface flex items-end gap-2 rounded-2xl border border-input bg-card/40 p-2 backdrop-blur transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25"
        >
          <label htmlFor="rua-prompt-input" className="sr-only">
            Message RUA
          </label>
          <textarea
            ref={textareaRef}
            id="rua-prompt-input"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isOffline}
            rows={1}
            placeholder={isOffline ? "RUA is unreachable..." : "Address RUA, sir..."}
            className="composer-textarea rua-scroller border-0 bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          <Button
            type="submit"
            size="icon"
            disabled={!canSend}
            aria-label="Send message"
            className="h-11 w-11 shrink-0 rounded-xl"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground/70">
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
            Command channel
          </span>
          <span className="sm:hidden">Shift + Enter for new line</span>
          <span className="hidden font-mono sm:inline">Postgres · pgvector</span>
        </div>
      </div>
    </div>
  );
}
