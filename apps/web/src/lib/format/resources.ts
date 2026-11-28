import type { ResourcesDto } from "@minipaas/contracts";

/** "0.1 vCPU · 128 MiB" */
export function formatResources({ cpuMillicores, memoryMiB }: ResourcesDto): string {
  const cpu = cpuMillicores / 1000;
  const cpuText = Number.isInteger(cpu) ? String(cpu) : String(Number(cpu.toFixed(3)));
  return `${cpuText} vCPU · ${memoryMiB} MiB`;
}
