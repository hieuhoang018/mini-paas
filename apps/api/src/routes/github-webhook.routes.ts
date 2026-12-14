import type { FastifyPluginAsync } from "fastify";
import type { GithubWebhookService } from "../services/github-webhook.service.js";

/** GitHub payloads are capped at 25 MB; the events MiniPaaS handles are far smaller. */
const WEBHOOK_BODY_LIMIT = 5 * 1024 * 1024;

const header = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/**
 * `POST /github/webhooks`, outside the user-authenticated scope: GitHub authenticates with
 * the body signature instead. Only JSON is accepted, kept as raw bytes, because the signature
 * covers the exact bytes sent (re-serialized JSON wouldn't match).
 */
export const githubWebhookRoutes: FastifyPluginAsync<{ webhooks: GithubWebhookService }> = async (
  app,
  { webhooks },
) => {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser(
    "application/json",
    { parseAs: "buffer", bodyLimit: WEBHOOK_BODY_LIMIT },
    (_request, body, done) => done(null, body),
  );

  app.post("/github/webhooks", async (request, reply) => {
    const result = await webhooks.receive({
      rawBody: Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0),
      signature: header(request.headers["x-hub-signature-256"]),
      event: header(request.headers["x-github-event"]),
      deliveryId: header(request.headers["x-github-delivery"]),
    });
    if (result.duplicate) return reply.code(200).send({ status: "duplicate" });
    return reply.code(202).send({ status: "processed", outcome: result.outcome });
  });
};
