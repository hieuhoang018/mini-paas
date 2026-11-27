import { describe, expect, it } from "vitest";
import { toWorkloadSpec } from "../../src/mappers/workload-spec.mapper.js";
import { makeContext } from "../helpers/fixtures.js";

describe("toWorkloadSpec", () => {
  it("omits a null health check path (TCP probe)", () => {
    expect(toWorkloadSpec(makeContext())).not.toHaveProperty("healthCheckPath");
  });

  it("passes the health check path through when set", () => {
    expect(toWorkloadSpec(makeContext({ healthCheckPath: "/healthz" })).healthCheckPath).toBe(
      "/healthz",
    );
  });
});
