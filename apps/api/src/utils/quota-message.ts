import type { QuotaShortfall } from "@minipaas/kubernetes";

/** "1.5 vCPU", "4 vCPU". */
export function formatCpu(millicores: number): string {
  return `${Number((millicores / 1000).toFixed(2))} vCPU`;
}

/** "512 MiB", "1.5 GiB". */
export function formatMemory(mebibytes: number): string {
  return mebibytes < 1024 ? `${mebibytes} MiB` : `${Number((mebibytes / 1024).toFixed(2))} GiB`;
}

const FORMAT: Record<QuotaShortfall["resource"], (n: number) => string> = {
  cpu: formatCpu,
  memory: formatMemory,
  pods: (n) => `${n} pod${n === 1 ? "" : "s"}`,
};

const NOUN: Record<QuotaShortfall["resource"], string> = {
  cpu: "CPU",
  memory: "memory",
  pods: "pods",
};

/** Safe, specific text for a deploy that wouldn't fit the project quota. */
export function quotaShortfallMessage({ resource, needed, limit }: QuotaShortfall): string {
  const format = FORMAT[resource];
  return (
    `This deploy needs ${format(needed)} in the project at once, over its ${format(limit)} quota ` +
    `(during a deploy the old and new version run side by side). ` +
    `Use less ${NOUN[resource]}, or delete another app in the project.`
  );
}
