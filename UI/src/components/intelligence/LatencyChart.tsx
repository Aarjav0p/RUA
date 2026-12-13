import { ActivityChart } from "./ActivityChart";

interface LatencyChartProps {
  points: number[];
}

export function LatencyChart({ points }: LatencyChartProps) {
  return (
    <ActivityChart
      label="Average latency in seconds"
      points={points}
      color="var(--attention)"
    />
  );
}
