import { describe, expect, it } from "vitest";
import {
  parseInstallationEvent,
  parseInstallationRepositoriesEvent,
  parseRepositoryEvent,
  parseWorkflowRunEvent,
} from "../../src/webhooks/webhook-payload.parser.js";
import { installationPayload, SHA, workflowRunPayload } from "../helpers/payloads.js";

describe("parseWorkflowRunEvent", () => {
  it("keeps what MiniPaaS needs, with bigint ids and dates", () => {
    expect(parseWorkflowRunEvent(workflowRunPayload())).toEqual({
      action: "completed",
      installationId: 51_234_567n,
      repository: { id: 812_345_678n, fullName: "octo/hello" },
      run: {
        id: 9_876_543_210n,
        attempt: 1,
        path: ".github/workflows/minipaas.yml",
        triggerEvent: "push",
        headSha: SHA,
        headBranch: "main",
        headRepositoryId: 812_345_678n,
        status: "SUCCEEDED",
        conclusion: "success",
        commitTitle: "Add health endpoint",
        htmlUrl: "https://github.com/octo/hello/actions/runs/9876543210",
        startedAt: new Date("2026-12-01T09:00:00Z"),
        updatedAt: new Date("2026-12-01T09:02:30Z"),
      },
    });
  });

  it("maps an in-progress run and tolerates missing optional fields", () => {
    const event = parseWorkflowRunEvent(
      workflowRunPayload({
        action: "in_progress",
        run: {
          status: "in_progress",
          conclusion: null,
          head_commit: null,
          head_repository: null,
          run_attempt: undefined,
          updated_at: null,
        },
      }),
    );
    expect(event?.run).toMatchObject({
      status: "IN_PROGRESS",
      attempt: 1,
      commitTitle: null,
      headRepositoryId: null,
      updatedAt: null,
    });
  });

  it("reports a fork's head repository so callers can reject it", () => {
    const event = parseWorkflowRunEvent(
      workflowRunPayload({ run: { event: "pull_request", head_repository: { id: 42 } } }),
    );
    expect(event?.run).toMatchObject({ triggerEvent: "pull_request", headRepositoryId: 42n });
  });

  it.each([
    ["no installation", { ...workflowRunPayload(), installation: undefined }],
    ["a short sha", workflowRunPayload({ run: { head_sha: "abc123" } })],
    ["a string id", workflowRunPayload({ run: { id: "9876543210" } })],
    ["not an object", "completed"],
  ])("returns null for %s", (_, payload) => {
    expect(parseWorkflowRunEvent(payload)).toBeNull();
  });
});

describe("installation events", () => {
  it("parses installation created and suspend", () => {
    expect(parseInstallationEvent(installationPayload())).toEqual({
      action: "created",
      installationId: 51_234_567n,
      account: { login: "octo", type: "User" },
      suspendedAt: null,
    });
    expect(
      parseInstallationEvent(installationPayload("suspend", "2026-12-01T10:00:00Z"))?.suspendedAt,
    ).toEqual(new Date("2026-12-01T10:00:00Z"));
  });

  it("parses repositories added and removed", () => {
    const event = parseInstallationRepositoriesEvent({
      action: "added",
      installation: { id: 51_234_567 },
      repositories_added: [{ id: 1, full_name: "octo/a", private: false }],
      repositories_removed: [],
    });
    expect(event).toEqual({
      action: "added",
      installationId: 51_234_567n,
      added: [{ id: 1n, fullName: "octo/a" }],
      removed: [],
    });
  });

  it("parses a repository rename with or without an installation", () => {
    const repository = { id: 812_345_678, full_name: "octo/hello-world" };
    expect(
      parseRepositoryEvent({ action: "renamed", installation: { id: 5 }, repository }),
    ).toEqual({
      action: "renamed",
      installationId: 5n,
      repository: { id: 812_345_678n, fullName: "octo/hello-world" },
    });
    expect(parseRepositoryEvent({ action: "renamed", repository })?.installationId).toBeNull();
  });

  it("returns null for malformed bodies", () => {
    expect(parseInstallationEvent({ action: "created" })).toBeNull();
    expect(parseInstallationRepositoriesEvent({ action: "added" })).toBeNull();
    expect(parseRepositoryEvent({ action: "renamed", repository: { id: 1 } })).toBeNull();
  });
});
