import { describe, expect, it } from "vitest";
import { buildService } from "../../src/builders/service.builder.js";
import { APPLICATION_ID, sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildService", () => {
  it("exposes the named container port on port 80 inside the cluster", () => {
    const service = buildService(sampleSpec({ containerPort: 3000 }));
    expect(service.metadata).toMatchObject({
      name: "app-7c9e66797425",
      namespace: "mp-0f8fad5bd9cb",
    });
    expect(service.spec).toEqual({
      type: "ClusterIP",
      selector: { "minipaas.dev/application-id": APPLICATION_ID },
      ports: [{ name: "http", port: 80, targetPort: "http" }],
    });
  });
});
