import type { Application } from "@minipaas/db";
import {
  DEFAULT_CPU_MILLICORES,
  DEFAULT_MEMORY_MIB,
  DEFAULT_REPLICAS,
} from "../constants/defaults.js";
import { ConfirmationError } from "../errors/confirmation.error.js";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";
import { NotFoundError } from "../errors/not-found.error.js";
import type {
  ApplicationRepository,
  ApplicationWithLatest,
  VisibleApplication,
} from "../repositories/application.repository.js";
import type { DeletionRepository } from "../repositories/deletion.repository.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { CreateApplicationBody } from "../schemas/application.schemas.js";
import type { CurrentUser } from "../types/user.types.js";
import { assertOwner } from "../utils/access.js";
import type { GithubService } from "./github.service.js";
import { appHostname, publicAppUrl } from "../utils/app-url.js";
import { resolveAppSlug } from "./slug.service.js";

export interface ApplicationService {
  create(user: CurrentUser, projectId: string, input: CreateApplicationBody): Promise<Application>;
  list(user: CurrentUser, projectId: string): Promise<ApplicationWithLatest[]>;
  get(user: CurrentUser, applicationId: string): Promise<VisibleApplication>;
  /** Queues removal of the app's cluster objects and record. `confirm` must be its slug. */
  delete(user: CurrentUser, applicationId: string, confirm: string): Promise<void>;
  publicUrl(app: Pick<Application, "hostname">): string;
}

export interface ApplicationServiceDeps {
  projects: ProjectRepository;
  applications: ApplicationRepository;
  deletions: DeletionRepository;
  appDomain: string;
  appPublicPort: number;
  /** Apps one project may hold (MAX_APPS_PER_PROJECT). */
  maxAppsPerProject: number;
  /** Resolves GitHub sources; without it, creating a GitHub app answers 503. */
  github?: Pick<GithubService, "resolveSource">;
}

export function createApplicationService(deps: ApplicationServiceDeps): ApplicationService {
  const { projects, applications } = deps;

  async function requireProject(user: CurrentUser, projectId: string) {
    const project = await projects.findVisible(projectId, user);
    if (!project) throw new NotFoundError("Project");
    return project;
  }

  async function requireApplication(user: CurrentUser, applicationId: string) {
    const app = await applications.findVisible(applicationId, user);
    if (!app) throw new NotFoundError("Application");
    return app;
  }

  /** Image apps use their image; GitHub apps use the repository builds push to (no tag). */
  async function resolveImageSource(user: CurrentUser, input: CreateApplicationBody) {
    if (input.image !== undefined) return { image: input.image, source: undefined };
    if (!input.github || !deps.github) {
      throw new ServiceUnavailableError(
        "GITHUB_NOT_CONFIGURED",
        "GitHub isn't set up on this MiniPaaS (see docs/github.md)",
      );
    }
    const resolved = await deps.github.resolveSource(user, input.github);
    return { image: resolved.imageRepository, source: resolved.source };
  }

  return {
    async create(user, projectId, input) {
      const project = await requireProject(user, projectId);
      assertOwner(user, project.ownerId);
      const slug = resolveAppSlug(input.slug, input.name);
      const { image, source } = await resolveImageSource(user, input);
      return applications.create(
        {
          projectId,
          name: input.name,
          slug,
          hostname: appHostname(slug, deps.appDomain),
          image,
          ...(source ? { source } : {}),
          containerPort: input.containerPort,
          cpuMillicores: input.resources?.cpuMillicores ?? DEFAULT_CPU_MILLICORES,
          memoryMiB: input.resources?.memoryMiB ?? DEFAULT_MEMORY_MIB,
          replicas: DEFAULT_REPLICAS,
          healthCheckPath: input.healthCheckPath ?? null,
        },
        user.id,
        deps.maxAppsPerProject,
      );
    },

    async list(user, projectId) {
      await requireProject(user, projectId);
      return applications.listByProject(projectId);
    },

    get: requireApplication,

    /** Admins may delete apps in anyone's project. */
    async delete(user, applicationId, confirm) {
      const app = await requireApplication(user, applicationId);
      if (confirm !== app.slug) throw new ConfirmationError(app.slug);
      await deps.deletions.requestApplicationDeletion(app.id, user.id);
    },

    publicUrl: (app) => publicAppUrl(app.hostname, deps.appPublicPort),
  };
}
