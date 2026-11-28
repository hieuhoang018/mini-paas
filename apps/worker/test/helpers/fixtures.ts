import { pino } from "pino";
import type { DeploymentContext } from "../../src/types/deployment.types.js";
import type {
  DeleteApplicationJob,
  DeleteProjectJob,
  DeployJob,
} from "../../src/types/job.types.js";
import type {
  DeploymentObservation,
  PodObservation,
  RolloutObservation,
} from "../../src/types/rollout.types.js";

export const DEPLOYMENT_ID = "0197a000-0000-7000-8000-00000000d001";
export const OLD_DEPLOYMENT_ID = "0197a000-0000-7000-8000-00000000d000";

export const silentLogger = pino({ level: "silent" });

export const PROJECT_ID = "0197a000-0000-7000-8000-00000000a001";
export const APPLICATION_ID = "0197a000-0000-7000-8000-00000000b001";
export const NAMESPACE = "mp-0197a0000000";

const jobBase = {
  id: "0197a000-0000-7000-8000-00000000f001",
  attemptCount: 1,
  maxAttempts: 5,
  lastErrorCode: null,
  lockedBy: "worker-test",
};

export function makeDeleteAppJob(
  overrides: Partial<DeleteApplicationJob> = {},
): DeleteApplicationJob {
  return {
    ...jobBase,
    kind: "DELETE_APPLICATION",
    deploymentId: null,
    projectId: PROJECT_ID,
    applicationId: APPLICATION_ID,
    namespace: NAMESPACE,
    ...overrides,
  };
}

export function makeDeleteProjectJob(overrides: Partial<DeleteProjectJob> = {}): DeleteProjectJob {
  return {
    ...jobBase,
    kind: "DELETE_PROJECT",
    deploymentId: null,
    projectId: PROJECT_ID,
    applicationId: null,
    namespace: NAMESPACE,
    ...overrides,
  };
}

export function makeJob(overrides: Partial<DeployJob> = {}): DeployJob {
  return {
    id: "0197a000-0000-7000-8000-00000000f001",
    kind: "DEPLOY",
    projectId: null,
    applicationId: null,
    namespace: null,
    deploymentId: DEPLOYMENT_ID,
    attemptCount: 1,
    maxAttempts: 5,
    lastErrorCode: null,
    lockedBy: "worker-test",
    ...overrides,
  };
}

export function makeContext(overrides: Partial<DeploymentContext> = {}): DeploymentContext {
  return {
    deploymentId: DEPLOYMENT_ID,
    status: "QUEUED",
    projectId: PROJECT_ID,
    namespace: NAMESPACE,
    applicationId: APPLICATION_ID,
    hostname: "hello.localhost",
    image: "nginx:1.28-alpine",
    containerPort: 80,
    cpuMillicores: 100,
    memoryMiB: 128,
    replicas: 1,
    healthCheckPath: null,
    ...overrides,
  };
}

export function makeDeploymentObs(
  overrides: Partial<DeploymentObservation> = {},
): DeploymentObservation {
  return {
    generation: 2,
    observedGeneration: 2,
    desiredReplicas: 1,
    replicas: 1,
    updatedReplicas: 1,
    readyReplicas: 1,
    availableReplicas: 1,
    conditions: [{ type: "Progressing", status: "True", reason: "NewReplicaSetAvailable" }],
    ...overrides,
  };
}

export function makePod(overrides: Partial<PodObservation> = {}): PodObservation {
  return {
    name: "app-pod",
    deploymentId: DEPLOYMENT_ID,
    waitingReasons: [],
    unschedulable: false,
    ...overrides,
  };
}

export const readyObservation = (): RolloutObservation => ({
  deployment: makeDeploymentObs(),
  pods: [makePod()],
});

export const progressingObservation = (pod: Partial<PodObservation> = {}): RolloutObservation => ({
  deployment: makeDeploymentObs({ readyReplicas: 0, availableReplicas: 0 }),
  pods: [makePod(pod)],
});
