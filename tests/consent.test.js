import { describe, expect, it } from "vitest";
import { CONSENT_HISTORY, CONSENT_TEXT, CONSENT_VERSION } from "../src/consent.js";

describe("consent versions", () => {
  it("uses Awen Energy in the current consent text", () => {
    expect(CONSENT_VERSION).toBe("2");
    for (const text of Object.values(CONSENT_TEXT)) {
      expect(text).toContain("Awen Energy");
      expect(text).not.toContain("Awen Energy LLC");
    }
  });

  it("keeps the prior LLC wording in history", () => {
    expect(CONSENT_HISTORY["1"].email).toContain("Awen Energy LLC");
    expect(CONSENT_HISTORY["1"].sms).toContain("Awen Energy LLC");
    expect(CONSENT_HISTORY["1"].calls).toContain("Awen Energy LLC");
  });
});
