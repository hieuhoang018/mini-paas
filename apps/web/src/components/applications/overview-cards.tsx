import type { ApplicationDto, DeploymentDto, UserDto } from "@minipaas/contracts";
import { BarChart3, ChevronRight, Rocket } from "lucide-react";
import Link from "next/link";
import { shortDeploymentId } from "@/lib/format/ids";
import { formatResources } from "@/lib/format/resources";
import { deploymentStatus } from "@/lib/format/status";
import { duration } from "@/lib/format/time";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";

/** "admin@localhost" for the signed-in user's own deployments. */
export function requesterLabel(deployment: DeploymentDto, me: UserDto | null): string {
  return me && deployment.requestedById === me.id ? me.email : "Another user";
}

export function ResourceUsageCard({ app }: { app: ApplicationDto }) {
  return (
    <section className="card" aria-labelledby="usage-heading">
      <div className="card-head">
        <h2 id="usage-heading" className="section-title">
          Resource usage
        </h2>
        <span className="mono muted small">{formatResources(app.resources)}</span>
      </div>
      <div className="empty" style={{ padding: "24px 16px" }}>
        <BarChart3 size={20} aria-hidden="true" />
        <p>Usage metrics aren&apos;t available yet.</p>
      </div>
    </section>
  );
}

export function LatestDeploymentCard({
  app,
  deployment,
  me,
}: {
  app: ApplicationDto;
  deployment: DeploymentDto;
  me: UserDto | null;
}) {
  return (
    <section className="card" aria-labelledby="latest-heading">
      <div className="card-head">
        <h2 id="latest-heading" className="section-title">
          Latest deployment{" "}
          <span className="mono muted small">{shortDeploymentId(deployment.id)}</span>
        </h2>
        <Link
          href={`/apps/${app.id}/deploys/${deployment.id}`}
          className="small row"
          style={{ gap: 2 }}
        >
          View deployment <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <div className="row">
        <StatusBadge {...deploymentStatus(deployment.status)} />
        <code>{deployment.image}</code>
      </div>
      {deployment.error && (
        <p className="small" style={{ margin: "10px 0 0", color: "var(--failed)" }}>
          <code>{deployment.error.code}</code> {deployment.error.message}
        </p>
      )}
      <hr className="divider" />
      <dl className="facts">
        <div>
          <dt>Duration</dt>
          <dd className="mono">
            {deployment.startedAt && deployment.finishedAt
              ? duration(deployment.startedAt, deployment.finishedAt)
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Triggered by</dt>
          <dd>{requesterLabel(deployment, me)}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd className="mono muted">
            <RelativeTime iso={deployment.createdAt} />
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function SourceCard({ app }: { app: ApplicationDto }) {
  return (
    <section className="card" aria-labelledby="source-heading">
      <h2 id="source-heading" className="section-title" style={{ marginBottom: 16 }}>
        Source
      </h2>
      <dl className="facts" style={{ gridTemplateColumns: "1fr" }}>
        <div>
          <dt>Type</dt>
          <dd>Container image · public</dd>
        </div>
        <div>
          <dt>Image</dt>
          <dd className="mono" title={app.image}>
            {app.image}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function NotDeployedCard({ app }: { app: ApplicationDto }) {
  return (
    <section
      className="empty"
      aria-labelledby="first-deploy-heading"
      style={{ borderStyle: "solid" }}
    >
      <Rocket size={22} aria-hidden="true" />
      <h2 id="first-deploy-heading" className="section-title" style={{ color: "var(--text)" }}>
        Not deployed yet
      </h2>
      <p>
        Deploy to start serving traffic at <code>{app.url}</code>. Use the Deploy button above.
      </p>
    </section>
  );
}
