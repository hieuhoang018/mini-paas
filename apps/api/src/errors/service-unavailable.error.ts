import { AppError } from "./app-error.js";

export type ServiceUnavailableCode =
  | "CLUSTER_UNAVAILABLE"
  | "GITHUB_NOT_CONFIGURED"
  | "SIGN_IN_NOT_CONFIGURED"
  | "ENV_VARS_NOT_CONFIGURED";

/** A dependency (e.g. the cluster) can't be reached right now; the client may retry later. */
export class ServiceUnavailableError extends AppError {
  constructor(code: ServiceUnavailableCode, message: string) {
    super(503, code, message);
  }
}
