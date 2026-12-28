import { describe, expect, it } from "vitest";
import { formatCpu, formatMemory, quotaShortfallMessage } from "../../src/utils/quota-message.js";

describe("quota messages", () => {
  it("formats CPU in vCPU and memory in MiB or GiB", () => {
    expect(formatCpu(4000)).toBe("4 vCPU");
    expect(formatCpu(1250)).toBe("1.25 vCPU");
    expect(formatCpu(100)).toBe("0.1 vCPU");
    expect(formatMemory(512)).toBe("512 MiB");
    expect(formatMemory(8192)).toBe("8 GiB");
    expect(formatMemory(1536)).toBe("1.5 GiB");
  });

  it("explains which resource is short and what to do", () => {
    expect(quotaShortfallMessage({ resource: "cpu", needed: 4200, limit: 4000 })).toBe(
      "This deploy needs 4.2 vCPU in the project at once, over its 4 vCPU quota " +
        "(during a deploy the old and new version run side by side). " +
        "Use less CPU, or delete another app in the project.",
    );
    expect(quotaShortfallMessage({ resource: "pods", needed: 21, limit: 20 })).toContain(
      "needs 21 pods in the project at once, over its 20 pods quota",
    );
  });
});
