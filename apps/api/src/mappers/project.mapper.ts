import type { ProjectDto } from "@minipaas/contracts";
import type { ProjectWithOwner } from "../repositories/project.repository.js";
import { userLabel } from "../utils/user-label.js";

export function toProjectDto(project: ProjectWithOwner): ProjectDto {
  return {
    id: project.id,
    name: project.name,
    slug: project.slug,
    ownerId: project.ownerId,
    owner: { id: project.owner.id, name: userLabel(project.owner) },
    namespace: project.namespaceName,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
