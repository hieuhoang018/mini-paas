import { describe, expect, it } from "vitest";
import { describeActor, describeEvent } from "../../../src/lib/format/audit";
import { shortDeploymentId } from "../../../src/lib/format/ids";
import { formatResources } from "../../../src/lib/format/resources";
import {
  applicationStatus,
  isActiveDeployment,
  summarizeStatuses,
} from "../../../src/lib/format/status";
import { failureHint } from "../../../src/lib/format/failure-hints";
import { clockUtc } from "../../../src/lib/format/time";
import { duration, timeAgo } from "../../../src/lib/format/time";
import { makeEvent } from "../../helpers/fixtures";

describe("time", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");

  it.each([
    ["2026-11-28T11:59:55.000Z", "just now"],
    ["2026-11-28T11:57:00.000Z", "3 minutes ago"],
    ["2026-11-28T09:00:00.000Z", "3 hours ago"],
    ["2026-11-27T12:00:00.000Z", "yesterday"],
  ])("timeAgo(%s) is %s", (iso, expected) => {
    expect(timeAgo(iso, now)).toBe(expected);
  });

  it("formats durations", () => {
    expect(duration("2026-11-28T10:00:00.000Z", "2026-11-28T10:00:04.200Z")).toBe("4.2s");
    expect(duration("2026-11-28T10:00:00.000Z", "2026-11-28T10:01:05.000Z")).toBe("1m 05s");
  });
});

describe("resources and status", () => {
  it("formats CPU as a fraction of a core", () => {
    expect(formatResources({ cpuMillicores: 100, memoryMiB: 128 })).toBe("0.1 vCPU · 128 MiB");
    expect(formatResources({ cpuMillicores: 250, memoryMiB: 512 })).toBe("0.25 vCPU · 512 MiB");
    expect(formatResources({ cpuMillicores: 2000, memoryMiB: 64 })).toBe("2 vCPU · 64 MiB");
  });

  it("maps statuses to words and tones", () => {
    expect(applicationStatus("NOT_DEPLOYED")).toEqual({ label: "Not deployed", tone: "neutral" });
    expect(isActiveDeployment("APPLYING")).toBe(true);
    expect(isActiveDeployment("READY")).toBe(false);
  });

  it("summarizes app statuses in a stable order", () => {
    expect(summarizeStatuses(["FAILED", "RUNNING", "RUNNING"])).toBe("2 Running, 1 Failed");
    expect(summarizeStatuses([])).toBe("");
  });

  it("shortens deployment ids to their random tail", () => {
    expect(shortDeploymentId("01a21d88-2f4a-702b-a5b0-1657192ada9a")).toBe("dep_2ada9a");
  });

  it("gives a hint per failure code, with a fallback", () => {
    expect(failureHint("IMAGE_PULL_FAILED")).toMatch(/public/);
    expect(failureHint("SOMETHING_NEW")).toMatch(/logs/);
  });

  it("formats UTC clock times", () => {
    expect(clockUtc("2026-11-28T14:18:02.500Z")).toBe("14:18:02 UTC");
  });
});

describe("audit events", () => {
  it("describes events in plain words", () => {
    const id = makeEvent().deploymentId!;
    const short = shortDeploymentId(id);
    expect(describeEvent(makeEvent())).toBe(`Deployment ${short} queued`);
    expect(describeEvent(makeEvent({ action: "deployment.ready" }))).toBe(
      `Deployment ${short} reached Ready`,
    );
    expect(
      describeEvent(
        makeEvent({ action: "deployment.failed", metadata: { errorCode: "IMAGE_PULL_FAILED" } }),
      ),
    ).toBe(`Deployment ${short} failed (IMAGE_PULL_FAILED)`);
    expect(describeEvent(makeEvent({ action: "something.new", metadata: {} }))).toBe(
      "something.new",
    );
  });

  it("names the platform when no person acted", () => {
    expect(describeActor(makeEvent())).toBe("admin@localhost");
    expect(describeActor(makeEvent({ actor: null }))).toBe("MiniPaaS");
  });
});
