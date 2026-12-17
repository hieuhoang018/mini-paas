import { randomUUID } from "node:crypto";
import { createPrismaClient, type PrismaClient } from "@minipaas/db";
import { resetDatabase, testDatabaseUrl } from "@minipaas/db/testing";
import { afterAll, beforeEach } from "vitest";

/** Real test database, emptied before each test. */
export function useTestDatabase(): PrismaClient {
  const prisma = createPrismaClient({ connectionString: testDatabaseUrl() });
  beforeEach(() => resetDatabase(prisma));
  afterAll(() => prisma.$disconnect());
  return prisma;
}

/** Seeds user -> project -> app -> QUEUED deployment + PENDING job, as the API does. */
export async function seedQueuedDeployment(prisma: PrismaClient) {
  const tag = randomUUID().slice(0, 8);
  const user = await prisma.user.create({ data: { email: `u-${tag}@example.test` } });
  const project = await prisma.project.create({
    data: { ownerId: user.id, name: tag, slug: `p-${tag}`, namespaceName: `mp-${tag}` },
  });
  const app = await prisma.application.create({
    data: {
      projectId: project.id,
      name: tag,
      slug: `a-${tag}`,
      imageReference: "nginx:1.28-alpine",
      containerPort: 80,
      hostname: `a-${tag}.localhost`,
      cpuMillicores: 100,
      memoryMiB: 128,
      status: "DEPLOYING",
    },
  });
  const deployment = await prisma.deployment.create({
    data: {
      applicationId: app.id,
      requestedById: user.id,
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      job: { create: {} },
    },
    include: { job: true },
  });
  return { user, project, app, deployment, job: deployment.job! };
}

const COMMIT = (n: number) => n.toString(16).padStart(40, "0");
let buildSeq = 0;

/** Seeds a GitHub app (no deployments yet). */
export async function seedGithubApp(prisma: PrismaClient) {
  const tag = randomUUID().slice(0, 8);
  const user = await prisma.user.create({ data: { email: `u-${tag}@example.test` } });
  const installation = await prisma.githubInstallation.create({
    data: {
      githubInstallationId: BigInt(Date.now()) * 1000n + BigInt(++buildSeq),
      ownerId: user.id,
      accountLogin: "octo",
      accountType: "User",
    },
  });
  const project = await prisma.project.create({
    data: { ownerId: user.id, name: tag, slug: `p-${tag}`, namespaceName: `mp-${tag}` },
  });
  const app = await prisma.application.create({
    data: {
      projectId: project.id,
      name: tag,
      slug: `a-${tag}`,
      imageReference: "ghcr.io/octo/app",
      containerPort: 8080,
      hostname: `a-${tag}.localhost`,
      cpuMillicores: 200,
      memoryMiB: 256,
      replicas: 2,
      healthCheckPath: "/healthz",
      sourceType: "GITHUB",
      installationId: installation.id,
      githubRepoId: 42n,
      githubRepoFullName: "octo/app",
      githubBranch: "main",
      githubWorkflowPath: ".github/workflows/minipaas.yml",
    },
  });
  return { user, project, app };
}

/** Seeds a SUCCEEDED build plus its PENDING DEPLOY_BUILD job, as the webhook does. */
export async function seedSucceededBuild(
  prisma: PrismaClient,
  app: { id: string; projectId: string },
  runId = ++buildSeq,
) {
  const build = await prisma.build.create({
    data: {
      applicationId: app.id,
      githubRunId: BigInt(runId),
      commitSha: COMMIT(runId),
      branch: "main",
      status: "SUCCEEDED",
      conclusion: "success",
    },
  });
  const job = await prisma.job.create({
    data: {
      kind: "DEPLOY_BUILD",
      buildId: build.id,
      applicationId: app.id,
      projectId: app.projectId,
    },
  });
  return { build, job };
}
