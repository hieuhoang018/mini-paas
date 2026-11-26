import { describe, expect, it } from "vitest";
import { isDnsLabel } from "../../src/utils/dns.js";
import { projectNamespaceName, workloadName } from "../../src/utils/names.js";
import { APPLICATION_ID, PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("generated names", () => {
  it("derives the namespace from the project ID", () => {
    expect(projectNamespaceName(PROJECT_ID)).toBe("mp-0f8fad5bd9cb");
  });

  it("derives the workload name from the application ID", () => {
    expect(workloadName(APPLICATION_ID)).toBe("app-7c9e66797425");
  });

  it("always produces valid DNS labels", () => {
    expect(isDnsLabel(projectNamespaceName(PROJECT_ID))).toBe(true);
    expect(isDnsLabel(workloadName(APPLICATION_ID))).toBe(true);
  });
});
