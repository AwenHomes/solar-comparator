import { describe, expect, it } from "vitest";
import { extractFromText, readPdf } from "../src/pdf.js";
import { makeCompressedPdf, makeUncompressedPdf, pdfFile } from "./helpers/makePdf.js";

describe("extractFromText", () => {
  it("reads uncomma'd annual production instead of the trailing 000", () => {
    const p = extractFromText("Estimated annual production 12000 kWh", 0);
    expect(p.estimatedKwh).toBe("12000");
  });

  it("reads comma-grouped kWh values", () => {
    const p = extractFromText("Annual production: 12,750 kWh/year", 0);
    expect(p.estimatedKwh).toBe("12750");
  });

  it("reads uncomma'd system prices such as $28000", () => {
    const p = extractFromText("Total system price $28000 cash purchase", 0);
    expect(p.totalPrice).toBe("28000");
  });

  it("reads comma-grouped prices", () => {
    const p = extractFromText("Net cost $32,450.00", 0);
    expect(p.totalPrice).toBe("32450");
  });

  it("does not invent panel or inverter brands when none are named", () => {
    const p = extractFromText("System size 8.4 kW. Annual production 12000 kWh. Price $28000.", 0);
    expect(p.panelBrand).toBe("");
    expect(p.inverterBrand).toBe("");
  });

  it("detects brands only as whole words", () => {
    const named = extractFromText("LG NeON panels with SMA Sunny Boy inverters", 0);
    expect(named.panelBrand).toBe("LG");
    expect(named.inverterBrand).toBe("SMA");

    const noise = extractFromText("algorithm signal mismatch catalog", 0);
    expect(noise.panelBrand).toBe("");
    expect(noise.inverterBrand).toBe("");
  });

  it("keeps battery capacity separate from annual production", () => {
    const p = extractFromText("Battery: 13.5 kWh. Annual production 12000 kWh.", 0);
    expect(p.batteryCapacity).toBe("13.5");
    expect(p.estimatedKwh).toBe("12000");
  });
});

describe("readPdf", () => {
  const lines = [
    "Solar Proposal",
    "System size 8.5 kW",
    "Annual production 12000 kWh",
    "Total price $28000",
    "Cash purchase",
  ];

  it("extracts numbers from an uncompressed PDF", async () => {
    const text = await readPdf(pdfFile(makeUncompressedPdf(lines)));
    const p = extractFromText(text, 0);
    expect(p.systemSize).toBe("8.5");
    expect(p.estimatedKwh).toBe("12000");
    expect(p.totalPrice).toBe("28000");
    expect(p.panelBrand).toBe("");
    expect(p.inverterBrand).toBe("");
  });

  it("extracts numbers from a compressed Chrome-style PDF", async () => {
    const text = await readPdf(pdfFile(makeCompressedPdf(lines), "chrome-print.pdf"));
    const p = extractFromText(text, 0);
    expect(p.systemSize).toBe("8.5");
    expect(p.estimatedKwh).toBe("12000");
    expect(p.totalPrice).toBe("28000");
    expect(p.panelBrand).toBe("");
    expect(p.inverterBrand).toBe("");
  });
});
