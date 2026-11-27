import type { Project } from "@minipaas/db";
import { projectNamespaceName } from "@minipaas/kubernetes";
import { v7 as uuidv7 } from "uuid";
import { NotFoundError } from "../errors/not-found.error.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { CreateProjectBody } from "../schemas/project.schemas.js";
import type { CurrentUser } from "../types/user.types.js";
import { resolveSlug } from "./slug.service.js";

export interface ProjectService {
  create(user: CurrentUser, input: CreateProjectBody): Promise<Project>;
  list(user: CurrentUser): Promise<Project[]>;
  get(user: CurrentUser, projectId: string): Promise<Project>;
}

export interface ProjectServiceDeps {
  projects: ProjectRepository;
  newId?: () => string;
}

export function createProjectService({
  projects,
  newId = uuidv7,
}: ProjectServiceDeps): ProjectService {
  return {
    async create(user, input) {
      // The ID is generated here so the namespace name can be derived from it and stored
      // in the same insert. It never changes afterwards.
      const id = newId();
      return projects.create({
        id,
        ownerId: user.id,
        name: input.name,
        slug: resolveSlug(input.slug, input.name),
        namespaceName: projectNamespaceName(id),
      });
    },

    list: (user) => projects.listByOwner(user.id),

    async get(user, projectId) {
      const project = await projects.findByIdForOwner(projectId, user.id);
      if (!project) throw new NotFoundError("Project");
      return project;
    },
  };
}
