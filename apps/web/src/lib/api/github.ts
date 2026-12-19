import type {
  GithubInstallationDto,
  GithubInstallUrlDto,
  GithubRepositoryDto,
  GithubStatusDto,
  ListDto,
} from "@minipaas/contracts";
import { apiRequest } from "./http";

export const getGithubStatus = () => apiRequest<GithubStatusDto>("/github/status");

/** A fresh install link; its `state` is valid for 15 minutes. */
export const getInstallUrl = () => apiRequest<GithubInstallUrlDto>("/github/install-url");

/** Links the installation GitHub sent us back with (setup URL `installation_id` + `state`). */
export const linkInstallation = (installationId: string, state: string) =>
  apiRequest<GithubInstallationDto>("/github/installations", {
    method: "POST",
    body: { installationId, state },
  });

export const listInstallations = () =>
  apiRequest<ListDto<GithubInstallationDto>>("/github/installations");

/** `installationId` is MiniPaaS's id of the installation, not GitHub's. */
export const listRepositories = (installationId: string) =>
  apiRequest<ListDto<GithubRepositoryDto>>(`/github/installations/${installationId}/repositories`);
