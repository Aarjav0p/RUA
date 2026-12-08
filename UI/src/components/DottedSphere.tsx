import { useEffect, useRef, useState } from "react";

interface DottedSphereProps {
  scattering: boolean;
  paused: boolean;
}

interface Dot {
  x: number;
  y: number;
  z: number;
  size: number;
  burstX: number;
  burstY: number;
  speed: number;
  offsetX: number;
  offsetY: number;
  velocityX: number;
  velocityY: number;
}

const DOT_COUNT = 720;
const SCATTER_DURATION = 720;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;

function createDots(count: number): Dot[] {
  const dots: Dot[] = [];

  for (let index = 0; index < count; index += 1) {
    const y = 1 - (index / (count - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * index;
    const x = Math.cos(theta) * ring;
    const z = Math.sin(theta) * ring;
    const random = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;
    const burstAngle = Math.atan2(y, x) + (random - 0.5) * 0.5;

    dots.push({
      x,
      y,
      z,
      size: 0.85 + random * 0.4,
      burstX: Math.cos(burstAngle),
      burstY: Math.sin(burstAngle),
      speed: 180 + random * 260,
      offsetX: 0,
      offsetY: 0,
      velocityX: 0,
      velocityY: 0,
    });
  }

  return dots;
}

type Rgb = [number, number, number];

function parseColor(value: string): Rgb | null {
  const input = value.trim();
  const hex = input.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);

  if (hex) {
    const digits =
      hex[1].length === 3
        ? hex[1]
            .split("")
            .map((digit) => digit + digit)
            .join("")
        : hex[1];
    const number = Number.parseInt(digits, 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  }

  const rgb = input.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }

  return null;
}

function readDotColor(): Rgb {
  const styles = getComputedStyle(document.documentElement);
  return (
    parseColor(styles.getPropertyValue("--foreground")) ?? [250, 250, 250]
  );
}

export function DottedSphere({ scattering, paused }: DottedSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dots] = useState(() => createDots(DOT_COUNT));
  const pausedRef = useRef(paused);
  const scatterStartRef = useRef<number | null>(null);

  pausedRef.current = paused;

  useEffect(() => {
    if (scattering) {
      scatterStartRef.current = performance.now();
    }
  }, [scattering]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const pointer = { x: 0, y: 0, active: false };
    let width = 0;
    let height = 0;
    let radius = 0;
    let centerX = 0;
    let centerY = 0;
    let angle = 0.6;
    let lastFrame = 0;
    let dirty = true;
    let frame = 0;
    let color = readDotColor();

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      centerX = width / 2;
      centerY = height / 2;
      radius = Math.min(width, height) * 0.36;
      dirty = true;
    };

    const trackPointer = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      pointer.active = true;
    };

    const releasePointer = () => {
      pointer.active = false;
    };

    const themeObserver = new MutationObserver(() => {
      color = readDotColor();
      dirty = true;
    });

    const draw = (time: number) => {
      const delta = lastFrame
        ? Math.min((time - lastFrame) / 1000, 0.05)
        : 1 / 60;
      lastFrame = time;

      const isPaused = pausedRef.current;
      if (!isPaused) {
        angle += delta * 0.24;
      }

      context.clearRect(0, 0, width, height);
      context.fillStyle = `rgb(${color[0]} ${color[1]} ${color[2]})`;

      const cosY = Math.cos(angle);
      const sinY = Math.sin(angle);
      const tilt = -0.26 + Math.sin(angle * 0.6) * 0.05;
      const cosX = Math.cos(tilt);
      const sinX = Math.sin(tilt);
      const influence = radius * 1.05;
      const maxOffset = radius * 0.24;
      const scatterStart = scatterStartRef.current;
      const scatterProgress =
        scatterStart === null
          ? -1
          : Math.min((time - scatterStart) / SCATTER_DURATION, 1);
      const scatterEase =
        scatterProgress < 0 ? 0 : 1 - Math.pow(1 - scatterProgress, 3);
      const scatterFade =
        scatterProgress < 0 ? 1 : Math.pow(1 - scatterProgress, 1.4);

      for (const dot of dots) {
        const rotatedX = dot.x * cosY + dot.z * sinY;
        const rotatedZ = -dot.x * sinY + dot.z * cosY;
        const rotatedY = dot.y * cosX - rotatedZ * sinX;
        const depthZ = dot.y * sinX + rotatedZ * cosX;
        const homeX = centerX + rotatedX * radius;
        const homeY = centerY + rotatedY * radius;
        const edge = Math.min(1, Math.hypot(rotatedX, rotatedY));
        const depth = (depthZ + 1) / 2;
        const baseAlpha = 0.26 + 0.7 * depth;
        const baseRadius =
          (1.05 + 1.35 * Math.pow(edge, 1.5)) * (radius / 150) * dot.size;
        const alpha = baseAlpha * scatterFade;
        const dotRadius =
          scatterProgress >= 0 ? baseRadius * (1 + scatterProgress * 0.7) : baseRadius;

        if (scatterProgress >= 0) {
          context.globalAlpha = alpha;
          context.beginPath();
          context.arc(
            homeX + dot.burstX * dot.speed * scatterEase,
            homeY + dot.burstY * dot.speed * scatterEase,
            dotRadius,
            0,
            TAU
          );
          context.fill();
          continue;
        }

        if (!isPaused) {
          let forceX = 0;
          let forceY = 0;

          if (pointer.active) {
            const awayX = homeX - pointer.x;
            const awayY = homeY - pointer.y;
            const distance = Math.hypot(awayX, awayY);

            if (distance < influence) {
              const falloff = 1 - distance / influence;
              const strength = falloff * falloff * 2200;
              const safeDistance = distance || 1;
              forceX = (awayX / safeDistance) * strength;
              forceY = (awayY / safeDistance) * strength;
            }
          }

          dot.velocityX += (forceX - 120 * dot.offsetX) * delta;
          dot.velocityY += (forceY - 120 * dot.offsetY) * delta;
          const damping = Math.exp(-11 * delta);
          dot.velocityX *= damping;
          dot.velocityY *= damping;
          dot.offsetX += dot.velocityX * delta;
          dot.offsetY += dot.velocityY * delta;

          const offset = Math.hypot(dot.offsetX, dot.offsetY);
          if (offset > maxOffset) {
            const scale = maxOffset / offset;
            dot.offsetX *= scale;
            dot.offsetY *= scale;
            dot.velocityX *= 0.6;
            dot.velocityY *= 0.6;
          }
        }

        context.globalAlpha = alpha;
        context.beginPath();
        context.arc(homeX + dot.offsetX, homeY + dot.offsetY, dotRadius, 0, TAU);
        context.fill();
      }

      context.globalAlpha = 1;
    };

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);

      const scatterActive = scatterStartRef.current !== null;
      if (pausedRef.current && !scatterActive && !dirty) return;

      dirty = false;
      draw(time);
    };

    resize();
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    canvas.addEventListener("pointermove", trackPointer);
    canvas.addEventListener("pointerdown", trackPointer);
    canvas.addEventListener("pointerleave", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);

    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      canvas.removeEventListener("pointermove", trackPointer);
      canvas.removeEventListener("pointerdown", trackPointer);
      canvas.removeEventListener("pointerleave", releasePointer);
      canvas.removeEventListener("pointercancel", releasePointer);
    };
  }, [dots]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block h-full w-full touch-manipulation"
    />
  );
}
