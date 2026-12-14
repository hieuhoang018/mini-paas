import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type BuildStatus,
  type Prisma,
  type PrismaClient,
} from "@minipaas/db";
import { v7 as uuidv7 } from "uuid";
import type {
  DeliveryRecord,
  WebhookOutcome,
  WebhookResult,
  WebhookStore,
} from "../types/webhook.types.js";

export interface WebhookDeliveryRepository {
  /**
   * In one transaction: records the delivery id (a seen id makes this a no-op that returns
   * `duplicate`), runs `handle` with a store bound to the transaction, and saves its outcome.
   * If `handle` throws, nothing is kept, so GitHub's redelivery can try again.
   */
  record(
    delivery: DeliveryRecord,
    handle: (store: WebhookStore) => Promise<WebhookOutcome>,
  ): Promise<WebhookResult>;
}

function createStore(tx: Prisma.TransactionClient): WebhookStore {
  return {
    async findBuildTargets({ githubInstallationId, githubRepoId, branch, workflowPath }) {
      const apps = await tx.application.findMany({
        where: {
          sourceType: "GITHUB",
          githubRepoId,
          githubBranch: branch,
          githubWorkflowPath: workflowPath,
          status: { not: "DELETING" },
          installation: { githubInstallationId, removedAt: null, suspendedAt: null },
        },
        select: { id: true, projectId: true },
        orderBy: { createdAt: "asc" },
      });
      return apps.map((a) => ({ applicationId: a.id, projectId: a.projectId }));
    },

    async lockBuild(key, f) {
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO builds (id, application_id, github_run_id, run_attempt, commit_sha,
          commit_message, branch, status, conclusion, run_url, started_at, finished_at,
          created_at, updated_at)
        VALUES (${uuidv7()}::uuid, ${key.applicationId}::uuid, ${key.githubRunId},
          ${key.runAttempt}, ${f.commitSha}, ${f.commitMessage}, ${f.branch},
          ${f.status}::"BuildStatus", ${f.conclusion}, ${f.runUrl}, ${f.startedAt},
          ${f.finishedAt}, now(), now())
        ON CONFLICT (application_id, github_run_id, run_attempt) DO NOTHING
        RETURNING id::text AS id`;
      if (inserted[0]) return { id: inserted[0].id, status: f.status, created: true };

      const [row] = await tx.$queryRaw<Array<{ id: string; status: BuildStatus }>>`
        SELECT id::text AS id, status::text AS status FROM builds
        WHERE application_id = ${key.applicationId}::uuid AND github_run_id = ${key.githubRunId}
          AND run_attempt = ${key.runAttempt}
        FOR UPDATE`;
      if (!row) throw new Error("build vanished between insert and lock");
      return { ...row, created: false };
    },

    async updateBuild(id, f) {
      await tx.build.update({
        where: { id },
        data: {
          commitMessage: f.commitMessage,
          status: f.status,
          conclusion: f.conclusion,
          runUrl: f.runUrl,
          startedAt: f.startedAt,
          finishedAt: f.finishedAt,
        },
      });
    },

    async queueBuildDeploy(buildId, target) {
      await tx.job.create({
        data: {
          kind: "DEPLOY_BUILD",
          buildId,
          applicationId: target.applicationId,
          projectId: target.projectId,
        },
      });
    },

    findInstallation: (githubInstallationId) =>
      tx.githubInstallation.findUnique({
        where: { githubInstallationId },
        select: { id: true, accountLogin: true, suspendedAt: true, removedAt: true },
      }),

    async updateInstallation(id, data) {
      await tx.githubInstallation.update({ where: { id }, data });
    },

    async renameRepository(githubRepoId, fullName, imageRepository) {
      const { count } = await tx.application.updateMany({
        where: { sourceType: "GITHUB", githubRepoId },
        data: {
          githubRepoFullName: fullName,
          ...(imageRepository ? { imageReference: imageRepository } : {}),
        },
      });
      return count;
    },

    audit: (event) => recordAuditEvent(tx, event),
  };
}

export function createWebhookDeliveryRepository(prisma: PrismaClient): WebhookDeliveryRepository {
  return {
    async record(delivery, handle) {
      try {
        return await prisma.$transaction(async (tx) => {
          // Inserted first: a concurrent copy of this delivery waits on the unique index,
          // then fails with a unique violation once this transaction commits.
          const row = await tx.webhookDelivery.create({
            data: { ...delivery, outcome: "processing" },
          });
          const outcome = await handle(createStore(tx));
          await tx.webhookDelivery.update({ where: { id: row.id }, data: { outcome } });
          return { duplicate: false as const, outcome };
        });
      } catch (err) {
        if (uniqueViolationConstraint(err) === "webhook_deliveries_delivery_id_key") {
          return { duplicate: true };
        }
        throw err;
      }
    },
  };
}
