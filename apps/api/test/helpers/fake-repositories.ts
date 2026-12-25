import type { Application, Project } from "@minipaas/db";
import type {
  ApplicationRepository,
  ApplicationWithLatest,
} from "../../src/repositories/application.repository.js";
import type {
  DeploymentRepository,
  QueueDeploymentInput,
} from "../../src/repositories/deployment.repository.js";
import type { DeletionRepository } from "../../src/repositories/deletion.repository.js";
import type {
  ProjectRepository,
  ProjectWithOwner,
} from "../../src/repositories/project.repository.js";
import type { Viewer } from "../../src/utils/access.js";
import { makeApplication, makeDeployment } from "./fixtures.js";

const sees = (viewer: Viewer, ownerId: string) => viewer.role === "ADMIN" || viewer.id === ownerId;

/** In-memory stand-ins so services can be tested without a database. */
export function fakeProjectRepository(seed: Project[] = []) {
  const owned = (project: Project): ProjectWithOwner => ({
    ...project,
    owner: { id: project.ownerId, email: null, displayName: null },
  });
  const rows = seed.map(owned);
  const repo: ProjectRepository = {
    async create(data) {
      const now = new Date();
      const project = owned({ ...data, status: "ACTIVE", createdAt: now, updatedAt: now });
      rows.push(project);
      return project;
    },
    listByOwner: async (ownerId) => rows.filter((p) => p.ownerId === ownerId),
    listAll: async () => [...rows],
    findVisible: async (id, viewer) =>
      rows.find((p) => p.id === id && sees(viewer, p.ownerId)) ?? null,
  };
  return { repo, rows };
}

export function fakeApplicationRepository(seed: Array<{ app: Application; ownerId: string }> = []) {
  const rows = [...seed];
  const created: Application[] = [];
  const repo: ApplicationRepository = {
    async create({ image, source, ...data }) {
      const app = makeApplication({
        ...data,
        ...source,
        imageReference: image,
        id: crypto.randomUUID(),
      });
      created.push(app);
      return app;
    },
    listByProject: async (projectId) =>
      rows
        .filter((r) => r.app.projectId === projectId)
        .map((r): ApplicationWithLatest => ({ ...r.app, latestDeployment: null })),
    findVisible: async (id, viewer) => {
      const row = rows.find((r) => r.app.id === id && sees(viewer, r.ownerId));
      return row ? { ...row.app, latestDeployment: null, ownerId: row.ownerId } : null;
    },
  };
  return { repo, created };
}

export function fakeDeploymentRepository() {
  const queued: QueueDeploymentInput[] = [];
  const repo: DeploymentRepository = {
    async queue(input) {
      queued.push(input);
      return {
        ...makeDeployment({ ...input.config, applicationId: input.applicationId }),
        job: null,
      };
    },
    listByApplication: async () => ({ items: [], nextCursor: null }),
    findVisible: async () => null,
    findCommitForImage: async () => commitForImage,
  };
  let commitForImage: string | null = null;
  return {
    repo,
    queued,
    setCommitForImage: (sha: string | null) => {
      commitForImage = sha;
    },
  };
}

export function fakeDeletionRepository() {
  const requests: Array<{ kind: "application" | "project"; id: string; requestedById: string }> =
    [];
  const repo: DeletionRepository = {
    async requestApplicationDeletion(id, requestedById) {
      requests.push({ kind: "application", id, requestedById });
      return "job-1";
    },
    async requestProjectDeletion(id, requestedById) {
      requests.push({ kind: "project", id, requestedById });
      return "job-2";
    },
  };
  return { repo, requests };
}
