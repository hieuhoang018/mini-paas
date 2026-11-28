"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface ShellState {
  /** Mobile drawer. */
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  /** The project whose apps the sidebar lists (set by project and app pages). */
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
}

const ShellContext = createContext<ShellState | null>(null);

export function ShellProvider({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeProjectId, setActive] = useState<string | null>(null);
  const setActiveProjectId = useCallback((id: string | null) => setActive(id), []);
  const value = useMemo(
    () => ({ menuOpen, setMenuOpen, activeProjectId, setActiveProjectId }),
    [menuOpen, activeProjectId, setActiveProjectId],
  );
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside ShellProvider");
  return ctx;
}
