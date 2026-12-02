import {
  GITHUB_API_VERSION,
  REQUEST_TIMEOUT_MS,
  USER_AGENT,
} from "../constants/github.constants.js";
import { GithubApiError, githubErrorCode } from "../errors/github-api.error.js";
import type { FetchLike } from "../types/github.types.js";

export interface GithubRequest {
  method?: "GET" | "POST";
  /** The route template, for error messages and logs, e.g. "/app/installations/{id}". */
  route: string;
  /** The concrete path with values filled in and encoded. */
  path: string;
  /** "Bearer <app jwt>" or "Bearer <installation token>". Never logged or echoed. */
  authorization: string;
}

/**
 * One GitHub REST call: standard headers, a timeout, and safe errors. Resolves with the parsed
 * JSON body; throws GithubApiError for non-2xx answers and network failures.
 */
export async function githubRequest(
  fetchFn: FetchLike,
  baseUrl: string,
  request: GithubRequest,
): Promise<unknown> {
  const method = request.method ?? "GET";
  const label = `GitHub ${method} ${request.route}`;
  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}${request.path}`, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        authorization: request.authorization,
        "user-agent": USER_AGENT,
        "x-github-api-version": GITHUB_API_VERSION,
      },
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new GithubApiError("GITHUB_UNAVAILABLE", null, `${label} could not be sent`);
  }

  if (!response.ok) {
    await response.body?.cancel();
    const rateLimited = response.headers.get("x-ratelimit-remaining") === "0";
    const code = githubErrorCode(response.status, rateLimited);
    throw new GithubApiError(code, response.status, `${label} failed with ${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    throw new GithubApiError("GITHUB_BAD_RESPONSE", response.status, `${label} returned bad JSON`);
  }
}
