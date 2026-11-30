import { describe, expect, it } from "vitest";
import { toApplicationSourceDto } from "../../src/mappers/application-source.mapper.js";
import { makeApplication } from "../helpers/fixtures.js";

describe("toApplicationSourceDto", () => {
  it("image apps expose only the type", () => {
    expect(toApplicationSourceDto(makeApplication())).toEqual({ type: "IMAGE" });
  });

  it("GitHub apps expose repository, branch, and workflow, not internal ids", () => {
    const app = makeApplication({
      sourceType: "GITHUB",
      installationId: "0190a000-0000-7000-8000-0000000000f1",
      githubRepoId: 4_200_000_000n,
      githubRepoFullName: "octo/hello",
      githubBranch: "main",
      githubWorkflowPath: ".github/workflows/minipaas.yml",
    });
    expect(toApplicationSourceDto(app)).toEqual({
      type: "GITHUB",
      repository: "octo/hello",
      branch: "main",
      workflowPath: ".github/workflows/minipaas.yml",
    });
  });
});
