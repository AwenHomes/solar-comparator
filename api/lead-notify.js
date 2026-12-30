import { handleLeadNotify } from "../lib/leadNotify.js";

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  try {
    const body = req.method === "POST" ? await readBody(req) : null;
    const result = await handleLeadNotify({
      method: req.method,
      headers: req.headers || {},
      body,
    });
    for (const [key, value] of Object.entries(result.headers || {})) {
      res.setHeader(key, value);
    }
    if (result.status === 204) {
      res.status(204).end();
      return;
    }
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error("lead-notify failed", err);
    res.status(500).json({ error: "Lead notification failed. Please email info@awenenergy.com." });
  }
}
