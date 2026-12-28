import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type PrismaClient,
  type Project,
  type User,
} from "@minipaas/db";
import { sumFootprints } from "@minipaas/kubernetes";
import { ConflictError } from "../errors/conflict.error.js";
import type { NewProject } from "../types/project.types.js";
import { projectScope, type Viewer } from "../utils/access.js";

/** A project with what the dashboard shows about its owner. */
export type ProjectWithOwner = Project & {
  owner: Pick<User, "id" | "email" | "displayName">;
};

const withOwner = { owner: { select: { id: true, email: true, displayName: true } } } as const;

/** What a project's apps hold right now, for its quota card. */
export interface ProjectUsage {
  /** Apps not being deleted (the apps-per-project count). */
  apps: number;
  /** Reserved by apps that may have pods (every status except NOT_DEPLOYED). */
  reserved: { cpuMillicores: number; memoryMiB: number; pods: number };
}

export interface ProjectRepository {
  /** Refuses with PROJECT_LIMIT_REACHED when the owner already has `maxProjects`. */
  create(data: NewProject, maxProjects: number): Promise<ProjectWithOwner>;
  usage(projectId: string): Promise<ProjectUsage>;
  listByOwner(ownerId: string): Promise<ProjectWithOwner[]>;
  /** Every user's projects (admins). */
  listAll(): Promise<ProjectWithOwner[]>;
  /** Null when the project doesn't exist or the viewer may not see it (admins see all). */
  findVisible(id: string, viewer: Viewer): Promise<ProjectWithOwner | null>;
}

export function createProjectRepository(prisma: PrismaClient): ProjectRepository {
  return {
    async create(data, maxProjects) {
      try {
        return await prisma.$transaction(async (tx) => {
          // The owner's row lock makes concurrent creates count one after the other.
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${data.ownerId}::uuid FOR UPDATE`;
          const owned = await tx.project.count({
            where: { ownerId: data.ownerId, status: { not: "DELETING" } },
          });
          if (owned >= maxProjects) {
            throw new ConflictError(
              "PROJECT_LIMIT_REACHED",
              `You can have up to ${maxProjects} project${maxProjects === 1 ? "" : "s"}. Delete one to create another.`,
              { limit: maxProjects },
            );
          }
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

    async usage(projectId) {
      const [apps, reserved] = await Promise.all([
        prisma.application.count({ where: { projectId, status: { not: "DELETING" } } }),
        prisma.application.findMany({
          where: { projectId, status: { not: "NOT_DEPLOYED" } },
          select: { cpuMillicores: true, memoryMiB: true, replicas: true },
        }),
      ]);
      return { apps, reserved: sumFootprints(reserved) };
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
