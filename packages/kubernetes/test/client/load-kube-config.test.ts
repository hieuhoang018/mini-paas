import { KubeConfig } from "@kubernetes/client-node";
import { describe, expect, it } from "vitest";
import { loadKubeConfig } from "../../src/client/load-kube-config.js";

/** A KubeConfig whose loadFromDefault yields two fixed contexts, without reading ~/.kube. */
function fakeKubeConfig(): KubeConfig {
  const kc = new KubeConfig();
  kc.loadFromDefault = () =>
    kc.loadFromOptions({
      clusters: [{ name: "c", server: "https://127.0.0.1:6443" }],
      users: [{ name: "u" }],
      contexts: [
        { name: "k3d-minipaas", cluster: "c", user: "u" },
        { name: "prod", cluster: "c", user: "u" },
      ],
      currentContext: "prod",
    });
  return kc;
}

describe("loadKubeConfig", () => {
  it("pins the requested context even when another one is selected", () => {
    expect(loadKubeConfig("k3d-minipaas", fakeKubeConfig()).getCurrentContext()).toBe(
      "k3d-minipaas",
    );
  });

  it("refuses a missing context instead of falling back", () => {
    expect(() => loadKubeConfig("k3d-missing", fakeKubeConfig())).toThrow(/not found/);
  });
});
