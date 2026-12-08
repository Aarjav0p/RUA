import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

export interface ScatterDot {
  x: number;
  y: number;
  radius: number;
  color: string;
}

export interface ScatterSnapshot {
  dots: ScatterDot[];
  centerX: number;
  centerY: number;
}

export interface DottedSphereHandle {
  getScatterSnapshot: () => ScatterSnapshot | null;
}

interface DottedSphereProps {
  paused?: boolean;
  dotCount?: number;
  interactive?: boolean;
}

interface Dot {
  x: number;
  y: number;
  z: number;
  size: number;
  offsetX: number;
  offsetY: number;
  velocityX: number;
  velocityY: number;
}

const DOT_COUNT = 720;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;
const HUE_STOPS = [190, 218, 262, 318, 20];
const PALETTE_STEPS = 96;
const DRIFT_SPEED = 0.045;

function hueAt(t: number): number {
  const scaled = Math.min(Math.max(t, 0), 1) * (HUE_STOPS.length - 1);
  const index = Math.min(Math.floor(scaled), HUE_STOPS.length - 2);
  const local = scaled - index;
  const from = HUE_STOPS[index];
  const to =
    HUE_STOPS[index + 1] < from ? HUE_STOPS[index + 1] + 360 : HUE_STOPS[index + 1];
  return (from + (to - from) * local) % 360;
}

function buildPalette(isDark: boolean): string[] {
  const palette = new Array<string>(PALETTE_STEPS);

  for (let index = 0; index < PALETTE_STEPS; index += 1) {
    const hue = hueAt(index / (PALETTE_STEPS - 1));
    palette[index] = `hsl(${Math.round(hue)} ${isDark ? 85 : 70}% ${
      isDark ? 64 : 45
    }%)`;
  }

  return palette;
}

/** Map a position on the sphere to a color, drifting over time. */
function colorIndexAt(x: number, y: number, seconds: number): number {
  const field = x * 0.52 + y * 0.48 + seconds * DRIFT_SPEED;
  const wave = field - Math.floor(field);
  const triangle = 1 - Math.abs(2 * wave - 1);
  return Math.min(PALETTE_STEPS - 1, Math.floor(triangle * PALETTE_STEPS));
}

