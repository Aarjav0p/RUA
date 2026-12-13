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
