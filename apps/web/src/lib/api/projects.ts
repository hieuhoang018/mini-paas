import type { DeletionAcceptedDto, ListDto, ProjectDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export interface CreateProjectInput {
  name: string;
  slug?: string;
}

/** Your own projects; with `all`, every user's (admins only). */
export const listProjects = (options: { all?: boolean } = {}) =>
  apiRequest<ListDto<ProjectDto>>("/projects", { query: { all: options.all || undefined } });

export const getProject = (projectId: string) => apiRequest<ProjectDto>(`/projects/${projectId}`);

export const createProject = (input: CreateProjectInput) =>
  apiRequest<ProjectDto>("/projects", { method: "POST", body: input });

export const deleteProject = (projectId: string, confirm: string) =>
  apiRequest<DeletionAcceptedDto>(`/projects/${projectId}`, {
    method: "DELETE",
    query: { confirm },
  });
