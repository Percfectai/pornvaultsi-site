"use client";

import { useEffect, useState } from "react";
import { Loader2, Sparkles, X } from "lucide-react";
import {
  quoteCreation,
  startCreation,
  type CreateAction,
  type CreateQuote,
} from "@/lib/spicy-api";
import type { LibraryItemDTO } from "@/types/library";

const LENGTHS = [6, 10, 15, 20, 30];
const EXTEND_LENGTHS = [6, 10, 15, 20];
const SHAPES = ["16:9", "9:16", "1:1", "4:3", "3:4"];
const SIZES = ["480p", "720p", "1080p"];
const PERCFECTAI = process.env.NEXT_PUBLIC_PERFECTAI_URL || "https://percfectai.com";

interface Props {
  item: LibraryItemDTO;
  action: CreateAction;
  token: string;
  onClose: () => void;
  onStarted: () => void;
}

function Chips<T extends string | number>({
  label,
  value,
  options,
  onChange,
  suffix = "",
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
  suffix?: string;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-xs text-zinc-400">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o)}
            type="button"
            onClick={() => onChange(o)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              value === o
                ? "border-rose-500 bg-rose-600/30 text-white"
                : "border-white/10 bg-white/5 text-zinc-300 hover:border-white/25"
            }`}
          >
            {o}
            {suffix}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CreateModal({ item, action, token, onClose, onStarted }: Props) {
  const extend = action === "extend";
  const [prompt, setPrompt] = useState("");
  const [seconds, setSeconds] = useState(6);
  const [size, setSize] = useState("480p");
  const [shape, setShape] = useState("16:9");
  const [quote, setQuote] = useState<CreateQuote | null>(null);
  const [pricedFor, setPricedFor] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [started, setStarted] = useState(false);

  const key = `${action}|${item.id}|${seconds}|${size}|${extend ? "" : shape}`;
  const pricing = pricedFor !== key;

  const settings = {
    action,
    item_id: item.id,
    duration_seconds: seconds,
    resolution: size,
    prompt: prompt.trim() || undefined,
    aspect_ratio: extend ? undefined : shape,
  };

  // Price it again whenever a setting changes. Nothing is held while this runs.
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const q = await quoteCreation(token, {
          action,
          item_id: item.id,
          duration_seconds: seconds,
          resolution: size,
          aspect_ratio: extend ? undefined : shape,
        });
        if (live) {
          setQuote(q);
          setError(null);
          setPricedFor(key);
        }
      } catch (e) {
        if (live) {
          setQuote(null);
          setError(e instanceof Error ? e.message : "Couldn't get the price.");
          setPricedFor(key);
        }
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [token, action, item.id, seconds, size, shape, extend, key]);

  async function go() {
    setStarting(true);
    setError(null);
    try {
      await startCreation(token, settings);
      setStarted(true);
      onStarted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start. You were not charged.");
    } finally {
      setStarting(false);
    }
  }

  const cost = quote?.credits ?? 0;
  const canStart =
    !!quote && quote.enough && !pricing && !starting && (extend || prompt.trim().length > 0);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0f1016] p-5 shadow-2xl shadow-rose-950/40"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Sparkles className="h-4 w-4 text-rose-400" />
            {extend ? "Extend this video" : "Make a video from this photo"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-zinc-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {started ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
              Started. {cost.toLocaleString()} credits are held on PercfectAI. It will appear in your library
              when it&apos;s ready. If it fails, they go straight back.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">
                {extend ? "What happens next? (optional)" : "What should happen?"}
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#07070a] px-3 py-2 text-sm text-white outline-none focus:border-rose-500/50"
              />
            </div>

            <Chips
              label={extend ? "Add this many seconds" : "Length"}
              value={seconds}
              options={extend ? EXTEND_LENGTHS : LENGTHS}
              onChange={setSeconds}
              suffix="s"
            />
            <Chips label="Size" value={size} options={SIZES} onChange={setSize} />
            {!extend && <Chips label="Shape" value={shape} options={SHAPES} onChange={setShape} />}

            <div className="rounded-xl border border-white/10 bg-[#07070a] p-3 text-xs leading-relaxed text-zinc-300">
              {pricing ? (
                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking the price…
                </span>
              ) : quote ? (
                <>
                  <p className="text-sm font-semibold text-white">
                    This will cost {cost.toLocaleString()} credits.
                  </p>
                  <p className="mt-1">
                    They&apos;re held on PercfectAI when you press Start, and spent only if your creation
                    succeeds. If it fails, they go straight back.
                    {quote.balance !== null && <> You have {quote.balance.toLocaleString()} credits.</>}
                  </p>
                  {!quote.enough && (
                    <p className="mt-2 text-rose-300">
                      You need more credits on PercfectAI to do this.{" "}
                      <a className="underline" href={PERCFECTAI} target="_blank" rel="noopener noreferrer">
                        Get credits
                      </a>
                    </p>
                  )}
                </>
              ) : null}
              {quote?.notes?.map((n) => (
                <p key={n} className="mt-1 text-zinc-400">
                  {n}
                </p>
              ))}
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={go}
                disabled={!canStart}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
              >
                {starting ? "Starting…" : `Start${quote ? ` (${cost.toLocaleString()} credits)` : ""}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
