import { CONSENT_TEXT, CONSENT_VERSION, consentTextFor } from "../src/consent.js";

export const DEFAULT_NOTIFY_EMAIL = "info@awenenergy.com";
export const DEFAULT_FROM_EMAIL = "Awen Energy <leads@awenenergy.com>";
export const SITE_ORIGIN = "https://compare.awenenergy.com";

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const rateBuckets = new Map();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function resetRateLimitForTests() {
  rateBuckets.clear();
}

export function clientIp(headers = {}) {
  const forwarded = headers["x-forwarded-for"] || headers["X-Forwarded-For"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return headers["x-real-ip"] || headers["X-Real-Ip"] || "unknown";
}

export function checkServerRateLimit(ip, now = Date.now()) {
  const bucket = rateBuckets.get(ip) || [];
  const recent = bucket.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return true;
}

export function allowedOrigin(origin, host) {
  if (!origin || typeof origin !== "string") return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin === SITE_ORIGIN) return true;
  if (host && url.host === host && (url.protocol === "https:" || url.protocol === "http:")) {
    return true;
  }
  return false;
}

function validPhone(phone) {
  if (!phone) return true;
  const digits = String(phone).replace(/\D/g, "");
  return digits.length === 10 || (digits.length === 11 && digits[0] === "1");
}

function clip(value, max) {
  return String(value ?? "").slice(0, max);
}

function sanitizeProposal(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    name: clip(raw.name, 80),
    systemSize: clip(raw.systemSize, 20),
    estimatedKwh: clip(raw.estimatedKwh, 20),
    batteryCapacity: clip(raw.batteryCapacity, 20),
    loanRate: clip(raw.loanRate, 20),
    totalPrice: clip(raw.totalPrice, 20),
    panelBrand: clip(raw.panelBrand, 60),
    inverterBrand: clip(raw.inverterBrand, 60),
    financingType: clip(raw.financingType, 20),
  };
}

export function validateLeadPayload(body) {
  const errors = [];
  if (!body || typeof body !== "object") {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }

  const name = clip(body.name, 100).trim();
  const email = clip(body.email, 254).trim().toLowerCase();
  const phone = body.phone ? clip(body.phone, 20).trim() : "";
  const pageUrl = clip(body.pageUrl, 2048).trim();
  const consentVersion = clip(body.consentVersion || CONSENT_VERSION, 20);
  const consent = body.consent && typeof body.consent === "object" ? body.consent : {};

  if (name.length < 1) errors.push("Name is required.");
  if (!EMAIL_RE.test(email)) errors.push("A valid email is required.");
  if (phone && !validPhone(phone)) errors.push("Phone number is invalid.");
  if ((consent.sms || consent.calls) && !phone) {
    errors.push("Phone number is required when SMS or call consent is granted.");
  }
  if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) errors.push("Page URL is required.");

  const proposalsIn = Array.isArray(body.proposals) ? body.proposals.slice(0, 3) : [];
  const proposals = proposalsIn.map(sanitizeProposal).filter(Boolean);

  const methods = [];
  if (consent.email) methods.push("email");
  if (consent.sms) methods.push("sms");
  if (consent.calls) methods.push("calls");

  const consentRecords = methods.map((method) => {
    const submitted = Array.isArray(body.consentRecords)
      ? body.consentRecords.find((r) => r && r.method === method)
      : null;
    const known = consentTextFor(consentVersion, method) || CONSENT_TEXT[method];
    return {
      method,
      version: consentVersion,
      text: submitted?.text ? clip(submitted.text, 1000) : known,
      granted_at: submitted?.granted_at ? clip(submitted.granted_at, 40) : null,
    };
  });

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      name,
      email,
      phone: phone || null,
      pageUrl,
      consentVersion,
      consentMethods: methods,
      consentRecords,
      proposals,
      userInfo: body.userInfo && typeof body.userInfo === "object" ? {
        state: clip(body.userInfo.state, 2),
        zip: clip(body.userInfo.zip, 10),
        utilityName: clip(body.userInfo.utilityName, 80),
      } : {},
      inputMethod: clip(body.inputMethod, 20),
    },
  };
}

