"use client";

import { CloudOff } from "lucide-react";

/**
 * Shown when a page couldn't load, most often because the API isn't running.
 * (Next.js hides server error messages in production, so the copy covers both cases.)
 */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="content">
      <div className="empty" style={{ marginTop: 48 }}>
        <CloudOff size={24} aria-hidden="true" />
        <h1 className="page-title" style={{ color: "var(--text)" }}>
          This page couldn&apos;t load
        </h1>
        <p>
          The MiniPaaS API may not be running. Start it with{" "}
          <code>pnpm --filter @minipaas/api dev</code>, then try again.
        </p>
        <button type="button" className="button" data-variant="primary" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
