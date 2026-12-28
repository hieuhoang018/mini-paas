import { DEFAULT_PROJECT_QUOTA, rolloutShortfall, type ProjectQuota } from "@minipaas/kubernetes";
import {
  lockProjectFootprints,
  recordAuditEvent,
  snapshotEnvVars,
  type Deployment,
  type Job,
  type PrismaClient,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { WorkloadConfig } from "../types/application.types.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import { projectScope, type Viewer } from "../utils/access.js";
import { quotaShortfallMessage } from "../utils/quota-message.js";
import { toPage } from "../utils/to-page.js";

export type DeploymentBuildSummary = {
  id: string;
  commitMessage: string | null;
  runUrl: string | null;
};
export type DeploymentWithBuild = Deployment & { build: DeploymentBuildSummary | null };
export type DeploymentWithJob = DeploymentWithBuild & { job: Job | null };

export interface QueueDeploymentInput {
  applicationId: string;
  requestedById: string;
  /**
   * Exactly what will be deployed; also saved as the app's desired settings, except the image
   * of a GitHub app (its desired image stays the repository builds push to).
   */
  config: WorkloadConfig;
  /** The commit being (re)deployed, when known. */
  commitSha?: string | null;
}

export interface DeploymentRepository {
  /**
   * Atomically: rejects if the app is being deleted or already has a QUEUED/APPLYING
   * deployment, saves `config` as the app's desired settings, marks the app DEPLOYING, and
   * creates Deployment + Job. The deployment snapshots the app's variables.
   */
  queue(input: QueueDeploymentInput): Promise<DeploymentWithJob>;
  listByApplication(applicationId: string, page: PageRequest): Promise<Page<DeploymentWithBuild>>;
  /** Null when the deployment doesn't exist or the viewer may not see its project. */
  findVisible(id: string, viewer: Viewer): Promise<DeploymentWithJob | null>;
  /** The commit of the app's newest deployment of exactly this image, if any. */
  findCommitForImage(applicationId: string, image: string): Promise<string | null>;
}

const ACTIVE_STATUSES = ["QUEUED", "APPLYING"] as const;
const NEWEST_FIRST = [{ createdAt: "desc" as const }, { id: "desc" as const }];
const withBuild = { build: { select: { id: true, commitMessage: true, runUrl: true } } };

export function createDeploymentRepository(
  prisma: PrismaClient,
  quota: ProjectQuota = DEFAULT_PROJECT_QUOTA,
): DeploymentRepository {
  return {
    queue: ({ applicationId, requestedById, config, commitSha = null }) =>
      prisma.$transaction(async (tx) => {
        // Project lock first: deploys across the project's apps take turns, so the quota check
        // below sees every earlier one (ADR 0004).
        const footprints = await lockProjectFootprints(tx, applicationId);
        // Row lock serializes concurrent deploy (and delete) requests for the same app.
        const [locked] = await tx.$queryRaw<Array<{ status: string; source: string }>>`
          SELECT status::text AS status, source_type::text AS source
          FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;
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

        if (footprints) {
          const { others, current } = footprints;
          const shortfall = rolloutShortfall({ others, current, next: config }, quota);
          if (shortfall) {
            throw new ConflictError(
              "PROJECT_QUOTA_EXCEEDED",
              quotaShortfallMessage(shortfall),
              shortfall,
            );
          }
        }

        const { image, ...rest } = config;
        const keepImage = locked?.source === "GITHUB";
        const app = await tx.application.update({
          where: { id: applicationId },
          data: { ...rest, ...(keepImage ? {} : { imageReference: image }), status: "DEPLOYING" },
        });

        const deployment = await tx.deployment.create({
          data: {
            applicationId,
            requestedById,
            ...config,
            commitSha,
            // Variables as saved right now; secrets stay encrypted (ADR 0003).
            envVars: await snapshotEnvVars(tx, applicationId),
            job: { create: {} },
          },
          include: { job: true, ...withBuild },
        });
        await recordAuditEvent(tx, {
          action: "deployment.queued",
          actorId: requestedById,
          projectId: app.projectId,
          applicationId,
          deploymentId: deployment.id,
          metadata: { image, ...(commitSha ? { commitSha } : {}) },
        });
        return deployment;
      }),

    async listByApplication(applicationId, { limit, cursor }) {
      const rows = await prisma.deployment.findMany({
        where: { applicationId },
        orderBy: NEWEST_FIRST,
        include: withBuild,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      return toPage(rows, limit);
    },

    findVisible: (id, viewer) =>
      prisma.deployment.findFirst({
        where: { id, application: { project: projectScope(viewer) } },
        include: { job: true, ...withBuild },
      }),

    async findCommitForImage(applicationId, image) {
      const found = await prisma.deployment.findFirst({
        where: { applicationId, image, commitSha: { not: null } },
        orderBy: NEWEST_FIRST,
        select: { commitSha: true },
      });
      return found?.commitSha ?? null;
    },
  };
}
