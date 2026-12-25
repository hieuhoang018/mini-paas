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
    });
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
