import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_TEXT, CONSENT_VERSION } from "../src/consent.js";
import {
  allowedOrigin,
  handleLeadNotify,
  resetRateLimitForTests,
  validateLeadPayload,
} from "../lib/leadNotify.js";

const validBody = {
  name: "Test Homeowner",
  email: "homeowner@example.com",
  phone: "5125550100",
  pageUrl: "https://compare.awenenergy.com/",
  consentVersion: CONSENT_VERSION,
  consent: { email: true, sms: false, calls: false },
  consentRecords: [
    { method: "email", text: CONSENT_TEXT.email, granted_at: "2026-12-30T18:00:00.000Z" },
  ],
  proposals: [{ name: "Proposal 1", systemSize: "8.5", totalPrice: "28000", estimatedKwh: "12000" }],
  userInfo: { state: "TX", zip: "78701" },
  inputMethod: "manual",
};

describe("validateLeadPayload", () => {
  it("accepts a complete lead", () => {
    const result = validateLeadPayload(validBody);
    expect(result.ok).toBe(true);
    expect(result.value.email).toBe("homeowner@example.com");
    expect(result.value.consentRecords[0].text).toBe(CONSENT_TEXT.email);
  });

  it("rejects a missing email", () => {
    const result = validateLeadPayload({ ...validBody, email: "not-an-email" });
    expect(result.ok).toBe(false);
  });
});

describe("allowedOrigin", () => {
  it("allows the production site and the current host", () => {
    expect(allowedOrigin("https://compare.awenenergy.com", "compare.awenenergy.com")).toBe(true);
    expect(allowedOrigin("https://solar-comparator-git-preview.vercel.app", "solar-comparator-git-preview.vercel.app")).toBe(true);
  });

  it("rejects other origins", () => {
    expect(allowedOrigin("https://evil.example", "compare.awenenergy.com")).toBe(false);
    expect(allowedOrigin("", "compare.awenenergy.com")).toBe(false);
  });
});

describe("handleLeadNotify", () => {
  beforeEach(() => {
    resetRateLimitForTests();
  });

  const headers = {
    origin: "https://compare.awenenergy.com",
    host: "compare.awenenergy.com",
    "x-forwarded-for": "203.0.113.10",
  };

  it("returns a clear error when RESEND_API_KEY is missing", async () => {
    const result = await handleLeadNotify({
      method: "POST",
      headers,
      body: validBody,
      env: {},
    });
    expect(result.status).toBe(503);
    expect(result.body.error).toMatch(/RESEND_API_KEY/);
  });

  it("emails the lead through the Resend REST API", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, text: async () => "" }));
    const result = await handleLeadNotify({
      method: "POST",
      headers,
      body: validBody,
      env: { RESEND_API_KEY: "re_test_key" },
      fetchImpl,
    });
    expect(result.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [, init] = fetchImpl.mock.calls[0];
    const payload = JSON.parse(init.body);
    expect(payload.to).toEqual(["info@awenenergy.com"]);
    expect(payload.from).toContain("leads@awenenergy.com");
    expect(payload.text).toContain("Test Homeowner");
    expect(payload.text).toContain(CONSENT_TEXT.email);
    expect(payload.text).toContain(`version ${CONSENT_VERSION}`);
    expect(payload.text).toContain("https://compare.awenenergy.com/");
    expect(payload.text).toContain("8.5 kW");
  });

  it("rejects requests from other origins", async () => {
    const result = await handleLeadNotify({
      method: "POST",
      headers: { ...headers, origin: "https://evil.example" },
      body: validBody,
      env: { RESEND_API_KEY: "re_test_key" },
    });
    expect(result.status).toBe(403);
  });
});
