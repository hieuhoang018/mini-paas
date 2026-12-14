import { signWebhookPayload } from "@minipaas/github";
import { describe, expect, it } from "vitest";
import { createGithubWebhookService } from "../../src/services/github-webhook.service.js";
import { fakeGithubClient, fakeGithubIntegration, WEBHOOK_SECRET } from "../helpers/fake-github.js";
import { fakeWebhookStore } from "../helpers/fake-webhook-store.js";
import {
  installationEvent,
  runCompleted,
  runInProgress,
  runRequested,
  SHA,
  signed,
  workflowRun,
} from "../helpers/webhook-payloads.js";

const NOW = new Date("2026-12-14T12:00:00Z");

function setup(options: Parameters<typeof fakeWebhookStore>[0] & { configured?: boolean } = {}) {
  const fake = fakeWebhookStore(options);
  const service = createGithubWebhookService({
    deliveries: fake.deliveries,
    integration:
      options.configured === false ? null : fakeGithubIntegration(fakeGithubClient().client),
    registryHost: "ghcr.io",
    now: () => NOW,
  });
  const send = (event: string, payload: unknown, deliveryId?: string) => {
    const { body, headers } = signed(event, payload, deliveryId);
    return service.receive({
      rawBody: Buffer.from(body),
      signature: headers["x-hub-signature-256"],
      event: headers["x-github-event"],
      deliveryId: headers["x-github-delivery"],
    });
  };
  return { ...fake, service, send };
}

