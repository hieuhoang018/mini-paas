import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_WORKFLOW_PATH } from "../../src/constants/github.constants.js";

// The template is user-facing, but its contract with MiniPaaS lives here: the file name the
// webhook handler matches and the image name and tag the worker looks up.
const template = readFileSync(
  new URL("../../../../templates/github/minipaas.yml", import.meta.url),
  "utf8",
);

describe("workflow template", () => {
  it("is meant for the workflow path MiniPaaS listens to", () => {
    expect(DEFAULT_WORKFLOW_PATH).toBe(".github/workflows/minipaas.yml");
    expect(template).toContain(`Copy this file to ${DEFAULT_WORKFLOW_PATH}`);
  });

  it("pushes ghcr.io/<owner>/<repo>:<full commit sha>, lowercased", () => {
    expect(template).toContain("ghcr.io/${GITHUB_REPOSITORY,,}:${GITHUB_SHA}");
    expect(template).toContain("tags: ${{ steps.image.outputs.name }}");
    expect(template).toContain("push: true");
  });

  it("asks for no more than it needs and never runs for pull requests", () => {
    const permissions = template.match(/^permissions:\n((?: {2}.+\n)+)/m)?.[1];
    expect(
      permissions
        ?.trim()
        .split("\n")
        .map((l) => l.trim()),
    ).toEqual(["contents: read", "packages: write"]);
    expect(template).not.toMatch(/pull_request/);
  });

  it("pins every action to a full commit sha", () => {
    const uses = [...template.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThan(0);
    for (const ref of uses) expect(ref).toMatch(/^[\w-]+\/[\w-]+@[a-f0-9]{40}$/);
  });
});
