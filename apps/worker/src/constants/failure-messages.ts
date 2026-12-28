/** User-facing failure text. Kept generic: never include raw cluster output. */
export const FAILURE_MESSAGES = {
  invalidImage: "The image reference is not valid.",
  imagePull: "The image could not be pulled. Check the name and tag, and that the image is public.",
  unschedulable:
    "There isn't enough CPU or memory in the cluster to run the app. Try smaller resources.",
  crashing: "The container kept crashing and never became ready. Check the app's logs.",
  neverReady:
    "The app never became ready in time. Check the container port and the health check path.",
  invalidSpec: "The deployment settings are invalid",
  clusterRejected: "The cluster rejected the app's configuration.",
  ingressRejected: "The cluster rejected the app's ingress route.",
  ownershipConflict:
    "A Kubernetes object with this app's name already exists and isn't managed by MiniPaaS.",
  forbidden: "The worker isn't allowed to change the cluster.",
  clusterUnavailable: "The Kubernetes API is temporarily unavailable.",
  registryUnavailable: "The image registry could not be reached.",
  secretsUnavailable:
    "A secret environment variable couldn't be read. Set it again in the app's settings, or ask an admin to check the platform's encryption key.",
  quotaExceeded:
    "The project's CPU, memory, or pod quota is used up, so the app's pods couldn't start. Use smaller resources or delete another app in the project.",
  unexpected: "An unexpected error occurred while deploying.",
  gaveUp: (attempts: number) => `Gave up after ${attempts} attempts.`,
} as const;
