import type { ApplicationDto, DeletionAcceptedDto, ListDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export interface ResourcesInput {
  cpuMillicores?: number;
  memoryMiB?: number;
}

/** Build from a repository: ids from the GitHub endpoints. Default branch if omitted. */
export interface GithubSourceInput {
  installationId: string;
  repositoryId: string;
  branch?: string;
}

/** Exactly one of `image` or `github`. */
export interface CreateApplicationInput {
  name: string;
  image?: string;
  github?: GithubSourceInput;
  containerPort: number;
  resources?: ResourcesInput;
  healthCheckPath?: string;
}

export const listApplications = (projectId: string) =>
  apiRequest<ListDto<ApplicationDto>>(`/projects/${projectId}/applications`);

export const getApplication = (applicationId: string) =>
  apiRequest<ApplicationDto>(`/applications/${applicationId}`);

export const createApplication = (projectId: string, input: CreateApplicationInput) =>
  apiRequest<ApplicationDto>(`/projects/${projectId}/applications`, {
    method: "POST",
    body: input,
  });

export const deleteApplication = (applicationId: string, confirm: string) =>
  apiRequest<DeletionAcceptedDto>(`/applications/${applicationId}`, {
    method: "DELETE",
    query: { confirm },
  });
