import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuotaCard } from "../../../src/components/projects/quota-card";

describe("QuotaCard", () => {
  it("shows CPU, memory, and apps as meters, amber when nearly full", () => {
    render(
      <QuotaCard
        quota={{
          apps: { used: 10, limit: 10 },
          cpuMillicores: { used: 1200, limit: 4000 },
          memoryMiB: { used: 512, limit: 8192 },
          pods: { used: 3, limit: 20 },
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Resource quota" })).toBeInTheDocument();
    const cpu = screen.getByRole("meter", { name: "CPU" });
    expect(cpu).toHaveAttribute("aria-valuetext", "1.2 of 4 vCPU");
    expect(screen.getByText("512 MiB of 8 GiB")).toBeInTheDocument();
    const apps = screen.getByRole("meter", { name: "Apps" });
    expect(apps.firstElementChild).toHaveAttribute("data-full", "true");
    expect(cpu.firstElementChild).not.toHaveAttribute("data-full");
  });
});
