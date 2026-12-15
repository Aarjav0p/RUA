import { ArrowUp } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";

import { cn } from "@/lib/cn";

interface ComposerProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  isOffline?: boolean;
}

export function Composer({
  onSend,
  disabled = false,
  isOffline = false,
}: ComposerProps) {
  const [value, setValue] = useState("");
  const trimmed = value.trim();
  const blocked = disabled || isOffline;

  function submit() {
    if (!trimmed || blocked) return;
    onSend(trimmed);
    setValue("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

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
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) {
      return;
    }
    submit();
  }

  return (
    <form
      aria-label="Message RUA"
      onSubmit={handleSubmit}
      className="rounded-[var(--radius-feature)] border border-border bg-surface/90 p-2 shadow-[0_16px_48px_rgba(0,0,0,0.24)] transition-[border-color,box-shadow] duration-200 focus-within:border-primary/45 focus-within:shadow-[0_0_0_3px_rgba(124,92,255,0.10),0_16px_48px_rgba(0,0,0,0.24)]"
    >
      <label htmlFor="rua-message" className="visually-hidden">
        Message RUA
      </label>
      <textarea
        id="rua-message"
        name="message"
        value={value}
        rows={1}
        disabled={blocked}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          isOffline
            ? "RUA backend is unavailable — check connection or credentials…"
            : "Message RUA…"
        }
        className="composer-field field-sizing-content max-h-44 min-h-11 w-full resize-y appearance-none border-0 bg-transparent px-3 py-2.5 text-[15px] leading-6 text-foreground outline-none placeholder:text-subtle disabled:opacity-50"
      />
      <div className="flex items-center justify-end">
        <button
          type="submit"
          aria-label="Send message"
          disabled={!trimmed || blocked}
          className={cn(
            "grid h-11 w-11 place-items-center rounded-full bg-primary text-white shadow-[0_8px_24px_rgba(124,92,255,0.22)] transition-[background-color,transform,opacity] duration-150 hover:bg-[#6f55f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft active:scale-[0.96] disabled:pointer-events-none disabled:opacity-35",
          )}
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
