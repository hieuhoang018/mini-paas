import type { Logger } from "pino";
import {
  CLUSTER_PING_TIMEOUT_MS,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_RETENTION_MS,
} from "../constants/defaults.js";
import type { HeartbeatRepository } from "../repositories/heartbeat.repository.js";
import type { HealthSnapshot } from "../types/health.types.js";
import type { KubernetesGateway } from "../types/kubernetes.types.js";
import { sleep as defaultSleep } from "../utils/sleep.js";
import { withTimeout } from "../utils/with-timeout.js";

export interface HeartbeatDeps {
  heartbeats: HeartbeatRepository;
  gateway: Pick<KubernetesGateway, "ping">;
  workerId: string;
  logger: Logger;
  intervalMs?: number;
  pingTimeoutMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/**
 * Every few seconds: checks the cluster, writes the worker's heartbeat row, and prunes old
 * rows. Runs beside the job loop, so a long rollout doesn't delay it. `snapshot()` feeds
 * /health/ready. Failures are logged once when they start and once when they clear.
 */
export function createHeartbeat(deps: HeartbeatDeps) {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const intervalMs = deps.intervalMs ?? HEARTBEAT_INTERVAL_MS;
  const snapshot: HealthSnapshot = { startedAt: now(), databaseOkAt: null, clusterOkAt: null };
  const failing = { database: false, kubernetes: false };

  function report(part: keyof typeof failing, ok: boolean, err?: unknown) {
    if (ok === !failing[part]) return;
    failing[part] = !ok;
    if (ok) deps.logger.info({ check: part }, "health check recovered");
    else deps.logger.warn({ check: part, err }, "health check failing");
  }

  async function tick(): Promise<void> {
    let clusterOk = false;
    try {
      await withTimeout(deps.gateway.ping(), deps.pingTimeoutMs ?? CLUSTER_PING_TIMEOUT_MS);
      clusterOk = true;
      snapshot.clusterOkAt = now();
      report("kubernetes", true);
    } catch (err) {
      report("kubernetes", false, err);
    }
    try {
      const at = now();
      await deps.heartbeats.beat({
        workerId: deps.workerId,
        startedAt: new Date(snapshot.startedAt),
        clusterOk,
        now: new Date(at),
      });
      snapshot.databaseOkAt = at;
      report("database", true);
      await deps.heartbeats.prune(new Date(at - HEARTBEAT_RETENTION_MS));
    } catch (err) {
      report("database", false, err);
    }
  }

  return {
    tick,
    snapshot: (): Readonly<HealthSnapshot> => ({ ...snapshot }),
    async run(signal: AbortSignal): Promise<void> {
      while (!signal.aborted) {
        await tick();
        await sleep(intervalMs, signal);
      }
    },
  };
}

export type Heartbeat = ReturnType<typeof createHeartbeat>;
