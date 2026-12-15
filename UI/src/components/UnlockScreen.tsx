import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/primitives/Button";
import { Panel } from "@/components/primitives/Panel";

interface UnlockScreenProps {
  hasStoredToken: boolean;
  error: string | null;
  isUnlocking: boolean;
  onUnlock: (token: string) => void;
  onUnlockSaved: () => void;
  onClearError?: () => void;
}

export function UnlockScreen({
  hasStoredToken,
  error,
  isUnlocking,
  onUnlock,
  onUnlockSaved,
  onClearError,
}: UnlockScreenProps) {
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showForm, setShowForm] = useState(!hasStoredToken);
  const showSavedToken = hasStoredToken && !showForm && !error;
  const canSubmit = Boolean(token.trim()) && !isUnlocking;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    onUnlock(token);
  }

  function handleTokenChange(value: string) {
    setToken(value);
    if (error) onClearError?.();
  }

  return (
    <main
      aria-label="Unlock RUA"
      className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10"
    >
      <div className="w-full max-w-md">
        <div className="mb-5 text-center">
          <p className="text-sm font-semibold tracking-[0.16em] text-foreground">
            RUA
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Personal AI assistant
          </p>
        </div>
        <Panel
          title="Owner Access Required"
          description={
            showSavedToken
              ? "Continue with the saved access token on this device."
              : "Enter your configured RUA_ACCESS_TOKEN to unlock this instance."
          }
          className="w-full"
        >
          {showSavedToken ? (
            <div className="space-y-3">
              <Button
                type="button"
                className="w-full"
                disabled={isUnlocking}
                onClick={onUnlockSaved}
              >
                {isUnlocking ? "Unlocking..." : "Continue to RUA"}
              </Button>
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-9 px-3 text-xs"
                  disabled={isUnlocking}
                  onClick={() => {
                    setShowForm(true);
                    onClearError?.();
                  }}
                >
                  Use a different token
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="unlock-token"
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Access token
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    id="unlock-token"
                    name="token"
                    type={showToken ? "text" : "password"}
                    required
                    autoFocus
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-invalid={error ? "true" : undefined}
                    aria-describedby={error ? "unlock-token-error" : undefined}
                    value={token}
                    onChange={(event) => handleTokenChange(event.target.value)}
                    placeholder="Enter RUA_ACCESS_TOKEN"
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-soft pr-11 pl-9 text-sm text-foreground placeholder:text-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((current) => !current)}
                    aria-label={showToken ? "Hide token" : "Show token"}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[var(--radius-control)] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft"
                  >
                    {showToken ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              {error ? (
                <p
                  id="unlock-token-error"
                  role="alert"
                  className="text-xs text-danger"
                >
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={!canSubmit}>
                {isUnlocking ? "Unlocking..." : "Unlock RUA"}
              </Button>
              {hasStoredToken ? (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-9 px-3 text-xs"
                    disabled={isUnlocking}
                    onClick={() => {
                      setShowForm(false);
                      onClearError?.();
                    }}
                  >
                    Use saved token instead
                  </Button>
                </div>
              ) : null}
            </form>
          )}
        </Panel>
      </div>
    </main>
  );
}
