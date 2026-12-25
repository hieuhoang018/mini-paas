import type { Application, Build, Project } from "@minipaas/db";
import type { DeploymentWithBuild } from "../../src/repositories/deployment.repository.js";
import type { CurrentUser } from "../../src/types/user.types.js";

export const ALICE: CurrentUser = {
  id: "0190a000-0000-7000-8000-00000000a11c",
  email: "alice@example.test",
  displayName: null,
  role: "DEVELOPER",
};
export const BOB: CurrentUser = {
  id: "0190a000-0000-7000-8000-000000000b0b",
  email: "bob@example.test",
  displayName: null,
  role: "DEVELOPER",
};
/** Sees and may delete everyone's projects, but changes only their own. */
export const ADMIN: CurrentUser = {
  id: "0190a000-0000-7000-8000-0000000ad111",
  email: "admin@example.test",
  displayName: "Ada Admin",
  role: "ADMIN",
};

const NOW = new Date("2026-11-27T10:00:00.000Z");

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "0190a000-0000-7000-8000-0000000000b1",
    ownerId: ALICE.id,
    name: "Shop",
    slug: "shop",
    namespaceName: "mp-0190a0000000",
    status: "ACTIVE",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeApplication(overrides: Partial<Application> = {}): Application {
  return {
    id: "0190a000-0000-7000-8000-0000000000a1",
    projectId: makeProject().id,
    name: "Web",
    slug: "web",
    imageReference: "nginx:1.28-alpine",
    containerPort: 80,
    hostname: "web.localhost",
    cpuMillicores: 100,
    memoryMiB: 128,
    replicas: 1,
    healthCheckPath: null,
    status: "NOT_DEPLOYED",
    sourceType: "IMAGE",
    installationId: null,
    githubRepoId: null,
    githubRepoFullName: null,
    githubBranch: null,
    githubWorkflowPath: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeDeployment(overrides: Partial<DeploymentWithBuild> = {}): DeploymentWithBuild {
  return {
    id: "0190a000-0000-7000-8000-0000000000d1",
    applicationId: makeApplication().id,
    requestedById: ALICE.id,
    image: "nginx:1.28-alpine",
    containerPort: 80,
    cpuMillicores: 100,
    memoryMiB: 128,
    replicas: 1,
    healthCheckPath: null,
    trigger: "MANUAL",
    commitSha: null,
    envVars: [],
    build: null,
    status: "QUEUED",
    errorCode: null,
    safeErrorMessage: null,
    startedAt: null,
    finishedAt: null,
    createdAt: NOW,
    ...overrides,
  };
}

export function makeBuild(overrides: Partial<Build> = {}): Build {
  return {
    id: "0190a000-0000-7000-8000-0000000000b1",
    applicationId: makeApplication().id,
    githubRunId: 9_000_000_001n,
    runAttempt: 1,
    commitSha: "a".repeat(40),
    commitMessage: "Fix login",
    branch: "main",
    status: "SUCCEEDED",
    conclusion: "success",
    runUrl: "https://github.com/octo/app/actions/runs/9000000001",
    imageDigest: `sha256:${"b".repeat(64)}`,
    deployErrorCode: null,
    deploymentId: "0190a000-0000-7000-8000-0000000000d1",
    startedAt: NOW,
    finishedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}
