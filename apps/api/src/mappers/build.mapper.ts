import type { BuildDto } from "@minipaas/contracts";
import type { Build } from "@minipaas/db";

export function toBuildDto(build: Build): BuildDto {
  return {
    id: build.id,
    applicationId: build.applicationId,
    status: build.status,
    runAttempt: build.runAttempt,
    commitSha: build.commitSha,
    commitMessage: build.commitMessage,
    branch: build.branch,
    conclusion: build.conclusion,
    runUrl: build.runUrl,
    imageDigest: build.imageDigest,
    deployErrorCode: build.deployErrorCode,
    deploymentId: build.deploymentId,
    startedAt: build.startedAt?.toISOString() ?? null,
    finishedAt: build.finishedAt?.toISOString() ?? null,
    createdAt: build.createdAt.toISOString(),
  };
}
