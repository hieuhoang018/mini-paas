import type {
  V1Deployment,
  V1Ingress,
  V1Namespace,
  V1NetworkPolicy,
  V1Secret,
  V1Service,
} from "@kubernetes/client-node";

/** The full set of objects MiniPaaS owns for one application. */
export interface AppResources {
  namespace: V1Namespace;
  /** Project-wide; the same object is rendered for every app in the project. */
  networkPolicy: V1NetworkPolicy;
  /** The app's environment variables; always rendered, empty when there are none. */
  envSecret: V1Secret;
  deployment: V1Deployment;
  service: V1Service;
  ingress: V1Ingress;
}
