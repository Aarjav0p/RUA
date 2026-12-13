export function formatMetricValue(value: number): string {
  if (Math.abs(value) >= 1000) {
    const compact = value / 1000;
    return `${Number.isInteger(compact) ? compact : compact.toFixed(1)}k`;
  }

  return Number.isInteger(value) ? String(value) : String(value);
}

export function formatDelta(delta: number): string {
  return `${delta > 0 ? "+" : ""}${delta}%`;
}

export function formatMessageTimestamp(
  createdAt?: string,
  fallback = "",
): string {
  if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  }
  return fallback;
}

export function formatUptimeLabel(
  uptimeHours: number,
  uptimeSeconds?: number,
): string {
  if (typeof uptimeSeconds === "number" && uptimeSeconds < 3600) {
    const minutes = Math.max(1, Math.floor(uptimeSeconds / 60));
    return `${minutes}m active`;
  }
  return `${uptimeHours}h active`;
}
