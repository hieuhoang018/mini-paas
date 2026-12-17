import { BUILD_DEPLOY_ERROR_CODES } from "../constants/build-error-codes.js";
import type { BuildDeployErrorCode } from "../types/build.types.js";

const CODES = new Set<string>(BUILD_DEPLOY_ERROR_CODES);

export const isBuildDeployErrorCode = (code: string | null): code is BuildDeployErrorCode =>
  code !== null && CODES.has(code);
