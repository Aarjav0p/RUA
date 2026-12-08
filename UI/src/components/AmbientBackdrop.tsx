import { useEffect, useRef } from "react";

export type AmbientPhase =
  | "idle"
  | "sending"
  | "thinking"
  | "replying"
  | "offline";

export type AmbientEventKind =
  | "send"
  | "reply_start"
  | "reply_done"
  | "memory"
  | "error"
  | "theme";

export interface AmbientPulseEvent {
  kinds: AmbientEventKind[];
  seq: number;
}

interface AmbientBackdropProps {
  phase: AmbientPhase;
  pulse: AmbientPulseEvent | null;
  drawerOpen: boolean;
  ambientEnabled: boolean;
}

interface PulseChannelRefs {
  send: React.RefObject<HTMLDivElement | null>;
  horizon: React.RefObject<HTMLDivElement | null>;
  memory: React.RefObject<HTMLDivElement | null>;
  alert: React.RefObject<HTMLDivElement | null>;
}

const EASE_ARRIVAL = "cubic-bezier(0.16, 1, 0.3, 1)";

function playChannelPulse(
  element: HTMLDivElement | null,
  activeMap: WeakMap<HTMLDivElement, Animation>,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  id: string
) {
  if (!element || typeof element.animate !== "function") return;
  activeMap.get(element)?.cancel();
  const animation = element.animate(keyframes, {
    id,
    fill: "none",
    ...options,
  });
  activeMap.set(element, animation);
  animation.addEventListener("finish", () => {
    if (activeMap.get(element) === animation) {
      activeMap.delete(element);
    }
  });
}

function getPulseSpec(
  kind: AmbientEventKind,
  channels: PulseChannelRefs,
  reducedMotion: boolean
): {
  element: HTMLDivElement | null;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
} {
  switch (kind) {
    case "send":
      return {
        element: channels.send.current,
        keyframes: reducedMotion
          ? [{ opacity: 0 }, { opacity: 0.48, offset: 0.25 }, { opacity: 0 }]
          : [
              {
                opacity: 0,
                transform: "translate3d(0, 18%, 0) scale(0.86, 0.72)",
              },
              {
                opacity: 0.92,
                transform: "translate3d(0, -2%, 0) scale(1.04, 0.96)",
                offset: 0.3,
              },
              {
                opacity: 0,
                transform: "translate3d(0, -16%, 0) scale(1.14, 1.08)",
              },
            ],
        options: {
          duration: reducedMotion ? 460 : 820,
          easing: reducedMotion ? "ease-out" : EASE_ARRIVAL,
        },
      };

    case "reply_start":
      return {
        element: channels.horizon.current,
        keyframes: reducedMotion
          ? [{ opacity: 0 }, { opacity: 0.44, offset: 0.3 }, { opacity: 0 }]
          : [
              {
                opacity: 0,
                transform: "translate3d(-6%, -4%, 0) scale(0.92)",
              },
              {
                opacity: 0.8,
                transform: "translate3d(1%, 0%, 0) scale(1.02)",
                offset: 0.32,
              },
              {
                opacity: 0,
                transform: "translate3d(6%, 3%, 0) scale(1.09)",
              },
            ],
        options: {
          duration: reducedMotion ? 440 : 720,
          easing: reducedMotion ? "ease-out" : EASE_ARRIVAL,
        },
      };

    case "reply_done":
    case "theme":
      return {
        element: channels.horizon.current,
        keyframes: reducedMotion
          ? [{ opacity: 0 }, { opacity: 0.38, offset: 0.3 }, { opacity: 0 }]
          : [
              {
                opacity: 0,
                transform: "translate3d(0, -3%, 0) scale(0.96)",
              },
              {
                opacity: kind === "theme" ? 0.56 : 0.72,
                transform: "translate3d(0, 0%, 0) scale(1.02)",
                offset: 0.28,
              },
              {
                opacity: 0,
                transform: "translate3d(0, 3%, 0) scale(1.07)",
              },
            ],
        options: {
          duration: reducedMotion ? 460 : kind === "theme" ? 680 : 1050,
          easing: "ease-out",
        },
      };

    case "memory":
      return {
        element: channels.memory.current,
        keyframes: reducedMotion
          ? [{ opacity: 0 }, { opacity: 0.45, offset: 0.3 }, { opacity: 0 }]
          : [
              {
                opacity: 0,
                transform: "translate3d(14%, 0, 0) scale(0.9)",
              },
              {
                opacity: 0.85,
                transform: "translate3d(0%, 0, 0) scale(1.02)",
                offset: 0.3,
              },
              {
                opacity: 0,
                transform: "translate3d(-4%, 0, 0) scale(1.06)",
              },
            ],
        options: {
          duration: reducedMotion ? 480 : 880,
          easing: reducedMotion ? "ease-out" : EASE_ARRIVAL,
        },
      };

    case "error":
      return {
        element: channels.alert.current,
        keyframes: reducedMotion
          ? [{ opacity: 0 }, { opacity: 0.5, offset: 0.28 }, { opacity: 0 }]
          : [
              { opacity: 0, transform: "scale(0.97)" },
              { opacity: 0.82, transform: "scale(1.02)", offset: 0.25 },
              { opacity: 0, transform: "scale(1.05)" },
            ],
        options: {
          duration: reducedMotion ? 520 : 960,
          easing: "ease-out",
        },
      };
  }
}

