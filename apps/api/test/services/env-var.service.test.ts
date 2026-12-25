import { randomBytes } from "node:crypto";
import { decryptSecret, parseKeyring } from "@minipaas/secrets";
import { describe, expect, it } from "vitest";
import { ForbiddenError } from "../../src/errors/forbidden.error.js";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { ServiceUnavailableError } from "../../src/errors/service-unavailable.error.js";
import type {
  EnvVarRepository,
  ReplaceEnvVarsInput,
} from "../../src/repositories/env-var.repository.js";
import { createEnvVarService } from "../../src/services/env-var.service.js";
import type { EnvChangePlan, StoredEnvVar } from "../../src/types/env-var.types.js";
import { fakeApplicationRepository } from "../helpers/fake-repositories.js";
import { ADMIN, ALICE, BOB, makeApplication } from "../helpers/fixtures.js";

const keyring = parseKeyring(`k1:${randomBytes(32).toString("base64")}`);
const app = makeApplication();

function setup(options: { keyring?: typeof keyring | null; stored?: StoredEnvVar[] } = {}) {
  const { repo: applications } = fakeApplicationRepository([{ app, ownerId: ALICE.id }]);
  const calls: { input: ReplaceEnvVarsInput; plan: EnvChangePlan }[] = [];
  const stored = options.stored ?? [];
  const envVars: EnvVarRepository = {
    list: async () => stored,
    replace: async (input) => {
      calls.push({ input, plan: input.plan(stored) });
      return stored;
    },
  };
  const service = createEnvVarService({
    applications,
    envVars,
    keyring: options.keyring === undefined ? keyring : options.keyring,
  });
  return { service, calls };
}

describe("env var service", () => {
  it("answers 503 for both endpoints when no key is configured", async () => {
    const { service } = setup({ keyring: null });
    await expect(service.list(ALICE, app.id)).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(service.replace(ALICE, app.id, { variables: [] })).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });

  it("lets the owner and admins list, hides the app from others", async () => {
    const { service } = setup();
    await expect(service.list(ALICE, app.id)).resolves.toEqual([]);
    await expect(service.list(ADMIN, app.id)).resolves.toEqual([]);
    await expect(service.list(BOB, app.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("only the owner may replace; admins get 403", async () => {
    const { service } = setup();
    await expect(service.replace(ADMIN, app.id, { variables: [] })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(service.replace(BOB, app.id, { variables: [] })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("encrypts new secrets bound to the app and name", async () => {
    const { service, calls } = setup();
    await service.replace(ALICE, app.id, {
      variables: [
        { name: "TOKEN", secret: true, value: "s3cret" },
        { name: "MODE", secret: false, value: "prod" },
      ],
    });
    const { input, plan } = calls[0]!;
    expect(input).toMatchObject({
      applicationId: app.id,
      projectId: app.projectId,
      actorId: ALICE.id,
    });
    const token = plan.upsert.find((r) => r.name === "TOKEN")!;
    expect(token.value).toBeNull();
    expect(token.encryptedValue).not.toContain("s3cret");
    expect(decryptSecret(keyring, `${app.id}/TOKEN`, token.encryptedValue!)).toBe("s3cret");
    expect(plan.upsert.find((r) => r.name === "MODE")).toMatchObject({ value: "prod" });
  });
});
