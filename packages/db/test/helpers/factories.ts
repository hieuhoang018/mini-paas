import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client.js";

const unique = () => randomUUID().slice(0, 8);

export function createUser(prisma: PrismaClient) {
  return prisma.user.create({ data: { email: `user-${unique()}@example.test` } });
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
