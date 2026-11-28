import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type PrismaClient,
  type Project,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { NewProject } from "../types/project.types.js";

export interface ProjectRepository {
  create(data: NewProject): Promise<Project>;
  listByOwner(ownerId: string): Promise<Project[]>;
  /** Null when the project doesn't exist or belongs to someone else. */
  findByIdForOwner(id: string, ownerId: string): Promise<Project | null>;
}

export function createProjectRepository(prisma: PrismaClient): ProjectRepository {
  return {
    async create(data) {
      try {
        return await prisma.$transaction(async (tx) => {
          const project = await tx.project.create({ data });
          await recordAuditEvent(tx, {
            action: "project.created",
            actorId: data.ownerId,
            projectId: project.id,
            metadata: { name: project.name, slug: project.slug },
          });
          return project;
        });
      } catch (err) {
        if (uniqueViolationConstraint(err) === "projects_owner_id_slug_key") {
          throw new ConflictError(
            "SLUG_TAKEN",
            `You already have a project with slug "${data.slug}"`,
          );
        }
        throw err;
      }
    },

    listByOwner: (ownerId) =>
      prisma.project.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } }),

    findByIdForOwner: (id, ownerId) => prisma.project.findFirst({ where: { id, ownerId } }),
  };
}
