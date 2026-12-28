import type { Keyring } from "@minipaas/secrets";
import { createPrismaClient, type PrismaClient } from "@minipaas/db";
import { resetDatabase, testDatabaseUrl } from "@minipaas/db/testing";
import type { FastifyInstance, InjectOptions } from "fastify";
import { afterAll, beforeEach } from "vitest";
import { buildApp } from "../../src/app.js";
import { createServices } from "../../src/dependencies.js";
import type { GithubOAuthClient } from "@minipaas/github";
import type { UserRole } from "@minipaas/db";
import { devOriginPolicy } from "../../src/utils/origin-policy.js";
import { createRateLimiter } from "../../src/utils/rate-limiter.js";
import type { ClusterReader } from "../../src/types/cluster.types.js";
import type { GithubIntegration } from "../../src/types/github.types.js";
import type { PlatformLimits } from "../../src/types/limits.types.js";
import type { CurrentUser } from "../../src/types/user.types.js";

const TEST_USER_HEADER = "x-test-user-id";

/**
 * Real app + real test database. Each request acts as the user named in a test-only
 * header, which lets tests check cross-user access.
 */
export function useIntegrationApp(
  options: {
    cluster?: ClusterReader;
    github?: GithubIntegration;
    githubUsers?: Pick<GithubOAuthClient, "findUserByLogin">;
    envKeyring?: Keyring | null;
    limits?: PlatformLimits;
  } = {},
) {
  const prisma: PrismaClient = createPrismaClient({ connectionString: testDatabaseUrl() });
  const app: FastifyInstance = buildApp({
    api: {
      services: createServices(
        prisma,
        {
          appDomain: "localhost",
          appPublicPort: 8080,
          registryUrl: "https://ghcr.io",
          envKeyring: options.envKeyring ?? null,
          ...(options.limits ? { limits: options.limits } : {}),
        },
        options.cluster,
        options.github ?? null,
        options.githubUsers ?? null,
      ),
      resolveUser: async (request) => {
        const id = request.headers[TEST_USER_HEADER];
        if (typeof id !== "string") return null;
        return prisma.user.findUnique({ where: { id } });
      },
      // Header auth stands in for sessions; sign-in itself is covered by auth.int.test.ts.
      auth: {
        mode: "github",
        isAllowedOrigin: devOriginPolicy,
        routes: {
          github: null,
          sessions: null,
          dashboardOrigin: "http://localhost:3000",
          secureCookies: false,
          signInLimiter: createRateLimiter(1000, 60_000),
        },
      },
    },
  });

  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function createUser(email: string, role: UserRole = "DEVELOPER"): Promise<CurrentUser> {
    return prisma.user.create({ data: { email, role } });
  }

  /** `app.inject` as the given user. */
  function as(user: CurrentUser) {
    return (opts: InjectOptions) =>
      app.inject({ ...opts, headers: { ...opts.headers, [TEST_USER_HEADER]: user.id } });
  }

  return { app, prisma, createUser, as };
}
