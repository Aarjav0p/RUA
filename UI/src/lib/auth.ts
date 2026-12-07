const TOKEN_KEY = "rua.accessToken";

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
}

export function clearAccessToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}
