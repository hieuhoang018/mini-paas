import { z } from "zod";

// Only the fields MiniPaaS reads. Unknown fields are ignored (GitHub adds fields over time).

const id = z.number().int().positive();
const date = z.iso.datetime({ offset: true }).nullish();

export const repositoryRef = z.object({ id, full_name: z.string().min(1) });
export const account = z.object({ login: z.string().min(1), type: z.string().min(1) });

export const workflowRunPayload = z.object({
  action: z.string(),
  installation: z.object({ id }),
  repository: repositoryRef,
  workflow_run: z.object({
    id,
    run_attempt: z.number().int().positive().default(1),
    path: z.string().min(1),
    event: z.string(),
    head_sha: z.string().regex(/^[a-f0-9]{40}$/),
    head_branch: z.string().nullable(),
    head_repository: z.object({ id }).nullish(),
    status: z.string().nullable(),
    conclusion: z.string().nullable(),
    html_url: z.url(),
    head_commit: z.object({ message: z.string() }).nullish(),
    run_started_at: date,
    updated_at: date,
  }),
});

export const installationPayload = z.object({
  action: z.string(),
  installation: z.object({ id, account, suspended_at: date }),
});

export const installationRepositoriesPayload = z.object({
  action: z.string(),
  installation: z.object({ id }),
  repositories_added: z.array(repositoryRef).default([]),
  repositories_removed: z.array(repositoryRef).default([]),
});

export const repositoryPayload = z.object({
  action: z.string(),
  installation: z.object({ id }).nullish(),
  repository: repositoryRef,
});
