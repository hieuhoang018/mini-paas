import type { AuditEventInput, BuildStatus } from "@minipaas/db";
import type { WebhookDeliveryRepository } from "../../src/repositories/webhook-delivery.repository.js";
import type {
  BuildFields,
  BuildTarget,
  DeliveryRecord,
  KnownInstallation,
  WebhookStore,
} from "../../src/types/webhook.types.js";

interface FakeBuild extends BuildFields {
  id: string;
  key: string;
}

/** In-memory store and delivery log, for testing the webhook service without a database. */
export function fakeWebhookStore(
  options: { targets?: BuildTarget[]; installation?: KnownInstallation | null } = {},
) {
  const builds = new Map<string, FakeBuild>();
  const jobs: Array<{ buildId: string; target: BuildTarget }> = [];
  const audits: AuditEventInput[] = [];
  const installationUpdates: Array<Record<string, unknown>> = [];
  const renames: Array<{ githubRepoId: bigint; fullName: string; imageRepository: string | null }> =
    [];
  const targetQueries: unknown[] = [];
  let installation =
    options.installation === undefined
      ? { id: "inst-1", accountLogin: "octo", suspendedAt: null, removedAt: null }
      : options.installation;

  const store: WebhookStore = {
    async findBuildTargets(query) {
      targetQueries.push(query);
      return options.targets ?? [{ applicationId: "app-1", projectId: "proj-1" }];
    },
    async lockBuild(key, fields) {
      const id = `${key.applicationId}/${key.githubRunId}/${key.runAttempt}`;
      const existing = builds.get(id);
      if (existing) return { id, status: existing.status as BuildStatus, created: false };
      builds.set(id, { ...fields, id, key: id });
      return { id, status: fields.status, created: true };
    },
    async updateBuild(id, fields) {
      const build = builds.get(id);
      if (build) builds.set(id, { ...build, ...fields });
    },
    async queueBuildDeploy(buildId, target) {
      if (jobs.some((j) => j.buildId === buildId)) throw new Error("duplicate DEPLOY_BUILD job");
      jobs.push({ buildId, target });
    },
    findInstallation: async () => installation,
    async updateInstallation(_id, data) {
      installationUpdates.push(data);
      if (installation) installation = { ...installation, ...data };
    },
    async renameRepository(githubRepoId, fullName, imageRepository) {
      renames.push({ githubRepoId, fullName, imageRepository });
      return 1;
    },
    audit: async (event) => {
      audits.push(event);
    },
  };

  const seen = new Set<string>();
  const recorded: Array<DeliveryRecord & { outcome: string }> = [];
  const deliveries: WebhookDeliveryRepository = {
    async record(delivery, handle) {
      if (seen.has(delivery.deliveryId)) return { duplicate: true };
      const outcome = await handle(store);
      seen.add(delivery.deliveryId);
      recorded.push({ ...delivery, outcome });
      return { duplicate: false, outcome };
    },
  };

  return {
    store,
    deliveries,
    builds,
    jobs,
    audits,
    installationUpdates,
    renames,
    recorded,
    targetQueries,
  };
}
