import { envSecretContext } from "@minipaas/db";
import { encryptSecret, type Keyring } from "@minipaas/secrets";
import { NotFoundError } from "../errors/not-found.error.js";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type { EnvVarRepository } from "../repositories/env-var.repository.js";
import type { ReplaceEnvVarsBody } from "../schemas/env-var.schemas.js";
import type { StoredEnvVar } from "../types/env-var.types.js";
import type { CurrentUser } from "../types/user.types.js";
import { assertOwner } from "../utils/access.js";
import { planEnvChange } from "./env-var-plan.js";

export interface EnvVarService {
  /** Owner or admin. Secret values are never returned (the mapper drops them). */
  list(user: CurrentUser, applicationId: string): Promise<StoredEnvVar[]>;
  /** Owner only. Replaces the whole set; doesn't deploy (ADR 0003). */
  replace(
    user: CurrentUser,
    applicationId: string,
    body: ReplaceEnvVarsBody,
  ): Promise<StoredEnvVar[]>;
}

export interface EnvVarServiceDeps {
  applications: Pick<ApplicationRepository, "findVisible">;
  envVars: EnvVarRepository;
  /** Null when ENV_ENCRYPTION_KEYS isn't set: the feature is off. */
  keyring: Keyring | null;
}

export function createEnvVarService({
  applications,
  envVars,
  keyring,
}: EnvVarServiceDeps): EnvVarService {
  function requireKeyring(): Keyring {
    if (!keyring) {
      throw new ServiceUnavailableError(
        "ENV_VARS_NOT_CONFIGURED",
        "Environment variables are off: set ENV_ENCRYPTION_KEYS for the API and worker",
      );
    }
    return keyring;
  }

  async function requireApplication(user: CurrentUser, applicationId: string) {
    const app = await applications.findVisible(applicationId, user);
    if (!app) throw new NotFoundError("Application");
    return app;
  }

  return {
    async list(user, applicationId) {
      requireKeyring();
      await requireApplication(user, applicationId);
      return envVars.list(applicationId);
    },

    async replace(user, applicationId, body) {
      const ring = requireKeyring();
      const app = await requireApplication(user, applicationId);
      assertOwner(user, app.ownerId);
      return envVars.replace({
        applicationId,
        projectId: app.projectId,
        actorId: user.id,
        plan: (existing) =>
          planEnvChange(existing, body.variables, (name, value) =>
            encryptSecret(ring, envSecretContext(applicationId, name), value),
          ),
      });
    },
  };
}
