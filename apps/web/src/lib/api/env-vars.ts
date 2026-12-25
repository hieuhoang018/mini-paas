import type { EnvVarDto, EnvVarInput, EnvVarsDto } from "@minipaas/contracts";
import { isApiError } from "./api-error";
import { apiRequest } from "./http";

/** The app's variables, or null when the platform has them turned off (no encryption key). */
export async function getEnvVars(applicationId: string): Promise<EnvVarDto[] | null> {
  try {
    return (await apiRequest<EnvVarsDto>(`/applications/${applicationId}/env`)).variables;
  } catch (err) {
    if (isApiError(err) && err.code === "ENV_VARS_NOT_CONFIGURED") return null;
    throw err;
  }
}

/** Replaces the whole set. Doesn't deploy: the next deployment picks the variables up. */
export const saveEnvVars = (applicationId: string, variables: EnvVarInput[]) =>
  apiRequest<EnvVarsDto>(`/applications/${applicationId}/env`, {
    method: "PUT",
    body: { variables },
  });
