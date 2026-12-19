import type { ApplicationDto, DeploymentDto } from "@minipaas/contracts";
import { shortImage } from "./commits";

/** One line for where an app's image comes from: "owner/name · main" or the image. */
export function sourceLabel(app: ApplicationDto): string {
  return app.source.type === "GITHUB"
    ? `${app.source.repository} · ${app.source.branch}`
    : shortImage(app.image);
}

/**
 * The image a GitHub app can be redeployed with: its latest deployment's pinned image.
 * Null before the first build was deployed (the tagless repository can't be deployed).
 */
export function redeployImage(app: ApplicationDto): string | null {
  if (app.source.type !== "GITHUB") return app.image;
  return app.latestDeployment?.image ?? null;
}

/** "GitHub build" for deployments a build produced, "Manual" otherwise. */
export const triggerLabel = (deployment: DeploymentDto): string =>
  deployment.trigger === "GITHUB_BUILD" ? "GitHub build" : "Manual";
