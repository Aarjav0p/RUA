import { useCallback, useEffect, useState } from "react";

const COLLAPSED_KEY = "rua.sidebarCollapsed";

function readCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(COLLAPSED_KEY);
    if (stored === "true") return true;
    if (stored === "false") return false;
  } catch {
    // Fall through to the desktop default.
  }
  return false;
}

export function useSidebar(): {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggle: () => void;
} {
  const [collapsed, setCollapsedState] = useState(readCollapsed);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, String(collapsed));
    } catch {
      // Persistence is best effort; the sidebar still works without it.
    }
  }, [collapsed]);

  const setCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
  }, []);

  const toggle = useCallback(() => {
    setCollapsedState((previous) => !previous);
  }, []);

  return { collapsed, setCollapsed, toggle };
}
