import type { FastifyPluginAsync } from "fastify";
import type { ClusterService } from "../services/cluster.service.js";

export const clusterRoutes: FastifyPluginAsync<{ cluster: ClusterService }> = async (
  app,
  { cluster },
) => {
  app.get("/cluster", async () => cluster.getStatus());
};
