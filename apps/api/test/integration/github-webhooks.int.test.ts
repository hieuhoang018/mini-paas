import { describe, expect, it } from "vitest";
import {
  fakeGithubClient,
  fakeGithubIntegration,
  GH_INSTALLATION_ID,
  HELLO_REPO,
} from "../helpers/fake-github.js";
import { useIntegrationApp } from "../helpers/integration-app.js";
import {
  installationEvent,
  runCompleted,
  runInProgress,
  runRequested,
  signed,
  workflowRun,
} from "../helpers/webhook-payloads.js";

const ctx = useIntegrationApp({ github: fakeGithubIntegration(fakeGithubClient().client) });

/** A linked installation, a project, and a GitHub app on Octo/Hello@main. */
async function seed() {
  const user = await ctx.createUser("alice@example.test");
  const installation = await ctx.prisma.githubInstallation.create({
    data: {
      githubInstallationId: GH_INSTALLATION_ID,
      ownerId: user.id,
      accountLogin: "octo",
      accountType: "User",
    },
  });
  const project = await ctx.prisma.project.create({
    data: { ownerId: user.id, name: "Shop", slug: "shop", namespaceName: "mp-0123456789ab" },
  });
  const app = await ctx.prisma.application.create({
    data: {
      projectId: project.id,
      name: "Hello",
      slug: "hello",
      hostname: "hello.localhost",
      imageReference: "ghcr.io/octo/hello",
      containerPort: 3000,
      cpuMillicores: 100,
      memoryMiB: 128,
      sourceType: "GITHUB",
      installationId: installation.id,
      githubRepoId: HELLO_REPO.id,
      githubRepoFullName: HELLO_REPO.fullName,
      githubBranch: "main",
      githubWorkflowPath: ".github/workflows/minipaas.yml",
    },
  });
  return { user, installation, project, app };
}

/** POSTs a signed delivery with no user header: GitHub authenticates by signature. */
function deliver(event: string, payload: unknown, deliveryId?: string) {
  const { body, headers } = signed(event, payload, deliveryId);
  return ctx.app.inject({ method: "POST", url: "/api/v1/github/webhooks", payload: body, headers });
}

