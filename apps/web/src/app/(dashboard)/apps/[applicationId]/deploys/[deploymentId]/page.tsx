import { ChevronLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requesterLabel } from "@/components/applications/overview-cards";
import { DeploymentLogs } from "@/components/deployments/deployment-logs";
import { DeploymentTimeline } from "@/components/deployments/deployment-timeline";
import { FailurePanel } from "@/components/deployments/failure-panel";
import { RedeployButton } from "@/components/deployments/redeploy-button";
import { CopyButton } from "@/components/ui/copy-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getApplication } from "@/lib/api/applications";
import { getDeployment } from "@/lib/api/deployments";
import { orNotFound } from "@/lib/api/or-not-found";
import { getMe } from "@/lib/api/platform";
import { getProject } from "@/lib/api/projects";
import { notOwnerReason } from "@/lib/format/access";
import { digestOf, shortImage, shortSha } from "@/lib/format/commits";
import { shortDeploymentId } from "@/lib/format/ids";
import { formatResources } from "@/lib/format/resources";
import { deploymentStatus, isActiveDeployment } from "@/lib/format/status";
import { duration } from "@/lib/format/time";

interface Props {
  params: Promise<{ applicationId: string; deploymentId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: shortDeploymentId((await params).deploymentId) };
}

export default async function DeploymentPage({ params }: Props) {
  const { applicationId, deploymentId } = await params;
  const [app, deployment, me] = await Promise.all([
    orNotFound(getApplication(applicationId)),
    orNotFound(getDeployment(deploymentId)),
    getMe().catch(() => null),
  ]);
  if (deployment.applicationId !== app.id) notFound();
  const project = await getProject(app.projectId);

  const active = isActiveDeployment(deployment.status);
  // Admins viewing someone else's app can't deploy it, so retry and rollback stay off too.
  const appBusy =
    app.status === "DELETING" ||
    notOwnerReason(project, me) !== undefined ||
    (app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false);

  return (
    <div className="stack" style={{ gap: 24 }}>
      <Link href={`/apps/${app.id}/deploys`} className="small row muted" style={{ gap: 2 }}>
        <ChevronLeft size={14} aria-hidden="true" /> All deploys
      </Link>

      <section className="card stack" aria-labelledby="deployment-heading">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <h2 id="deployment-heading" className="section-title row">
            Deployment <span className="mono">{shortDeploymentId(deployment.id)}</span>
            <StatusBadge {...deploymentStatus(deployment.status)} />
          </h2>
          {deployment.status === "READY" && app.latestDeployment?.id !== deployment.id && (
            <RedeployButton
              applicationId={app.id}
              deployment={deployment}
              kind="rollback"
              disabled={appBusy}
            />
          )}
        </div>
        <DeploymentTimeline deployment={deployment} />
        <hr className="divider" style={{ margin: 0 }} />
        <dl className="facts">
          <div>
            <dt>Image</dt>
            <dd className="mono" title={deployment.image}>
              {shortImage(deployment.image)}
            </dd>
          </div>
          <div>
            <dt>Port</dt>
            <dd className="mono">{deployment.containerPort}</dd>
          </div>
          <div>
            <dt>Resources</dt>
            <dd className="mono">{formatResources(deployment.resources)}</dd>
          </div>
          <div>
            <dt>Health check</dt>
            <dd className="mono">{deployment.healthCheckPath ?? "TCP connect"}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd className="mono">
              {deployment.startedAt && deployment.finishedAt
                ? duration(deployment.startedAt, deployment.finishedAt)
                : active
                  ? "In progress"
                  : "—"}
            </dd>
          </div>
          <div>
            <dt>Triggered by</dt>
            <dd>{requesterLabel(deployment, me)}</dd>
          </div>
        </dl>
      </section>

      {deployment.commitSha && (
        <section className="card" aria-labelledby="source-heading">
          <div className="card-head">
            <h2 id="source-heading" className="section-title">
              Source
            </h2>
            {deployment.build?.runUrl && (
              <a
                href={deployment.build.runUrl}
                target="_blank"
                rel="noreferrer"
                className="button"
                data-size="sm"
              >
                View workflow run <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
          <dl className="facts">
            <div>
              <dt>Commit</dt>
              <dd>
                <span className="mono">{shortSha(deployment.commitSha)}</span>
                {deployment.build?.commitMessage && (
                  <span className="muted"> · {deployment.build.commitMessage}</span>
                )}
              </dd>
            </div>
            {digestOf(deployment.image) && (
              <div>
                <dt>Digest</dt>
                <dd className="row" style={{ flexWrap: "nowrap" }}>
                  <code title={digestOf(deployment.image)!}>
                    {digestOf(deployment.image)!.slice(0, 19)}…
                  </code>
                  <CopyButton text={digestOf(deployment.image)!} label="Copy digest" />
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      <FailurePanel applicationId={app.id} deployment={deployment} canRetry={!appBusy} />

      <DeploymentLogs applicationId={app.id} deploymentId={deployment.id} live={active} />
    </div>
  );
}
