import type { DeploymentDto } from "@minipaas/contracts";
import { CircleAlert } from "lucide-react";
import { failureHint } from "@/lib/format/failure-hints";
import { RedeployButton } from "./redeploy-button";
import styles from "./failure-panel.module.css";

export function FailurePanel({
  applicationId,
  deployment,
  canRetry,
}: {
  applicationId: string;
  deployment: DeploymentDto;
  canRetry: boolean;
}) {
  if (!deployment.error) return null;
  return (
    <section className={styles.panel} aria-labelledby="failure-heading" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <div className={styles.body}>
        <h2 id="failure-heading" className="section-title">
          Deployment failed <code className={styles.code}>{deployment.error.code}</code>
        </h2>
        <p className={styles.message}>{deployment.error.message}</p>
        <p className={styles.hint}>
          <strong>What to try:</strong> {failureHint(deployment.error.code)}
        </p>
        {canRetry && (
          <div>
            <RedeployButton applicationId={applicationId} deployment={deployment} kind="retry" />
          </div>
        )}
      </div>
    </section>
  );
}
