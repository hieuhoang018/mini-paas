import {
  LABEL_APPLICATION_ID,
  LABEL_MANAGED_BY,
  LABEL_NAME,
  LABEL_PROJECT_ID,
  MANAGED_BY_VALUE,
} from "../constants/labels.js";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { workloadName } from "./names.js";

export function projectLabels(projectId: string): Record<string, string> {
  return { [LABEL_MANAGED_BY]: MANAGED_BY_VALUE, [LABEL_PROJECT_ID]: projectId };
}

/** Labels for every object belonging to one application. */
export function appLabels(spec: AppWorkloadSpec): Record<string, string> {
  return {
    ...projectLabels(spec.projectId),
    [LABEL_APPLICATION_ID]: spec.applicationId,
    [LABEL_NAME]: workloadName(spec.applicationId),
  };
}

/** Pod selector. Immutable once a Deployment exists, so it uses only the stable app ID. */
export function selectorLabels(applicationId: string): Record<string, string> {
  return { [LABEL_APPLICATION_ID]: applicationId };
}
