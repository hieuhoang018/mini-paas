/** A generic next step for each deployment error code (the safe message says what happened). */
const HINTS: Record<string, string> = {
  INVALID_IMAGE: "Check the image reference, e.g. nginx:1.29-alpine or ghcr.io/owner/app:1.0.",
  IMAGE_PULL_FAILED: "Check the image name and tag, and that the image is public.",
  INSUFFICIENT_RESOURCES:
    "Lower the CPU or memory in Settings → Resources, or free up the cluster.",
  ROLLOUT_TIMEOUT:
    "Check the app's logs. Make sure the container port and health check path are right. If the pod reason is OOMKilled, raise the memory limit in Settings → Resources.",
  K8S_UNAVAILABLE: "The cluster couldn't be reached. Retry once it's back.",
  INGRESS_FAILURE: "The app's route couldn't be created. Retry, and check the cluster's ingress.",
  INVALID_SPEC: "Check the app's settings and deploy again.",
  QUOTA_EXCEEDED:
    "Lower the CPU or memory in Settings → Resources, or delete another app in the project. Project settings shows what's in use.",
  SECRETS_UNAVAILABLE:
    "Set the secret again in Settings → Environment variables, then deploy. If it keeps failing, an admin should check the platform's encryption key.",
};

const FALLBACK = "Check the app's logs, then retry the deployment.";

export const failureHint = (code: string): string => HINTS[code] ?? FALLBACK;
