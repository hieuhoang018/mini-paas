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
