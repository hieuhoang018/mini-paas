import type { FastifyPluginAsync } from "fastify";
import type { AdminOverviewService } from "../services/admin-overview.service.js";

/** Platform-wide views for admins (the service answers 403 to everyone else). */
export const adminRoutes: FastifyPluginAsync<{ overview: AdminOverviewService }> = async (
  app,
  { overview },
) => {
  app.get("/admin/overview", async (request) => overview.overview(request.currentUser));
};
