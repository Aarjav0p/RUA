import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, Trash2, X } from "lucide-react";
import { useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useModalFocus } from "@/hooks/useModalFocus";
import { ApiError, createGuestToken, fetchTokens, revokeGuestToken } from "@/lib/api";
import { forgetRawToken, getRawToken, rememberRawToken } from "@/lib/tokens";
import { cn } from "@/lib/utils";
import type { GuestTokenRecord } from "@/types";

interface GuestAccessPanelProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

const TTL_PRESETS = [
  { label: "30 m", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "6 h", minutes: 360 },
  { label: "24 h", minutes: 1440 },
];

function formatCountdown(seconds: number): string {
  if (seconds <= 0) return "expired";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(remaining)}`;
  }
  return `${pad(minutes)}:${pad(remaining)}`;
}

function useCountdown(seconds: number): number {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
  }, [seconds]);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  return remaining;
}

function TokenRow({
  token,
  onRevoke,
  onExpired,
}: {
  token: GuestTokenRecord;
  onRevoke: (id: number) => void;
  onExpired: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const remaining = useCountdown(token.remaining_seconds);
  const raw = token.token || getRawToken(token.id);

  useEffect(() => {
    if (remaining > 0 || token.remaining_seconds <= 0) return;
    onExpired();
  }, [onExpired, remaining, token.remaining_seconds]);

  async function handleCopy() {
    if (!raw) return;
    const link = `${window.location.origin}/#token=${encodeURIComponent(raw)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <li className="rounded-xl border border-border/70 bg-background/50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {token.label}
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
            {token.token
              ? `${token.token.slice(0, 14)}…`
              : "rua_guest_…"}
          </p>
        </div>
        <Badge
          variant={remaining > 0 ? "outline" : "destructive"}
          className="shrink-0 px-2 py-0.5 font-mono text-[0.68rem] tabular-nums"
        >
          {formatCountdown(remaining)}
        </Badge>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          disabled={!raw}
          className="h-9 flex-1"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy link"}
        </Button>

        {confirming ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setConfirming(false);
                onRevoke(token.id);
              }}
              className="h-9"
            >
              Confirm
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(false)}
              className="h-9"
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setConfirming(true)}
            aria-label={`Revoke ${token.label}`}
            title={`Revoke ${token.label}`}
            className="h-9 w-9 text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}

export function GuestAccessPanel({
  open,
  onClose,
  returnFocusRef,
}: GuestAccessPanelProps) {
  const isDesktop = useIsDesktop();
  const [tokens, setTokens] = useState<GuestTokenRecord[]>([]);
  const [label, setLabel] = useState("");
  const [ttlMinutes, setTtlMinutes] = useState(30);
  const [customTtl, setCustomTtl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useModalFocus({
    open: open && !isDesktop,
    onClose,
    containerRef: panelRef,
    initialFocusRef: closeButtonRef,
    returnFocusRef,
  });

  const loadTokens = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchTokens();
      setTokens(data.tokens);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load guest tokens."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleExpired = useCallback(() => {
    void loadTokens();
  }, [loadTokens]);

  useEffect(() => {
    if (!open) return;
    loadTokens();
  }, [open, loadTokens]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCreating) return;

    const custom = customTtl.trim();
    const minutes = custom ? Number.parseInt(custom, 10) : ttlMinutes;
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
      setError("TTL must be between 1 and 1440 minutes.");
      return;
    }

    setIsCreating(true);
    setError(null);
    try {
      const result = await createGuestToken({
        label: label.trim() || undefined,
        ttl_minutes: minutes,
      });
      rememberRawToken(result.record.id, result.token);
      setLabel("");
      setCustomTtl("");
      await loadTokens();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not create the guest token."
      );
    } finally {
      setIsCreating(false);
    }
  }

  async function handleRevoke(id: number) {
    try {
      await revokeGuestToken(id);
      forgetRawToken(id);
      await loadTokens();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not revoke the token."
      );
    }
  }

  if (!open) return null;

  const panel = (
    <aside
      ref={panelRef}
      id="guest-access-panel"
      role={!isDesktop ? "dialog" : undefined}
      aria-modal={!isDesktop ? true : undefined}
      aria-label="Guest access"
      className={cn(
        "flex h-full flex-col border-l border-border bg-card text-card-foreground",
        isDesktop
          ? "rua-drawer-fade w-88 shrink-0 xl:w-96"
          : "rua-drawer-enter fixed inset-y-0 right-0 z-[70] h-dvh w-[min(22rem,88dvw)] shadow-xl"
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--primary-soft)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight">Guest access</h2>
        </div>
        <Button
          ref={closeButtonRef}
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close guest access"
          title="Close guest access"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label
              htmlFor="guest-token-label"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Label
            </label>
            <input
              id="guest-token-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={40}
              placeholder="Guest"
              className="h-10 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Expires in
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TTL_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => {
                    setTtlMinutes(preset.minutes);
                    setCustomTtl("");
                  }}
                  aria-pressed={!customTtl && ttlMinutes === preset.minutes}
                  className={cn(
                    "h-9 rounded-lg border px-3 text-xs font-medium transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !customTtl && ttlMinutes === preset.minutes
                      ? "border-[var(--primary-soft)]/50 bg-[var(--primary-soft)]/10 text-[var(--primary-soft)]"
                      : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={1440}
              value={customTtl}
              onChange={(event) => setCustomTtl(event.target.value)}
              placeholder="Custom minutes (1-1440)"
              aria-label="Custom expiry in minutes"
              className="mt-2 h-10 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
          </div>

          <Button
            type="submit"
            disabled={isCreating}
            className="h-10 w-full"
          >
            {isCreating ? "Creating…" : "Create guest link"}
          </Button>
        </form>

        {error ? (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
              Live links
            </h3>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {tokens.length}
            </span>
          </div>

          {isLoading && tokens.length === 0 ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : tokens.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No guest links yet. Create one to share RUA.
            </p>
          ) : (
            <ul className="space-y-2">
              {tokens.map((token) => (
                <TokenRow
                  key={token.id}
                  token={token}
                  onRevoke={handleRevoke}
                  onExpired={handleExpired}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );

  if (isDesktop) {
    return panel;
  }

  return (
    <>
      <div
        className="rua-backdrop-enter fixed inset-0 z-[60] bg-background/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      {panel}
    </>
  );
}
