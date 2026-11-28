import type { ClusterReader, PodLogOptions, PodSummary } from "../../src/types/cluster.types.js";

export function makePod(overrides: Partial<PodSummary> = {}): PodSummary {
  return {
    name: "app-0190a0000000-abc12",
    deploymentId: "0190a000-0000-7000-8000-0000000000d1",
    phase: "Running",
    ready: true,
    restartCount: 0,
    reason: null,
    createdAt: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

/** In-memory ClusterReader. Records every call so tests can check scoping and caps. */
export class FakeClusterReader implements ClusterReader {
  readonly listCalls: Array<{ namespace: string; applicationId: string }> = [];
  readonly logCalls: Array<{ namespace: string; pod: string; options: PodLogOptions }> = [];
  listError: unknown;
  pingError: unknown;
  logErrors = new Map<string, unknown>();

  constructor(
    public pods: PodSummary[] = [],
    public logs = new Map<string, string | null>(),
  ) {}

  async ping(): Promise<void> {
    if (this.pingError) throw this.pingError;
  }

  async listAppPods(namespace: string, applicationId: string): Promise<PodSummary[]> {
    this.listCalls.push({ namespace, applicationId });
    if (this.listError) throw this.listError;
    return this.pods;
  }

  async readPodLogs(namespace: string, pod: string, options: PodLogOptions) {
    this.logCalls.push({ namespace, pod, options });
    const error = this.logErrors.get(pod);
    if (error) throw error;
    return this.logs.get(pod) ?? null;
  }
}
