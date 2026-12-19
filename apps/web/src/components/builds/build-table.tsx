"use client";

import type { BuildDto, PageDto } from "@minipaas/contracts";
import { ExternalLink, GitCommitHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { listBuilds } from "@/lib/api/builds";
import { buildStatus, notDeployedReason } from "@/lib/format/builds";
import { shortSha } from "@/lib/format/commits";
import { shortDeploymentId } from "@/lib/format/ids";
import { duration } from "@/lib/format/time";
import { EmptyState } from "../ui/empty-state";
import { ErrorNotice } from "../ui/error-notice";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";
import styles from "./build-table.module.css";

interface Props {
  applicationId: string;
  branch: string;
  firstPage: PageDto<BuildDto>;
}

/** What became of a build: its deployment, why it wasn't deployed, or nothing yet. */
export function BuildOutcome({ applicationId, build }: { applicationId: string; build: BuildDto }) {
  if (build.deploymentId) {
    return (
      <Link href={`/apps/${applicationId}/deploys/${build.deploymentId}`} className="mono">
        {shortDeploymentId(build.deploymentId)}
      </Link>
    );
  }
  if (build.deployErrorCode) {
    const reason = notDeployedReason(build.deployErrorCode);
    return (
      <span className={styles.reason} title={reason.hint}>
        {reason.label}
        <span className="sr-only">: {reason.hint}</span>
      </span>
    );
  }
  if (build.status === "SUCCEEDED") return <span className="muted">Deploying…</span>;
  if (build.status === "FAILED" || build.status === "CANCELLED") {
    return <span className="muted">Not deployed</span>;
  }
  return <span className="muted">—</span>;
}

export function BuildTable({ applicationId, branch, firstPage }: Props) {
  const [older, setOlder] = useState<BuildDto[]>([]);
  const [cursor, setCursor] = useState(firstPage.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = [...firstPage.items, ...older];

  async function loadMore() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    try {
      const page = await listBuilds(applicationId, cursor);
      setOlder((r) => [...r, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(isApiError(err) ? err.message : "Couldn't load more builds.");
    } finally {
      setLoading(false);
    }
  }

  if (rows.length === 0) {
    return (
      <EmptyState icon={<GitCommitHorizontal size={22} aria-hidden="true" />} title="No builds yet">
        Push to <code>{branch}</code> to start one. Builds show up here as GitHub runs them.
      </EmptyState>
    );
  }

  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Commit</th>
              <th>Started</th>
              <th>Duration</th>
              <th>Deployment</th>
              <th>
                <span className="sr-only">Run</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>
                  <StatusBadge {...buildStatus(b.status)} />
                </td>
                <td className={styles.commit}>
                  <span className="mono">{shortSha(b.commitSha)}</span>{" "}
                  <span title={b.commitMessage ?? undefined}>
                    {b.commitMessage ?? "(no message)"}
                  </span>
                  <div className="muted small mono">
                    {b.branch}
                    {b.runAttempt > 1 && ` · attempt ${b.runAttempt}`}
                  </div>
                </td>
                <td className="mono muted">
                  <RelativeTime iso={b.startedAt ?? b.createdAt} />
                </td>
                <td className="mono muted">
                  {b.startedAt && b.finishedAt ? duration(b.startedAt, b.finishedAt) : "—"}
                </td>
                <td>
                  <BuildOutcome applicationId={applicationId} build={b} />
                </td>
                <td>
                  {b.runUrl && (
                    <a
                      href={b.runUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="button"
                      data-size="sm"
                    >
                      View run <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ErrorNotice message={error} />
      {cursor && (
        <button
          type="button"
          className="button"
          onClick={loadMore}
          disabled={loading}
          style={{ justifySelf: "start" }}
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
