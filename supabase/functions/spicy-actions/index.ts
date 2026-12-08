// spicy-actions: lets a signed-in vault user quote and start a new creation from one of
// their own library items. It holds no credits. It checks the user's session, then asks
// PercfectAI (which owns the credits) to price it or to hold the credits and start it.
// The shared secret lives only here, never in the browser.
//
// POST /quote, /start   Make video / Extend from a library item
//   Body: { action: "make_video" | "extend", item_id, duration_seconds, resolution,
//           prompt?, aspect_ratio?, seed?, look?, sound? }
// POST /balance          the person's current credits (for the header)
// POST /consent, /task-status, /price   the Spicy terms, creation progress, live prices
// POST /upload           multipart: kind (image|audio|video) + file -> private link
// POST /generate-quote, /generate   Photos / Videos page creations
//   Body: { kind: "image_spicy" | "video_spicy", prompt, image_urls?, aspect_ratio, style, seed,
//           expand_prompt, image_size, duration_seconds, resolution, look, sound,
//           last_image_url, reference_audio_urls }

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function b64urlToBytes(s: string): Uint8Array | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

// Must match spicy-api's key derivation exactly so its tokens verify here.
async function hmacKey(): Promise<CryptoKey> {
  const explicit = Deno.env.get("SESSION_SECRET");
  let secretBytes: Uint8Array;
  if (explicit && explicit.length >= 16) {
    secretBytes = encoder.encode(explicit);
  } else {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const raw = await crypto.subtle.importKey(
      "raw", encoder.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
    );
    secretBytes = new Uint8Array(
      await crypto.subtle.sign("HMAC", raw, encoder.encode("spicy-api-session-v1")),
    );
  }
  return crypto.subtle.importKey(
    "raw", secretBytes, { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
  );
}

async function userIdFromToken(auth: string | null): Promise<number | null> {
  const m = (auth ?? "").match(/^Bearer\s+(.+)$/i);
  const token = m ? m[1].trim() : "";
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = b64urlToBytes(token.slice(dot + 1));
  if (!sig) return null;
  if (!(await crypto.subtle.verify("HMAC", await hmacKey(), sig, encoder.encode(body)))) return null;
  const bytes = b64urlToBytes(body);
  if (!bytes) return null;
  try {
    const p = JSON.parse(decoder.decode(bytes));
    if (typeof p.userId !== "number" || typeof p.exp !== "number") return null;
    if (p.exp < Math.floor(Date.now() / 1000)) return null;
    return p.userId;
  } catch {
    return null;
  }
}

// The token PercfectAI expects. Both sides hold the same Supabase service key, so each derives
// this from it. The key itself is never sent anywhere. Nothing to set up by hand.
async function vaultToken(): Promise<string> {
  const explicit = Deno.env.get("VAULT_SHARED_SECRET") ?? "";
  if (explicit) return explicit;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey) return "";
  const k = await crypto.subtle.importKey(
    "raw", encoder.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode("vault-actions-v1")));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

