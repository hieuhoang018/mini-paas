/** Upper/lower bounds accepted by the builders (sized for a small single host). */
export const LIMITS = {
  cpuMillicores: { min: 10, max: 2000 },
  memoryMiB: { min: 16, max: 4096 },
  replicas: { min: 1, max: 1 },
  containerPort: { min: 1, max: 65535 },
} as const;
