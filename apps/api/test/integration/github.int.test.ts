import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import {
  fakeGithubClient,
  fakeGithubIntegration,
  GH_INSTALLATION_ID,
  HELLO_REPO,
} from "../helpers/fake-github.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp({ github: fakeGithubIntegration(fakeGithubClient().client) });
const DIGEST = `sha256:${"d".repeat(64)}`;
const SHA = "e".repeat(40);

async function connect(user: CurrentUser) {
  const api = ctx.as(user);
  const { url } = (await api({ method: "GET", url: "/api/v1/github/install-url" })).json() as {
    url: string;
  };
  const state = new URL(url).searchParams.get("state");
  return api({
    method: "POST",
    url: "/api/v1/github/installations",
    payload: { installationId: GH_INSTALLATION_ID.toString(), state },
  });
}

async function githubApp(user: CurrentUser) {
  const api = ctx.as(user);
  const installation = (await connect(user)).json() as { id: string };
  const project = (
    await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
  ).json() as { id: string };
  const res = await api({
    method: "POST",
    url: `/api/v1/projects/${project.id}/applications`,
    payload: {
      name: "Hello",
      containerPort: 3000,
      github: { installationId: installation.id, repositoryId: HELLO_REPO.id.toString() },
    },
  });
  return { res, installation, project };
}

describe("GitHub connection", () => {
  it("reports the App and issues an install link", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);
    expect((await api({ method: "GET", url: "/api/v1/github/status" })).json()).toEqual({
      configured: true,
      appSlug: "minipaas-test",
    });
    const link = (await api({ method: "GET", url: "/api/v1/github/install-url" })).json();
    expect(link.url).toMatch(
      /^https:\/\/github\.com\/apps\/minipaas-test\/installations\/new\?state=/,
    );
    expect(new Date(link.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("links an installation once, audits it, and lists it", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const first = await connect(alice);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({
      githubInstallationId: "51234567",
      accountLogin: "octo",
      accountType: "User",
      suspended: false,
    });

    const again = await connect(alice);
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(first.json().id);

    const list = await ctx.as(alice)({ method: "GET", url: "/api/v1/github/installations" });
    expect(list.json().items).toHaveLength(1);

    const events = await ctx.prisma.auditEvent.findMany({
      where: { action: "github.installation_linked" },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: alice.id,
      metadata: { githubInstallationId: "51234567", account: "octo" },
    });
  });

  it("refuses an installation already linked to another user", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    await connect(alice);
    const res = await connect(bob);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("INSTALLATION_LINKED_ELSEWHERE");
    const list = await ctx.as(bob)({ method: "GET", url: "/api/v1/github/installations" });
    expect(list.json().items).toEqual([]);
  });

  it("refuses a forged or missing state", async () => {
    const alice = await ctx.createUser("alice@example.test");
    for (const payload of [
      { installationId: "51234567", state: "forged.state" },
      { installationId: "51234567" },
      { installationId: 51234567, state: "x" },
    ]) {
      const res = await ctx.as(alice)({
        method: "POST",
        url: "/api/v1/github/installations",
        payload,
      });
      expect(res.statusCode).toBe(400);
    }
    expect(await ctx.prisma.githubInstallation.count()).toBe(0);
  });

  it("lists repositories of the user's installation, hiding it from others", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const installation = (await connect(alice)).json();
    const url = `/api/v1/github/installations/${installation.id}/repositories`;

    const res = await ctx.as(alice)({ method: "GET", url });
    expect(res.json()).toEqual({
      items: [{ id: "812345678", fullName: "Octo/Hello", defaultBranch: "main", private: false }],
    });
    expect((await ctx.as(bob)({ method: "GET", url })).statusCode).toBe(404);
  });
});

describe("apps built from GitHub", () => {
  it("creates the app with its source, image repository, and an audit entry", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { res, installation } = await githubApp(alice);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      image: "ghcr.io/octo/hello",
      source: {
        type: "GITHUB",
        repository: "Octo/Hello",
        branch: "main",
        workflowPath: ".github/workflows/minipaas.yml",
      },
      status: "NOT_DEPLOYED",
    });
    expect(res.json().source).not.toHaveProperty("installationId");

    const stored = await ctx.prisma.application.findUniqueOrThrow({ where: { id: res.json().id } });
    expect(stored).toMatchObject({
      sourceType: "GITHUB",
      installationId: installation.id,
      githubRepoId: HELLO_REPO.id,
    });
    const created = await ctx.prisma.auditEvent.findFirstOrThrow({
      where: { action: "application.created", applicationId: stored.id },
    });
    expect(created.metadata).toMatchObject({ repository: "Octo/Hello", branch: "main" });
  });

  it("rejects a repository the App can't access and a missing branch", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const installation = (await connect(alice)).json();
    const project = (
      await ctx.as(alice)({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
    ).json();
    const create = (github: Record<string, unknown>) =>
      ctx.as(alice)({
        method: "POST",
        url: `/api/v1/projects/${project.id}/applications`,
        payload: {
          name: "Hello",
          containerPort: 3000,
          github: { installationId: installation.id, ...github },
        },
      });

    const noAccess = await create({ repositoryId: "1" });
    expect(noAccess.json().error.code).toBe("REPOSITORY_NOT_ACCESSIBLE");
    const noBranch = await create({ repositoryId: "812345678", branch: "gone" });
    expect(noBranch.json().error.code).toBe("BRANCH_NOT_FOUND");
    expect(await ctx.prisma.application.count()).toBe(0);
  });

  it("allows only redeploys of a pinned build image, keeping the app's image repository", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { res } = await githubApp(alice);
    const app = res.json();
    const deploy = (payload?: Record<string, unknown>) =>
      ctx.as(alice)({ method: "POST", url: `/api/v1/applications/${app.id}/deployments`, payload });

    const manual = await deploy();
    expect(manual.statusCode).toBe(400);
    expect(manual.json().error.code).toBe("GITHUB_APP_IMAGE");

    // A build deployed earlier (the worker creates these in step 5).
    const pinned = `ghcr.io/octo/hello@${DIGEST}`;
    await ctx.prisma.deployment.create({
      data: {
        applicationId: app.id,
        requestedById: alice.id,
        image: pinned,
        containerPort: 3000,
        cpuMillicores: 100,
        memoryMiB: 128,
        replicas: 1,
        status: "READY",
        trigger: "GITHUB_BUILD",
        commitSha: SHA,
      },
    });

    const redeploy = await deploy({ image: pinned });
    expect(redeploy.statusCode).toBe(202);
    const deployment = (
      await ctx.as(alice)({
        method: "GET",
        url: `/api/v1/deployments/${redeploy.json().deploymentId}`,
      })
    ).json();
    expect(deployment).toMatchObject({ image: pinned, trigger: "MANUAL", commitSha: SHA });

    const stored = await ctx.prisma.application.findUniqueOrThrow({ where: { id: app.id } });
    expect(stored.imageReference).toBe("ghcr.io/octo/hello");
  });
});
