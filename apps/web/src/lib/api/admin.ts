import type { AdminOverviewDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

/** The platform at a glance (admins only). */
export const getAdminOverview = () => apiRequest<AdminOverviewDto>("/admin/overview");
