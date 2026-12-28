import type { MeDto } from "@minipaas/contracts";
import { describe, expect, it } from "vitest";
import {
  appLimitReason,
  projectLimitReason,
  quotaPercent,
  quotaRows,
} from "../../../src/lib/format/limits";
import { formatCpu, formatMemory } from "../../../src/lib/format/resources";

const me: MeDto = {
  id: "u1",
  name: "Ada",
  email: null,
  role: "ADMIN",
  githubLogin: "ada",
  authMode: "github",
  limits: { projectsPerUser: 2, appsPerProject: 2 },
};

describe("limits", () => {
  it("disables Create project at the limit, counting only own projects not being deleted", () => {
    const mine = { ownerId: "u1", status: "ACTIVE" as const };
    expect(projectLimitReason([mine], me)).toBeUndefined();
    expect(projectLimitReason([mine, { ownerId: "u2", status: "ACTIVE" }], me)).toBeUndefined();
    expect(projectLimitReason([mine, { ...mine, status: "DELETING" }], me)).toBeUndefined();
    expect(projectLimitReason([mine, mine], me)).toBe(
      "You can have up to 2 projects. Delete one to create another.",
    );
    expect(projectLimitReason([mine, mine], null)).toBeUndefined();
  });

  it("disables Create application at the limit, not counting apps being deleted", () => {
    expect(appLimitReason([{ status: "RUNNING" }, { status: "DELETING" }], me)).toBeUndefined();
    expect(appLimitReason([{ status: "RUNNING" }, { status: "NOT_DEPLOYED" }], me)).toBe(
      "A project can have up to 2 apps. Delete one to add another.",
    );
  });

  it("formats the quota card rows", () => {
    expect(
      quotaRows({
        apps: { used: 3, limit: 10 },
        cpuMillicores: { used: 400, limit: 4000 },
        memoryMiB: { used: 768, limit: 8192 },
        pods: { used: 3, limit: 20 },
      }).map((r) => [r.label, r.text]),
    ).toEqual([
      ["CPU", "0.4 of 4 vCPU"],
      ["Memory", "768 MiB of 8 GiB"],
      ["Apps", "3 of 10"],
    ]);
  });

  it("computes a bounded percentage", () => {
    expect(quotaPercent(1, 3)).toBe(33);
    expect(quotaPercent(5, 4)).toBe(100);
    expect(quotaPercent(0, 0)).toBe(100);
  });

  it("formats CPU and memory", () => {
    expect(formatCpu(1250)).toBe("1.25 vCPU");
    expect(formatMemory(1536)).toBe("1.5 GiB");
    expect(formatMemory(64)).toBe("64 MiB");
  });
});
