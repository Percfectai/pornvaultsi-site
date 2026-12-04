/**
 * Spicy image-to-video tiers – mirror of Percfectai/v2 spicy_studio/i2v_tiers.json
 * UI only shows Tier labels. Real model IDs live server-side (v2 / spicy-actions).
 * Billing: customer = SpicyAPI_rate × duration × 4; $0.01 = 1 credit; always round UP.
 */
(function (global) {
  'use strict';

  var TIERS = [
    { id: 't1_low',  label: 'Tier 1 · $',  credits5s: 115 },
    { id: 't1_high', label: 'Tier 1 · $$', credits5s: 76 },
    { id: 't2_low',  label: 'Tier 2 · $',  credits5s: 38 },
    { id: 't2_high', label: 'Tier 2 · $$', credits5s: 432 },
    { id: 't3_low',  label: 'Tier 3 · $',  credits5s: 78 },
    { id: 't3_high', label: 'Tier 3 · $$', credits5s: 248 }
  ];

  function options() {
    return TIERS.map(function (t) { return { id: t.id, label: t.label }; });
  }

  function labelFor(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i].label;
    return id;
  }

  // Approximate credits for a given duration (scales from 5s base; server is authority)
  function estimateCredits(id, durationSeconds) {
    var t = null;
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) { t = TIERS[i]; break; }
    if (!t) return 1;
    var sec = Math.max(1, durationSeconds || 5);
    return Math.max(1, Math.ceil(t.credits5s * (sec / 5)));
  }

  global.PF_SPICY_I2V = {
    options: options,
    labelFor: labelFor,
    estimateCredits: estimateCredits,
    tiers: TIERS
  };
})(typeof window !== 'undefined' ? window : this);
