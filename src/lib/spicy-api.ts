import type { LibraryItemDTO, MediaType } from "@/types/library";

export const SPICY_API_URL =
  process.env.NEXT_PUBLIC_SPICY_API_URL ||
  "https://fyxofxprzffcdgbkdyax.supabase.co/functions/v1/spicy-api";

const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_5o30X5hHJkjinb3hEl7xsQ_QbJqcFaD";

const STORAGE_KEY = "spicy_api_session_v1";

export interface SpicyUser {
  userId: number;
  username: string;
  displayName: string | null;
  isAdmin: boolean;
}

export interface StoredSession {
  token: string;
  user: SpicyUser;
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.token || !parsed?.user?.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredSession(session: StoredSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  // A deliberate sign-out must not instantly sign them back in via percfectai.com.
  try { window.sessionStorage.setItem("pv_sso_tried", "1"); } catch {}
  window.localStorage.removeItem(STORAGE_KEY);
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("apikey", SUPABASE_PUBLISHABLE_KEY);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${SPICY_API_URL}${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && token) {
      clearStoredSession();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function loginWithPercfectAI(
  username: string,
  password: string
): Promise<StoredSession> {
  const data = await apiRequest<{ ok: boolean; token: string; user: SpicyUser }>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }
  );
  const session = { token: data.token, user: data.user };
  setStoredSession(session);
  return session;
}

export async function fetchLibraryItems(
  token: string
): Promise<LibraryItemDTO[]> {
  const data = await apiRequest<{ items: LibraryItemDTO[] }>(
    "/library/items",
    { method: "GET" },
    token
  );
  return data.items ?? [];
}

export async function saveLibraryUrl(
  token: string,
  payload: {
    title: string;
    mediaUrl: string;
    mediaType: MediaType;
    collection: string;
    prompt?: string;
  }
): Promise<LibraryItemDTO> {
  const data = await apiRequest<{ item: LibraryItemDTO }>(
    "/library/items",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token
  );
  return data.item;
}

export async function deleteLibraryItem(
  token: string,
  id: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/library/items/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    token
  );
}

export async function getLibraryDownloadUrl(
  token: string,
  id: string
): Promise<string> {
  const data = await apiRequest<{ downloadUrl: string }>(
    `/library/items/${encodeURIComponent(id)}/download`,
    { method: "GET" },
    token
  );
  return data.downloadUrl;
}

export async function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    "/auth/change-password",
    {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    },
    token
  );
}

// ---- Make video / Extend from the library --------------------------------
// These go through the spicy-actions function, which checks the session and then asks
// PercfectAI to price the creation or to hold the credits and start it.

const ACTIONS_URL =
  process.env.NEXT_PUBLIC_SPICY_ACTIONS_URL ||
  SPICY_API_URL.replace(/\/spicy-api\/?$/, "/spicy-actions");

export type CreateAction = "make_video" | "extend";

export interface CreateSettings {
  action: CreateAction;
  item_id: string;
  duration_seconds: number;
  resolution: string;
  prompt?: string;
  aspect_ratio?: string;
  seed?: number;
  look?: string;
  sound?: boolean;
}

export interface CreateQuote {
  ok: boolean;
  credits: number;
  balance: number | null;
  enough: boolean;
  notes?: string[];
}

async function actionRequest<T>(
  route: "/quote" | "/start",
  token: string,
  body: CreateSettings
): Promise<T> {
  const res = await fetch(`${ACTIONS_URL}${route}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) clearStoredSession();
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data;
}

export function quoteCreation(token: string, s: CreateSettings) {
  return actionRequest<CreateQuote>("/quote", token, s);
}

export function startCreation(token: string, s: CreateSettings) {
  return actionRequest<{ ok: boolean }>("/start", token, s);
}

export async function fetchBalance(token: string): Promise<number | null> {
  try {
    const res = await fetch(`${ACTIONS_URL}/balance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
      },
      body: "{}",
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { balance?: number };
    return typeof d.balance === "number" ? d.balance : null;
  } catch {
    return null;
  }
}

// ---- one-click sign-in from percfectai.com ----
const PERCFECTAI_SSO = "https://percfectai.com/vault-sso";

/** Trade the one-time token (from the URL #fragment) for a vault session. */
export async function signInWithSsoToken(token: string): Promise<StoredSession | null> {
  try {
    const res = await fetch(`${ACTIONS_URL}/sso`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ token }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; token?: string; user?: SpicyUser };
    if (!res.ok || !data.ok || !data.token || !data.user) return null;
    const session = { token: data.token, user: data.user };
    setStoredSession(session);
    return session;
  } catch {
    return null;
  }
}

/** Send the browser to percfectai.com once per tab session to see if they are already signed in there. */
export function bounceToPercfectAI(): void {
  try {
    if (window.sessionStorage.getItem("pv_sso_tried")) return;
    window.sessionStorage.setItem("pv_sso_tried", "1");
  } catch {
    return;
  }
  window.location.replace(`${PERCFECTAI_SSO}?return=${encodeURIComponent(window.location.origin + "/")}`);
}
