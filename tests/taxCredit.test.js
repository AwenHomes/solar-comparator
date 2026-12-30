import { describe, expect, it } from "vitest";
import { federalITCRate } from "../src/data/states.js";
import { calcMetrics, homeownerNetCost } from "../src/calc/metrics.js";
import { auditProposal } from "../src/calc/criticalAnalysis.js";

const cash2026 = new Date("2026-06-15T12:00:00Z");

const cashProposal = {
  systemSize: "8.5",
  estimatedKwh: "12000",
  batteryCapacity: "",
  loanRate: "",
  totalPrice: "28000",
  warrantyYears: "25",
  orientation: "180",
  tilt: "30",
  financingType: "cash",
  incentivesIncluded: [],
  productionGuarantee: "90",
};

describe("2026 homeowner federal tax credit", () => {
  it("sets the homeowner ITC rate to 0 in 2026 and later", () => {
    expect(federalITCRate(cash2026)).toBe(0);
    expect(federalITCRate(new Date("2025-12-31T12:00:00Z"))).toBe(0.3);
  });

  it("uses the full cash price for savings and breakeven when no credit applies", () => {
    const withCreditMath = 28000 * 0.7;
    expect(homeownerNetCost(28000, "cash", cash2026)).toBe(28000);
    expect(homeownerNetCost(28000, "loan", cash2026)).toBe(28000);

    const metrics = calcMetrics(cashProposal, 0.16, cash2026);
    expect(metrics.netCost).toBe(28000);
    expect(metrics.netCost).not.toBe(withCreditMath);

    let cumSave = 0;
    let expectedBreakeven = ">25";
    for (let y = 1; y <= 25; y++) {
      const deg = 12000 * Math.pow(1 - 0.005, y - 1);
      const ur = 0.16 * Math.pow(1 + 0.035, y - 1);
      cumSave += deg * ur;
      if (cumSave >= 28000 && expectedBreakeven === ">25") {
        expectedBreakeven = y;
        break;
      }
    }
    expect(metrics.breakeven).toBe(expectedBreakeven);
  });

  it("does not raise a missing federal ITC finding for a 2026 cash purchase", () => {
    const findings = auditProposal(cashProposal, { state: "TX", lat: 30 }, { annualKwh: 12000 });
    expect(findings.some((f) => f.id === "missing_federal_itc")).toBe(false);
    expect(findings.map((f) => f.detail).join(" ")).not.toMatch(/30% federal tax credit/i);
  });

  it("does not say a lease or PPA forfeits the federal credit", () => {
    const findings = auditProposal(
      { ...cashProposal, financingType: "lease" },
      { state: "TX", lat: 30 },
      { annualKwh: 12000 },
    );
    const lease = findings.find((f) => f.id === "lease_or_ppa");
    expect(lease).toBeTruthy();
    expect(lease.detail).toMatch(/Homeowners who buy no longer get the federal tax credit/);
    expect(lease.detail).not.toMatch(/forfeit/i);
  });
});
