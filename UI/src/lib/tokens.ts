const TOKEN_MAP_KEY = "rua.guestTokens";

type TokenMap = Record<string, string>;

function readMap(): TokenMap {
  try {
    const raw = window.localStorage.getItem(TOKEN_MAP_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const map: TokenMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "string" && value) {
        map[key] = value;
      }
    }
    return map;
  } catch {
    return {};
  }
}

function writeMap(map: TokenMap): void {
  try {
    window.localStorage.setItem(TOKEN_MAP_KEY, JSON.stringify(map));
  } catch {
    // A full or blocked localStorage must not break the access panel.
  }
}

/** Cache a raw guest token so its link can be re-copied without a round trip. */
export function rememberRawToken(id: number, raw: string): void {
  const map = readMap();
  map[String(id)] = raw;
  writeMap(map);
}

export function getRawToken(id: number): string | null {
  return readMap()[String(id)] ?? null;
}

export function forgetRawToken(id: number): void {
  const map = readMap();
  delete map[String(id)];
  writeMap(map);
}

export function forgetAllRawTokens(): void {
  try {
    window.localStorage.removeItem(TOKEN_MAP_KEY);
  } catch {
    // Nothing to clear if localStorage is unavailable.
  }
}
