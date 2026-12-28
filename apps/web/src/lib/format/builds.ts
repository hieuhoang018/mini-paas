import type { BuildDeployErrorCode, BuildStatus } from "@minipaas/contracts";
import type { StatusView } from "./status";

const BUILD: Record<BuildStatus, StatusView> = {
  QUEUED: { label: "Queued", tone: "progress" },
  IN_PROGRESS: { label: "Building", tone: "progress" },
  SUCCEEDED: { label: "Succeeded", tone: "ok" },
  FAILED: { label: "Failed", tone: "failed" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export const buildStatus = (status: BuildStatus) => BUILD[status];

export interface NotDeployedReason {
  label: string;
  /** What happened and what to do, in one sentence. */
  hint: string;
}

const NOT_DEPLOYED: Record<BuildDeployErrorCode, NotDeployedReason> = {
  IMAGE_NOT_FOUND: {
    label: "Image not found",
    hint: "No image is tagged with this commit. Check that the workflow pushes ghcr.io/<owner>/<repo>:<commit sha>.",
  },
  IMAGE_NOT_PUBLIC: {
    label: "Image not public",
    hint: "The registry refused an anonymous pull. Make the GHCR package public, then re-run the workflow.",
  },
  INVALID_IMAGE: {
    label: "Invalid image",
    hint: "The app's image path isn't valid on the configured registry.",
  },
  REGISTRY_UNAVAILABLE: {
    label: "Registry unreachable",
    hint: "The image registry couldn't be reached. Re-run the workflow to try again.",
  },
  SUPERSEDED: {
    label: "Newer build deployed",
    hint: "A newer build of this app was already deployed, so this one was skipped.",
  },
  PROJECT_QUOTA_EXCEEDED: {
    label: "Over project quota",
    hint: "Deploying it would go over the project's CPU, memory, or pod quota. Lower the app's resources or delete another app, then re-run the workflow.",
  },
  INTERNAL_ERROR: {
    label: "Couldn't deploy",
    hint: "Something unexpected went wrong. Re-run the workflow to try again.",
  },
};

/** Why a successful build wasn't deployed; unknown codes still get a readable label. */
export function notDeployedReason(code: string): NotDeployedReason {
  return NOT_DEPLOYED[code as BuildDeployErrorCode] ?? { label: code, hint: code };
}

/** A build still running on GitHub. */
export const isActiveBuild = (status: BuildStatus) =>
  status === "QUEUED" || status === "IN_PROGRESS";
