import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT_QUOTA } from "../../src/constants/quota.js";
import { LIMITS } from "../../src/constants/limits.js";
import { rolloutShortfall, sumFootprints } from "../../src/utils/quota.js";

const app = (cpuMillicores: number, memoryMiB: number, replicas = 1) => ({
  cpuMillicores,
  memoryMiB,
  replicas,
});
const quota = { cpuMillicores: 1000, memoryMiB: 1024, pods: 4 };

describe("sumFootprints", () => {
  it("adds CPU, memory, and pods per replica", () => {
    expect(sumFootprints([app(100, 128), app(250, 256, 2)])).toEqual({
      cpuMillicores: 600,
      memoryMiB: 640,
      pods: 3,
    });
  });

  it("is zero for no apps", () => {
    expect(sumFootprints([])).toEqual({ cpuMillicores: 0, memoryMiB: 0, pods: 0 });
  });
});

describe("rolloutShortfall", () => {
  it("fits a first deploy that uses the whole quota", () => {
    expect(
      rolloutShortfall({ others: [], current: null, next: app(1000, 1024) }, quota),
    ).toBeNull();
  });

  it("counts the running pod and the new one during a redeploy", () => {
    expect(
      rolloutShortfall({ others: [], current: app(600, 128), next: app(600, 128) }, quota),
    ).toEqual({ resource: "cpu", needed: 1200, limit: 1000 });
  });

  it("counts the project's other apps", () => {
    expect(
      rolloutShortfall({ others: [app(100, 900)], current: null, next: app(100, 200) }, quota),
    ).toEqual({ resource: "memory", needed: 1100, limit: 1024 });
  });

  it("checks pods last", () => {
    expect(
      rolloutShortfall(
        {
          others: [app(10, 16), app(10, 16), app(10, 16)],
          current: app(10, 16),
          next: app(10, 16),
        },
        quota,
      ),
    ).toEqual({ resource: "pods", needed: 5, limit: 4 });
  });

  it("lets the largest allowed app roll out in a default quota", () => {
    const biggest = app(LIMITS.cpuMillicores.max, LIMITS.memoryMiB.max);
    expect(
      rolloutShortfall({ others: [], current: biggest, next: biggest }, DEFAULT_PROJECT_QUOTA),
    ).toBeNull();
  });
});
