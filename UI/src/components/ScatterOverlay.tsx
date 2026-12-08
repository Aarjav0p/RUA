import { useEffect, useRef } from "react";

import type { ScatterSnapshot } from "@/components/DottedSphere";

interface ScatterOverlayProps {
  snapshot: ScatterSnapshot;
  onDone: () => void;
}

const DURATION = 1150;

export function ScatterOverlay({ snapshot, onDone }: ScatterOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);

  onDoneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reach = Math.max(width, height);
    const particles = snapshot.dots.map((dot) => {
      const awayX = dot.x - snapshot.centerX;
      const awayY = dot.y - snapshot.centerY;
      const baseAngle = Math.atan2(awayY, awayX);
      const angle = baseAngle + (Math.random() - 0.5) * 0.55;

      return {
        ...dot,
        dirX: Math.cos(angle),
        dirY: Math.sin(angle),
        speed: reach * (0.7 + Math.random() * 0.9),
      };
    });

    const startedAt = performance.now();
    let frame = 0;

    const tick = (time: number) => {
      const progress = Math.min((time - startedAt) / DURATION, 1);
      const ease = Math.pow(progress, 1.2);
      const fade = progress < 0.55 ? 1 : 1 - (progress - 0.55) / 0.45;

      context.clearRect(0, 0, width, height);

      for (const particle of particles) {
        context.globalAlpha = Math.max(fade, 0);
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(
          particle.x + particle.dirX * particle.speed * ease,
          particle.y + particle.dirY * particle.speed * ease,
          particle.radius * (1 + progress * 0.6),
          0,
          Math.PI * 2
        );
        context.fill();
      }

      context.globalAlpha = 1;

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        onDoneRef.current();
      }
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [snapshot]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
