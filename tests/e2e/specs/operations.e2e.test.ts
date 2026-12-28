import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPrismaClient } from "@minipaas/db";
import { testDatabaseUrl } from "@minipaas/db/testing";
import { DecryptError, decryptSecret, parseKeyring } from "@minipaas/secrets";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ApplicationView, DeploymentView, ProjectView } from "../helpers/api-client.js";
import { runBackupCli, withDatabaseName } from "../helpers/backup-cli.js";
import { deleteProjectNamespace } from "../helpers/cluster.js";
import { workerHealthUrl } from "../helpers/e2e-env.js";
import { type Platform, startPlatform } from "../helpers/platform.js";
import { pollUntil } from "../helpers/poll.js";

const SECRET_VALUE = `e2e-${randomBytes(8).toString("hex")}`;
const FINISHED = new Set(["READY", "FAILED", "CANCELLED"]);

/**
 * The runbooks' scenarios against real processes (docs/runbooks): a backup restored into a
 * scratch database, and a deploy stuck in the queue because no worker runs.
 */
describe("operations: backup, restore, and a stuck deploy", () => {
  const slug = `e2e-${randomBytes(3).toString("hex")}`;
  const scratchDatabase = `minipaas_e2e_restore_${randomBytes(3).toString("hex")}`;
  let platform: Platform;
  let project: ProjectView | undefined;
  let app: ApplicationView;
  let backupDir: string;

  beforeAll(async () => {
    platform = await startPlatform();
    backupDir = await mkdtemp(join(tmpdir(), "minipaas-e2e-backup-"));
  });

  afterEach((context) => {
    if (context.task.result?.state === "fail") console.error(platform?.logs());
  });

  afterAll(async () => {
    const admin = createPrismaClient({ connectionString: testDatabaseUrl() });
    try {
      // Only the scratch database this run created.
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${scratchDatabase}" WITH (FORCE)`);
    } finally {
      await admin.$disconnect();
    }
    if (backupDir) await rm(backupDir, { recursive: true, force: true });
    if (project) await deleteProjectNamespace(project.namespace, project.id);
    await platform?.stop();
  });

  it("creates an app with a secret variable", async () => {
    project = await platform.api.createProject(`E2E ${slug}`);
    app = await platform.api.createApplication(project.id, {
      name: slug,
      image: "nginx:1.29-alpine",
      containerPort: 80,
    });
    await platform.api.putEnv(app.id, [{ name: "API_TOKEN", secret: true, value: SECRET_VALUE }]);
  });

  it("backs up the database and restores it into a scratch database", async () => {
    const databaseUrl = testDatabaseUrl();
    const backupOut = await runBackupCli("db-backup", [], { databaseUrl, backupDir });
    expect(backupOut).toContain("ENV_ENCRYPTION_KEYS");
    const files = await readdir(backupDir);
    expect(files).toEqual([expect.stringMatching(/^minipaas_test-\d{8}T\d{6}Z\.dump$/)]);
    const file = join(backupDir, files[0]!);

    const restoreOut = await runBackupCli("db-restore", [file, "--into", scratchDatabase], {
      databaseUrl,
    });
    expect(restoreOut).toContain(`Restored into "${scratchDatabase}"`);

    const restored = createPrismaClient({
      connectionString: withDatabaseName(databaseUrl, scratchDatabase),
    });
    try {
      const row = await restored.application.findUniqueOrThrow({
        where: { id: app.id },
        include: { envVars: true, project: true },
      });
      expect(row.project.slug).toBe(project!.slug);
      const secret = row.envVars.find((v) => v.name === "API_TOKEN")!;
      expect(secret.value).toBeNull();
      const context = `${app.id}/API_TOKEN`;

      // With the run's keys, the restored secret reads back.
      expect(decryptSecret(parseKeyring(platform.envKeys), context, secret.encryptedValue!)).toBe(
        SECRET_VALUE,
      );
      // With any other key of the same id, it doesn't: the keys must be backed up too.
      const otherKeys = parseKeyring(`e2e:${randomBytes(32).toString("base64")}`);
      expect(() => decryptSecret(otherKeys, context, secret.encryptedValue!)).toThrow(DecryptError);
    } finally {
      await restored.$disconnect();
    }
  });

  it("refuses to restore over a database that exists", async () => {
    const [file] = await readdir(backupDir);
    await expect(
      runBackupCli("db-restore", [join(backupDir, file!), "--into", scratchDatabase], {
        databaseUrl: testDatabaseUrl(),
      }),
    ).rejects.toThrow(/already exists/);
  });

  it("leaves a deploy queued while no worker runs, and finishes it once one starts", async () => {
    await platform.stopWorker();
    await expect(fetch(`${workerHealthUrl()}/health/ready`)).rejects.toThrow();

    const { deploymentId } = await platform.api.deploy(app.id);
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect((await platform.api.getDeployment(deploymentId)).status).toBe("QUEUED");
    // What the runbook tells you to look at: the job waits in the queue.
    const overview = await platform.api.getAdminOverview();
    expect(overview.jobs.pending).toBe(1);

    await platform.startWorker();
    const deployment = await pollUntil(
      () => platform.api.getDeployment(deploymentId),
      (d: DeploymentView) => FINISHED.has(d.status),
      { timeoutMs: 180_000, intervalMs: 1_000, waitingFor: "the queued deploy to finish" },
    );
    expect(deployment.status).toBe("READY");
  });

  it("deletes the app and the project", async () => {
    await platform.api.deleteApplication(app.id, app.slug);
    await pollUntil(
      () => platform.api.status("GET", `/api/v1/applications/${app.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the app record to be deleted" },
    );
    await platform.api.deleteProject(project!.id, project!.slug);
    await pollUntil(
      () => platform.api.status("GET", `/api/v1/projects/${project!.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the project record to be deleted" },
    );
  });
});
