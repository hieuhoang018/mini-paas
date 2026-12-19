import { describe, expect, it } from "vitest";
import { describeActor, describeEvent, eventTone } from "../../../src/lib/format/audit";
import { buildStatus, isActiveBuild, notDeployedReason } from "../../../src/lib/format/builds";
import { digestOf, shortImage, shortSha } from "../../../src/lib/format/commits";
import { installationSettingsUrl, linkErrorMessage } from "../../../src/lib/format/github";
import { redeployImage, sourceLabel, triggerLabel } from "../../../src/lib/format/source";
import { makeApp, makeDeployment, makeEvent, makeGithubApp } from "../../helpers/fixtures";

const DIGEST = `sha256:${"c".repeat(64)}`;

describe("commits", () => {
  it("shortens shas and pinned images, and finds digests", () => {
    expect(shortSha("1a2b3c4d5e6f")).toBe("1a2b3c4");
    expect(shortImage(`ghcr.io/o/r@${DIGEST}`)).toBe("ghcr.io/o/r@sha256:cccccccccccc");
    expect(shortImage("nginx:1.29-alpine")).toBe("nginx:1.29-alpine");
    expect(digestOf(`ghcr.io/o/r@${DIGEST}`)).toBe(DIGEST);
    expect(digestOf("nginx:1.29-alpine")).toBeNull();
  });
});

describe("builds", () => {
  it("labels statuses and active builds", () => {
    expect(buildStatus("IN_PROGRESS")).toEqual({ label: "Building", tone: "progress" });
    expect(isActiveBuild("QUEUED")).toBe(true);
    expect(isActiveBuild("SUCCEEDED")).toBe(false);
  });

  it("explains why a build wasn't deployed, also for unknown codes", () => {
    expect(notDeployedReason("IMAGE_NOT_PUBLIC").label).toBe("Image not public");
    expect(notDeployedReason("IMAGE_NOT_PUBLIC").hint).toMatch(/public/);
    expect(notDeployedReason("SUPERSEDED").label).toBe("Newer build deployed");
    expect(notDeployedReason("SOMETHING_NEW")).toEqual({
      label: "SOMETHING_NEW",
      hint: "SOMETHING_NEW",
    });
  });
});

describe("source", () => {
  it("describes where an app's image comes from", () => {
    expect(sourceLabel(makeApp())).toBe("nginx:1.29-alpine");
    expect(sourceLabel(makeGithubApp())).toBe("octo/hello · main");
  });

  it("redeploys a GitHub app only with its latest pinned image", () => {
    expect(redeployImage(makeApp())).toBe("nginx:1.29-alpine");
    expect(redeployImage(makeGithubApp())).toBe(`ghcr.io/octo/hello@${DIGEST}`);
    expect(redeployImage(makeGithubApp({ latestDeployment: null }))).toBeNull();
  });

  it("labels triggers", () => {
    expect(triggerLabel(makeDeployment())).toBe("Manual");
    expect(triggerLabel(makeDeployment({ trigger: "GITHUB_BUILD" }))).toBe("GitHub build");
  });
});

describe("github", () => {
  const installation = {
    id: "i1",
    githubInstallationId: "77",
    accountLogin: "octo",
    accountType: "User",
    suspended: false,
    createdAt: "2026-12-01T10:00:00.000Z",
  };

  it("links to the installation's settings for users and organizations", () => {
    expect(installationSettingsUrl(installation)).toBe(
      "https://github.com/settings/installations/77",
    );
    expect(installationSettingsUrl({ ...installation, accountType: "Organization" })).toBe(
      "https://github.com/organizations/octo/settings/installations/77",
    );
  });

  it("turns link errors into one sentence each", () => {
    expect(linkErrorMessage("INVALID_INSTALL_STATE")).toMatch(/expired/);
    expect(linkErrorMessage("INSTALLATION_LINKED_ELSEWHERE")).toMatch(/another user/);
    expect(linkErrorMessage(undefined)).toMatch(/couldn't be connected/);
  });
});

describe("GitHub audit events", () => {
  it("describes builds and installations, with GitHub as the actor", () => {
    const succeeded = makeEvent({
      action: "build.succeeded",
      actor: null,
      metadata: { commitSha: "1a2b3c4d5e6f" },
    });
    expect(describeEvent(succeeded)).toBe("Build of commit 1a2b3c4 succeeded");
    expect(describeActor(succeeded)).toBe("GitHub");
    expect(eventTone(succeeded)).toBe("ok");

    const notDeployed = makeEvent({
      action: "build.not_deployed",
      actor: null,
      metadata: { commitSha: "1a2b3c4d5e6f", reason: "IMAGE_NOT_PUBLIC" },
    });
    expect(describeEvent(notDeployed)).toBe(
      "Build of commit 1a2b3c4 not deployed (image not public)",
    );
    expect(describeActor(notDeployed)).toBe("MiniPaaS");
    expect(eventTone(notDeployed)).toBe("failed");

    const removed = makeEvent({ action: "github.installation_removed", actor: null });
    expect(describeEvent(removed)).toBe("GitHub App uninstalled");
    expect(describeActor(removed)).toBe("GitHub");

    const queued = makeEvent({
      action: "deployment.queued",
      actor: null,
      deploymentId: "00000000-0000-7000-8000-000000abcdef",
      metadata: { commitSha: "1a2b3c4d5e6f" },
    });
    expect(describeEvent(queued)).toBe("Deployment dep_abcdef queued for commit 1a2b3c4");
  });
});
