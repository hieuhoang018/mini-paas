import { describe, expect, it } from "vitest";
import {
  signWebhookPayload,
  verifyWebhookSignature,
} from "../../src/webhooks/webhook-signature.js";

const SECRET = "test-webhook-secret";
const BODY = '{"action":"completed"}';

describe("webhook signatures", () => {
  it("matches GitHub's documented example", () => {
    // https://docs.github.com/webhooks/using-webhooks/validating-webhook-deliveries
    expect(signWebhookPayload("It's a Secret to Everybody", "Hello, World!")).toBe(
      "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
    );
  });

  it("accepts the signature of the exact body, as a string or bytes", () => {
    const header = signWebhookPayload(SECRET, BODY);
    expect(verifyWebhookSignature(SECRET, BODY, header)).toBe(true);
    expect(verifyWebhookSignature(SECRET, Buffer.from(BODY), header)).toBe(true);
  });

  it("rejects a changed body, a wrong secret, or re-serialized JSON", () => {
    const header = signWebhookPayload(SECRET, BODY);
    expect(verifyWebhookSignature(SECRET, '{"action":"requested"}', header)).toBe(false);
    expect(verifyWebhookSignature("other-secret", BODY, header)).toBe(false);
    expect(verifyWebhookSignature(SECRET, '{ "action": "completed" }', header)).toBe(false);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["sha1", "sha1=" + "a".repeat(40)],
    ["no prefix", "a".repeat(64)],
    ["short", "sha256=abc"],
    ["not hex", "sha256=" + "z".repeat(64)],
    ["uppercase", signWebhookPayload(SECRET, BODY).toUpperCase()],
  ])("rejects a %s header", (_, header) => {
    expect(verifyWebhookSignature(SECRET, BODY, header)).toBe(false);
  });

  it("rejects everything when no secret is configured", () => {
    expect(verifyWebhookSignature("", BODY, signWebhookPayload("", BODY))).toBe(false);
  });
});
