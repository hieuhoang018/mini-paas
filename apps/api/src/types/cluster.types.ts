/** What the API needs to know about one app pod. */
export interface PodSummary {
  name: string;
  /** Deployment that created the pod (annotation), so logs can be tied to history. */
  deploymentId: string | null;
  phase: string;
  ready: boolean;
  restartCount: number;
  /** Why it isn't healthy (waiting reason, or last termination reason), e.g. CrashLoopBackOff. */
  reason: string | null;
  createdAt: string | null;
}

export interface PodLogOptions {
  container: string;
  tailLines: number;
  limitBytes: number;
  /** Logs of the previous (crashed) container instead of the current one. */
  previous: boolean;
}

/**
 * Read-only cluster access for the API. It only reads pods and their logs inside a project
 * namespace taken from the DB; it never writes. The worker owns all changes.
 */
export interface ClusterReader {
  /** Resolves when the Kubernetes API answers (a cheap version request); rejects otherwise. */
  ping(): Promise<void>;
  listAppPods(namespace: string, applicationId: string): Promise<PodSummary[]>;
  /** Raw log text. Null when the container has no logs to give (not started, no previous). */
  readPodLogs(namespace: string, pod: string, options: PodLogOptions): Promise<string | null>;
}
