import type {
  ApplicationDto,
  AppRuntimeDto,
  AuditEventDto,
  DeploymentDto,
  RuntimePodDto,
} from "@minipaas/contracts";

export const APP_ID = "01a21d88-2f4a-7000-8000-000000000001";

export function makeDeployment(overrides: Partial<DeploymentDto> = {}): DeploymentDto {
  return {
    id: "01a21d88-2f4a-7000-8000-0000000000d1",
    applicationId: APP_ID,
    status: "READY",
    image: "nginx:1.29-alpine",
    containerPort: 80,
    resources: { cpuMillicores: 100, memoryMiB: 128 },
    replicas: 1,
    healthCheckPath: null,
    error: null,
    trigger: "MANUAL",
    commitSha: null,
    requestedById: "u1",
    createdAt: "2026-11-28T10:00:00.000Z",
    startedAt: "2026-11-28T10:00:01.000Z",
    finishedAt: "2026-11-28T10:00:05.200Z",
    ...overrides,
  };
}

export function makePod(overrides: Partial<RuntimePodDto> = {}): RuntimePodDto {
  return {
    name: "app-01a21d882f4a-6d5f4f5bb5-bs5kq",
    deploymentId: null,
    phase: "Running",
    ready: true,
    restartCount: 0,
    reason: null,
    createdAt: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

export function makeRuntime(overrides: Partial<AppRuntimeDto> = {}): AppRuntimeDto {
  return {
    applicationId: APP_ID,
    desiredReplicas: 1,
    readyReplicas: 1,
    pods: [makePod()],
    observedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function makeEvent(overrides: Partial<AuditEventDto> = {}): AuditEventDto {
  return {
    id: "e1",
    action: "deployment.queued",
    actor: { id: "u1", email: "admin@localhost" },
    projectId: "p1",
    applicationId: APP_ID,
    deploymentId: "d1",
    metadata: { image: "nginx:1.29-alpine" },
    createdAt: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

export function makeApp(overrides: Partial<ApplicationDto> = {}): ApplicationDto {
  return {
    id: APP_ID,
    projectId: "p1",
    name: "Hello",
    slug: "hello",
    source: { type: "IMAGE" },
    image: "nginx:1.29-alpine",
    containerPort: 80,
    resources: { cpuMillicores: 100, memoryMiB: 128 },
    replicas: 1,
    healthCheckPath: null,
    status: "RUNNING",
    hostname: "hello.localhost",
    url: "http://hello.localhost:8080",
    latestDeployment: makeDeployment(),
    createdAt: "2026-11-28T09:00:00.000Z",
    updatedAt: "2026-11-28T10:00:05.200Z",
    ...overrides,
  };
}
