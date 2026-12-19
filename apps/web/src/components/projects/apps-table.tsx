import type { ApplicationDto } from "@minipaas/contracts";
import { Box } from "lucide-react";
import Link from "next/link";
import { shortDeploymentId } from "@/lib/format/ids";
import { sourceLabel } from "@/lib/format/source";
import { applicationStatus } from "@/lib/format/status";
import { EmptyState } from "../ui/empty-state";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";

export function AppsTable({ apps, createHref }: { apps: ApplicationDto[]; createHref?: string }) {
  if (apps.length === 0) {
    return (
      <EmptyState
        icon={<Box size={22} aria-hidden="true" />}
        action={
          createHref && (
            <Link href={createHref} className="button" data-variant="primary">
              Create application
            </Link>
          )
        }
      >
        No apps yet. Deploy a public container image or a GitHub repository.
      </EmptyState>
    );
  }
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Application</th>
            <th>Status</th>
            <th>Source</th>
            <th>URL</th>
            <th>Latest deployment</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {apps.map((app) => (
            <tr key={app.id}>
              <td>
                <Link href={`/apps/${app.id}`} style={{ color: "var(--text)", fontWeight: 500 }}>
                  {app.slug}
                </Link>
              </td>
              <td>
                <StatusBadge {...applicationStatus(app.status)} />
              </td>
              <td className="mono muted" title={app.image}>
                {sourceLabel(app)}
              </td>
              <td className="mono">
                {app.status === "RUNNING" ? (
                  <a href={app.url} target="_blank" rel="noreferrer">
                    {app.url}
                  </a>
                ) : (
                  <span className="muted">{app.url}</span>
                )}
              </td>
              <td className="mono muted">
                {app.latestDeployment ? (
                  <Link href={`/apps/${app.id}/deploys/${app.latestDeployment.id}`}>
                    {shortDeploymentId(app.latestDeployment.id)}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
              <td className="mono muted">
                <RelativeTime iso={app.updatedAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