describe("POST /github/webhooks", () => {
  it("records a build's stages and queues exactly one DEPLOY_BUILD job", async () => {
    const { app } = await seed();
    for (const payload of [runRequested(), runInProgress(), runCompleted()]) {
      const res = await deliver("workflow_run", payload);
      expect(res.statusCode).toBe(202);
      expect(res.json()).toEqual({ status: "processed", outcome: "build_recorded" });
    }

    const builds = await ctx.prisma.build.findMany();
    expect(builds).toHaveLength(1);
    expect(builds[0]).toMatchObject({
      applicationId: app.id,
      githubRunId: 9_876_543_210n,
      status: "SUCCEEDED",
      commitMessage: "Add health endpoint",
      runUrl: "https://github.com/octo/hello/actions/runs/9876543210",
      imageDigest: null,
      deploymentId: null,
    });
    const jobs = await ctx.prisma.job.findMany();
    expect(jobs).toEqual([
      expect.objectContaining({
        kind: "DEPLOY_BUILD",
        buildId: builds[0]?.id,
        status: "PENDING",
        applicationId: app.id,
      }),
    ]);
    const audit = await ctx.prisma.auditEvent.findMany({ where: { applicationId: app.id } });
    expect(audit.map((e) => e.action)).toEqual(["build.succeeded"]);
    expect(await ctx.prisma.webhookDelivery.count()).toBe(3);
  });

  it("ignores a repeated delivery id, and a replayed body under a new id changes nothing", async () => {
    await seed();
    const first = await deliver("workflow_run", runCompleted(), "fixed-delivery-id");
    expect(first.statusCode).toBe(202);
    const repeat = await deliver("workflow_run", runCompleted(), "fixed-delivery-id");
    expect(repeat.statusCode).toBe(200);
    expect(repeat.json()).toEqual({ status: "duplicate" });

    const replay = await deliver("workflow_run", runCompleted());
    expect(replay.json()).toEqual({ status: "processed", outcome: "build_unchanged" });
    expect(await ctx.prisma.job.count({ where: { kind: "DEPLOY_BUILD" } })).toBe(1);
    expect(await ctx.prisma.webhookDelivery.count()).toBe(2);
  });

  it("handles the same run arriving concurrently as one build and one job", async () => {
    await seed();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => deliver("workflow_run", runCompleted())),
    );
    expect(results.every((r) => r.statusCode === 202)).toBe(true);
    expect(await ctx.prisma.build.count()).toBe(1);
    expect(await ctx.prisma.job.count({ where: { kind: "DEPLOY_BUILD" } })).toBe(1);
  });

  it("records a failed build without a job, and the app stays as it was", async () => {
    const { app } = await seed();
    await deliver("workflow_run", runCompleted("failure"));
    expect(await ctx.prisma.build.findFirst()).toMatchObject({
      status: "FAILED",
      conclusion: "failure",
    });
    expect(await ctx.prisma.job.count()).toBe(0);
    expect(await ctx.prisma.application.findUniqueOrThrow({ where: { id: app.id } })).toMatchObject(
      {
        status: "NOT_DEPLOYED",
      },
    );
  });

  it("rejects bad signatures and other content types, storing nothing", async () => {
    await seed();
    const { body, headers } = signed("workflow_run", runCompleted());
    const tampered = await ctx.app.inject({
      method: "POST",
      url: "/api/v1/github/webhooks",
      payload: body.replace("success", "failure"),
      headers,
    });
    expect(tampered.statusCode).toBe(401);
    expect(tampered.json().error.code).toBe("INVALID_SIGNATURE");

    const form = await ctx.app.inject({
      method: "POST",
      url: "/api/v1/github/webhooks",
      payload: `payload=${encodeURIComponent(body)}`,
      headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
    });
    expect(form.statusCode).toBe(415);
    expect(await ctx.prisma.webhookDelivery.count()).toBe(0);
    expect(await ctx.prisma.build.count()).toBe(0);
  });

  it("stops building after the App is uninstalled", async () => {
    const { installation } = await seed();
    const removed = await deliver("installation", installationEvent("deleted"));
    expect(removed.json().outcome).toBe("installation_removed");
    expect(
      (await ctx.prisma.githubInstallation.findUniqueOrThrow({ where: { id: installation.id } }))
        .removedAt,
    ).not.toBeNull();

    const run = await deliver("workflow_run", runCompleted());
    expect(run.json().outcome).toBe("no_matching_app");
    expect(await ctx.prisma.build.count()).toBe(0);
  });

  it("follows a repository rename on the app", async () => {
    const { app } = await seed();
    const res = await deliver("repository", {
      action: "renamed",
      installation: { id: Number(GH_INSTALLATION_ID) },
      repository: { id: Number(HELLO_REPO.id), full_name: "Octo/Hello-World" },
    });
    expect(res.json().outcome).toBe("repository_renamed");
    expect(await ctx.prisma.application.findUniqueOrThrow({ where: { id: app.id } })).toMatchObject(
      {
        githubRepoFullName: "Octo/Hello-World",
        imageReference: "ghcr.io/octo/hello-world",
      },
    );
  });

  it("doesn't build for another branch, another workflow, or a deleting app", async () => {
    const { app } = await seed();
    const elsewhere = [
      workflowRun({ run: { head_branch: "dev" } }),
      workflowRun({ run: { path: ".github/workflows/ci.yml" } }),
    ];
    for (const payload of elsewhere) {
      expect((await deliver("workflow_run", payload)).json().outcome).toBe("no_matching_app");
    }

    await ctx.prisma.application.update({ where: { id: app.id }, data: { status: "DELETING" } });
    expect((await deliver("workflow_run", runCompleted())).json().outcome).toBe("no_matching_app");
    expect(await ctx.prisma.build.count()).toBe(0);
  });
});
