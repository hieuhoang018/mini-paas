"use client";

import type { DeploymentDto, PageDto } from "@minipaas/contracts";
import { Rocket, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { listDeployments } from "@/lib/api/deployments";
import { shortImage } from "@/lib/format/commits";
import { shortDeploymentId } from "@/lib/format/ids";
import { triggerLabel } from "@/lib/format/source";
import { deploymentStatus, isActiveDeployment } from "@/lib/format/status";
import { duration } from "@/lib/format/time";
import { EmptyState } from "../ui/empty-state";
import { ErrorNotice } from "../ui/error-notice";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";
import { CommitLine } from "./commit-line";
import { RedeployButton } from "./redeploy-button";
import styles from "./deploy-table.module.css";

const FILTERS = [
  { key: "all", label: "All", match: () => true },
  { key: "ready", label: "Ready", match: (d: DeploymentDto) => d.status === "READY" },
  { key: "failed", label: "Failed", match: (d: DeploymentDto) => d.status === "FAILED" },
  {
    key: "progress",
    label: "In progress",
    match: (d: DeploymentDto) => isActiveDeployment(d.status),
  },
  { key: "cancelled", label: "Cancelled", match: (d: DeploymentDto) => d.status === "CANCELLED" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

export function filterDeployments(rows: DeploymentDto[], filter: FilterKey, query: string) {
  const match = FILTERS.find((f) => f.key === filter)!.match;
  const q = query.trim().toLowerCase();
  return rows.filter(
    (d) =>
      match(d) &&
      (!q ||
        d.id.includes(q) ||
        shortDeploymentId(d.id).includes(q) ||
        d.image.toLowerCase().includes(q) ||
        (d.commitSha?.startsWith(q) ?? false) ||
        (d.build?.commitMessage?.toLowerCase().includes(q) ?? false)),
  );
}

interface Props {
  applicationId: string;
  firstPage: PageDto<DeploymentDto>;
  /** Rollbacks wait while a deployment is in progress or the app is being deleted. */
  locked: boolean;
}

export function DeployTable({ applicationId, firstPage, locked }: Props) {
  const [older, setOlder] = useState<DeploymentDto[]>([]);
  const [cursor, setCursor] = useState(firstPage.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");

  // Page 1 comes fresh from the server on each refresh; older pages don't change.
  const all = [...firstPage.items, ...older];
  const current = all.find((d) => d.status === "READY");
  const rows = filterDeployments(all, filter, query);

  async function loadOlder() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    try {
      const page = await listDeployments(applicationId, cursor);
      setOlder((r) => [...r, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(isApiError(err) ? err.message : "Couldn't load older deployments.");
    } finally {
      setLoading(false);
    }
  }

  if (all.length === 0) {
    return (
      <EmptyState icon={<Rocket size={22} aria-hidden="true" />} title="No deployments yet">
        Deploy to pull and start the container image.
      </EmptyState>
    );
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <label className={styles.search}>
          <Search size={14} aria-hidden="true" />
          <span className="sr-only">Search deployments</span>
          <input
            type="search"
            className="input"
            placeholder="Search by deployment, image, or commit..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className={styles.filters} role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className="button"
              data-variant="ghost"
              data-size="sm"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="muted">No deployments match.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Deployment</th>
                <th>Status</th>
                <th>Image</th>
                <th>Triggered by</th>
                <th>Duration</th>
                <th>Time</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="mono">
                    {shortDeploymentId(d.id)}
                    {d.id === current?.id && <span className={styles.current}>Current</span>}
                  </td>
                  <td>
                    <StatusBadge {...deploymentStatus(d.status)} />
                  </td>
                  <td className={styles.image}>
                    <span className="mono" title={d.image}>
                      {shortImage(d.image)}
                    </span>
                    {d.commitSha && (
                      <div>
                        <CommitLine deployment={d} />
                      </div>
                    )}
                    {d.error && <div className={styles.error}>{d.error.code}</div>}
                  </td>
                  <td className="muted small">{triggerLabel(d)}</td>
                  <td className="mono muted">
                    {d.startedAt && d.finishedAt ? duration(d.startedAt, d.finishedAt) : "—"}
                  </td>
                  <td className="mono muted" style={{ whiteSpace: "nowrap" }}>
                    <RelativeTime iso={d.createdAt} />
                  </td>
                  <td>
                    <div className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                      {d.status === "READY" && d.id !== current?.id && (
                        <RedeployButton
                          applicationId={applicationId}
                          deployment={d}
                          kind="rollback"
                          disabled={locked}
                        />
                      )}
                      <Link
                        href={`/apps/${applicationId}/deploys/${d.id}`}
                        className="button"
                        data-size="sm"
                      >
                        View
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ErrorNotice message={error} />
      {cursor && (
        <button
          type="button"
          className="button"
          onClick={loadOlder}
          disabled={loading}
          style={{ justifySelf: "start" }}
        >
          {loading ? "Loading…" : "Show older deployments"}
        </button>
      )}
    </div>
  );
}
