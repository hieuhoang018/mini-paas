import type { AppResources } from "../types/app-resources.types.js";
import type { AppWorkloadSpec, BuildOptions } from "../types/app-spec.types.js";
import { assertValidAppSpec } from "../validation/app-spec.validation.js";
import { buildDeployment } from "./deployment.builder.js";
import { buildEnvSecret } from "./env-secret.builder.js";
import { buildIngress } from "./ingress.builder.js";
import { buildLimitRange } from "./limit-range.builder.js";
import { buildNamespace } from "./namespace.builder.js";
import { buildNetworkPolicy } from "./network-policy.builder.js";
import { buildResourceQuota } from "./resource-quota.builder.js";
import { buildService } from "./service.builder.js";

/** Validates the spec and renders every object MiniPaaS owns for the application. */
export function buildAppResources(spec: AppWorkloadSpec, options: BuildOptions = {}): AppResources {
  assertValidAppSpec(spec);
  return {
    namespace: buildNamespace(spec.namespace, spec.projectId),
    networkPolicy: buildNetworkPolicy(spec.namespace, spec.projectId, options),
    resourceQuota: buildResourceQuota(spec.namespace, spec.projectId, options),
    limitRange: buildLimitRange(spec.namespace, spec.projectId),
    envSecret: buildEnvSecret(spec),
    deployment: buildDeployment(spec),
    service: buildService(spec),
    ingress: buildIngress(spec, options),
  };
}
