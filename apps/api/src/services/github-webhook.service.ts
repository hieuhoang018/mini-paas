import {
  ghcrRepository,
  parseInstallationEvent,
  parseRepositoryEvent,
  parseWorkflowRunEvent,
  verifyWebhookSignature,
  type WorkflowRunEvent,
} from "@minipaas/github";
import { BadRequestError } from "../errors/bad-request.error.js";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";
import { WebhookSignatureError } from "../errors/webhook-signature.error.js";
import type { WebhookDeliveryRepository } from "../repositories/webhook-delivery.repository.js";
import type { GithubIntegration } from "../types/github.types.js";
import type {
  BuildFields,
  IncomingWebhook,
  WebhookOutcome,
  WebhookResult,
  WebhookStore,
} from "../types/webhook.types.js";
import { isBuildAdvance, isFinished } from "../utils/build-transition.js";
import { workflowRunIgnoreReason } from "../utils/workflow-run-filter.js";

export interface GithubWebhookService {
  /** Verifies, de-duplicates, and handles one delivery. */
  receive(webhook: IncomingWebhook): Promise<WebhookResult>;
}

export interface GithubWebhookServiceDeps {
  deliveries: WebhookDeliveryRepository;
  integration: GithubIntegration | null;
  /** Host GitHub apps' images live on, e.g. "ghcr.io" (for repository renames). */
  registryHost: string;
  now?: () => Date;
}

export interface WebhookContext {
  registryHost: string;
  now: () => Date;
}

/** X-GitHub-Delivery is a GUID; accept a bounded, plain token. */
const DELIVERY_ID = /^[A-Za-z0-9-]{1,100}$/;
const EVENT_NAME = /^[a-z_]{1,64}$/;

const AUDIT_FOR_FINISHED = {
  SUCCEEDED: "build.succeeded",
  FAILED: "build.failed",
  CANCELLED: "build.cancelled",
} as const;

function buildFields(event: WorkflowRunEvent): BuildFields {
  const { run } = event;
  return {
    commitSha: run.headSha,
    commitMessage: run.commitTitle,
    branch: run.headBranch ?? "",
    status: run.status,
    conclusion: run.conclusion,
    runUrl: run.htmlUrl,
    startedAt: run.startedAt,
    finishedAt: isFinished(run.status) ? run.updatedAt : null,
  };
}

async function handleWorkflowRun(payload: unknown, store: WebhookStore): Promise<WebhookOutcome> {
  const event = parseWorkflowRunEvent(payload);
  if (!event) return "invalid_payload";
  const ignored = workflowRunIgnoreReason(event);
  if (ignored) return ignored;

  const targets = await store.findBuildTargets({
    githubInstallationId: event.installationId,
    githubRepoId: event.repository.id,
    branch: event.run.headBranch ?? "",
    workflowPath: event.run.path,
  });
  if (targets.length === 0) return "no_matching_app";

  const fields = buildFields(event);
  let changed = false;
  for (const target of targets) {
    const build = await store.lockBuild(
      {
        applicationId: target.applicationId,
        githubRunId: event.run.id,
        runAttempt: event.run.attempt,
      },
      fields,
    );
    if (!build.created) {
      if (!isBuildAdvance(build.status, fields.status)) continue;
      await store.updateBuild(build.id, fields);
    }
    changed = true;

    if (fields.status === "QUEUED" || fields.status === "IN_PROGRESS") continue;
    await store.audit({
      action: AUDIT_FOR_FINISHED[fields.status],
      projectId: target.projectId,
      applicationId: target.applicationId,
      metadata: {
        commitSha: fields.commitSha,
        branch: fields.branch,
        conclusion: fields.conclusion,
        runId: event.run.id.toString(),
      },
    });
    if (fields.status === "SUCCEEDED") await store.queueBuildDeploy(build.id, target);
  }
  return changed ? "build_recorded" : "build_unchanged";
}

