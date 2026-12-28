import type { ResourcesDto } from "@minipaas/contracts";

/** "0.1 vCPU · 128 MiB" */
export function formatResources({ cpuMillicores, memoryMiB }: ResourcesDto): string {
  const cpu = cpuMillicores / 1000;
  const cpuText = Number.isInteger(cpu) ? String(cpu) : String(Number(cpu.toFixed(3)));
  return `${cpuText} vCPU · ${memoryMiB} MiB`;
}

/** "0.4 vCPU", "4 vCPU" */
export function formatCpu(millicores: number): string {
  return `${Number((millicores / 1000).toFixed(2))} vCPU`;
}

/** "512 MiB", "8 GiB" */
export function formatMemory(mebibytes: number): string {
  return mebibytes < 1024 ? `${mebibytes} MiB` : `${Number((mebibytes / 1024).toFixed(2))} GiB`;
}
