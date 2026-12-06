import type { GithubInstallation } from "@minipaas/db";
import type { GithubInstallationDto, GithubRepositoryDto } from "@minipaas/contracts";
import type { GithubRepository } from "@minipaas/github";

/** GitHub ids are bigint internally and strings in JSON. */
export function toGithubInstallationDto(installation: GithubInstallation): GithubInstallationDto {
  return {
    id: installation.id,
    githubInstallationId: installation.githubInstallationId.toString(),
    accountLogin: installation.accountLogin,
    accountType: installation.accountType,
    suspended: installation.suspendedAt !== null,
    createdAt: installation.createdAt.toISOString(),
  };
}

export function toGithubRepositoryDto(repository: GithubRepository): GithubRepositoryDto {
  return {
    id: repository.id.toString(),
    fullName: repository.fullName,
    defaultBranch: repository.defaultBranch,
    private: repository.private,
  };
}
