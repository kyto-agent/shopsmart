/*
 * One tiny serverless function. Vercel picks up anything in /api automatically,
 * so there is no build step and no framework.
 *
 * It is OPTIONAL: with no key set it answers 503 and the page uses its built-in tip.
 *
 * Env vars (Project -> Settings -> Environment Variables):
 *   GROQ_API_KEY  = gsk_...              (default route: Groq, OpenAI-compatible)
 *   AI_MODEL      = llama-3.3-70b-versatile   (optional)
 *   AI_BASE_URL   = https://api.groq.com/openai/v1   (optional; point it at any
 *                   OpenAI-compatible gateway, e.g. Hack Club AI's /proxy/v1)
 *   AI_API_KEY    = ...                  (optional: used when GROQ_API_KEY is absent)
 */

const DEFAULT_BASE = "https://api.groq.com/openai/v1";
const MODEL_CHAIN = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-20b",
  "qwen/qwen3-32b",
];

const SYSTEM =
  "You help a school student with a commerce project in India. " +
  "Given a shopping basket summary, reply with at most two short sentences (45 words max). " +
  "Point out the single most useful thing: which pack is cheaper per unit, an avoidable spend, " +
  "or how the GST changes the bill. Plain text only: no markdown, no lists, no preamble. Use the rupee sign.";

function clean(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/[`*_#>]/g, "")
    .trim()
    .slice(0, 320);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    return res.status(200).json({ ok: true, ai: Boolean(key()), message: key() ? "AI tip is on" : "no key set" });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "POST only" });
  }

  const summary = clean(readBody(req).summary);
  if (!summary) return res.status(400).json({ message: "Nothing to describe yet." });

  const token = key();
  if (!token) {
    return res.status(503).json({
      message: "No AI key on this deployment, so this is the built-in tip.",
    });
  }

  const base = (process.env.AI_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "");
  const models = [process.env.AI_MODEL, ...MODEL_CHAIN].filter(Boolean);
  let lastErr = "";

  for (const model of models) {
    try {
      const r = await fetch(base + "/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 120,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: summary },
          ],
        }),
      });

      if (!r.ok) {
        lastErr = "upstream " + r.status;
        // a dead model id is worth skipping; a bad key or a quota error is not
        if (r.status === 400 || r.status === 404) continue;
        break;
      }

      const data = await r.json();
      const tip = clean(data?.choices?.[0]?.message?.content);
      if (!tip) { lastErr = "empty answer"; continue; }
      return res.status(200).json({ tip, model, source: "ai" });
    } catch (e) {
      lastErr = String((e && e.message) || e);
    }
  }

  return res.status(502).json({
    message: "The AI route did not answer (" + (lastErr || "unknown") + "), so here is the built-in tip.",
  });
};

function key() {
  return process.env.GROQ_API_KEY || process.env.AI_API_KEY || "";
}

function readBody(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === "object") return b;
  try { return JSON.parse(b); } catch (e) { return {}; }
}
