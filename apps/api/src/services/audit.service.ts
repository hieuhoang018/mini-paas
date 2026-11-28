import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type { AuditEventWithActor, AuditRepository } from "../repositories/audit.repository.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import type { CurrentUser } from "../types/user.types.js";

export interface AuditService {
  listProjectEvents(
    user: CurrentUser,
    projectId: string,
    page: PageRequest,
  ): Promise<Page<AuditEventWithActor>>;
  listApplicationEvents(
    user: CurrentUser,
    applicationId: string,
    page: PageRequest,
  ): Promise<Page<AuditEventWithActor>>;
}

export interface AuditServiceDeps {
  audit: AuditRepository;
  projects: ProjectRepository;
  applications: ApplicationRepository;
}

/** Events are readable while their project/app exists and belongs to the user. */
export function createAuditService({
  audit,
  projects,
  applications,
}: AuditServiceDeps): AuditService {
  return {
    async listProjectEvents(user, projectId, page) {
      if (!(await projects.findByIdForOwner(projectId, user.id)))
        throw new NotFoundError("Project");
      return audit.listByProject(projectId, page);
    },

    async listApplicationEvents(user, applicationId, page) {
      if (!(await applications.findByIdForOwner(applicationId, user.id))) {
        throw new NotFoundError("Application");
      }
      return audit.listByApplication(applicationId, page);
    },
  };
}
