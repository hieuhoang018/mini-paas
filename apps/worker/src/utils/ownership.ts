import {
  LABEL_APPLICATION_ID,
  LABEL_MANAGED_BY,
  LABEL_PROJECT_ID,
  MANAGED_BY_VALUE,
} from "@minipaas/kubernetes";

const OWNER_LABELS = [LABEL_PROJECT_ID, LABEL_APPLICATION_ID] as const;

/**
 * True when an existing object may be updated: MiniPaaS manages it and it belongs to the
 * same project (and app, for app objects) as the object we want to apply.
 */
export function isOwnedObject(
  existing: Record<string, string> | undefined,
  desired: Record<string, string> | undefined,
): boolean {
  if (existing?.[LABEL_MANAGED_BY] !== MANAGED_BY_VALUE) return false;
  return OWNER_LABELS.every(
    (key) => desired?.[key] === undefined || existing[key] === desired[key],
  );
}
