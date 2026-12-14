import { parseWorkflowRunEvent } from "@minipaas/github";
import { describe, expect, it } from "vitest";
import { workflowRunIgnoreReason } from "../../src/utils/workflow-run-filter.js";
import { workflowRun } from "../helpers/webhook-payloads.js";

const reason = (payload: unknown) => {
  const event = parseWorkflowRunEvent(payload);
  if (!event) throw new Error("bad fixture");
  return workflowRunIgnoreReason(event);
};

describe("workflowRunIgnoreReason", () => {
  it("accepts push and manual runs on the repository itself", () => {
    expect(reason(workflowRun())).toBeNull();
    expect(reason(workflowRun({ run: { event: "workflow_dispatch" } }))).toBeNull();
  });

  it.each([
    ["an unknown action", workflowRun({ action: "deleted" }), "ignored_action"],
    ["a pull request run", workflowRun({ run: { event: "pull_request" } }), "ignored_trigger"],
    [
      "pull_request_target",
      workflowRun({ run: { event: "pull_request_target" } }),
      "ignored_trigger",
    ],
    ["a fork's commit", workflowRun({ run: { head_repository: { id: 42 } } }), "ignored_fork"],
    ["an unknown head repository", workflowRun({ run: { head_repository: null } }), "ignored_fork"],
    ["no branch (a tag push)", workflowRun({ run: { head_branch: null } }), "ignored_branch"],
  ])("rejects %s", (_, payload, expected) => {
    expect(reason(payload)).toBe(expected);
  });
});
