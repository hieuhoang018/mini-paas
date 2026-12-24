import { randomBytes, randomUUID } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client.js";

const unique = () => randomUUID().slice(0, 8);

export function createUser(prisma: PrismaClient) {
  return prisma.user.create({ data: { email: `user-${unique()}@example.test` } });
}

/** A user with no email, as a GitHub sign-in may create. */
export function createUserWithoutEmail(prisma: PrismaClient) {
  return prisma.user.create({ data: { displayName: `User ${unique()}` } });
}

export function createIdentity(
  prisma: PrismaClient,
  userId: string,
  overrides: { providerUserId?: string; providerLogin?: string } = {},
) {
  return prisma.identity.create({
    data: {
      userId,
      provider: "GITHUB",
      providerUserId: overrides.providerUserId ?? String(githubId()),
      providerLogin: overrides.providerLogin ?? `octo-${unique()}`,
    },
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A session with a random 32-byte token hash, expiring in 30 days unless set. */
export function createSession(
  prisma: PrismaClient,
  userId: string,
  overrides: { tokenHash?: Uint8Array<ArrayBuffer>; expiresAt?: Date } = {},
) {
  return prisma.session.create({
    data: {
      userId,
      tokenHash: overrides.tokenHash ?? new Uint8Array(randomBytes(32)),
      expiresAt: overrides.expiresAt ?? new Date(Date.now() + 30 * DAY_MS),
    },
  });
}

export function createInvite(
  prisma: PrismaClient,
  invitedById: string,
  overrides: { providerUserId?: string; providerLogin?: string } = {},
) {
  return prisma.invite.create({
    data: {
      provider: "GITHUB",
      providerUserId: overrides.providerUserId ?? String(githubId()),
      providerLogin: overrides.providerLogin ?? `invitee-${unique()}`,
      invitedById,
      expiresAt: new Date(Date.now() + 7 * DAY_MS),
    },
  });
}

export function createProject(prisma: PrismaClient, ownerId: string, slug = `proj-${unique()}`) {
  return prisma.project.create({
    data: { ownerId, name: slug, slug, namespaceName: `mp-${unique()}` },
  });
}

export function createApplication(
  prisma: PrismaClient,
  projectId: string,
  overrides: { slug?: string; hostname?: string } = {},
) {
  const slug = overrides.slug ?? `app-${unique()}`;
  return prisma.application.create({
    data: {
      projectId,
      name: slug,
      slug,
      imageReference: "nginx:1.28-alpine",
      containerPort: 80,
      hostname: overrides.hostname ?? `${slug}.localhost`,
      cpuMillicores: 100,
      memoryMiB: 128,
    },
  });
}

/** Queues a deployment the way the API will: Deployment + Job in one transaction. */
export function queueDeployment(
  prisma: PrismaClient,
  applicationId: string,
  requestedById: string,
) {
  return prisma.deployment.create({
    data: {
      applicationId,
      requestedById,
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      job: { create: {} },
    },
    include: { job: true },
  });
}

let nextGithubId = 1_000_000_000n;
/** GitHub ids are int64; start above the int32 range to prove BigInt columns work. */
export const githubId = () => (nextGithubId += 1n) * 3n;

export function createInstallation(prisma: PrismaClient, ownerId: string) {
  return prisma.githubInstallation.create({
    data: {
      githubInstallationId: githubId(),
      ownerId,
      accountLogin: `octo-${unique()}`,
      accountType: "User",
    },
  });
}

/** An app built from a GitHub repository (all source fields set). */
export function createGithubApplication(
  prisma: PrismaClient,
  projectId: string,
  installationId: string,
) {
  const slug = `gh-${unique()}`;
  return prisma.application.create({
    data: {
      projectId,
      name: slug,
      slug,
      imageReference: `ghcr.io/octo/${slug}`,
      containerPort: 8080,
      hostname: `${slug}.localhost`,
      cpuMillicores: 100,
      memoryMiB: 128,
      sourceType: "GITHUB",
      installationId,
      githubRepoId: githubId(),
      githubRepoFullName: `octo/${slug}`,
      githubBranch: "main",
      githubWorkflowPath: ".github/workflows/minipaas.yml",
    },
  });
}

export function createBuild(
  prisma: PrismaClient,
  applicationId: string,
  overrides: { githubRunId?: bigint; runAttempt?: number } = {},
) {
  return prisma.build.create({
    data: {
      applicationId,
      githubRunId: overrides.githubRunId ?? githubId(),
      runAttempt: overrides.runAttempt ?? 1,
      commitSha: "a".repeat(40),
      branch: "main",
    },
  });
}
