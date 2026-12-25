import { describe, expect, it } from "vitest";
import { buildNamespace } from "../../src/builders/namespace.builder.js";
import { PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("buildNamespace", () => {
  it("labels the namespace as MiniPaaS-owned with pod security levels", () => {
    expect(buildNamespace("mp-0f8fad5bd9cb", PROJECT_ID)).toEqual({
      apiVersion: "v1",
      kind: "Namespace",
      metadata: {
        name: "mp-0f8fad5bd9cb",
        labels: {
          "app.kubernetes.io/managed-by": "minipaas",
          "minipaas.dev/project-id": PROJECT_ID,
          "pod-security.kubernetes.io/enforce": "baseline",
          "pod-security.kubernetes.io/warn": "restricted",
          "pod-security.kubernetes.io/audit": "restricted",
        },
      },
    });
  });
});
