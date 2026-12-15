export type GeolocationStatus =
  | "not_shared"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable"
  | "error";

export interface ClientLocationState {
  status: GeolocationStatus;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  updatedAt?: string;
  errorMessage?: string;
}

export interface ChatClientContext {
  timezone?: string;
  locale?: string;
  geolocation: {
    status: Exclude<GeolocationStatus, "requesting">;
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
  };
}

const LOCATION_PREF_KEY = "rua-location-sharing";

export function getLocationSharingPreference(): "enabled" | "disabled" | null {
  try {
    const raw = localStorage.getItem(LOCATION_PREF_KEY);
    if (raw === "enabled" || raw === "disabled") {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function setLocationSharingPreference(
  value: "enabled" | "disabled" | null,
): void {
  try {
    if (value === null) {
      localStorage.removeItem(LOCATION_PREF_KEY);
    } else {
      localStorage.setItem(LOCATION_PREF_KEY, value);
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

export function getBrowserTimezone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === "string" && tz.trim() ? tz.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function getBrowserLocale(): string | undefined {
  try {
    if (typeof navigator === "undefined") return undefined;
    const locale = navigator.language;
    return typeof locale === "string" && locale.trim() ? locale.trim() : undefined;
  } catch {
    return undefined;
  }
}

export async function queryGeolocationPermission(): Promise<PermissionState | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      return null;
    }
    const status = await navigator.permissions.query({
      name: "geolocation",
    });
    return status.state;
  } catch {
    return null;
  }
}

export function requestBrowserLocation(
  options: PositionOptions = {
    enableHighAccuracy: false,
    timeout: 8_000,
    maximumAge: 300_000,
  },
): Promise<ClientLocationState> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({
      status: "unavailable",
      errorMessage: "Browser geolocation is not supported here.",
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          status: "granted",
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          updatedAt: new Date(position.timestamp || Date.now()).toISOString(),
        });
      },
      (error) => {
        if (error.code === 1) {
          resolve({
            status: "denied",
            errorMessage: "Location permission was denied in your browser.",
          });
          return;
        }
        if (error.code === 2) {
          resolve({
            status: "unavailable",
            errorMessage: "Your location could not be determined right now.",
          });
          return;
        }
        resolve({
          status: "error",
          errorMessage: "Timed out while getting your browser location.",
        });
      },
      options,
    );
  });
}

export function buildChatClientContext(
  location: ClientLocationState = { status: "not_shared" },
): ChatClientContext {
  const timezone = getBrowserTimezone();
  const locale = getBrowserLocale();
  const status = location.status === "requesting" ? "not_shared" : location.status;

  const geolocation: ChatClientContext["geolocation"] = { status };
  if (
    status === "granted" &&
    typeof location.latitude === "number" &&
    Number.isFinite(location.latitude) &&
    typeof location.longitude === "number" &&
    Number.isFinite(location.longitude)
  ) {
    geolocation.latitude = location.latitude;
    geolocation.longitude = location.longitude;
    if (
      typeof location.accuracyMeters === "number" &&
      Number.isFinite(location.accuracyMeters) &&
      location.accuracyMeters >= 0
    ) {
      geolocation.accuracyMeters = location.accuracyMeters;
    }
  }

  return {
    ...(timezone ? { timezone } : {}),
    ...(locale ? { locale } : {}),
    geolocation,
  };
}
