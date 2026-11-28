import { recordAuditEvent, type Deployment, type Job, type PrismaClient } from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { WorkloadConfig } from "../types/application.types.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import { toPage } from "../utils/to-page.js";

export type DeploymentWithJob = Deployment & { job: Job | null };

export interface QueueDeploymentInput {
  applicationId: string;
  requestedById: string;
  /** Exactly what will be deployed; also saved as the app's desired settings. */
  config: WorkloadConfig;
}

export interface DeploymentRepository {
  /**
   * Atomically: rejects if the app is being deleted or already has a QUEUED/APPLYING
   * deployment, saves `config`
   * as the app's desired settings, marks the app DEPLOYING, and creates Deployment + Job.
   */
  queue(input: QueueDeploymentInput): Promise<DeploymentWithJob>;
  listByApplication(applicationId: string, page: PageRequest): Promise<Page<Deployment>>;
  /** Null when the deployment doesn't exist or belongs to someone else. */
  findByIdForOwner(id: string, ownerId: string): Promise<DeploymentWithJob | null>;
}

const ACTIVE_STATUSES = ["QUEUED", "APPLYING"] as const;
const NEWEST_FIRST = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export function createDeploymentRepository(prisma: PrismaClient): DeploymentRepository {
  return {
    queue: ({ applicationId, requestedById, config }) =>
      prisma.$transaction(async (tx) => {
        // Row lock serializes concurrent deploy (and delete) requests for the same app.
        const [locked] = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status::text AS status FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;
        if (locked?.status === "DELETING") {
          throw new ConflictError("APPLICATION_DELETING", "This app is being deleted");
        }

        const active = await tx.deployment.count({
          where: { applicationId, status: { in: [...ACTIVE_STATUSES] } },
        });
        if (active > 0) {
          throw new ConflictError(
            "DEPLOYMENT_IN_PROGRESS",
            "This app already has a deployment in progress; wait for it to finish",
          );
        }

        const { image, ...rest } = config;
        const app = await tx.application.update({
          where: { id: applicationId },
          data: { ...rest, imageReference: image, status: "DEPLOYING" },
        });

        const deployment = await tx.deployment.create({
          data: { applicationId, requestedById, ...config, job: { create: {} } },
          include: { job: true },
        });
        await recordAuditEvent(tx, {
          action: "deployment.queued",
          actorId: requestedById,
          projectId: app.projectId,
          applicationId,
          deploymentId: deployment.id,
          metadata: { image },
        });
        return deployment;
      }),

    async listByApplication(applicationId, { limit, cursor }) {
      const rows = await prisma.deployment.findMany({
        where: { applicationId },
        orderBy: NEWEST_FIRST,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      return toPage(rows, limit);
    },

    findByIdForOwner: (id, ownerId) =>
      prisma.deployment.findFirst({
        where: { id, application: { project: { ownerId } } },
        include: { job: true },
      }),
  };
}
