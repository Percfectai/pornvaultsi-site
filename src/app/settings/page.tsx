"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearStoredSession, fetchBalance, getStoredSession, type StoredSession } from "@/lib/spicy-api";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const PERCFECTAI = process.env.NEXT_PUBLIC_PERFECTAI_URL || "https://percfectai.com";

export default function SettingsPage() {
  const router = useRouter();
  const [session, setSession] = useState<StoredSession | null>(null);
  const [credits, setCredits] = useState<number | null>(null);

  useEffect(() => {
    const s = getStoredSession();
    if (!s) {
      router.replace("/");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSession(s);
    fetchBalance(s.token).then(setCredits);
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col bg-[#07070a]">
      <SiteHeader username={session?.user.username} />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-semibold text-white">Settings</h1>
        <div className="mt-6 space-y-4 rounded-2xl border border-white/10 bg-[#0f1016] p-5 text-sm text-zinc-300">
          <div>
            <span className="text-xs text-zinc-500">Signed in as</span>
            <p className="text-base font-semibold text-white">@{session?.user.username}</p>
          </div>
          <div>
            <span className="text-xs text-zinc-500">Credits</span>
            <p className="text-base font-semibold text-white">
              {credits === null ? "…" : credits.toLocaleString()}
            </p>
            <a
              href={`${PERCFECTAI}/credits`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-rose-300 underline"
            >
              Add credits on PercfectAI
            </a>
            <p className="mt-1 text-xs text-zinc-500">
              Credits are shared with your PercfectAI account. Open the link, add credits, then come back to this tab.
            </p>
          </div>
          <div>
            <span className="text-xs text-zinc-500">Password and account</span>
            <p>
              Your login is your PercfectAI login, so change your password or manage your account on{" "}
              <a href={PERCFECTAI} target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                PercfectAI
              </a>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              clearStoredSession();
              router.push("/");
            }}
            className="rounded-xl border border-white/10 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:border-rose-500/40 hover:text-rose-200"
          >
            Sign out
          </button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
