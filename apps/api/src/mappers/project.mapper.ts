import type { Project } from "@minipaas/db";
import type { ProjectDto } from "../types/dto.types.js";

export function toProjectDto(project: Project): ProjectDto {
  return {
    id: project.id,
    name: project.name,
    slug: project.slug,
    namespace: project.namespaceName,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
