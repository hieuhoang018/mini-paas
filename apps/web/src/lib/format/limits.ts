import type { ApplicationDto, MeDto, ProjectDto, ProjectQuotaDto } from "@minipaas/contracts";
import { formatCpu, formatMemory } from "./resources";

/**
 * Why "Create project" is disabled: the user owns as many projects as allowed. Projects being
 * deleted don't count, as in the API. Undefined when they may create one (or `me` is unknown).
 */
export function projectLimitReason(
  projects: ReadonlyArray<Pick<ProjectDto, "ownerId" | "status">>,
  me: MeDto | null,
): string | undefined {
  if (!me) return undefined;
  const owned = projects.filter((p) => p.ownerId === me.id && p.status !== "DELETING").length;
  const max = me.limits.projectsPerUser;
  return owned >= max
    ? `You can have up to ${plural(max, "project")}. Delete one to create another.`
    : undefined;
}

/** Why "Create application" is disabled: the project holds as many apps as allowed. */
export function appLimitReason(
  apps: ReadonlyArray<Pick<ApplicationDto, "status">>,
  me: MeDto | null,
): string | undefined {
  if (!me) return undefined;
  const count = apps.filter((a) => a.status !== "DELETING").length;
  const max = me.limits.appsPerProject;
  return count >= max
    ? `A project can have up to ${plural(max, "app")}. Delete one to add another.`
    : undefined;
}

export interface QuotaRow {
  label: string;
  /** "0.4 of 4 vCPU" */
  text: string;
  used: number;
  limit: number;
}

/** The rows of the project's quota card. Pods are left out: one per app today. */
export function quotaRows(quota: ProjectQuotaDto): QuotaRow[] {
  const { cpuMillicores: cpu, memoryMiB: memory, apps } = quota;
  return [
    { label: "CPU", text: `${trimUnit(formatCpu(cpu.used))} of ${formatCpu(cpu.limit)}`, ...cpu },
    {
      label: "Memory",
      text: `${formatMemory(memory.used)} of ${formatMemory(memory.limit)}`,
      ...memory,
    },
    { label: "Apps", text: `${apps.used} of ${apps.limit}`, ...apps },
  ];
}

/** Share of the limit in use, 0–100. */
export const quotaPercent = (used: number, limit: number) =>
  limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

const trimUnit = (value: string) => value.replace(/ vCPU$/, "");
