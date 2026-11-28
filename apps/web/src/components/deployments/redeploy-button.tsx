"use client";

import type { DeploymentDto } from "@minipaas/contracts";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { deploy, settingsOf } from "@/lib/api/deployments";
import { shortDeploymentId } from "@/lib/format/ids";
import { Dialog } from "../ui/dialog";
import { ErrorNotice } from "../ui/error-notice";
import { useToast } from "../ui/toast";

interface Props {
  applicationId: string;
  deployment: DeploymentDto;
  /** "retry" deploys the same settings again; "rollback" asks first. */
  kind: "retry" | "rollback";
  disabled?: boolean;
  variant?: "primary" | "default";
}

/** Deploys exactly what an earlier deployment ran with, as a new deployment. */
export function RedeployButton({ applicationId, deployment, kind, disabled, variant }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    try {
      const queued = await deploy(applicationId, settingsOf(deployment));
      toast.ok(
        kind === "retry" ? "Deployment queued" : "Rollback queued",
        shortDeploymentId(queued.deploymentId),
      );
      setOpen(false);
      router.push(`/apps/${applicationId}/deploys/${queued.deploymentId}`);
      router.refresh();
    } catch (err) {
      const message = isApiError(err) ? err.message : "Couldn't start the deployment.";
      if (kind === "retry") toast.failed("Couldn't retry the deployment", message);
      else setError(message);
    } finally {
      setPending(false);
    }
  }

  const label = kind === "retry" ? "Retry deployment" : "Roll back to this";
  return (
    <>
      <button
        type="button"
        className="button"
        data-variant={variant === "primary" ? "primary" : undefined}
        data-size={kind === "rollback" ? "sm" : undefined}
        disabled={disabled || pending}
        onClick={() => (kind === "retry" ? run() : setOpen(true))}
      >
        {kind === "retry" && <RotateCcw size={14} aria-hidden="true" />}
        {pending && kind === "retry" ? "Starting…" : label}
      </button>
      {kind === "rollback" && (
        <Dialog
          open={open}
          title="Roll back deployment"
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="button"
                data-variant="primary"
                onClick={run}
                disabled={pending}
              >
                {pending ? "Starting…" : "Deploy"}
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            Deploy <code>{deployment.image}</code> again with the settings of{" "}
            <code>{shortDeploymentId(deployment.id)}</code>? This creates a new deployment.
          </p>
          <ErrorNotice message={error} />
        </Dialog>
      )}
    </>
  );
}
