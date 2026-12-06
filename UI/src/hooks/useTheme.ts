import { useCallback, useEffect, useState } from "react";

export type ColorScheme = "dark" | "light";

const STORAGE_KEY = "rua-color-scheme";

function readInitialScheme(): ColorScheme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      return stored;
    }
  } catch {
    // Ignore restricted storage contexts.
  }
  return "dark";
}

function applyScheme(scheme: ColorScheme): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", scheme);
  }
  document.documentElement.classList.toggle("dark", scheme === "dark");
}

export function useTheme() {
  const [scheme, setScheme] = useState<ColorScheme>(readInitialScheme);

  useEffect(() => {
    applyScheme(scheme);
  }, [scheme]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      const next: ColorScheme = event.newValue === "light" ? "light" : "dark";
      setScheme(next);
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    setScheme((current) => {
      const next: ColorScheme = current === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }, []);

  return { scheme, toggleTheme };
}