export function buildLeadEmail(lead, submittedAt) {
  const consentLines = lead.consentRecords.length
    ? lead.consentRecords.map((r) =>
        `- ${r.method} (version ${r.version}): ${r.text}${r.granted_at ? ` [granted ${r.granted_at}]` : ""}`,
      ).join("\n")
    : "- none";

  const proposalLines = lead.proposals.length
    ? lead.proposals.map((p, i) => {
        const bits = [
          p.name || `Proposal ${i + 1}`,
          p.systemSize ? `${p.systemSize} kW` : null,
          p.totalPrice ? `$${p.totalPrice}` : null,
          p.estimatedKwh ? `${p.estimatedKwh} kWh/yr` : null,
          p.panelBrand || null,
          p.inverterBrand || null,
          p.financingType || null,
        ].filter(Boolean);
        return `- ${bits.join(" · ")}`;
      }).join("\n")
    : "- none";

  const location = [lead.userInfo.state, lead.userInfo.zip].filter(Boolean).join(" ") || "not provided";

  const text = [
    "New solar comparator lead",
    "",
    `Name: ${lead.name}`,
    `Email: ${lead.email}`,
    `Phone: ${lead.phone || "not provided"}`,
    `Submitted at: ${submittedAt}`,
    `Page URL: ${lead.pageUrl}`,
    `Input method: ${lead.inputMethod || "unknown"}`,
    `Location: ${location}`,
    "",
    "Consent choices:",
    consentLines,
    "",
    "Proposal summary:",
    proposalLines,
  ].join("\n");

  return {
    subject: `Solar comparator lead: ${lead.name}`,
    text,
  };
}

export async function sendLeadEmail(lead, env = process.env, fetchImpl = fetch) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    return { ok: false, status: 503, error: "Lead notification is not configured. RESEND_API_KEY is missing." };
  }

  const to = env.LEAD_NOTIFICATION_EMAIL || DEFAULT_NOTIFY_EMAIL;
  const from = env.LEAD_FROM_EMAIL || DEFAULT_FROM_EMAIL;
  const submittedAt = new Date().toISOString();
  const email = buildLeadEmail(lead, submittedAt);

  const resp = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: email.subject,
      text: email.text,
    }),
  });

  if (!resp.ok) {
    let detail = "";
    try {
      detail = await resp.text();
    } catch {
      detail = "";
    }
    return {
      ok: false,
      status: 502,
      error: "Lead notification email failed to send.",
      detail: detail.slice(0, 300),
    };
  }

  return { ok: true, status: 200, submittedAt };
}

export async function handleLeadNotify({ method, headers = {}, body, env = process.env, fetchImpl = fetch, now = Date.now() }) {
  if (method === "OPTIONS") {
    return { status: 204, body: null, headers: corsHeaders(headers) };
  }
  if (method !== "POST") {
    return { status: 405, body: { error: "Method not allowed." }, headers: corsHeaders(headers) };
  }

  const origin = headers.origin || headers.Origin || "";
  const host = headers.host || headers.Host || "";
  if (!allowedOrigin(origin, host)) {
    return { status: 403, body: { error: "Origin not allowed." }, headers: corsHeaders(headers) };
  }

  const ip = clientIp(headers);
  if (!checkServerRateLimit(ip, now)) {
    return { status: 429, body: { error: "Too many submissions. Please wait a few minutes." }, headers: corsHeaders(headers) };
  }

  const parsed = validateLeadPayload(body);
  if (!parsed.ok) {
    return { status: 400, body: { error: parsed.errors.join(" ") }, headers: corsHeaders(headers) };
  }

  const sent = await sendLeadEmail(parsed.value, env, fetchImpl);
  if (!sent.ok) {
    return { status: sent.status, body: { error: sent.error }, headers: corsHeaders(headers) };
  }

  return { status: 200, body: { ok: true, submittedAt: sent.submittedAt }, headers: corsHeaders(headers) };
}

function corsHeaders(headers) {
  const origin = headers.origin || headers.Origin || "";
  const host = headers.host || headers.Host || "";
  const allow = allowedOrigin(origin, host) ? origin : SITE_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}
