import { httpStatusCode, networkErrorCode } from "@minipaas/kubernetes/client";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";

export const clusterUnavailable = (what: string) =>
  new ServiceUnavailableError(
    "CLUSTER_UNAVAILABLE",
    `${what} unavailable because the cluster can't be reached. Try again shortly.`,
  );

/**
 * Runs a cluster read. Network failures, 5xx, and 429 become `503 CLUSTER_UNAVAILABLE`
 * ("try later"); anything else propagates (a bug worth a logged 500).
 */
export async function callCluster<T>(what: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (err) {
    const status = httpStatusCode(err);
    if (networkErrorCode(err) || status === 429 || (status !== undefined && status >= 500)) {
      throw clusterUnavailable(what);
    }
    throw err;
  }
}
