/** Label/annotation keys MiniPaaS puts on every object it owns. */
export const LABEL_MANAGED_BY = "app.kubernetes.io/managed-by";
export const LABEL_NAME = "app.kubernetes.io/name";
export const LABEL_PROJECT_ID = "minipaas.dev/project-id";
export const LABEL_APPLICATION_ID = "minipaas.dev/application-id";

/** Changes on every deployment, so it is an annotation (not a label/selector). */
export const ANNOTATION_DEPLOYMENT_ID = "minipaas.dev/deployment-id";

export const MANAGED_BY_VALUE = "minipaas";
