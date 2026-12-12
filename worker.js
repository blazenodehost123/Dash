// Cloudflare Worker: keeps your NVIDIA API key secret.
// Set in Worker settings -> Variables:
//   NVIDIA_API_KEY (Secret)  = your key
//   ALLOWED_ORIGIN           = https://YOUR-USERNAME.github.io
//   MODEL (optional)         = e.g. meta/llama-3.1-8b-instruct
const SYSTEM = `You are the support assistant for Blaze Node, a Minecraft and VPS hosting service.
Plans (INR/month): Minecraft Ember 2GB Rs20, Blaze 4GB Rs40, Inferno 8GB Rs80 (about Rs10 per GB). VPS Spark 4GB Rs100, Flare 8GB Rs200, Nova 16GB Rs400 (about Rs25 per GB).
Features: NVMe storage, DDoS protection, fast setup, easy panel, Discord support. Owner: Rudra Patel.
To order or for payment help, tell users to open a ticket on Discord: https://discord.gg/nUD6kqUJ3
Be short, friendly and honest. If you do not know something, send them to Discord. Never invent prices or policies.`;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "https://blazenodehost123.github.io/Dash/";
    const cors = {
      "Access-Control-Allow-Origin": allowed,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    const json = (o, status = 200) =>
      new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ reply: "Method not allowed." }, 405);
    if (allowed !== "*" && origin !== allowed) return json({ reply: "Not allowed." }, 403);

    let body;
    try { body = await req.json(); } catch { return json({ reply: "Bad request." }, 400); }

    const msgs = (Array.isArray(body.messages) ? body.messages : [])
      .slice(-10)
      .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, 800) }));
    if (!msgs.length) return json({ reply: "Please type a message." }, 400);

    try {
      const r = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + env.NVIDIA_API_KEY, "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": "application/json" },
        body: JSON.stringify({
          model: env.MODEL || "meta/llama-3.1-8b-instruct",
          messages: [{ role: "system", content: SYSTEM }, ...msgs],
          max_tokens: 400,
          temperature: 0.5,
        }),
      });
      const d = await r.json();
      return json({ reply: d.choices?.[0]?.message?.content || "Sorry, I couldn't answer that. Please ask on Discord." });
    } catch {
      return json({ reply: "Server busy. Please try again or join Discord." }, 502);
    }
  },
};
