import { describe, expect, it } from "vitest";
import { toBuildDto } from "../../src/mappers/build.mapper.js";
import { toDeploymentDto } from "../../src/mappers/deployment.mapper.js";
import { makeBuild, makeDeployment } from "../helpers/fixtures.js";

describe("toBuildDto", () => {
  it("maps every public field (the GitHub run id stays internal)", () => {
    const dto = toBuildDto(makeBuild({ deployErrorCode: "IMAGE_NOT_PUBLIC", deploymentId: null }));

    expect(dto).toEqual({
      id: makeBuild().id,
      applicationId: makeBuild().applicationId,
      status: "SUCCEEDED",
      runAttempt: 1,
      commitSha: "a".repeat(40),
      commitMessage: "Fix login",
      branch: "main",
      conclusion: "success",
      runUrl: "https://github.com/octo/app/actions/runs/9000000001",
      imageDigest: `sha256:${"b".repeat(64)}`,
      deployErrorCode: "IMAGE_NOT_PUBLIC",
      deploymentId: null,
      startedAt: "2026-11-27T10:00:00.000Z",
      finishedAt: "2026-11-27T10:00:00.000Z",
      createdAt: "2026-11-27T10:00:00.000Z",
    });
  });

  it("maps unfinished builds with null times", () => {
    const dto = toBuildDto(makeBuild({ status: "QUEUED", startedAt: null, finishedAt: null }));
    expect(dto).toMatchObject({ status: "QUEUED", startedAt: null, finishedAt: null });
  });
});

describe("toDeploymentDto build summary", () => {
  it("is null for manual deploys and carries commit title and run link for builds", () => {
    expect(toDeploymentDto(makeDeployment()).build).toBeNull();

    const build = { id: "b1", commitMessage: "Fix login", runUrl: "https://github.com/x" };
    expect(toDeploymentDto(makeDeployment({ trigger: "GITHUB_BUILD", build })).build).toEqual(
      build,
    );
  });
});
