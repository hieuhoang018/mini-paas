import type { Application, Deployment, Project } from "@minipaas/db";
import type { CurrentUser } from "../../src/types/user.types.js";

export const ALICE: CurrentUser = {
  id: "0190a000-0000-7000-8000-00000000a11c",
  email: "alice@example.test",
  role: "ADMIN",
};
export const BOB: CurrentUser = {
  id: "0190a000-0000-7000-8000-000000000b0b",
  email: "bob@example.test",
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

export function makeDeployment(overrides: Partial<Deployment> = {}): Deployment {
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
    status: "QUEUED",
    errorCode: null,
    safeErrorMessage: null,
    startedAt: null,
    finishedAt: null,
    createdAt: NOW,
    ...overrides,
  };
}
