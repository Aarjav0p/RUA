interface ActivityChartProps {
  label: string;
  points: number[];
  color?: string;
}

function chartPath(points: number[]): string {
  if (points.length === 0) return "";
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  return points
    .map((point, index) => {
      const x = points.length === 1 ? 50 : (index / (points.length - 1)) * 100;
      const y = 34 - ((point - min) / range) * 26;
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

export function ActivityChart({
  label,
  points,
  color = "var(--primary)",
}: ActivityChartProps) {
  const latest = points.at(-1) ?? 0;
  const values =
    points.length <= 1
      ? String(points[0] ?? 0)
      : `${points.slice(0, -1).join(", ")}, and ${points.at(-1)}`;
  const summary = `${label}: ${values}. Latest value ${latest}.`;

  return (
    <svg
      role="img"
      aria-label={summary}
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      className="h-10 w-full overflow-visible"
    >
      <path
        d={`${chartPath(points)} L100,40 L0,40 Z`}
        fill={color}
        opacity="0.08"
      />
      <path
        d={chartPath(points)}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="100"
        cy={34 - ((latest - Math.min(...points)) / (Math.max(...points) - Math.min(...points) || 1)) * 26}
        r="2.5"
        fill={color}
      />
    </svg>
  );
}
