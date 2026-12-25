import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createApplication,
  createProject,
  createUser,
  queueDeployment,
} from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

async function app() {
  const user = await createUser(prisma);
  const project = await createProject(prisma, user.id);
  return { user, application: await createApplication(prisma, project.id) };
}

const CHECK_VIOLATION = /app_env_vars_(value_kind|name)_check|deployments_env_vars_array_check/;

describe("app_env_vars", () => {
  it("stores plain values as text and secrets only encrypted", async () => {
    const { application } = await app();
    await prisma.appEnvVar.createMany({
      data: [
        { applicationId: application.id, name: "LOG_FORMAT", secret: false, value: "json" },
        {
          applicationId: application.id,
          name: "DATABASE_URL",
          secret: true,
          encryptedValue: "v1:k1:aaaa:bbbb",
        },
      ],
    });
    expect(await prisma.appEnvVar.count({ where: { applicationId: application.id } })).toBe(2);
  });

  it.each([
    ["a secret with a plain value", { secret: true, value: "x", encryptedValue: "v1:k1:a:b" }],
    ["a secret that isn't in the stored format", { secret: true, encryptedValue: "plaintext" }],
    ["a plain variable without a value", { secret: false }],
    [
      "a plain variable with a ciphertext",
      { secret: false, value: "x", encryptedValue: "v1:k:a:b" },
    ],
  ])("refuses %s", async (_label, fields) => {
    const { application } = await app();
    await expect(
      prisma.appEnvVar.create({ data: { applicationId: application.id, name: "X", ...fields } }),
    ).rejects.toThrow(CHECK_VIOLATION);
  });

  it.each(["lower", "1STARTS_WITH_DIGIT", "HAS-DASH", "", "A".repeat(129)])(
    "refuses the name %j",
    async (name) => {
      const { application } = await app();
      await expect(
        prisma.appEnvVar.create({
          data: { applicationId: application.id, name, secret: false, value: "" },
        }),
      ).rejects.toThrow(CHECK_VIOLATION);
    },
  );

  it("names are unique per app and go away with the app", async () => {
    const { application } = await app();
    const row = { applicationId: application.id, name: "PORT_X", secret: false, value: "1" };
    await prisma.appEnvVar.create({ data: row });
    await expect(prisma.appEnvVar.create({ data: row })).rejects.toMatchObject({ code: "P2002" });
    await prisma.application.delete({ where: { id: application.id } });
    expect(await prisma.appEnvVar.count()).toBe(0);
  });
});

describe("deployments.env_vars", () => {
  it("defaults to an empty list and must be an array", async () => {
    const { user, application } = await app();
    const deployment = await queueDeployment(prisma, application.id, user.id);
    expect(deployment.envVars).toEqual([]);
    await expect(
      prisma.deployment.update({ where: { id: deployment.id }, data: { envVars: { a: 1 } } }),
    ).rejects.toThrow(CHECK_VIOLATION);
  });
});
