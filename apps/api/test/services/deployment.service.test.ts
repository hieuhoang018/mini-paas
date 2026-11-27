import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import {
  createDeploymentService,
  resolveWorkloadConfig,
} from "../../src/services/deployment.service.js";
import {
  fakeApplicationRepository,
  fakeDeploymentRepository,
} from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeApplication } from "../helpers/fixtures.js";

describe("resolveWorkloadConfig", () => {
  const app = makeApplication({ healthCheckPath: "/healthz" });

  it("uses the app's desired settings when there are no overrides", () => {
    expect(resolveWorkloadConfig(app, {})).toEqual({
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      healthCheckPath: "/healthz",
    });
  });

  it("applies overrides field by field", () => {
    expect(
      resolveWorkloadConfig(app, { image: "nginx:1.29-alpine", resources: { memoryMiB: 256 } }),
    ).toMatchObject({ image: "nginx:1.29-alpine", cpuMillicores: 100, memoryMiB: 256 });
  });

  it("null health path clears it; undefined keeps it", () => {
    expect(resolveWorkloadConfig(app, { healthCheckPath: null }).healthCheckPath).toBeNull();
    expect(resolveWorkloadConfig(app, {}).healthCheckPath).toBe("/healthz");
  });
});

describe("DeploymentService", () => {
  function setup() {
    const app = makeApplication();
    const applications = fakeApplicationRepository([{ app, ownerId: ALICE.id }]);
    const deployments = fakeDeploymentRepository();
    const service = createDeploymentService({
      applications: applications.repo,
      deployments: deployments.repo,
    });
    return { service, app, queued: deployments.queued };
  }

  it("queues the resolved config as requested by the caller", async () => {
    const { service, app, queued } = setup();
    await service.queue(ALICE, app.id, { containerPort: 8080 });
    expect(queued).toEqual([
      {
        applicationId: app.id,
        requestedById: ALICE.id,
        config: expect.objectContaining({ containerPort: 8080, image: app.imageReference }),
      },
    ]);
  });

  it("refuses to deploy someone else's app", async () => {
    const { service, app, queued } = setup();
    await expect(service.queue(BOB, app.id, {})).rejects.toThrow(NotFoundError);
    expect(queued).toHaveLength(0);
  });

  it("hides other users' history and deployments", async () => {
    const { service, app } = setup();
    await expect(service.list(BOB, app.id, { limit: 20 })).rejects.toThrow(NotFoundError);
    await expect(service.get(ALICE, "0190a000-0000-7000-8000-00000000dead")).rejects.toThrow(
      NotFoundError,
    );
  });
});
