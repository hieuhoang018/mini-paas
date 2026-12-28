import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

const base = { DATABASE_URL: "postgresql://x" };
const id = () => "generated-id";

describe("loadConfig", () => {
  it("uses safe defaults, pinned to the k3d-minipaas context", () => {
    expect(loadConfig(base, id)).toEqual({
      databaseUrl: "postgresql://x",
      kubeContext: "k3d-minipaas",
      logLevel: "info",
      workerId: "generated-id",
      pollIntervalMs: 2_000,
      leaseMs: 30_000,
      rolloutTimeoutMs: 180_000,
      registryUrl: "https://ghcr.io",
      envKeyring: null,
      projectQuota: { cpuMillicores: 4000, memoryMiB: 8192, pods: 20 },
      healthHost: "127.0.0.1",
      healthPort: 3002,
    });
  });

  it("reads the health endpoint address and refuses a bad port", () => {
    const config = loadConfig(
      { ...base, WORKER_HEALTH_HOST: "0.0.0.0", WORKER_HEALTH_PORT: "9102" },
      id,
    );
    expect([config.healthHost, config.healthPort]).toEqual(["0.0.0.0", 9102]);
    expect(() => loadConfig({ ...base, WORKER_HEALTH_PORT: "70000" }, id)).toThrow(
      /WORKER_HEALTH_PORT/,
    );
  });

  it("reads PROJECT_QUOTA_* and refuses non-positive values", () => {
    expect(
      loadConfig(
        {
          ...base,
          PROJECT_QUOTA_CPU_MILLICORES: "2000",
          PROJECT_QUOTA_MEMORY_MIB: "4096",
          PROJECT_QUOTA_PODS: "8",
        },
        id,
      ).projectQuota,
    ).toEqual({ cpuMillicores: 2000, memoryMiB: 4096, pods: 8 });
    expect(() => loadConfig({ ...base, PROJECT_QUOTA_PODS: "0" }, id)).toThrow(
      /PROJECT_QUOTA_PODS/,
    );
  });

  it("reads ENV_ENCRYPTION_KEYS and refuses a bad one without echoing it", () => {
    const key = Buffer.alloc(32, 7).toString("base64");
    expect(
      loadConfig({ ...base, ENV_ENCRYPTION_KEYS: `k1:${key}` }, id).envKeyring?.current.id,
    ).toBe("k1");
    expect(() => loadConfig({ ...base, ENV_ENCRYPTION_KEYS: "k1:dG9vc2hvcnQ=" }, id)).toThrow(
      /^(?!.*dG9vc2hvcnQ).*ENV_ENCRYPTION_KEYS/,
    );
  });

  it("reads REGISTRY_URL as an origin and rejects paths", () => {
    expect(loadConfig({ ...base, REGISTRY_URL: "http://127.0.0.1:5000/" }, id).registryUrl).toBe(
      "http://127.0.0.1:5000",
    );
    expect(() => loadConfig({ ...base, REGISTRY_URL: "https://ghcr.io/v2" }, id)).toThrow(
      /REGISTRY_URL/,
    );
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({}, id)).toThrow(/DATABASE_URL/);
  });

  it("reads overrides", () => {
    const config = loadConfig(
      { ...base, KUBE_CONTEXT: "other", WORKER_ID: "w9", WORKER_LEASE_MS: "60000" },
      id,
    );
    expect(config).toMatchObject({ kubeContext: "other", workerId: "w9", leaseMs: 60_000 });
  });

  it("rejects invalid numbers and a lease shorter than a few polls", () => {
    expect(() => loadConfig({ ...base, WORKER_POLL_INTERVAL_MS: "-1" }, id)).toThrow(/positive/);
    expect(() => loadConfig({ ...base, WORKER_LEASE_MS: "1000" }, id)).toThrow(/at least/);
  });
});
