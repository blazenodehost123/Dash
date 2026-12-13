// Cloudflare Worker for Blaze Node: AI chat + customer reviews.
// Settings -> Variables and Secrets:
//   NVIDIA_API_KEY (Secret)  your NVIDIA key
//   ADMIN_KEY (Secret)       a long password only you know (to approve reviews)
//   ALLOWED_ORIGIN (Text)    https://YOUR-USERNAME.github.io
//   MODEL (optional)         e.g. meta/llama-3.1-8b-instruct
// Settings -> Bindings -> Add -> KV namespace: variable name REVIEWS_KV
const SYSTEM = `You are the support assistant for Blaze Node, a Minecraft and VPS hosting service.
Plans (INR/month): Minecraft Ember 2GB Rs20, Blaze 4GB Rs40, Inferno 8GB Rs80 (about Rs10 per GB). VPS Spark 4GB Rs200, Flare 8GB Rs400, Nova 16GB Rs800 (about Rs50 per GB).
Features: NVMe storage, DDoS protection, fast setup, easy panel, Discord support. Owner: Rudra Patel.
To order or for payment help, tell users to open a ticket on Discord: https://discord.gg/nUD6kqUJ3
Be short, friendly and honest. If you do not know something, send them to Discord. Never invent prices or policies.`;

const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

async function loadReviews(env) {
  try { return JSON.parse(await env.REVIEWS_KV.get("reviews")) || []; } catch { return []; }
}
const saveReviews = (env, a) => env.REVIEWS_KV.put("reviews", JSON.stringify(a.slice(-300)));

async function reviews(req, env, url, json) {
  if (!env.REVIEWS_KV) return json({ ok: false, msg: "Reviews are not set up yet." }, 503);
  const path = url.pathname.replace(/\/+$/, "");
  const admin = !!env.ADMIN_KEY && req.headers.get("X-Admin") === env.ADMIN_KEY;

  if (req.method === "GET" && path === "/reviews") {
    const a = (await loadReviews(env)).filter(r => r.ok).reverse()
      .map(r => ({ n: r.n, s: r.s, t: r.t, ts: r.ts }));
    return json({ reviews: a });
  }
  if (req.method === "GET" && path === "/reviews/all") {
    if (!admin) return json({ ok: false, msg: "Wrong admin key." }, 403);
    return json({ reviews: (await loadReviews(env)).reverse() });
  }
  if (req.method !== "POST") return json({ ok: false, msg: "Not found." }, 404);
  let b;
  try { b = await req.json(); } catch { return json({ ok: false, msg: "Bad request." }, 400); }

  if (path === "/reviews") {
    const n = clean(b.n, 30), t = clean(b.t, 300), s = parseInt(b.s, 10);
    if (n.length < 2 || t.length < 10 || !(s >= 1 && s <= 5))
      return json({ ok: false, msg: "Please enter your name, a rating and at least 10 characters." }, 400);
    const ip = req.headers.get("CF-Connecting-IP") || "x";
    if (await env.REVIEWS_KV.get("rl:" + ip))
      return json({ ok: false, msg: "You already sent a review recently. Please try later." }, 429);
    const a = await loadReviews(env);
    a.push({ id: crypto.randomUUID(), n, s, t, ts: Date.now(), ok: false });
    await saveReviews(env, a);
    await env.REVIEWS_KV.put("rl:" + ip, "1", { expirationTtl: 3600 });
    return json({ ok: true, msg: "Thanks! Your review will appear after approval." });
  }
  if (path === "/reviews/approve" || path === "/reviews/delete") {
    if (!admin) return json({ ok: false, msg: "Wrong admin key." }, 403);
    let a = await loadReviews(env);
    if (path === "/reviews/approve") a = a.map(r => (r.id === b.id ? { ...r, ok: true } : r));
    else a = a.filter(r => r.id !== b.id);
    await saveReviews(env, a);
    return json({ ok: true });
  }
  return json({ ok: false, msg: "Not found." }, 404);
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "*";
    const cors = {
      "Access-Control-Allow-Origin": allowed,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Admin",
    };
    const json = (o, status = 200) =>
      new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (allowed !== "*" && origin !== allowed) return json({ reply: "Not allowed." }, 403);

    const url = new URL(req.url);
    if (url.pathname.startsWith("/reviews")) return reviews(req, env, url, json);

    if (req.method !== "POST") return json({ reply: "Method not allowed." }, 405);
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
        headers: { Authorization: "Bearer " + env.NVIDIA_API_KEY, "Content-Type": "application/json" },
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
