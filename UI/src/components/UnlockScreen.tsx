import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Pause, Play } from "lucide-react";

import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import {
  DottedSphere,
  type DottedSphereHandle,
  type ScatterSnapshot,
} from "@/components/DottedSphere";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import {
  clearAccessToken,
  getAccessToken,
  storeAccessToken,
} from "@/lib/auth";

interface UnlockScreenProps {
  onAuthenticated: () => Promise<void>;
  onScatter: (snapshot: ScatterSnapshot) => void;
  onExited: () => void;
  message?: string | null;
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
  onScatter,
  onExited,
  message,
}: UnlockScreenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const sphereRef = useRef<DottedSphereHandle>(null);
  const [savedToken, setSavedToken] = useState<string | null>(() =>
    getAccessToken()
  );
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showForm, setShowForm] = useState(() => getAccessToken() === null);
  const [error, setError] = useState<string | null>(message ?? null);
  const [isChecking, setIsChecking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  async function unlock(candidate: string) {
    const value = candidate.trim();
    if (!value || isChecking) return;

    setIsChecking(true);
    setError(null);
    storeAccessToken(value);

    try {
      await onAuthenticated();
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

    const snapshot = reducedMotion
      ? null
      : sphereRef.current?.getScatterSnapshot() ?? null;

    if (snapshot) onScatter(snapshot);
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
    <main className="relative isolate flex h-dvh flex-col items-center overflow-hidden bg-background px-4 py-3 text-foreground sm:px-6 sm:py-5">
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
          className="absolute top-3 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-border/70 bg-card/65 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {isPaused ? (
            <Play className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      ) : null}

      <div className="relative z-10 flex min-h-0 w-full max-w-md flex-1 flex-col items-center gap-3 sm:gap-5">
        <div className="rua-unlock-stage relative flex min-h-0 w-full flex-1 items-center justify-center">
          <div className="rua-unlock-threshold relative">
            <div className="aspect-square w-full">
              <DottedSphere
                ref={sphereRef}
                paused={isPaused || reducedMotion}
              />
            </div>
            <p className="-mt-8 pl-[0.4em] text-center font-mono text-3xl font-semibold tracking-[0.4em] text-foreground uppercase sm:-mt-14 sm:text-4xl">
              RUA
            </p>
          </div>
        </div>

        <div className="rua-unlock-console w-full max-w-sm shrink-0 rounded-2xl border border-border/75 bg-card/55 p-4 shadow-[0_24px_70px_-48px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5">
          <div className="mb-5 space-y-1.5 text-center">
            <h1 className="text-lg font-semibold">Access token required</h1>
            <p className="text-sm text-muted-foreground">
              Authenticate to bring RUA online.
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
                  className="min-h-11 rounded-md px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                    className="min-h-11 rounded-md px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
