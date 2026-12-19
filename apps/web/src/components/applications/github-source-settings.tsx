import type { ApplicationDto, BuildDto } from "@minipaas/contracts";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { buildStatus } from "@/lib/format/builds";
import { repositoryUrl, shortSha } from "@/lib/format/commits";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";

/** Read-only: the repository, branch, and workflow are fixed when the app is created. */
export function GithubSourceSettings({
  app,
  latestBuild,
}: {
  app: ApplicationDto;
  latestBuild: BuildDto | null;
}) {
  if (app.source.type !== "GITHUB") return null;
  const { repository, branch, workflowPath } = app.source;
  return (
    <section className="card" aria-labelledby="github-heading">
      <h2 id="github-heading" className="section-title" style={{ marginBottom: 4 }}>
        GitHub
      </h2>
      <p className="muted small" style={{ margin: "0 0 16px" }}>
        Every successful build on this branch deploys.
      </p>
      <dl className="facts">
        <div>
          <dt>Repository</dt>
          <dd className="mono">
            <a href={repositoryUrl(repository)} target="_blank" rel="noreferrer">
              {repository} <ExternalLink size={12} aria-hidden="true" />
            </a>
          </dd>
        </div>
        <div>
          <dt>Branch</dt>
          <dd className="mono">{branch}</dd>
        </div>
        <div>
          <dt>Workflow file</dt>
          <dd className="mono">{workflowPath}</dd>
        </div>
        <div>
          <dt>Latest build</dt>
          <dd>
            {latestBuild ? (
              <span className="row" style={{ gap: 8 }}>
                <StatusBadge {...buildStatus(latestBuild.status)} />
                <span className="mono">{shortSha(latestBuild.commitSha)}</span>
                <span className="muted small">
                  <RelativeTime iso={latestBuild.createdAt} />
                </span>
                <Link href={`/apps/${app.id}/builds`} className="small">
                  All builds
                </Link>
              </span>
            ) : (
              <span className="muted">None yet</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
