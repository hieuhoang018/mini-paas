import type {
  DeletionAcceptedDto,
  ListDto,
  ProjectDto,
  ProjectQuotaDto,
} from "@minipaas/contracts";
import { apiRequest } from "./http";

export interface CreateProjectInput {
  name: string;
  slug?: string;
}

/** Your own projects; with `all`, every user's (admins only). */
export const listProjects = (options: { all?: boolean } = {}) =>
  apiRequest<ListDto<ProjectDto>>("/projects", { query: { all: options.all || undefined } });

export const getProject = (projectId: string) => apiRequest<ProjectDto>(`/projects/${projectId}`);

/** What the project's apps use of its limits. */
export const getProjectQuota = (projectId: string) =>
  apiRequest<ProjectQuotaDto>(`/projects/${projectId}/quota`);

export const createProject = (input: CreateProjectInput) =>
  apiRequest<ProjectDto>("/projects", { method: "POST", body: input });

export const deleteProject = (projectId: string, confirm: string) =>
  apiRequest<DeletionAcceptedDto>(`/projects/${projectId}`, {
    method: "DELETE",
    query: { confirm },
  });
