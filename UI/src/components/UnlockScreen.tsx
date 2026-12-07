import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ApiError, fetchMessages } from "@/lib/api";
import { clearAccessToken, storeAccessToken } from "@/lib/auth";

interface UnlockScreenProps {
  onUnlocked: () => void;
}

export function UnlockScreen({ onUnlocked }: UnlockScreenProps) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = token.trim();
    if (!value) return;

    setIsChecking(true);
    setError(null);
    storeAccessToken(value);

    try {
      await fetchMessages(1);
      onUnlocked();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAccessToken();
        setError("That token was not accepted.");
      } else {
        setError("Cannot reach the RUA server.");
      }
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xl"
      >
        <div className="space-y-1.5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            Restricted
          </p>
          <h1 className="text-lg font-semibold">Access token required</h1>
          <p className="text-sm text-muted-foreground">
            Enter the token configured for this deployment.
          </p>
        </div>

        <input
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="Access token"
          autoFocus
          autoComplete="current-password"
          className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />

        {error ? <p className="text-xs text-destructive">{error}</p> : null}

        <Button
          type="submit"
          disabled={!token.trim() || isChecking}
          className="w-full"
        >
          {isChecking ? "Checking…" : "Unlock"}
        </Button>
      </form>
    </main>
  );
}
