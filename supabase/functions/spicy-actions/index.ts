// spicy-actions: lets a signed-in vault user quote and start a new creation from one of
// their own library items. It holds no credits. It checks the user's session, then asks
// PercfectAI (which owns the credits) to price it or to hold the credits and start it.
// The shared secret lives only here, never in the browser.
//
// POST /quote  -> price + balance, nothing held
// POST /start  -> PercfectAI checks the balance, holds the credits, starts the creation
// Body: { action: "make_video" | "extend", item_id, duration_seconds, resolution,
//         prompt?, aspect_ratio?, seed?, look?, sound? }

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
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

const ACTIONS: Record<string, string> = {
  make_video: "/api/spicy/vault-make-video",
  extend: "/api/spicy/vault-extend",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const path = new URL(req.url).pathname;
  const route = path.slice(path.indexOf("/spicy-actions") + "/spicy-actions".length) || "/";
  if (req.method !== "POST" || (route !== "/quote" && route !== "/start")) {
    return json({ error: "Not found" }, 404);
  }

  const userId = await userIdFromToken(req.headers.get("authorization"));
  if (userId === null) return json({ error: "Please sign in again." }, 401);

  const secret = Deno.env.get("VAULT_SHARED_SECRET") ?? "";
  if (!secret) return json({ error: "This isn't available yet." }, 503);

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
  if (typeof b.sound === "boolean") out.sound = b.sound;

  const base = (Deno.env.get("PERCFECTAI_URL") ?? "https://percfectai.com").replace(/\/+$/, "");
  try {
    const res = await fetch(base + target, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Vault-Secret": secret },
      body: JSON.stringify(out),
      signal: AbortSignal.timeout(50000),
    });
    const data = await res.json().catch(() => ({ error: "Please try again." }));
    return json(data, res.status);
  } catch {
    return json({ error: "Couldn't reach PercfectAI. You were not charged. Please try again." }, 502);
  }
});
