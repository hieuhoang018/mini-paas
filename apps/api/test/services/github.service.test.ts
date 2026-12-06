import { GithubApiError } from "@minipaas/github";
import { describe, expect, it } from "vitest";
import { createGithubService } from "../../src/services/github.service.js";
import {
  fakeGithubClient,
  fakeGithubIntegration,
  fakeInstallationRepository,
  GH_INSTALLATION_ID,
  HELLO_REPO,
  makeInstallation,
} from "../helpers/fake-github.js";
import { ALICE, BOB } from "../helpers/fixtures.js";

function setup(
  options: { client?: ReturnType<typeof fakeGithubClient>; configured?: boolean } = {},
) {
  const github = options.client ?? fakeGithubClient();
  const installation = makeInstallation({ ownerId: ALICE.id });
  const installations = fakeInstallationRepository([installation]);
  const integration = fakeGithubIntegration(github.client);
  const service = createGithubService({
    installations: installations.repo,
    integration: options.configured === false ? null : integration,
    registryHost: "ghcr.io",
  });
  return { service, integration, installation, installations, branchChecks: github.branchChecks };
}

describe("GithubService when GitHub isn't configured", () => {
  it("reports it, and every GitHub call answers 503", async () => {
    const { service, installation } = setup({ configured: false });
    expect(service.status()).toEqual({ configured: false, appSlug: null });
    expect(() => service.installUrl(ALICE)).toThrow(
      expect.objectContaining({ statusCode: 503, code: "GITHUB_NOT_CONFIGURED" }),
    );
    await expect(service.listRepositories(ALICE, installation.id)).rejects.toMatchObject({
      statusCode: 503,
    });
  });
});

describe("install link and linking", () => {
  it("builds an install URL whose state links an installation for the same user", async () => {
    const { service, installations } = setup();
    installations.rows.length = 0;
    const { url } = service.installUrl(ALICE);
    expect(url).toMatch(/^https:\/\/github\.com\/apps\/minipaas-test\/installations\/new\?state=/);
    const state = new URL(url).searchParams.get("state") ?? "";

    const { installation, created } = await service.linkInstallation(
      ALICE,
      GH_INSTALLATION_ID,
      state,
    );
    expect(created).toBe(true);
    expect(installation).toMatchObject({ ownerId: ALICE.id, accountLogin: "octo" });
  });

  it("rejects another user's state", async () => {
    const { service } = setup();
    const state = new URL(service.installUrl(ALICE).url).searchParams.get("state") ?? "";
    await expect(service.linkInstallation(BOB, GH_INSTALLATION_ID, state)).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_INSTALL_STATE",
    });
  });

  it("answers 404 when GitHub doesn't know the installation", async () => {
    const { service } = setup();
    const state = new URL(service.installUrl(ALICE).url).searchParams.get("state") ?? "";
    await expect(service.linkInstallation(ALICE, 999n, state)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("turns GitHub failures into a 502 with a safe code", async () => {
    const { service } = setup({
      client: fakeGithubClient({
        fail: new GithubApiError(
          "GITHUB_RATE_LIMITED",
          403,
          "GitHub GET /app/installations/{id} failed",
        ),
      }),
    });
    const state = new URL(service.installUrl(ALICE).url).searchParams.get("state") ?? "";
    await expect(service.linkInstallation(ALICE, GH_INSTALLATION_ID, state)).rejects.toMatchObject({
      statusCode: 502,
      code: "GITHUB_UNAVAILABLE",
      details: { githubCode: "GITHUB_RATE_LIMITED" },
      message: expect.stringContaining("rate limit"),
    });
  });
});

describe("repositories", () => {
  it("lists repositories of the user's own installation only", async () => {
    const { service, installation } = setup();
    expect(await service.listRepositories(ALICE, installation.id)).toEqual([HELLO_REPO]);
    await expect(service.listRepositories(BOB, installation.id)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("refuses a suspended installation", async () => {
    const { service, installations } = setup();
    installations.rows[0] = makeInstallation({ ownerId: ALICE.id, suspendedAt: new Date() });
    await expect(service.listRepositories(ALICE, installations.rows[0].id)).rejects.toMatchObject({
      statusCode: 409,
      code: "INSTALLATION_SUSPENDED",
    });
  });
});

describe("resolveSource", () => {
  it("defaults to the repository's default branch and lowercases the image path", async () => {
    const { service, installation, branchChecks } = setup();
    const resolved = await service.resolveSource(ALICE, {
      installationId: installation.id,
      repositoryId: HELLO_REPO.id,
    });
    expect(resolved).toEqual({
      imageRepository: "ghcr.io/octo/hello",
      source: {
        sourceType: "GITHUB",
        installationId: installation.id,
        githubRepoId: HELLO_REPO.id,
        githubRepoFullName: "Octo/Hello",
        githubBranch: "main",
        githubWorkflowPath: ".github/workflows/minipaas.yml",
      },
    });
    expect(branchChecks).toEqual(["Octo/Hello@main"]);
  });

  it("keeps a chosen branch that exists", async () => {
    const { service, installation } = setup();
    const resolved = await service.resolveSource(ALICE, {
      installationId: installation.id,
      repositoryId: HELLO_REPO.id,
      branch: "release/1.0",
    });
    expect(resolved.source.githubBranch).toBe("release/1.0");
  });

  it.each([
    ["a repository the App can't access", { repositoryId: 1n }, "REPOSITORY_NOT_ACCESSIBLE"],
    ["a missing branch", { branch: "nope" }, "BRANCH_NOT_FOUND"],
    ["an invalid branch name", { branch: ".." }, "BRANCH_NOT_FOUND"],
  ])("rejects %s", async (_, patch, code) => {
    const { service, installation, branchChecks } = setup();
    await expect(
      service.resolveSource(ALICE, {
        installationId: installation.id,
        repositoryId: HELLO_REPO.id,
        ...patch,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code });
    if ("branch" in patch && patch.branch === "..") expect(branchChecks).toEqual([]);
  });

  it("rejects another user's installation", async () => {
    const { service, installation } = setup();
    await expect(
      service.resolveSource(BOB, { installationId: installation.id, repositoryId: HELLO_REPO.id }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
