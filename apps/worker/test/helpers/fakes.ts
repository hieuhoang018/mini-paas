import type { AppResources } from "@minipaas/kubernetes";
import { LeaseLostError } from "../../src/errors/lease-lost.error.js";
import type { BuildRepository, QueueBuildInput } from "../../src/repositories/build.repository.js";
import type { DeletionRepository } from "../../src/repositories/deletion.repository.js";
import type { DeploymentRepository } from "../../src/repositories/deployment.repository.js";
import type { JobRepository } from "../../src/repositories/job.repository.js";
import type {
  BuildDeployContext,
  BuildDeployErrorCode,
  QueueBuildResult,
} from "../../src/types/build.types.js";
import type { DeploymentContext } from "../../src/types/deployment.types.js";
import type { DeploymentFailure } from "../../src/types/failure.types.js";
import type {
  ClaimedJob,
  DeleteApplicationJob,
  DeleteJob,
  DeleteProjectJob,
} from "../../src/types/job.types.js";
import type { KubernetesGateway } from "../../src/types/kubernetes.types.js";
import type { RolloutObservation } from "../../src/types/rollout.types.js";

type JobEvent =
  | { type: "renew" }
  | { type: "complete" }
  | { type: "retry"; nextAttemptAt: Date; errorCode: string }
  | { type: "release"; nextAttemptAt?: Date }
  | { type: "fail"; errorCode: string };

export class FakeJobRepository implements JobRepository {
  readonly events: JobEvent[] = [];
  queue: ClaimedJob[] = [];
  /** When true, fenced writes throw LeaseLostError. */
  leaseLost = false;
  claimError: Error | undefined;

  async claimNext(): Promise<ClaimedJob | null> {
    if (this.claimError) throw this.claimError;
    return this.queue.shift() ?? null;
  }
  async renewLease(job: ClaimedJob): Promise<void> {
    this.fence(job);
    this.events.push({ type: "renew" });
  }
  async complete(job: ClaimedJob): Promise<void> {
    this.fence(job);
    this.events.push({ type: "complete" });
  }
  async scheduleRetry(job: ClaimedJob, nextAttemptAt: Date, errorCode: string): Promise<void> {
    this.fence(job);
    this.events.push({ type: "retry", nextAttemptAt, errorCode });
  }
  async release(job: ClaimedJob, nextAttemptAt?: Date): Promise<void> {
    this.fence(job);
    this.events.push(nextAttemptAt ? { type: "release", nextAttemptAt } : { type: "release" });
  }
  async fail(job: ClaimedJob, errorCode: string): Promise<void> {
    this.fence(job);
    this.events.push({ type: "fail", errorCode });
  }
  private fence(job: ClaimedJob): void {
    if (this.leaseLost) throw new LeaseLostError(job.id);
  }
}

export class FakeDeploymentRepository implements DeploymentRepository {
  readonly statuses: string[] = [];
  failure: Pick<DeploymentFailure, "code" | "safeMessage"> | undefined;

  constructor(
    public context: DeploymentContext | null,
    private readonly jobs: FakeJobRepository,
  ) {}

  async loadContext(): Promise<DeploymentContext | null> {
    return this.context;
  }
  async markApplying(job: ClaimedJob): Promise<void> {
    await this.jobs.renewLease(job);
    this.statuses.push("APPLYING");
  }
  async markReady(job: ClaimedJob): Promise<void> {
    await this.jobs.renewLease(job);
    this.statuses.push("READY");
  }
  async markFailed(job: ClaimedJob, failure: Pick<DeploymentFailure, "code" | "safeMessage">) {
    await this.jobs.renewLease(job);
    this.statuses.push("FAILED");
    this.failure = failure;
  }
}

export class FakeDeletionRepository implements DeletionRepository {
  readonly finished: string[] = [];
  failedWith: string | undefined;

  constructor(private readonly jobs: FakeJobRepository) {}

  async finishApplicationDeletion(job: DeleteApplicationJob): Promise<void> {
    await this.jobs.renewLease(job);
    this.finished.push(`app:${job.applicationId}`);
  }
  async finishProjectDeletion(job: DeleteProjectJob): Promise<void> {
    await this.jobs.renewLease(job);
    this.finished.push(`project:${job.projectId}`);
  }
  async markFailed(job: DeleteJob, failure: { code: string }): Promise<void> {
    await this.jobs.renewLease(job);
    this.failedWith = failure.code;
  }
}

export class FakeBuildRepository implements BuildRepository {
  readonly queued: QueueBuildInput[] = [];
  notDeployed: BuildDeployErrorCode | undefined;
  /** What queueDeployment answers; "queued" by default. */
  queueResult: QueueBuildResult = { status: "queued", deploymentId: "dep-1" };
  loadError: unknown;

  constructor(
    public context: BuildDeployContext | null,
    private readonly jobs: FakeJobRepository,
  ) {}

  async loadContext(): Promise<BuildDeployContext | null> {
    if (this.loadError) throw this.loadError;
    return this.context;
  }
  async queueDeployment(job: ClaimedJob, input: QueueBuildInput): Promise<QueueBuildResult> {
    await this.jobs.renewLease(job);
    if (this.queueResult.status === "queued") this.queued.push(input);
    return this.queueResult;
  }
  async markNotDeployed(job: ClaimedJob, code: BuildDeployErrorCode): Promise<void> {
    await this.jobs.renewLease(job);
    this.notDeployed = code;
  }
}

/** Returns scripted observations in order; the last one repeats. */
export class FakeGateway implements KubernetesGateway {
  readonly applied: AppResources[] = [];
  readonly deleted: string[] = [];
  applyError: unknown;
  observeError: unknown;
  deleteError: unknown;

  pingError: unknown;

  constructor(private readonly observations: RolloutObservation[] = []) {}

  async ping(): Promise<void> {
    if (this.pingError) throw this.pingError;
  }

  async apply(resources: AppResources): Promise<void> {
    if (this.applyError) throw this.applyError;
    this.applied.push(resources);
  }
  async deleteAppResources(namespace: string, projectId: string, applicationId: string) {
    if (this.deleteError) throw this.deleteError;
    this.deleted.push(`app:${namespace}/${projectId}/${applicationId}`);
  }
  async deleteProjectNamespace(namespace: string, projectId: string) {
    if (this.deleteError) throw this.deleteError;
    this.deleted.push(`namespace:${namespace}/${projectId}`);
  }
  async observeRollout(): Promise<RolloutObservation> {
    if (this.observeError) throw this.observeError;
    const next = this.observations.length > 1 ? this.observations.shift() : this.observations[0];
    if (!next) throw new Error("FakeGateway: no observation scripted");
    return next;
  }
}

/** Fake clock: `sleep` advances time instantly. */
export function fakeClock(start = 1_000_000) {
  let now = start;
  return {
    now: () => now,
    sleep: async (ms: number) => {
      now += ms;
    },
  };
}
