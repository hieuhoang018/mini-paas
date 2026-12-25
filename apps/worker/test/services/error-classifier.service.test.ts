import { InvalidAppSpecError } from "@minipaas/kubernetes";
import { describe, expect, it } from "vitest";
import { KubernetesApplyError } from "../../src/errors/kubernetes-apply.error.js";
import { OwnershipConflictError } from "../../src/errors/ownership-conflict.error.js";
import { SecretsUnavailableError } from "../../src/errors/secrets-unavailable.error.js";
import { classifyError } from "../../src/services/error-classifier.service.js";

const http = (code: number) => Object.assign(new Error(`HTTP ${code}`), { code });

describe("classifyError", () => {
  it.each([
    [new InvalidAppSpecError("image", "bad"), "INVALID_SPEC", false],
    [new OwnershipConflictError("Service", "app-x"), "INTERNAL_ERROR", false],
    [new SecretsUnavailableError("TOKEN", "UNKNOWN_KEY"), "SECRETS_UNAVAILABLE", false],
    [new KubernetesApplyError("Deployment", http(422)), "INVALID_SPEC", false],
    [new KubernetesApplyError("Ingress", http(422)), "INGRESS_FAILURE", false],
    [new KubernetesApplyError("Deployment", http(403)), "K8S_UNAVAILABLE", false],
    [new KubernetesApplyError("Deployment", http(503)), "K8S_UNAVAILABLE", true],
    [new KubernetesApplyError("Deployment", http(429)), "K8S_UNAVAILABLE", true],
    [http(500), "K8S_UNAVAILABLE", true],
    [
      Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }),
      "K8S_UNAVAILABLE",
      true,
    ],
    [new Error("something odd"), "INTERNAL_ERROR", true],
  ])("%s -> %s (retryable=%s)", (err, code, retryable) => {
    expect(classifyError(err)).toMatchObject({ code, retryable });
  });

  it("never leaks raw error text into the safe message", () => {
    const failure = classifyError(new KubernetesApplyError("Deployment", http(422)));
    expect(failure.safeMessage).not.toContain("HTTP");
  });

  it("includes the spec validation reason (it is our own text)", () => {
    const failure = classifyError(new InvalidAppSpecError("containerPort", "must be 1-65535"));
    expect(failure.safeMessage).toContain("containerPort");
  });
});
