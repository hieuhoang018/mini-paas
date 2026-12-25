import { describe, expect, it } from "vitest";
import { createDevDataRepository } from "../../src/repositories/dev-data.repository.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

describe("claiming dev data", () => {
  async function setup() {
    const devAdmin = await ctx.createUser("admin@localhost", "ADMIN");
    const real = await ctx.prisma.user.create({ data: { displayName: "Octo", role: "ADMIN" } });
    await ctx.prisma.identity.create({
      data: { userId: real.id, provider: "GITHUB", providerUserId: "1", providerLogin: "octo" },
    });
    await ctx.as(devAdmin)({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } });
    await ctx.prisma.githubInstallation.create({
      data: {
        githubInstallationId: 5n,
        ownerId: devAdmin.id,
        accountLogin: "octo",
        accountType: "User",
      },
    });
    return { devAdmin, real, repo: createDevDataRepository(ctx.prisma) };
  }

  it("moves projects and installations to the GitHub user", async () => {
    const { real, repo } = await setup();
    expect(await repo.claim("admin@localhost", "Octo")).toEqual({
      ok: true,
      projects: 1,
      installations: 1,
    });
    expect(await ctx.prisma.project.count({ where: { ownerId: real.id } })).toBe(1);
    expect(await ctx.prisma.githubInstallation.count({ where: { ownerId: real.id } })).toBe(1);
  });

  it("explains why it can't", async () => {
    const { real, repo } = await setup();
    expect(await repo.claim("nobody@localhost", "octo")).toEqual({
      ok: false,
      reason: "no_dev_admin",
    });
    expect(await repo.claim("admin@localhost", "stranger")).toEqual({
      ok: false,
      reason: "no_such_user",
    });
    await ctx.prisma.project.create({
      data: {
        id: "0190a000-0000-7000-8000-00000000c1a5",
        ownerId: real.id,
        name: "Shop",
        slug: "shop",
        namespaceName: "mp-clash",
      },
    });
    expect(await repo.claim("admin@localhost", "octo")).toEqual({
      ok: false,
      reason: "slug_clash",
    });
    // Nothing moved: the transaction rolled back.
    expect(await ctx.prisma.githubInstallation.count({ where: { ownerId: real.id } })).toBe(0);
  });
});
