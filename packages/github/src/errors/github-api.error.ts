export type GithubApiErrorCode =
  | "GITHUB_UNAUTHORIZED"
  | "GITHUB_FORBIDDEN"
  | "GITHUB_NOT_FOUND"
  | "GITHUB_RATE_LIMITED"
  | "GITHUB_UNAVAILABLE"
  | "GITHUB_BAD_RESPONSE";

/**
 * A failed GitHub API call. The message names the method, the route template, and the status
 * only: never tokens, headers, or response bodies.
 */
export class GithubApiError extends Error {
  override readonly name = "GithubApiError";

  constructor(
    readonly code: GithubApiErrorCode,
    readonly status: number | null,
    message: string,
  ) {
    super(message);
  }
}

export function githubErrorCode(status: number, rateLimited: boolean): GithubApiErrorCode {
  if (status === 401) return "GITHUB_UNAUTHORIZED";
  if (rateLimited || status === 429) return "GITHUB_RATE_LIMITED";
  if (status === 403) return "GITHUB_FORBIDDEN";
  if (status === 404) return "GITHUB_NOT_FOUND";
  if (status >= 500) return "GITHUB_UNAVAILABLE";
  return "GITHUB_BAD_RESPONSE";
}
