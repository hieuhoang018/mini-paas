import { describe, expect, it } from "vitest";
import { buildResourceQuota } from "../../src/builders/resource-quota.builder.js";
import { PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("buildResourceQuota", () => {
  it("caps requests and limits at the default project quota", () => {
    expect(buildResourceQuota("mp-0f8fad5bd9cb", PROJECT_ID)).toEqual({
      apiVersion: "v1",
      kind: "ResourceQuota",
      metadata: {
        name: "minipaas-quota",
        namespace: "mp-0f8fad5bd9cb",
        labels: {
          "app.kubernetes.io/managed-by": "minipaas",
          "minipaas.dev/project-id": PROJECT_ID,
        },
      },
      spec: {
        hard: {
          pods: "20",
          "requests.cpu": "4000m",
          "limits.cpu": "4000m",
          "requests.memory": "8192Mi",
          "limits.memory": "8192Mi",
        },
      },
    });
  });

  it("uses the configured quota", () => {
    const quota = buildResourceQuota("mp-0f8fad5bd9cb", PROJECT_ID, {
      quota: { cpuMillicores: 500, memoryMiB: 1024, pods: 3 },
    });
    expect(quota.spec?.hard).toEqual({
      pods: "3",
      "requests.cpu": "500m",
      "limits.cpu": "500m",
      "requests.memory": "1024Mi",
      "limits.memory": "1024Mi",
    });
  });
});
