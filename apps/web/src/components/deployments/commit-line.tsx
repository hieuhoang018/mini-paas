import type { DeploymentDto } from "@minipaas/contracts";
import { shortSha } from "@/lib/format/commits";

/** "1a2b3c4 · Fix login" for a deployment of a commit; nothing for image deploys. */
export function CommitLine({ deployment }: { deployment: DeploymentDto }) {
  if (!deployment.commitSha) return null;
  const message = deployment.build?.commitMessage;
  return (
    <span className="small" title={message ?? undefined}>
      <span className="mono">{shortSha(deployment.commitSha)}</span>
      {message && <span className="muted"> · {message}</span>}
    </span>
  );
}
