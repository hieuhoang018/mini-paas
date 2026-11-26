import { describe, expect, it } from "vitest";
import { buildIngress } from "../../src/builders/ingress.builder.js";
import { sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildIngress", () => {
  it("routes the hostname to the app's Service through Traefik by default", () => {
    const ingress = buildIngress(sampleSpec());
    expect(ingress.spec?.ingressClassName).toBe("traefik");
    expect(ingress.spec?.rules).toEqual([
      {
        host: "hello.localhost",
        http: {
          paths: [
            {
              path: "/",
              pathType: "Prefix",
              backend: { service: { name: "app-7c9e66797425", port: { name: "http" } } },
            },
          ],
        },
      },
    ]);
  });

  it("accepts another ingress class", () => {
    expect(buildIngress(sampleSpec(), { ingressClassName: "nginx" }).spec?.ingressClassName).toBe(
      "nginx",
    );
  });
});
