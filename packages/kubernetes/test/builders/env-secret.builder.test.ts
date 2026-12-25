import { describe, expect, it } from "vitest";
import { buildEnvSecret } from "../../src/builders/env-secret.builder.js";
import { APPLICATION_ID, PROJECT_ID, sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildEnvSecret", () => {
  it("renders every variable base64-encoded, sorted, with app labels", () => {
    const secret = buildEnvSecret(
      sampleSpec({ env: { LOG_FORMAT: "json", DATABASE_URL: "postgres://u:p@db/app", EMPTY: "" } }),
    );
    expect(secret).toEqual({
      apiVersion: "v1",
      kind: "Secret",
      type: "Opaque",
      metadata: {
        name: "app-7c9e66797425-env",
        namespace: "mp-0f8fad5bd9cb",
        labels: {
          "app.kubernetes.io/managed-by": "minipaas",
          "app.kubernetes.io/name": "app-7c9e66797425",
          "minipaas.dev/project-id": PROJECT_ID,
          "minipaas.dev/application-id": APPLICATION_ID,
        },
      },
      data: {
        DATABASE_URL: Buffer.from("postgres://u:p@db/app").toString("base64"),
        EMPTY: "",
        LOG_FORMAT: Buffer.from("json").toString("base64"),
      },
    });
    expect(Object.keys(secret.data!)).toEqual(["DATABASE_URL", "EMPTY", "LOG_FORMAT"]);
  });

  it("encodes unicode as UTF-8", () => {
    const { data } = buildEnvSecret(sampleSpec({ env: { GREETING: "héllo ✓" } }));
    expect(Buffer.from(data!.GREETING!, "base64").toString("utf8")).toBe("héllo ✓");
  });

  it("is an empty Secret when the app has no variables", () => {
    expect(buildEnvSecret(sampleSpec()).data).toEqual({});
  });
});
