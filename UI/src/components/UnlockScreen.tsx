import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Pause, Play } from "lucide-react";

import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { DottedSphere } from "@/components/DottedSphere";
import { Button } from "@/components/ui/button";
import { ApiError, fetchMessages } from "@/lib/api";
import {
  clearAccessToken,
  getAccessToken,
  storeAccessToken,
} from "@/lib/auth";

interface UnlockScreenProps {
  onAuthenticated: () => Promise<void>;
  onExited: () => void;
}

const EXIT_DURATION = 720;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function UnlockScreen({
  onAuthenticated,
  onExited,
}: UnlockScreenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [savedToken, setSavedToken] = useState<string | null>(() =>
    getAccessToken()
  );
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showForm, setShowForm] = useState(() => getAccessToken() === null);
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isScattering, setIsScattering] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  async function unlock(candidate: string) {
    const value = candidate.trim();
    if (!value || isChecking || isScattering) return;

    setIsChecking(true);
    setError(null);
    storeAccessToken(value);

    try {
      await fetchMessages(1);
    } catch (err) {
      setIsChecking(false);

      if (err instanceof ApiError && err.status === 401) {
        clearAccessToken();
        setSavedToken(null);
        setShowForm(true);
        setToken("");
        setError("That token was not accepted.");
      } else if (err instanceof ApiError && err.status === 503) {
        setError("This deployment has no access token configured.");
      } else {
        setError("Cannot reach the RUA server. Try again.");
      }
      return;
    }

    setSavedToken(getAccessToken());
    setIsScattering(true);

    const loading = onAuthenticated().catch(() => undefined);
    await Promise.all([
      loading,
      delay(reducedMotion ? 160 : EXIT_DURATION),
    ]);
    onExited();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void unlock(token);
  }

  function handleTokenChange(value: string) {
    setToken(value);
    if (error) setError(null);
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-background px-6 py-8 text-foreground">
      <AmbientBackdrop
        phase="idle"
        pulse={null}
        drawerOpen={false}
        ambientEnabled={!isPaused && !reducedMotion}
      />

      {!reducedMotion ? (
        <button
          type="button"
          onClick={() => setIsPaused((current) => !current)}
          aria-label={
            isPaused ? "Resume sphere animation" : "Pause sphere animation"
          }
          className="absolute top-3 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {isPaused ? (
            <Play className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      ) : null}

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-7">
        <div className="relative w-[min(74vmin,440px)] max-w-full">
          <div className="aspect-square w-full">
            <DottedSphere
              scattering={isScattering}
              paused={isPaused || reducedMotion}
            />
          </div>
        </div>

        <div
          inert={isScattering || undefined}
          className={`w-full max-w-sm transition duration-500 ease-out ${
            isScattering ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100"
          }`}
        >
          <div className="mb-5 space-y-1.5 text-center">
            <p className="font-mono text-[0.65rem] font-semibold tracking-[0.3em] text-muted-foreground uppercase">
              RUA
            </p>
            <h1 className="text-lg font-semibold">Access token required</h1>
            <p className="text-sm text-muted-foreground">
              Unlock the assistant to continue.
            </p>
          </div>

          {savedToken && !showForm ? (
            <div className="space-y-2">
              <Button
                type="button"
                onClick={() => void unlock(savedToken)}
                disabled={isChecking}
                className="w-full"
              >
                {isChecking ? "Unlocking…" : "Continue to RUA"}
              </Button>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(true);
                    setError(null);
                  }}
                  className="rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Use a different token
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="rua-token"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Access token
                </label>
                <div className="relative">
                  <input
                    id="rua-token"
                    type={showToken ? "text" : "password"}
                    value={token}
                    onChange={(event) => handleTokenChange(event.target.value)}
                    placeholder="Paste your token"
                    autoFocus
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "rua-token-error" : undefined}
                    className="h-11 w-full rounded-lg border border-border bg-card px-3 pr-11 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((current) => !current)}
                    aria-label={showToken ? "Hide token" : "Show token"}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {showToken ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {error ? (
                  <p
                    id="rua-token-error"
                    role="alert"
                    className="text-xs text-destructive-text"
                  >
                    {error}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                disabled={!token.trim() || isChecking}
                className="w-full"
              >
                {isChecking ? "Unlocking…" : "Unlock"}
              </Button>

              {savedToken ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setError(null);
                    }}
                    className="rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Use saved token instead
                  </button>
                </div>
              ) : null}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
