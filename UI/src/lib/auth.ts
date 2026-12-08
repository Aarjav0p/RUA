const TOKEN_KEY = "rua.accessToken";
const LOGGED_OUT_KEY = "rua.loggedOut";

/** Move a `#token=…` link fragment into localStorage and clean the URL. */
export function captureTokenFromHash(): void {
  const prefix = "#token=";
  if (!window.location.hash.startsWith(prefix)) return;

  const token = decodeURIComponent(window.location.hash.slice(prefix.length)).trim();
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  }
  window.history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search
  );
}

export function getAccessToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function storeAccessToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token.trim());
  window.localStorage.removeItem(LOGGED_OUT_KEY);
}

export function clearAccessToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.setItem(LOGGED_OUT_KEY, "1");
}

/** True after an explicit logout, until a token unlocks the app again. */
export function wasLoggedOut(): boolean {
  return window.localStorage.getItem(LOGGED_OUT_KEY) !== null;
}
