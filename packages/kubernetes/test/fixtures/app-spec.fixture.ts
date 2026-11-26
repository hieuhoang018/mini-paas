import type { AppWorkloadSpec } from "../../src/types/app-spec.types.js";

export const PROJECT_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
export const APPLICATION_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
export const DEPLOYMENT_ID = "16fd2706-8baf-433b-82eb-8c7fada847da";

export function sampleSpec(overrides: Partial<AppWorkloadSpec> = {}): AppWorkloadSpec {
  return {
    projectId: PROJECT_ID,
    applicationId: APPLICATION_ID,
    deploymentId: DEPLOYMENT_ID,
    namespace: "mp-0f8fad5bd9cb",
    image: "nginx:1.28-alpine",
    containerPort: 80,
    hostname: "hello.localhost",
    cpuMillicores: 100,
    memoryMiB: 128,
    replicas: 1,
    ...overrides,
  };
}