describe("verification", () => {
  it("answers 503 when GitHub isn't configured", async () => {
    const { send } = setup({ configured: false });
    await expect(send("ping", {})).rejects.toMatchObject({ statusCode: 503 });
  });

  it("rejects a bad signature before parsing or recording anything", async () => {
    const { service, recorded } = setup();
    for (const signature of [undefined, `sha256=${"0".repeat(64)}`]) {
      await expect(
        service.receive({
          rawBody: Buffer.from("not json"),
          signature,
          event: "ping",
          deliveryId: "d1",
        }),
      ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_SIGNATURE" });
    }
    expect(recorded).toEqual([]);
  });

  it("rejects a signed body with bad headers or JSON", async () => {
    const { service } = setup();
    const { body, headers } = signed("ping", {});
    const base = { rawBody: Buffer.from(body), signature: headers["x-hub-signature-256"] };
    await expect(
      service.receive({ ...base, event: "ping", deliveryId: undefined }),
    ).rejects.toMatchObject({
      code: "INVALID_WEBHOOK",
    });
    await expect(
      service.receive({ ...base, event: "../x", deliveryId: "d1" }),
    ).rejects.toMatchObject({
      code: "INVALID_WEBHOOK",
    });
    await expect(
      service.receive({
        rawBody: Buffer.from("{"),
        signature: signWebhookPayload(WEBHOOK_SECRET, "{"),
        event: "ping",
        deliveryId: "d2",
      }),
    ).rejects.toMatchObject({ code: "INVALID_WEBHOOK" });
  });

  it("records the delivery's event, action, and installation, and skips a repeat", async () => {
    const { send, recorded } = setup();
    expect(await send("installation", installationEvent("created"), "same-id")).toEqual({
      duplicate: false,
      outcome: "installation_updated",
    });
    expect(await send("installation", installationEvent("created"), "same-id")).toEqual({
      duplicate: true,
    });
    expect(recorded).toEqual([
      {
        deliveryId: "same-id",
        event: "installation",
        action: "created",
        githubInstallationId: 51_234_567n,
        outcome: "installation_updated",
      },
    ]);
  });

  it("answers ping and ignores other events", async () => {
    const { send } = setup();
    expect(await send("ping", { zen: "Keep it logically awesome." })).toMatchObject({
      outcome: "pong",
    });
    expect(await send("star", { action: "created" })).toMatchObject({ outcome: "ignored_event" });
    expect(await send("installation_repositories", { action: "added" })).toMatchObject({
      outcome: "repositories_changed",
    });
  });
});

describe("workflow runs", () => {
  it("records a build through its stages and queues one deploy on success", async () => {
    const { send, builds, jobs, audits, targetQueries } = setup();
    expect(await send("workflow_run", runRequested())).toMatchObject({ outcome: "build_recorded" });
    expect([...builds.values()][0]).toMatchObject({
      status: "QUEUED",
      commitSha: SHA,
      finishedAt: null,
    });
    expect(targetQueries[0]).toEqual({
      githubInstallationId: 51_234_567n,
      githubRepoId: 812_345_678n,
      branch: "main",
      workflowPath: ".github/workflows/minipaas.yml",
    });

    await send("workflow_run", runInProgress());
    expect([...builds.values()][0]?.status).toBe("IN_PROGRESS");
    expect(jobs).toEqual([]);

    await send("workflow_run", runCompleted());
    expect([...builds.values()][0]).toMatchObject({
      status: "SUCCEEDED",
      conclusion: "success",
      commitMessage: "Add health endpoint",
      finishedAt: new Date("2026-12-14T09:02:30Z"),
    });
    expect(jobs).toEqual([
      { buildId: "app-1/9876543210/1", target: { applicationId: "app-1", projectId: "proj-1" } },
    ]);
    expect(audits).toEqual([
      {
        action: "build.succeeded",
        projectId: "proj-1",
        applicationId: "app-1",
        metadata: { commitSha: SHA, branch: "main", conclusion: "success", runId: "9876543210" },
      },
    ]);
  });

  it("never deploys twice or regresses: replays and late events change nothing", async () => {
    const { send, builds, jobs, audits } = setup();
    await send("workflow_run", runCompleted());
    // The same body again under a new delivery id (the delivery id isn't signed).
    expect(await send("workflow_run", runCompleted())).toMatchObject({
      outcome: "build_unchanged",
    });
    expect(await send("workflow_run", runInProgress())).toMatchObject({
      outcome: "build_unchanged",
    });
    expect(await send("workflow_run", runCompleted("failure"))).toMatchObject({
      outcome: "build_unchanged",
    });
    expect([...builds.values()][0]?.status).toBe("SUCCEEDED");
    expect(jobs).toHaveLength(1);
    expect(audits).toHaveLength(1);
  });

  it("records a failed or cancelled build without a deploy", async () => {
    const { send, jobs, audits } = setup();
    await send("workflow_run", runCompleted("failure"));
    await send("workflow_run", workflowRun({ run: { id: 2, conclusion: "cancelled" } }));
    expect(jobs).toEqual([]);
    expect(audits.map((a) => a.action)).toEqual(["build.failed", "build.cancelled"]);
  });

  it("treats a re-run attempt as a new build", async () => {
    const { send, builds, jobs } = setup();
    await send("workflow_run", runCompleted("failure"));
    await send("workflow_run", workflowRun({ run: { run_attempt: 2 } }));
    expect([...builds.keys()]).toEqual(["app-1/9876543210/1", "app-1/9876543210/2"]);
    expect(jobs.map((j) => j.buildId)).toEqual(["app-1/9876543210/2"]);
  });

  it("builds for every matching app", async () => {
    const { send, jobs } = setup({
      targets: [
        { applicationId: "app-1", projectId: "p" },
        { applicationId: "app-2", projectId: "p" },
      ],
    });
    await send("workflow_run", runCompleted());
    expect(jobs.map((j) => j.target.applicationId)).toEqual(["app-1", "app-2"]);
  });

  it.each([
    ["pull request runs", workflowRun({ run: { event: "pull_request" } }), "ignored_trigger"],
    ["fork commits", workflowRun({ run: { head_repository: { id: 7 } } }), "ignored_fork"],
    ["malformed runs", { action: "completed", workflow_run: {} }, "invalid_payload"],
  ])("ignores %s without looking for apps", async (_, payload, outcome) => {
    const { send, targetQueries, builds } = setup();
    expect(await send("workflow_run", payload)).toMatchObject({ outcome });
    expect(targetQueries).toEqual([]);
    expect(builds.size).toBe(0);
  });

  it("reports runs no app builds from", async () => {
    const { send } = setup({ targets: [] });
    expect(await send("workflow_run", runCompleted())).toMatchObject({
      outcome: "no_matching_app",
    });
  });
});

describe("installation and repository events", () => {
  it("marks an uninstalled installation removed and audits it", async () => {
    const { send, installationUpdates, audits } = setup();
    expect(await send("installation", installationEvent("deleted"))).toMatchObject({
      outcome: "installation_removed",
    });
    expect(installationUpdates).toEqual([{ removedAt: NOW }]);
    expect(audits[0]).toMatchObject({
      action: "github.installation_removed",
      metadata: { githubInstallationId: "51234567", account: "octo" },
    });
  });

  it("tracks suspension", async () => {
    const { send, installationUpdates, audits } = setup();
    await send("installation", installationEvent("suspend", "2026-12-14T11:00:00Z"));
    await send("installation", installationEvent("unsuspend"));
    expect(installationUpdates).toEqual([
      { suspendedAt: new Date("2026-12-14T11:00:00Z") },
      { suspendedAt: null },
    ]);
    expect(audits.map((a) => a.action)).toEqual([
      "github.installation_suspended",
      "github.installation_unsuspended",
    ]);
  });

  it("never links an installation from a webhook alone", async () => {
    const { send, installationUpdates } = setup({ installation: null });
    expect(await send("installation", installationEvent("created"))).toMatchObject({
      outcome: "installation_not_linked",
    });
    expect(installationUpdates).toEqual([]);
  });

  it("follows repository renames, including the image path", async () => {
    const { send, renames } = setup();
    const renamed = {
      action: "renamed",
      repository: { id: 812_345_678, full_name: "Octo/Hello-World" },
    };
    expect(await send("repository", renamed)).toMatchObject({ outcome: "repository_renamed" });
    expect(renames).toEqual([
      {
        githubRepoId: 812_345_678n,
        fullName: "Octo/Hello-World",
        imageRepository: "ghcr.io/octo/hello-world",
      },
    ]);
    expect(
      await send("repository", { action: "archived", repository: { id: 1, full_name: "a/b" } }),
    ).toMatchObject({ outcome: "ignored_action" });
  });
});
