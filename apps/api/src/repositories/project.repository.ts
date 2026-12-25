import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type PrismaClient,
  type Project,
  type User,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { NewProject } from "../types/project.types.js";
import { projectScope, type Viewer } from "../utils/access.js";

/** A project with what the dashboard shows about its owner. */
export type ProjectWithOwner = Project & {
  owner: Pick<User, "id" | "email" | "displayName">;
};

const withOwner = { owner: { select: { id: true, email: true, displayName: true } } } as const;

export interface ProjectRepository {
  create(data: NewProject): Promise<ProjectWithOwner>;
  listByOwner(ownerId: string): Promise<ProjectWithOwner[]>;
  /** Every user's projects (admins). */
  listAll(): Promise<ProjectWithOwner[]>;
  /** Null when the project doesn't exist or the viewer may not see it (admins see all). */
  findVisible(id: string, viewer: Viewer): Promise<ProjectWithOwner | null>;
}

export function createProjectRepository(prisma: PrismaClient): ProjectRepository {
  return {
    async create(data) {
      try {
        return await prisma.$transaction(async (tx) => {
          const project = await tx.project.create({ data, include: withOwner });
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
      prisma.project.findMany({
        where: { ownerId },
        include: withOwner,
        orderBy: { createdAt: "asc" },
      }),

    listAll: () => prisma.project.findMany({ include: withOwner, orderBy: { createdAt: "asc" } }),

    findVisible: (id, viewer) =>
      prisma.project.findFirst({ where: { id, ...projectScope(viewer) }, include: withOwner }),
  };
}