export function AmbientBackdrop({
  phase,
  pulse,
  drawerOpen,
  ambientEnabled,
}: AmbientBackdropProps) {
  const sendRef = useRef<HTMLDivElement>(null);
  const horizonRef = useRef<HTMLDivElement>(null);
  const memoryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const activeAnimationsRef = useRef(new WeakMap<HTMLDivElement, Animation>());
  const ambientEnabledRef = useRef(ambientEnabled);

  useEffect(() => {
    ambientEnabledRef.current = ambientEnabled;
  }, [ambientEnabled]);

  useEffect(() => {
    const map = activeAnimationsRef.current;
    const nodes = [
      sendRef.current,
      horizonRef.current,
      memoryRef.current,
      alertRef.current,
    ];
    return () => {
      for (const node of nodes) {
        if (node) {
          map.get(node)?.cancel();
          map.delete(node);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!pulse) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const reducedMotion = Boolean(
      prefersReduced || !ambientEnabledRef.current
    );

    const channels = {
      send: sendRef,
      horizon: horizonRef,
      memory: memoryRef,
      alert: alertRef,
    };

    for (const kind of pulse.kinds) {
      const spec = getPulseSpec(kind, channels, reducedMotion);
      playChannelPulse(
        spec.element,
        activeAnimationsRef.current,
        spec.keyframes,
        spec.options,
        `rua-pulse-${kind}`
      );
    }
  }, [pulse]);

  return (
    <div
      aria-hidden="true"
      data-ambient-backdrop=""
      data-phase={phase}
      data-drawer={drawerOpen ? "open" : "closed"}
      data-motion={ambientEnabled ? "active" : "paused"}
      className="rua-ambient-root"
    >
      {/* Continuous ambient sphere-palette atmospheric fields */}
      <div className="rua-aura-field rua-aura-blue">
        <div className="rua-aura-drift rua-aura-drift-blue rua-aura-gradient-blue" />
      </div>

      <div className="rua-aura-field rua-aura-orange">
        <div className="rua-aura-drift rua-aura-breathe">
          <div className="rua-aura-drift rua-aura-drift-orange rua-aura-gradient-orange" />
        </div>
      </div>

      <div className="rua-aura-field rua-aura-ribbon">
        <div className="rua-aura-drift rua-aura-drift-ribbon rua-aura-gradient-ribbon" />
      </div>

      {/* Event-reactive WAAPI pulse channels */}
      <div ref={sendRef} className="rua-aura-pulse-send" />
      <div ref={horizonRef} className="rua-aura-pulse-horizon" />
      <div ref={memoryRef} className="rua-aura-pulse-memory" />
      <div ref={alertRef} className="rua-aura-pulse-alert" />
    </div>
  );
}