function createDots(count: number): Dot[] {
  const dots: Dot[] = [];
  const total = Math.max(2, count);

  for (let index = 0; index < total; index += 1) {
    const y = 1 - (index / (total - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * index;
    const x = Math.cos(theta) * ring;
    const z = Math.sin(theta) * ring;
    const random = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;

    dots.push({
      x,
      y,
      z,
      size: 0.85 + random * 0.4,
      offsetX: 0,
      offsetY: 0,
      velocityX: 0,
      velocityY: 0,
    });
  }

  return dots;
}

/** Dot size factor, floored so a tiny header sphere stays visible. */
function dotScale(radius: number): number {
  return Math.max(radius / 150, 0.55);
}

export const DottedSphere = forwardRef<DottedSphereHandle, DottedSphereProps>(
  function DottedSphere(
    { paused = false, dotCount = DOT_COUNT, interactive = true },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [dots] = useState(() => createDots(dotCount));
    const pausedRef = useRef(paused);
    const snapshotBuilderRef = useRef<() => ScatterSnapshot | null>(() => null);

    pausedRef.current = paused;

    useImperativeHandle(
      ref,
      () => ({
        getScatterSnapshot: () => snapshotBuilderRef.current(),
      }),
      []
    );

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
      let isDark = false;
      let palette = buildPalette(true);
      const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      let reducedMotion = motionQuery.matches;

      const applyTheme = (force = false) => {
        const dark = document.documentElement.classList.contains("dark");
        if (!force && dark === isDark) return;
        isDark = dark;
        palette = buildPalette(isDark);
        dirty = true;
      };

      applyTheme(true);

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

      const themeObserver = new MutationObserver(() => applyTheme());
      const handleMotionChange = (event: MediaQueryListEvent) => {
        reducedMotion = event.matches;
        dirty = true;
      };

      snapshotBuilderRef.current = () => {
        const bounds = canvas.getBoundingClientRect();
        if (bounds.width === 0 || bounds.height === 0) return null;

        const cosY = Math.cos(angle);
        const sinY = Math.sin(angle);
        const tilt = -0.26 + Math.sin(angle * 0.6) * 0.05;
        const cosX = Math.cos(tilt);
        const sinX = Math.sin(tilt);
        const seconds = lastFrame / 1000;
        const snapshotDots: ScatterDot[] = [];

        for (const dot of dots) {
          const rotatedX = dot.x * cosY + dot.z * sinY;
          const rotatedZ = -dot.x * sinY + dot.z * cosY;
          const rotatedY = dot.y * cosX - rotatedZ * sinX;
          const edge = Math.min(1, Math.hypot(rotatedX, rotatedY));

          snapshotDots.push({
            x: bounds.left + centerX + rotatedX * radius,
            y: bounds.top + centerY + rotatedY * radius,
            radius:
              (1.05 + 1.35 * Math.pow(edge, 1.5)) * dotScale(radius) * dot.size,
            color: palette[colorIndexAt(rotatedX, rotatedY, seconds)],
          });
        }

        return {
          dots: snapshotDots,
          centerX: bounds.left + centerX,
          centerY: bounds.top + centerY,
        };
      };

      const draw = (time: number) => {
        const delta = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 1 / 60;
        lastFrame = time;

        const isPaused = pausedRef.current || reducedMotion;
        if (!isPaused) {
          angle += delta * 0.24;
        }

        context.clearRect(0, 0, width, height);

        const cosY = Math.cos(angle);
        const sinY = Math.sin(angle);
        const tilt = -0.26 + Math.sin(angle * 0.6) * 0.05;
        const cosX = Math.cos(tilt);
        const sinX = Math.sin(tilt);
        const influence = radius * 1.05;
        const maxOffset = radius * 0.24;
        const seconds = time / 1000;

        for (const dot of dots) {
          const rotatedX = dot.x * cosY + dot.z * sinY;
          const rotatedZ = -dot.x * sinY + dot.z * cosY;
          const rotatedY = dot.y * cosX - rotatedZ * sinX;
          const depthZ = dot.y * sinX + rotatedZ * cosX;
          const homeX = centerX + rotatedX * radius;
          const homeY = centerY + rotatedY * radius;
          const edge = Math.min(1, Math.hypot(rotatedX, rotatedY));
          const depth = (depthZ + 1) / 2;
          const alpha = 0.26 + 0.7 * depth;
          const dotRadius =
            (1.05 + 1.35 * Math.pow(edge, 1.5)) * dotScale(radius) * dot.size;

          if (!isPaused) {
            let forceX = 0;
            let forceY = 0;

            if (interactive && pointer.active) {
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
          context.fillStyle = palette[colorIndexAt(rotatedX, rotatedY, seconds)];
          context.beginPath();
          context.arc(homeX + dot.offsetX, homeY + dot.offsetY, dotRadius, 0, TAU);
          context.fill();
        }

        context.globalAlpha = 1;
      };

      const tick = (time: number) => {
        frame = requestAnimationFrame(tick);

        if (pausedRef.current && !dirty) return;

        dirty = false;
        draw(time);
      };

      resize();
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      motionQuery.addEventListener("change", handleMotionChange);

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);

      if (interactive) {
        canvas.addEventListener("pointermove", trackPointer);
        canvas.addEventListener("pointerdown", trackPointer);
        canvas.addEventListener("pointerleave", releasePointer);
        canvas.addEventListener("pointercancel", releasePointer);
      }
      frame = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(frame);
        snapshotBuilderRef.current = () => null;
        resizeObserver.disconnect();
        themeObserver.disconnect();
        motionQuery.removeEventListener("change", handleMotionChange);
        canvas.removeEventListener("pointermove", trackPointer);
        canvas.removeEventListener("pointerdown", trackPointer);
        canvas.removeEventListener("pointerleave", releasePointer);
        canvas.removeEventListener("pointercancel", releasePointer);
      };
    }, [dots, interactive]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full touch-manipulation"
      />
    );
  }
);
