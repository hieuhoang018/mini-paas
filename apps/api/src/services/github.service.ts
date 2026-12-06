import type { GithubInstallation } from "@minipaas/db";
import {
  DEFAULT_WORKFLOW_PATH,
  ghcrRepository,
  GithubApiError,
  installUrl,
  isBranchName,
  type GithubRepository,
} from "@minipaas/github";
import { BadRequestError } from "../errors/bad-request.error.js";
import { ConflictError } from "../errors/conflict.error.js";
import { NotFoundError } from "../errors/not-found.error.js";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";
import { UpstreamError } from "../errors/upstream.error.js";
import type { GithubInstallationRepository } from "../repositories/github-installation.repository.js";
import type {
  GithubIntegration,
  GithubSourceFields,
  GithubSourceInput,
} from "../types/github.types.js";
import type { CurrentUser } from "../types/user.types.js";

export interface GithubService {
  status(): { configured: boolean; appSlug: string | null };
  installUrl(user: CurrentUser): { url: string; expiresAt: Date };
  /** Links the installation GitHub sent the user back with. `created` is false on a repeat. */
  linkInstallation(
    user: CurrentUser,
    githubInstallationId: bigint,
    state: string,
  ): Promise<{ installation: GithubInstallation; created: boolean }>;
  listInstallations(user: CurrentUser): Promise<GithubInstallation[]>;
  listRepositories(user: CurrentUser, installationId: string): Promise<GithubRepository[]>;
  /**
   * Checks the user may build this repository and branch, and returns the app's source
   * columns plus the image repository builds push to (e.g. "ghcr.io/octo/hello").
   */
  resolveSource(
    user: CurrentUser,
    input: GithubSourceInput,
  ): Promise<{ source: GithubSourceFields; imageRepository: string }>;
}

export interface GithubServiceDeps {
  installations: GithubInstallationRepository;
  /** Null when GitHub isn't configured: everything but status() answers 503. */
  integration: GithubIntegration | null;
  /** Host builds push to, e.g. "ghcr.io". */
  registryHost: string;
}

/** Turns GitHub client failures into a 502 with a safe code. */
async function callGithub<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof GithubApiError) {
      throw new UpstreamError(
        error.code,
        error.code === "GITHUB_RATE_LIMITED"
          ? "GitHub's rate limit was reached; try again in a few minutes"
          : undefined,
      );
    }
    throw error;
  }
}

export function createGithubService(deps: GithubServiceDeps): GithubService {
  const { installations } = deps;

  function requireIntegration(): GithubIntegration {
    if (!deps.integration) {
      throw new ServiceUnavailableError(
        "GITHUB_NOT_CONFIGURED",
        "GitHub isn't set up on this MiniPaaS (see docs/github.md)",
      );
    }
    return deps.integration;
  }

  async function requireUsableInstallation(user: CurrentUser, installationId: string) {
    const installation = await installations.findActiveForOwner(installationId, user.id);
    if (!installation) throw new NotFoundError("GitHub installation");
    if (installation.suspendedAt) {
      throw new ConflictError(
        "INSTALLATION_SUSPENDED",
        `The GitHub App is suspended on ${installation.accountLogin}; unsuspend it on GitHub first`,
      );
    }
    return installation;
  }

  return {
    status: () => ({
      configured: deps.integration !== null,
      appSlug: deps.integration?.appSlug ?? null,
    }),

    installUrl(user) {
      const github = requireIntegration();
      const { state, expiresAt } = github.states.sign(user.id);
      return { url: installUrl(github.appSlug, state), expiresAt };
    },

    async linkInstallation(user, githubInstallationId, state) {
      const github = requireIntegration();
      if (!github.states.verify(state, user.id)) {
        throw new BadRequestError(
          "INVALID_INSTALL_STATE",
          "This install link expired or wasn't started here; connect GitHub again",
        );
      }
      const info = await callGithub(() => github.client.getInstallation(githubInstallationId));
      if (!info) throw new NotFoundError("GitHub installation");
      return installations.link({
        githubInstallationId: info.id,
        ownerId: user.id,
        accountLogin: info.account.login,
        accountType: info.account.type,
        suspendedAt: info.suspendedAt,
      });
    },

    listInstallations: (user) => installations.listActiveByOwner(user.id),

    async listRepositories(user, installationId) {
      const github = requireIntegration();
      const installation = await requireUsableInstallation(user, installationId);
      return callGithub(() =>
        github.client.listInstallationRepositories(installation.githubInstallationId),
      );
    },

    async resolveSource(user, input) {
      const github = requireIntegration();
      const installation = await requireUsableInstallation(user, input.installationId);
      const repos = await callGithub(() =>
        github.client.listInstallationRepositories(installation.githubInstallationId),
      );
      const repo = repos.find((r) => r.id === input.repositoryId);
      if (!repo) {
        throw new BadRequestError(
          "REPOSITORY_NOT_ACCESSIBLE",
          "The GitHub App can't access this repository; add it to the installation on GitHub",
        );
      }
      const imagePath = ghcrRepository(repo.fullName);
      if (!imagePath) {
        throw new BadRequestError(
          "UNSUPPORTED_REPOSITORY_NAME",
          `"${repo.fullName}" can't be used as a container image name`,
        );
      }
      const branch = input.branch ?? repo.defaultBranch;
      const exists =
        isBranchName(branch) &&
        (await callGithub(() =>
          github.client.branchExists(installation.githubInstallationId, repo.fullName, branch),
        ));
      if (!exists) {
        throw new BadRequestError(
          "BRANCH_NOT_FOUND",
          `Branch "${branch}" wasn't found in ${repo.fullName}`,
        );
      }
      return {
        source: {
          sourceType: "GITHUB",
          installationId: installation.id,
          githubRepoId: repo.id,
          githubRepoFullName: repo.fullName,
          githubBranch: branch,
          githubWorkflowPath: DEFAULT_WORKFLOW_PATH,
        },
        imageRepository: `${deps.registryHost}/${imagePath}`,
      };
    },
  };
}
