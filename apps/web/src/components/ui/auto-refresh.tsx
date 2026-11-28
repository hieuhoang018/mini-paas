"use client";

import { useRouter } from "next/navigation";
import { usePolling } from "@/hooks/use-polling";

/** Re-renders the server page on an interval while something is changing. */
export function AutoRefresh({
  active,
  intervalMs = 2500,
}: {
  active: boolean;
  intervalMs?: number;
}) {
  const router = useRouter();
  usePolling(async () => router.refresh(), intervalMs, { enabled: active });
  return null;
}
