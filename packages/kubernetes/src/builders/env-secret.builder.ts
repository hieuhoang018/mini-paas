import type { V1Secret } from "@kubernetes/client-node";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { appLabels } from "../utils/labels.js";
import { envSecretName } from "../utils/names.js";

/**
 * The app's variables as one Secret, loaded with `envFrom`. `data` (base64) rather than
 * `stringData`, so server-side apply drops keys that were removed. Keys are sorted so the
 * same variables always render the same object.
 */
export function buildEnvSecret(spec: AppWorkloadSpec): V1Secret {
  const env = spec.env ?? {};
  const data: Record<string, string> = {};
  for (const name of Object.keys(env).sort()) {
    data[name] = Buffer.from(env[name]!, "utf8").toString("base64");
  }
  return {
    apiVersion: "v1",
    kind: "Secret",
    type: "Opaque",
    metadata: {
      name: envSecretName(spec.applicationId),
      namespace: spec.namespace,
      labels: appLabels(spec),
    },
    data,
  };
}
