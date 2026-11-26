import type { V1Deployment, V1Ingress, V1Namespace, V1Service } from "@kubernetes/client-node";

/** The full set of objects MiniPaaS owns for one application. */
export interface AppResources {
  namespace: V1Namespace;
  deployment: V1Deployment;
  service: V1Service;
  ingress: V1Ingress;
}
