import { KubeConfig } from "@kubernetes/client-node";

/**
 * Loads the local kubeconfig and pins it to `context`. Refuses to start if the context is
 * missing, so the worker never falls back to whatever context happens to be selected.
 */
export function loadKubeConfig(context: string): KubeConfig {
  const kc = new KubeConfig();
  kc.loadFromDefault();
  if (!kc.getContextObject(context)) {
    throw new Error(`kubectl context "${context}" not found (run \`pnpm cluster:up\`)`);
  }
  kc.setCurrentContext(context);
  return kc;
}
