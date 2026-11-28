import { describe, expect, it } from "vitest";
import type { AuditRepository } from "../../src/repositories/audit.repository.js";
import { createAuditService } from "../../src/services/audit.service.js";
import { fakeApplicationRepository, fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeApplication, makeProject } from "../helpers/fixtures.js";

const project = makeProject();
const app = makeApplication({ projectId: project.id });
const page = { limit: 20 };

function setup() {
  const calls: string[] = [];
  const audit: AuditRepository = {
    listByProject: async (id) => (calls.push(`project:${id}`), { items: [], nextCursor: null }),
    listByApplication: async (id) => (calls.push(`app:${id}`), { items: [], nextCursor: null }),
  };
  const service = createAuditService({
    audit,
    projects: fakeProjectRepository([project]).repo,
    applications: fakeApplicationRepository([{ app, ownerId: ALICE.id }]).repo,
  });
  return { service, calls };
}

describe("audit service", () => {
  it("lists a project's and an app's events for their owner", async () => {
    const { service, calls } = setup();
    await service.listProjectEvents(ALICE, project.id, page);
    await service.listApplicationEvents(ALICE, app.id, page);
    expect(calls).toEqual([`project:${project.id}`, `app:${app.id}`]);
  });

  it("returns 404 for someone else's project or app without reading events", async () => {
    const { service, calls } = setup();
    await expect(service.listProjectEvents(BOB, project.id, page)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(service.listApplicationEvents(BOB, app.id, page)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(calls).toEqual([]);
  });
});
