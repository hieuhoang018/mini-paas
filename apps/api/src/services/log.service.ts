import { httpStatusCode } from "@minipaas/kubernetes/client";
import {
  APP_CONTAINER_NAME,
  MAX_LOG_BYTES,
  MAX_LOG_LINE_LENGTH,
  MAX_LOG_PODS,
} from "../constants/logs.js";
import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { LogQuery } from "../schemas/log.schemas.js";
import type { ClusterReader, PodSummary } from "../types/cluster.types.js";
import type { AppLogsDto, PodLogsDto } from "../types/dto.types.js";
import type { CurrentUser } from "../types/user.types.js";
import { callCluster, clusterUnavailable } from "../utils/cluster-call.js";
import { toLogLines } from "../utils/log-lines.js";

export interface LogService {
  /** Recent container output of an app's pods, capped in lines, bytes, and pod count. */
  getAppLogs(user: CurrentUser, applicationId: string, query: LogQuery): Promise<AppLogsDto>;
}

export interface LogServiceDeps {
  projects: ProjectRepository;
  applications: ApplicationRepository;
  /** Undefined when the API started without cluster access. */
  cluster: ClusterReader | undefined;
}

export function createLogService({ projects, applications, cluster }: LogServiceDeps): LogService {
  const fromCluster = <T>(call: () => Promise<T>) => callCluster("Logs are", call);

  async function podLogs(
    reader: ClusterReader,
    namespace: string,
    pod: PodSummary,
    query: LogQuery,
  ): Promise<PodLogsDto | null> {
    let raw: string | null;
    try {
      raw = await fromCluster(() =>
        reader.readPodLogs(namespace, pod.name, {
          container: APP_CONTAINER_NAME,
          tailLines: query.tail,
          limitBytes: MAX_LOG_BYTES,
          previous: query.previous,
        }),
      );
    } catch (err) {
      if (httpStatusCode(err) === 404) return null; // Pod deleted between list and read.
      throw err;
    }
    const text = raw ?? "";
    const hitByteLimit = Buffer.byteLength(text) >= MAX_LOG_BYTES;
    const { lines, truncated } = toLogLines(text, MAX_LOG_LINE_LENGTH, hitByteLimit);
    return {
      pod: pod.name,
      deploymentId: pod.deploymentId,
      phase: pod.phase,
      ready: pod.ready,
      restartCount: pod.restartCount,
      lines,
      truncated,
    };
  }

  return {
    async getAppLogs(user, applicationId, query) {
      const app = await applications.findByIdForOwner(applicationId, user.id);
      if (!app) throw new NotFoundError("Application");
      const project = await projects.findByIdForOwner(app.projectId, user.id);
      if (!project) throw new NotFoundError("Application");
      if (!cluster) throw clusterUnavailable("Logs are");

      const pods = await fromCluster(() => cluster.listAppPods(project.namespaceName, app.id));
      const newestFirst = [...pods]
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
        .slice(0, MAX_LOG_PODS);

      const results = await Promise.all(
        newestFirst.map((pod) => podLogs(cluster, project.namespaceName, pod, query)),
      );
      return {
        applicationId: app.id,
        tail: query.tail,
        previous: query.previous,
        pods: results.filter((r): r is PodLogsDto => r !== null),
      };
    },
  };
}