const ACTIONS: Record<string, string> = {
  make_video: "/api/spicy/vault-make-video",
  extend: "/api/spicy/vault-extend",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const path = new URL(req.url).pathname;
  const route = path.slice(path.indexOf("/spicy-actions") + "/spicy-actions".length) || "/";
  const ROUTES = ["/quote", "/start", "/balance", "/upload", "/generate-quote", "/generate", "/consent", "/task-status", "/price", "/saved-prompts"];
  if (req.method === "GET" && route === "/selftest") {
    const t = await vaultToken();
    const b0 = (Deno.env.get("PERCFECTAI_URL") ?? "https://percfectai.com").replace(/\/+$/, "");
    try {
      const r = await fetch(`${b0}/api/spicy/vault-ping`, {
        method: "POST", headers: { "X-Vault-Secret": t }, signal: AbortSignal.timeout(15000),
      });
      return json({ ok: r.ok, status: r.status });
    } catch {
      return json({ ok: false, status: 0 });
    }
  }
  const isChar = /^\/character\/[a-z0-9-]+(\/[A-Za-z0-9_-]+)?$/.test(route);
  if (req.method !== "POST" || (!ROUTES.includes(route) && !isChar)) {
    return json({ error: "Not found" }, 404);
  }

  const userId = await userIdFromToken(req.headers.get("authorization"));
  if (userId === null) return json({ error: "Please sign in again." }, 401);

  const secret = await vaultToken();
  if (!secret) return json({ error: "This isn't available yet." }, 503);
  const base = (Deno.env.get("PERCFECTAI_URL") ?? "https://percfectai.com").replace(/\/+$/, "");

  async function forward(target: string, init: RequestInit): Promise<Response> {
    try {
      const res = await fetch(base + target, {
        ...init,
        method: "POST",
        headers: { ...(init.headers as Record<string, string>), "X-Vault-Secret": secret },
        signal: AbortSignal.timeout(50000),
      });
      const data = await res.json().catch(() => ({ error: "Please try again." }));
      return json(data, res.status);
    } catch {
      return json({ error: "Couldn't reach PercfectAI. You were not charged. Please try again." }, 502);
    }
  }
  const asJson = (o: unknown): RequestInit => ({
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(o),
  });

  if (route === "/consent" || route === "/task-status" || route === "/price") {
    const x = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (route === "/consent") {
      return forward("/api/spicy/vault-consent", asJson({ user_id: userId, accept: x?.accept === true }));
    }
    if (route === "/task-status") {
      return forward("/api/spicy/vault-task-status", asJson({ user_id: userId, task_id: String(x?.task_id ?? "").slice(0, 80) }));
    }
    // Prices are public numbers on PercfectAI. Only plain query characters go through.
    const q = String(x?.query ?? "").replace(/^\?/, "");
    if (!/^[A-Za-z0-9_=&.%:-]{0,300}$/.test(q)) return json({ error: "Missing details." }, 400);
    try {
      const res = await fetch(`${base}/api/price?${q}`, { signal: AbortSignal.timeout(15000) });
      return json(await res.json().catch(() => ({ ok: false })), res.status);
    } catch {
      return json({ ok: false }, 502);
    }
  }

  if (route === "/saved-prompts") {
    const x = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    return forward("/api/spicy/vault-saved-prompts", asJson({
      user_id: userId, op: String(x.op ?? "list").slice(0, 10),
      prompt_text: typeof x.prompt_text === "string" ? x.prompt_text.slice(0, 4000) : "",
      prompt_type: typeof x.prompt_type === "string" ? x.prompt_type.slice(0, 20) : "",
      id: Number(x.id) || 0,
    }));
  }

  if (route === "/balance") {
    return forward("/api/spicy/vault-balance", asJson({ user_id: userId }));
  }

  if (route === "/upload") {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const kind = String(form?.get("kind") ?? "");
    if (!form || !(file instanceof File) || !["image", "audio", "video"].includes(kind)) {
      return json({ error: "Choose a file first." }, 400);
    }
    const out = new FormData();
    out.set("user_id", String(userId));
    out.set("kind", kind);
    out.set("file", file, file.name);
    return forward("/api/spicy/vault-upload", { body: out });
  }

  // Spicy Characters: the vault's copy of the Character page. Every Character step goes to
  // PercfectAI's /api/spicy/vault-character/<step>, always as the person in the signed session.
  if (isChar) {
    const step = route.slice("/character/".length);
    const ct = req.headers.get("content-type") ?? "";
    let init: RequestInit;
    if (ct.includes("multipart/form-data")) {
      const inForm = await req.formData();
      const out = new FormData();
      for (const [k, v] of inForm.entries()) if (k !== "user_id") out.append(k, v);
      out.append("user_id", String(userId));
      init = { body: out };
    } else {
      const j = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
      init = asJson({ ...j, user_id: userId });
    }
    if (step.startsWith("download/")) {
      try {
        const r = await fetch(`${base}/api/spicy/vault-character/${step}`, {
          ...init, method: "POST",
          headers: { ...(init.headers as Record<string, string>), "X-Vault-Secret": secret },
          signal: AbortSignal.timeout(50000),
        });
        return new Response(r.body, { status: r.status, headers: { ...CORS,
          "Content-Type": r.headers.get("content-type") ?? "application/zip",
          "Content-Disposition": r.headers.get("content-disposition") ?? "attachment" } });
      } catch {
        return json({ error: "Couldn't reach PercfectAI. Please try again." }, 502);
      }
    }
    return forward(`/api/spicy/vault-character/${step}`, init);
  }

  if (route === "/generate" || route === "/generate-quote") {
    const g = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const kind = String(g?.kind ?? "");
    if (!g || !["image_spicy", "video_spicy"].includes(kind)) return json({ error: "Missing details." }, 400);
    const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
    const urls = (v: unknown, n: number) =>
      Array.isArray(v) ? v.filter((u): u is string => typeof u === "string" && u.startsWith("https://")).slice(0, n) : [];
    const body: Record<string, unknown> = {
      user_id: userId,
      kind,
      quote_only: route === "/generate-quote",
      prompt: str(g.prompt, 4000),
      image_urls: urls(g.image_urls, 5),
      aspect_ratio: str(g.aspect_ratio, 8),
      style: str(g.style, 40),
      image_size: str(g.image_size, 4),
      duration_seconds: Number(g.duration_seconds) || 6,
      resolution: str(g.resolution, 8),
      look: str(g.look, 40),
      photo_model: str(g.photo_model, 20),
      tier_id: str(g.tier_id, 20),
      last_image_url: urls([g.last_image_url], 1)[0] ?? "",
      reference_audio_urls: urls(g.reference_audio_urls, 3),
    };
    if (g.seed !== undefined && g.seed !== null && g.seed !== "") body.seed = g.seed;
    if (typeof g.expand_prompt === "boolean") body.expand_prompt = g.expand_prompt;
    if (typeof g.sound === "boolean" || g.sound === "on" || g.sound === "off") body.sound = g.sound;
    return forward("/api/spicy/vault-generate", asJson(body));
  }

  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const target = ACTIONS[String(b?.action ?? "")];
  const itemId = String(b?.item_id ?? "");
  if (!b || !target || !UUID.test(itemId)) return json({ error: "Missing details." }, 400);

  // Only these fields go through. The person is always the one in the signed session.
  const out: Record<string, unknown> = {
    user_id: userId,
    item_id: itemId.toLowerCase(),
    duration_seconds: Number(b.duration_seconds) || 6,
    resolution: typeof b.resolution === "string" ? b.resolution.slice(0, 8) : "",
    prompt: typeof b.prompt === "string" ? b.prompt.slice(0, 2000) : "",
    aspect_ratio: typeof b.aspect_ratio === "string" ? b.aspect_ratio.slice(0, 8) : "",
    look: typeof b.look === "string" ? b.look.slice(0, 40) : "",
    quote_only: route === "/quote",
  };
  if (b.seed !== undefined && b.seed !== null && b.seed !== "") out.seed = b.seed;
  if (typeof b.sound === "boolean" || b.sound === "on" || b.sound === "off") out.sound = b.sound;

  return forward(target, asJson(out));
});
