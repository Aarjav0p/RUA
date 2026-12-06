import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "rua-ambient-motion";

function readInitialAmbientPreference(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "paused") return false;
    if (stored === "active") return true;
  } catch {
    // Ignore restricted storage contexts.
  }
  return true;
}

/** Tracks user ambient-motion toggle (WCAG 2.2.2) and tab visibility. */
export function useAmbientMotion() {
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(
    readInitialAmbientPreference
  );
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState !== "hidden"
  );

  useEffect(() => {
    function handleVisibilityChange() {
      setIsPageVisible(document.visibilityState !== "hidden");
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      setAmbientEnabled(event.newValue !== "paused");
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const toggleAmbientMotion = useCallback(() => {
    setAmbientEnabled((current) => {
      const next = !current;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "active" : "paused");
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }, []);

  return { ambientEnabled, toggleAmbientMotion, isPageVisible };
}
