import type { Build } from "@minipaas/db";
import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type { BuildRepository } from "../repositories/build.repository.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import type { CurrentUser } from "../types/user.types.js";

export interface BuildService {
  /** The app's builds, newest first. An image app simply has none. */
  list(user: CurrentUser, applicationId: string, page: PageRequest): Promise<Page<Build>>;
}

export interface BuildServiceDeps {
  applications: ApplicationRepository;
  builds: BuildRepository;
}

export function createBuildService({ applications, builds }: BuildServiceDeps): BuildService {
  return {
    async list(user, applicationId, page) {
      const app = await applications.findByIdForOwner(applicationId, user.id);
      if (!app) throw new NotFoundError("Application");
      return builds.listByApplication(applicationId, page);
    },
  };
}
