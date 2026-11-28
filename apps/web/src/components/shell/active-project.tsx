"use client";

import { useEffect } from "react";
import { useShell } from "./shell-context";

/** Tells the sidebar which project's apps to list while this page is shown. */
export function ActiveProject({ projectId }: { projectId: string }) {
  const { setActiveProjectId } = useShell();
  useEffect(() => {
    setActiveProjectId(projectId);
    return () => setActiveProjectId(null);
  }, [projectId, setActiveProjectId]);
  return null;
}
