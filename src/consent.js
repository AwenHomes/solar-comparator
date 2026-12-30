// Consent wording recorded with each lead. Version 1 used "Awen Energy LLC".
// Version 2 keeps the same sentences and names the business "Awen Energy".
// Earlier versions stay in CONSENT_HISTORY so a stored consent remains provable.

export const CONSENT_VERSION = "2";

export const CONSENT_TEXT = {
  email:
    "I consent to receive marketing emails from Awen Energy about my solar comparison, custom proposals, and energy savings tips. You can unsubscribe anytime via the link in each email or by contacting privacy@awenenergy.com.",
  sms:
    "I consent to receive SMS text messages from Awen Energy at the phone number provided regarding my solar comparison and custom proposal. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
  calls:
    "I consent to receive telephone calls, including calls made using an automatic telephone dialing system or prerecorded voice, from Awen Energy at the phone number provided regarding my solar comparison and custom proposal. Consent is not a condition of purchase.",
};

export const CONSENT_HISTORY = {
  "1": {
    email:
      "I consent to receive marketing emails from Awen Energy LLC about my solar comparison, custom proposals, and energy savings tips. You can unsubscribe anytime via the link in each email or by contacting privacy@awenenergy.com.",
    sms:
      "I consent to receive SMS text messages from Awen Energy LLC at the phone number provided regarding my solar comparison and custom proposal. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
    calls:
      "I consent to receive telephone calls, including calls made using an automatic telephone dialing system or prerecorded voice, from Awen Energy LLC at the phone number provided regarding my solar comparison and custom proposal. Consent is not a condition of purchase.",
  },
  [CONSENT_VERSION]: CONSENT_TEXT,
};

export function consentTextFor(version, method) {
  return CONSENT_HISTORY[version]?.[method] || null;
}
