import type { ApplicationDto } from "@minipaas/contracts";
import { ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";
import { applicationStatus, isActiveDeployment } from "@/lib/format/status";
import { CopyButton } from "../ui/copy-button";
import { StatusBadge } from "../ui/status-badge";
import { DeployButton } from "./deploy-dialog";

export function AppHeader({ app }: { app: ApplicationDto }) {
  const deploying = app.latestDeployment ? isActiveDeployment(app.latestDeployment.status) : false;
  const deleting = app.status === "DELETING";
  return (
    <>
      {deleting && (
        <p className="notice" data-tone="removing" role="status" style={{ marginBottom: 20 }}>
          <Trash2 size={16} aria-hidden="true" />
          <span>
            Application is being deleted. Removing the Kubernetes deployment and ingress route.
            Actions are disabled.
          </span>
        </p>
      )}
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div className="row">
            <h1 className="page-title">{app.slug}</h1>
            <StatusBadge {...applicationStatus(app.status)} />
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <code className="muted">{app.url}</code>
            <CopyButton text={app.url} label="Copy URL" />
            <a
              href={app.url}
              target="_blank"
              rel="noreferrer"
              className="button"
              data-size="icon"
              aria-label="Open the app"
              title="Open the app"
            >
              <ExternalLink size={14} />
            </a>
          </div>
        </div>
        {!deleting && (
          <div className="row" style={{ alignItems: "flex-start" }}>
            <DeployButton
              applicationId={app.id}
              slug={app.slug}
              currentImage={app.image}
              disabledReason={deploying ? "A deployment is in progress." : undefined}
            />
            <Link
              href={`/apps/${app.id}/settings#danger`}
              className="button"
              data-size="icon"
              aria-label="Delete application"
              title="Delete application"
            >
              <Trash2 size={14} />
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
