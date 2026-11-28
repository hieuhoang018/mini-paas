import type { Project } from "@minipaas/db";
import { projectNamespaceName } from "@minipaas/kubernetes";
import { v7 as uuidv7 } from "uuid";
import { ConfirmationError } from "../errors/confirmation.error.js";
import { NotFoundError } from "../errors/not-found.error.js";
import type { DeletionRepository } from "../repositories/deletion.repository.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { CreateProjectBody } from "../schemas/project.schemas.js";
import type { CurrentUser } from "../types/user.types.js";
import { resolveSlug } from "./slug.service.js";

export interface ProjectService {
  create(user: CurrentUser, input: CreateProjectBody): Promise<Project>;
  list(user: CurrentUser): Promise<Project[]>;
  get(user: CurrentUser, projectId: string): Promise<Project>;
  /** Queues deletion of an empty project (namespace included). `confirm` must be its slug. */
  delete(user: CurrentUser, projectId: string, confirm: string): Promise<void>;
}

export interface ProjectServiceDeps {
  projects: ProjectRepository;
  deletions: DeletionRepository;
  newId?: () => string;
}

export function createProjectService({
  projects,
  deletions,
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

    async delete(user, projectId, confirm) {
      const project = await projects.findByIdForOwner(projectId, user.id);
      if (!project) throw new NotFoundError("Project");
      if (confirm !== project.slug) throw new ConfirmationError(project.slug);
      await deletions.requestProjectDeletion(project.id, user.id);
    },
  };
}
