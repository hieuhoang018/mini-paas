import { randomBytes } from "node:crypto";
import { decryptSecret, parseKeyring } from "@minipaas/secrets";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const keyring = parseKeyring(`k1:${randomBytes(32).toString("base64")}`);
const ctx = useIntegrationApp({ envKeyring: keyring });

async function createApp(user: CurrentUser) {
  const api = ctx.as(user);
  const project = (
    await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
  ).json();
  return (
    await api({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 },
    })
  ).json() as { id: string };
}

const put = (user: CurrentUser, appId: string, variables: unknown[]) =>
  ctx.as(user)({ method: "PUT", url: `/api/v1/applications/${appId}/env`, payload: { variables } });
const get = (user: CurrentUser, appId: string) =>
  ctx.as(user)({ method: "GET", url: `/api/v1/applications/${appId}/env` });

describe("app environment variables API", () => {
  it("saves plain values and secrets; secrets are encrypted and never returned", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);

    const res = await put(alice, app.id, [
      { name: "LOG_FORMAT", secret: false, value: "json" },
      { name: "DATABASE_URL", secret: true, value: "postgres://u:hunter2@db/app" },
    ]);
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("hunter2");
    expect(res.json().variables).toEqual([
      { name: "DATABASE_URL", secret: true, value: null, updatedAt: expect.any(String) },
      { name: "LOG_FORMAT", secret: false, value: "json", updatedAt: expect.any(String) },
    ]);
    expect((await get(alice, app.id)).json()).toEqual(res.json());

    const row = await ctx.prisma.appEnvVar.findFirstOrThrow({ where: { name: "DATABASE_URL" } });
    expect(row.value).toBeNull();
    expect(row.encryptedValue).not.toContain("hunter2");
    expect(decryptSecret(keyring, `${app.id}/DATABASE_URL`, row.encryptedValue!)).toBe(
      "postgres://u:hunter2@db/app",
    );
  });

  it("replaces the whole set, keeps secrets on request, and audits names only", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    await put(alice, app.id, [
      { name: "A", secret: false, value: "1" },
      { name: "TOKEN", secret: true, value: "first-secret" },
      { name: "GONE", secret: false, value: "x" },
    ]);
    const before = await ctx.prisma.appEnvVar.findFirstOrThrow({ where: { name: "TOKEN" } });

    const res = await put(alice, app.id, [
      { name: "A", secret: false, value: "2" },
      { name: "TOKEN", secret: true, keep: true },
      { name: "NEW", secret: false, value: "n" },
    ]);
    expect(res.json().variables.map((v: { name: string }) => v.name)).toEqual([
      "A",
      "NEW",
      "TOKEN",
    ]);
    const after = await ctx.prisma.appEnvVar.findFirstOrThrow({ where: { name: "TOKEN" } });
    expect(after.encryptedValue).toBe(before.encryptedValue);

    const events = await ctx.prisma.auditEvent.findMany({
      where: { action: "application.env_updated" },
      orderBy: { createdAt: "asc" },
    });
    expect(events.map((e) => e.metadata)).toEqual([
      { added: "A,GONE,TOKEN", updated: "", removed: "" },
      { added: "NEW", updated: "A", removed: "GONE" },
    ]);
    expect(JSON.stringify(events)).not.toContain("first-secret");
  });

  it("refuses keep for an unknown secret and invalid names", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const unknown = await put(alice, app.id, [{ name: "NOPE", secret: true, keep: true }]);
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().error.code).toBe("ENV_VAR_UNKNOWN");

    const reserved = await put(alice, app.id, [{ name: "MINIPAAS_X", secret: false, value: "1" }]);
    expect(reserved.statusCode).toBe(400);
    expect(reserved.json().error.code).toBe("VALIDATION_FAILED");
    expect(await ctx.prisma.appEnvVar.count()).toBe(0);
  });

  it("admins can read but not change; other developers can't see the app", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    const app = await createApp(alice);
    await put(alice, app.id, [{ name: "A", secret: true, value: "s" }]);

    expect((await get(admin, app.id)).statusCode).toBe(200);
    const adminPut = await put(admin, app.id, []);
    expect(adminPut.statusCode).toBe(403);
    expect(adminPut.json().error.code).toBe("NOT_OWNER");
    expect((await get(bob, app.id)).statusCode).toBe(404);
    expect((await put(bob, app.id, [])).statusCode).toBe(404);
    expect(await ctx.prisma.appEnvVar.count()).toBe(1);
  });

  it("a deployment snapshots the variables as saved, secrets still encrypted", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    await put(alice, app.id, [
      { name: "MODE", secret: false, value: "prod" },
      { name: "TOKEN", secret: true, value: "snap-secret" },
    ]);
    const { deploymentId } = (
      await ctx.as(alice)({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` })
    ).json();

    // A later edit doesn't touch the queued deployment.
    await put(alice, app.id, [{ name: "MODE", secret: false, value: "dev" }]);

    const deployment = await ctx.prisma.deployment.findUniqueOrThrow({
      where: { id: deploymentId },
    });
    const snapshot = deployment.envVars as Array<Record<string, string>>;
    expect(snapshot[0]).toEqual({ name: "MODE", value: "prod" });
    expect(snapshot[1]?.name).toBe("TOKEN");
    expect(snapshot[1]?.encryptedValue).toMatch(/^v1:k1:/);
    expect(decryptSecret(keyring, `${app.id}/TOKEN`, snapshot[1]!.encryptedValue!)).toBe(
      "snap-secret",
    );

    const dto = (await ctx.as(alice)({ method: "GET", url: `/api/v1/deployments/${deploymentId}` }))
      .body;
    expect(dto).not.toContain("envVars");
    expect(dto).not.toContain("v1:k1");
  });
});

describe("app environment variables API without a key", () => {
  const off = useIntegrationApp();

  it("answers 503 ENV_VARS_NOT_CONFIGURED", async () => {
    const alice = await off.createUser("alice@example.test");
    const res = await off.as(alice)({
      method: "GET",
      url: "/api/v1/applications/0190a000-0000-7000-8000-000000000001/env",
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe("ENV_VARS_NOT_CONFIGURED");
  });
});
