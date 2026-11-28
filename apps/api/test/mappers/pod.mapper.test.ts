import { ANNOTATION_DEPLOYMENT_ID } from "@minipaas/kubernetes";
import { describe, expect, it } from "vitest";
import { toPodSummary } from "../../src/mappers/pod.mapper.js";

describe("toPodSummary", () => {
  it("summarizes readiness, restarts, and the owning deployment", () => {
    expect(
      toPodSummary({
        metadata: {
          name: "p1",
          annotations: { [ANNOTATION_DEPLOYMENT_ID]: "d1" },
          creationTimestamp: new Date("2026-11-28T10:00:00Z"),
        },
        status: {
          phase: "Running",
          containerStatuses: [
            { name: "app", image: "x", imageID: "", ready: true, restartCount: 2 },
          ],
        },
      }),
    ).toEqual({
      name: "p1",
      deploymentId: "d1",
      phase: "Running",
      ready: true,
      restartCount: 2,
      createdAt: "2026-11-28T10:00:00.000Z",
    });
  });

  it("treats a pod without container statuses as not ready", () => {
    expect(toPodSummary({ metadata: { name: "p" } })).toMatchObject({
      phase: "Unknown",
      ready: false,
      deploymentId: null,
      createdAt: null,
    });
  });
});
