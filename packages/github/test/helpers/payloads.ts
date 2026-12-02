/** Webhook bodies shaped like GitHub's (trimmed; real ones carry many more fields). */

export const SHA = "4f0c1b2a3d4e5f60718293a4b5c6d7e8f9012345";

export function workflowRunPayload(
  overrides: { action?: string; run?: Record<string, unknown> } = {},
) {
  return {
    action: overrides.action ?? "completed",
    installation: { id: 51_234_567, node_id: "MDIz" },
    repository: { id: 812_345_678, full_name: "octo/hello", private: false },
    sender: { login: "octo" },
    workflow_run: {
      id: 9_876_543_210,
      run_attempt: 1,
      name: "MiniPaaS build",
      path: ".github/workflows/minipaas.yml",
      event: "push",
      head_sha: SHA,
      head_branch: "main",
      head_repository: { id: 812_345_678 },
      status: "completed",
      conclusion: "success",
      html_url: "https://github.com/octo/hello/actions/runs/9876543210",
      head_commit: { id: SHA, message: "Add health endpoint\n\nLonger body here." },
      run_started_at: "2026-12-01T09:00:00Z",
      updated_at: "2026-12-01T09:02:30Z",
      ...overrides.run,
    },
  };
}

export const installationPayload = (action = "created", suspendedAt: string | null = null) => ({
  action,
  installation: {
    id: 51_234_567,
    account: { login: "octo", id: 1, type: "User" },
    suspended_at: suspendedAt,
  },
  sender: { login: "octo" },
});
