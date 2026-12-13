import { motion, useReducedMotion } from "motion/react";

import { MetricCard } from "@/components/intelligence/MetricCard";
import type { MetricSnapshot } from "@/types/dashboard";

interface MetricGridProps {
  metrics: MetricSnapshot[];
  className?: string;
}

export function MetricGrid({ metrics, className }: MetricGridProps) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reducedMotion ? false : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: reducedMotion ? 0 : 0.04 },
        },
      }}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        {metrics.map((metric) => (
          <motion.div
            key={metric.id}
            className={
              metric.id === "messages" || metric.id === "latency" || metric.id === "tokens"
                ? "md:col-span-6 xl:col-span-4"
                : metric.id === "memory"
                  ? "md:col-span-12 xl:col-span-6"
                  : "md:col-span-6 xl:col-span-3"
            }
            variants={{
              hidden: { opacity: 0, y: 12 },
              visible: {
                opacity: 1,
                y: 0,
                transition: {
                  duration: reducedMotion ? 0 : 0.24,
                  ease: "easeOut",
                },
              },
            }}
          >
            <MetricCard metric={metric} />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
