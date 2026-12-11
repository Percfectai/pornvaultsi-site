# PornVault.si Audit Rules & Launch Blockers
Updated: 2026-12-11

## Business Rules (must enforce in code)

1. **No prompt/reference carryover between characters.** The shared prompt box that pre-fills text across character sessions must be removed. Each character starts with a clean prompt field.

2. **All spicy generators route through pornvaultsi-site ONLY.** Zero generator traffic through percfectai.com. Non-spicy features on percfectai.com stay untouched. Spicy generations started on percfectai.com go through pornvault.si to the same private destination.

3. **No starting credits on account creation.** New accounts start at zero balance. Credits come only from purchase. No signup bonus, no coupon credits.

4. **No top-up button on the Vault site.** Settings page currently links out to percfectai.com/credits — that external link must go. Decide: native purchase flow on Vault, or remove the add-credits CTA entirely.

5. **Generate button must show the real price before click.** Formula: customer_usd = spicyapi_price_per_sec × duration_seconds × 4. Display dollars on the button, not raw credit counts. If the stored number doesn't match the formula, it's a data error — flag it, don't ship it.

## Known Data Errors (fix before launch)

6. **Tier pricing is inverted/broken** in config/spicy_i2v_tiers.json:
   - Tier 1 high = 76 credits but Tier 1 low = 115 credits (pricier label is cheaper)
   - Tier 2 low = 38, Tier 2 high = 432 (no rational middle)
   - Tier 3 low = 78, Tier 3 high = 248
   - Flatten into a sensible ascending ladder.

7. **SeaDance 2.2 listed at 800 credits (~$8) per generation** — false. That does not match the 4x formula. Either the stored price or the multiplier is wrong. Verify against the live SpicyAPI rate and correct.

## Architecture Notes

8. **Shared Supabase tables with PercfectAI.** Logins are unified across both sites via shared auth tables. Vault authenticates through PercfectAI credentials (see LoginForm.tsx + spicy-api.ts). Any schema change must not break percfectai.com logins.

9. **Stack:** Next.js App Router frontend, Supabase Edge Function backend, static HTML vault pages (characters/photos/videos), spicy-mode JS for tiers/cooldowns/job queue. Python build script generates the static pages.

10. **All spicy generations are private.** Nothing hits the public site or public `generations` table. Results land in `private_library_items` + the `private-library-media` bucket (MEGA), visible only to that user, mirrored into their Vault library. This is already the architecture in `spicy_callback.py` and `video_chains.py` — audit must confirm no path writes spicy output publicly.

11. **Every spicy generation stores its prompt and reference images** in the private Supabase row alongside the mega_handle, so the user can see exactly what they used. `private_library_items` currently has a `prompt` column but NO reference-image column — add `reference_image_urls text[]` (or equivalent) via migration, backfill nothing (new gens only), and surface both in the Vault library UI.

## Audit Protocol

12. **Read-only first pass.** List every broken import, failing test, dead route, and TODO blocking a clean run. Fix in severity order, one commit per fix, stop and report after each.

13. **Max output 8,000 tokens** per agent turn. Cap spend at $5 in the fal dashboard before running.

## Open Questions

- Where does credit purchase actually live if Vault has no top-up? PercfectAI only?
- Are the three open GitHub issues on this repo still valid?
- Last push was Dec 3 — anything changed locally since not in git?
- Should the reference-image column live on `private_library_items` or a side table keyed by task_id?