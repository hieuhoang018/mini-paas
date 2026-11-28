import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { ClusterReader } from "../types/cluster.types.js";
import type { AppRuntimeDto } from "../types/dto.types.js";
import type { CurrentUser } from "../types/user.types.js";
import { callCluster, clusterUnavailable } from "../utils/cluster-call.js";

export interface RuntimeService {
  /** What is running right now, read live from the cluster (not the DB view). */
  getAppRuntime(user: CurrentUser, applicationId: string): Promise<AppRuntimeDto>;
}

export interface RuntimeServiceDeps {
  projects: ProjectRepository;
  applications: ApplicationRepository;
  cluster: ClusterReader | undefined;
  now?: () => Date;
}

export function createRuntimeService({
  projects,
  applications,
  cluster,
  now = () => new Date(),
}: RuntimeServiceDeps): RuntimeService {
  return {
    async getAppRuntime(user, applicationId) {
      const app = await applications.findByIdForOwner(applicationId, user.id);
      if (!app) throw new NotFoundError("Application");
      const project = await projects.findByIdForOwner(app.projectId, user.id);
      if (!project) throw new NotFoundError("Application");
      if (!cluster) throw clusterUnavailable("Runtime status is");

      const pods = await callCluster("Runtime status is", () =>
        cluster.listAppPods(project.namespaceName, app.id),
      );
      const newestFirst = [...pods].sort((a, b) =>
        (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      );
      return {
        applicationId: app.id,
        desiredReplicas: app.replicas,
        readyReplicas: pods.filter((p) => p.ready).length,
        pods: newestFirst,
        observedAt: now().toISOString(),
      };
    },
  };
}
