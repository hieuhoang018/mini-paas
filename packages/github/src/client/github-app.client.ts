import type { z } from "zod";
import { createAppJwt, loadAppPrivateKey } from "../auth/app-jwt.js";
import { createInstallationTokenCache } from "../auth/installation-token.cache.js";
import { GITHUB_API_URL, MAX_REPOSITORY_PAGES } from "../constants/github.constants.js";
import { GithubApiError } from "../errors/github-api.error.js";
import type {
  FetchLike,
  GithubAppClient,
  GithubAppCredentials,
  GithubRepository,
} from "../types/github.types.js";
import { toGithubId } from "../utils/ids.js";
import { isBranchName, isRepositoryFullName } from "../utils/names.js";
import { githubRequest, type GithubRequest } from "./github-request.js";
import {
  accessTokenResponse,
  branchResponse,
  installationResponse,
  repositoriesResponse,
} from "./response.schemas.js";

export interface GithubAppClientOptions extends GithubAppCredentials {
  baseUrl?: string;
  fetch?: FetchLike;
  now?: () => Date;
}

const PER_PAGE = 100;

/**
 * GitHub REST client authenticated as the App. Installation tokens are minted on demand and
 * kept in memory only (ADR 0001).
 */
export function createGithubAppClient(options: GithubAppClientOptions): GithubAppClient {
  const baseUrl = (options.baseUrl ?? GITHUB_API_URL).replace(/\/+$/, "");
  const fetchFn = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());
  const key = loadAppPrivateKey(options.privateKeyPem);

  const appAuth = () => `Bearer ${createAppJwt(options.appId, key, now())}`;

  async function call<T extends z.ZodType>(schema: T, request: GithubRequest) {
    const parsed = schema.safeParse(await githubRequest(fetchFn, baseUrl, request));
    if (!parsed.success) {
      throw new GithubApiError(
        "GITHUB_BAD_RESPONSE",
        200,
        `GitHub ${request.route}: unexpected shape`,
      );
    }
    return parsed.data as z.infer<T>;
  }

  const tokens = createInstallationTokenCache(async (installationId) => {
    const body = await call(accessTokenResponse, {
      method: "POST",
      route: "/app/installations/{id}/access_tokens",
      path: `/app/installations/${installationId}/access_tokens`,
      authorization: appAuth(),
    });
    return { token: body.token, expiresAt: new Date(body.expires_at) };
  }, now);

  /** A call as the installation; a 401 drops the cached token so the next call mints anew. */
  async function asInstallation<T extends z.ZodType>(
    installationId: bigint,
    schema: T,
    request: Omit<GithubRequest, "authorization">,
  ) {
    const authorization = `Bearer ${await tokens.get(installationId)}`;
    try {
      return await call(schema, { ...request, authorization });
    } catch (error) {
      if (error instanceof GithubApiError && error.code === "GITHUB_UNAUTHORIZED") {
        tokens.forget(installationId);
      }
      throw error;
    }
  }

  return {
    async getInstallation(installationId) {
      try {
        const body = await call(installationResponse, {
          route: "/app/installations/{id}",
          path: `/app/installations/${installationId}`,
          authorization: appAuth(),
        });
        return {
          id: toGithubId(body.id),
          account: body.account,
          suspendedAt: body.suspended_at ? new Date(body.suspended_at) : null,
        };
      } catch (error) {
        if (error instanceof GithubApiError && error.code === "GITHUB_NOT_FOUND") return null;
        throw error;
      }
    },

    async listInstallationRepositories(installationId) {
      const repositories: GithubRepository[] = [];
      for (let page = 1; page <= MAX_REPOSITORY_PAGES; page += 1) {
        const body = await asInstallation(installationId, repositoriesResponse, {
          route: "/installation/repositories",
          path: `/installation/repositories?per_page=${PER_PAGE}&page=${page}`,
        });
        for (const repo of body.repositories) {
          repositories.push({
            id: toGithubId(repo.id),
            fullName: repo.full_name,
            defaultBranch: repo.default_branch,
            private: repo.private,
          });
        }
        if (body.repositories.length < PER_PAGE || repositories.length >= body.total_count) break;
      }
      return repositories.sort((a, b) => a.fullName.localeCompare(b.fullName));
    },

    async branchExists(installationId, fullName, branch) {
      if (!isRepositoryFullName(fullName) || !isBranchName(branch)) return false;
      try {
        await asInstallation(installationId, branchResponse, {
          route: "/repos/{owner}/{repo}/branches/{branch}",
          path: `/repos/${fullName}/branches/${encodeURIComponent(branch)}`,
        });
        return true;
      } catch (error) {
        if (error instanceof GithubApiError && error.code === "GITHUB_NOT_FOUND") return false;
        throw error;
      }
    },
  };
}
