import { createPrismaClient, type PrismaClient } from "@minipaas/db";
import { resetDatabase, testDatabaseUrl } from "@minipaas/db/testing";
import type { FastifyInstance, InjectOptions } from "fastify";
import { afterAll, beforeEach } from "vitest";
import { buildApp } from "../../src/app.js";
import { createServices } from "../../src/dependencies.js";
import type { ClusterReader } from "../../src/types/cluster.types.js";
import type { GithubIntegration } from "../../src/types/github.types.js";
import type { CurrentUser } from "../../src/types/user.types.js";

const TEST_USER_HEADER = "x-test-user-id";

/**
 * Real app + real test database. Each request acts as the user named in a test-only
 * header, which lets tests check cross-user access.
 */
export function useIntegrationApp(
  options: { cluster?: ClusterReader; github?: GithubIntegration } = {},
) {
  const prisma: PrismaClient = createPrismaClient({ connectionString: testDatabaseUrl() });
  const app: FastifyInstance = buildApp({
    api: {
      services: createServices(
        prisma,
        { appDomain: "localhost", appPublicPort: 8080, registryUrl: "https://ghcr.io" },
        options.cluster,
        options.github ?? null,
      ),
      resolveUser: async (request) => {
        const id = request.headers[TEST_USER_HEADER];
        if (typeof id !== "string") return null;
        return prisma.user.findUnique({ where: { id } });
      },
    },
  });

  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  /** Admin, like every dev-auth user today; roles are enforced from M4a step 2. */
  async function createUser(email: string): Promise<CurrentUser> {
    return prisma.user.create({ data: { email, role: "ADMIN" } });
  }

  /** `app.inject` as the given user. */
  function as(user: CurrentUser) {
    return (opts: InjectOptions) =>
      app.inject({ ...opts, headers: { ...opts.headers, [TEST_USER_HEADER]: user.id } });
  }

  return { app, prisma, createUser, as };
}
