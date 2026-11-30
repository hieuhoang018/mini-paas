import type { Application } from "@minipaas/db";
import type { ApplicationSourceDto } from "@minipaas/contracts";

type SourceFields = Pick<
  Application,
  "sourceType" | "githubRepoFullName" | "githubBranch" | "githubWorkflowPath"
>;

/**
 * The app's image source. The DB guarantees a GITHUB app has every field (CHECK constraint);
 * the fallback only keeps the type honest. Internal ids (installation, repo id) stay private.
 */
export function toApplicationSourceDto(app: SourceFields): ApplicationSourceDto {
  if (app.sourceType !== "GITHUB") return { type: "IMAGE" };
  return {
    type: "GITHUB",
    repository: app.githubRepoFullName ?? "",
    branch: app.githubBranch ?? "",
    workflowPath: app.githubWorkflowPath ?? "",
  };
}
