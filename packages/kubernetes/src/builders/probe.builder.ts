import type { V1Probe } from "@kubernetes/client-node";
import { PORT_NAME } from "../constants/defaults.js";

type ProbeHandler = Pick<V1Probe, "httpGet" | "tcpSocket">;

/** HTTP GET when the app declares a health path, otherwise a TCP connect check. */
function probeHandler(healthCheckPath: string | undefined): ProbeHandler {
  return healthCheckPath
    ? { httpGet: { path: healthCheckPath, port: PORT_NAME } }
    : { tcpSocket: { port: PORT_NAME } };
}

export function buildReadinessProbe(healthCheckPath?: string): V1Probe {
  return { ...probeHandler(healthCheckPath), periodSeconds: 5 };
}

export function buildLivenessProbe(healthCheckPath?: string): V1Probe {
  return { ...probeHandler(healthCheckPath), initialDelaySeconds: 5, periodSeconds: 10 };
}
