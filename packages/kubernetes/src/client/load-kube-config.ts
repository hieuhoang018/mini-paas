import { KubeConfig } from "@kubernetes/client-node";

/**
 * Loads the local kubeconfig (KUBECONFIG or ~/.kube/config) pinned to `context`. Throws if the
 * context is missing, so callers never fall back to whatever context happens to be selected.
 */
export function loadKubeConfig(context: string, kc: KubeConfig = new KubeConfig()): KubeConfig {
  kc.loadFromDefault();
  if (!kc.getContextObject(context)) {
    throw new Error(`kubectl context "${context}" not found (run \`pnpm cluster:up\`)`);
  }
  kc.setCurrentContext(context);
  return kc;
}
