import { AppError } from "./app-error.js";

/**
 * GitHub failed or couldn't be reached. `githubCode` (e.g. GITHUB_RATE_LIMITED) is safe to
 * show; GitHub's own messages and bodies never are.
 */
export class UpstreamError extends AppError {
  constructor(githubCode: string, message = "GitHub couldn't complete the request; try again") {
    super(502, "GITHUB_UNAVAILABLE", message, { githubCode });
  }
}