async function handleInstallation(
  payload: unknown,
  store: WebhookStore,
  ctx: WebhookContext,
): Promise<WebhookOutcome> {
  const event = parseInstallationEvent(payload);
  if (!event) return "invalid_payload";
  const known = await store.findInstallation(event.installationId);
  // Installations are linked through the setup flow (with state), never by a webhook alone.
  if (!known || known.removedAt) return "installation_not_linked";

  const audit = (
    action:
      | "github.installation_removed"
      | "github.installation_suspended"
      | "github.installation_unsuspended",
  ) =>
    store.audit({
      action,
      metadata: {
        githubInstallationId: event.installationId.toString(),
        account: event.account.login,
      },
    });

  switch (event.action) {
    case "deleted":
      await store.updateInstallation(known.id, { removedAt: ctx.now() });
      await audit("github.installation_removed");
      return "installation_removed";
    case "suspend":
      await store.updateInstallation(known.id, { suspendedAt: event.suspendedAt ?? ctx.now() });
      await audit("github.installation_suspended");
      return "installation_suspended";
    case "unsuspend":
      await store.updateInstallation(known.id, { suspendedAt: null });
      await audit("github.installation_unsuspended");
      return "installation_unsuspended";
    default:
      await store.updateInstallation(known.id, {
        accountLogin: event.account.login,
        accountType: event.account.type,
      });
      return "installation_updated";
  }
}

async function handleRepository(
  payload: unknown,
  store: WebhookStore,
  ctx: WebhookContext,
): Promise<WebhookOutcome> {
  const event = parseRepositoryEvent(payload);
  if (!event) return "invalid_payload";
  if (event.action !== "renamed" && event.action !== "transferred") return "ignored_action";
  const imagePath = ghcrRepository(event.repository.fullName);
  await store.renameRepository(
    event.repository.id,
    event.repository.fullName,
    imagePath ? `${ctx.registryHost}/${imagePath}` : null,
  );
  return imagePath ? "repository_renamed" : "repository_renamed_unsupported_name";
}

/** Handles one verified, first-seen delivery inside its transaction. */
export function handleWebhookEvent(
  event: string,
  payload: unknown,
  store: WebhookStore,
  ctx: WebhookContext,
): Promise<WebhookOutcome> {
  switch (event) {
    case "ping":
      return Promise.resolve("pong");
    case "workflow_run":
      return handleWorkflowRun(payload, store);
    case "installation":
      return handleInstallation(payload, store, ctx);
    case "installation_repositories":
      // Access changes need no bookkeeping: runs of repos the App lost simply stop arriving.
      return Promise.resolve("repositories_changed");
    case "repository":
      return handleRepository(payload, store, ctx);
    default:
      return Promise.resolve("ignored_event");
  }
}

/** The payload's `action` and installation id, for the delivery record. */
function deliveryMeta(payload: unknown): { action: string | null; installationId: bigint | null } {
  if (typeof payload !== "object" || payload === null)
    return { action: null, installationId: null };
  const { action, installation } = payload as { action?: unknown; installation?: { id?: unknown } };
  const id = installation?.id;
  return {
    action: typeof action === "string" ? action.slice(0, 64) : null,
    installationId:
      typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? BigInt(id) : null,
  };
}

export function createGithubWebhookService(deps: GithubWebhookServiceDeps): GithubWebhookService {
  const ctx: WebhookContext = {
    registryHost: deps.registryHost,
    now: deps.now ?? (() => new Date()),
  };

  return {
    async receive(webhook) {
      if (!deps.integration) {
        throw new ServiceUnavailableError(
          "GITHUB_NOT_CONFIGURED",
          "GitHub isn't set up on this MiniPaaS",
        );
      }
      // Signature first: nothing about an unsigned request is parsed or stored.
      if (
        !verifyWebhookSignature(deps.integration.webhookSecret, webhook.rawBody, webhook.signature)
      ) {
        throw new WebhookSignatureError();
      }
      if (!webhook.deliveryId || !DELIVERY_ID.test(webhook.deliveryId)) {
        throw new BadRequestError(
          "INVALID_WEBHOOK",
          "X-GitHub-Delivery header is missing or malformed",
        );
      }
      if (!webhook.event || !EVENT_NAME.test(webhook.event)) {
        throw new BadRequestError(
          "INVALID_WEBHOOK",
          "X-GitHub-Event header is missing or malformed",
        );
      }
      let payload: unknown;
      try {
        payload = JSON.parse(webhook.rawBody.toString("utf8"));
      } catch {
        throw new BadRequestError("INVALID_WEBHOOK", "Webhook body isn't valid JSON");
      }

      const meta = deliveryMeta(payload);
      const event = webhook.event;
      return deps.deliveries.record(
        {
          deliveryId: webhook.deliveryId,
          event,
          action: meta.action,
          githubInstallationId: meta.installationId,
        },
        (store) => handleWebhookEvent(event, payload, store, ctx),
      );
    },
  };
}
