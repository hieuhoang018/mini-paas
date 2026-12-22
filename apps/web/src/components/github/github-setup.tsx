"use client";

import type { GithubInstallationDto } from "@minipaas/contracts";
import { CircleCheck, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { linkInstallation, listInstallations } from "@/lib/api/github";
import { linkErrorMessage } from "@/lib/format/github";

type State =
  | { kind: "linking" }
  | { kind: "linked"; installation: GithubInstallationDto }
  | { kind: "failed"; message: string };

/**
 * Linking a used `state` fails (a reload, the back button), but the installation may already be
 * linked from the first visit; then this shows it as connected.
 */
async function alreadyLinked(installationId: string): Promise<GithubInstallationDto | null> {
  const { items } = await listInstallations().catch(() => ({ items: [] }));
  return items.find((item) => item.githubInstallationId === installationId) ?? null;
}

/** GitHub sends the browser here after an install; this links the installation once. */
export function GithubSetup({
  installationId,
  state,
}: {
  installationId: string | null;
  state: string | null;
}) {
  const [result, setResult] = useState<State>(() =>
    installationId && state
      ? { kind: "linking" }
      : {
          kind: "failed",
          message: "GitHub didn't send an installation. Start again from the GitHub page.",
        },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!installationId || !state || started.current) return;
    started.current = true;
    linkInstallation(installationId, state)
      .then((installation) => setResult({ kind: "linked", installation }))
      .catch(async (err) => {
        const code = isApiError(err) ? err.code : undefined;
        const linked =
          code === "INVALID_INSTALL_STATE" ? await alreadyLinked(installationId) : null;
        setResult(
          linked
            ? { kind: "linked", installation: linked }
            : { kind: "failed", message: linkErrorMessage(code) },
        );
      });
  }, [installationId, state]);

  if (result.kind === "linking") {
    return (
      <div className="empty" role="status" style={{ borderStyle: "solid" }}>
        <p>Connecting GitHub…</p>
      </div>
    );
  }

  if (result.kind === "failed") {
    return (
      <div className="empty" style={{ borderStyle: "solid" }}>
        <CircleAlert size={22} aria-hidden="true" style={{ color: "var(--failed)" }} />
        <h1 className="section-title" style={{ color: "var(--text)" }}>
          GitHub wasn&apos;t connected
        </h1>
        <p role="alert">{result.message}</p>
        <Link href="/github" className="button">
          Back to GitHub
        </Link>
      </div>
    );
  }

  return (
    <div className="empty" style={{ borderStyle: "solid" }}>
      <CircleCheck size={22} aria-hidden="true" style={{ color: "var(--ok)" }} />
      <h1 className="section-title" style={{ color: "var(--text)" }}>
        GitHub connected
      </h1>
      <p>
        <code>{result.installation.accountLogin}</code> is linked. Create an app from one of its
        repositories in any project.
      </p>
      <div className="row" style={{ justifyContent: "center" }}>
        <Link href="/" className="button" data-variant="primary">
          Go to projects
        </Link>
        <Link href="/github" className="button">
          View GitHub connection
        </Link>
      </div>
    </div>
  );
}
