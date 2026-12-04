/**
 * Spicy image-to-video tiers – Videos Advanced settings.
 * Buttons show cost per second. Generate button shows final total after ×4 markup.
 * $0.01 = 1 credit. Always round up.
 */
(function (global) {
  'use strict';

  // customer_rate_per_sec already includes the ×4 markup
  var TIERS = [
    { id: 't1_low',  label: 'Tier 1 · $',  rate: 0.228,  credits5s: 115 },
    { id: 't1_high', label: 'Tier 1 · $$', rate: 0.152,  credits5s: 76 },
    { id: 't2_low',  label: 'Tier 2 · $',  rate: 0.076,  credits5s: 38 },
    { id: 't2_high', label: 'Tier 2 · $$', rate: 0.864,  credits5s: 432 },
    { id: 't3_low',  label: 'Tier 3 · $',  rate: 0.1548, credits5s: 78 },
    { id: 't3_high', label: 'Tier 3 · $$', rate: 0.494,  credits5s: 248 }
  ];

  var selected = 't1_low';

  function tierById(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return TIERS[0];
  }

  function options() {
    return TIERS.map(function (t) { return { id: t.id, label: t.label }; });
  }

  function labelFor(id) { return tierById(id).label; }

  // Credits = ceil(rate × duration / 0.01)  i.e. round up to nearest cent
  function estimateCredits(id, durationSeconds) {
    var t = tierById(id);
    var sec = Math.max(1, parseInt(durationSeconds, 10) || 5);
    var usd = t.rate * sec;
    return Math.max(1, Math.ceil(usd * 100)); // cents = credits
  }

  function creditsPerSec(id) {
    var t = tierById(id);
    return Math.ceil(t.rate * 100);
  }

  function getSelected() { return selected; }

  function setSelected(id) {
    if (TIERS.some(function (t) { return t.id === id; })) selected = id;
    paint();
    updateGenerateButton();
  }

  function currentDuration() {
    try { return parseInt(window._duration, 10) || 6; } catch (e) { return 6; }
  }

  function fmtCredits(n) {
    return Number(n).toLocaleString() + ' credit' + (Number(n) === 1 ? '' : 's');
  }

  function chipLabel(t) {
    var cps = Math.ceil(t.rate * 100);
    return t.label + ' · ' + cps + '¢/s';
  }

  function paint() {
    var root = document.getElementById('pf-i2v-tiers');
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.style-chip'), function (c) {
      var id = c.getAttribute('data-val');
      c.classList.toggle('active', id === selected);
      c.textContent = chipLabel(tierById(id));
    });
  }

  function updateGenerateButton() {
    var btn = document.getElementById('vid-mature-btn');
    if (!btn || btn.disabled) return;
    var promptEl = document.getElementById('vid-prompt');
    var hasPrompt = !!(promptEl && String(promptEl.value || '').trim());
    var base = 'Spicy Generate';
    if (!hasPrompt) {
      btn.textContent = base;
      return;
    }
    var credits = estimateCredits(selected, currentDuration());
    btn.textContent = base + ' (' + fmtCredits(credits) + ')';
  }

  function inject() {
    if (document.getElementById('pf-i2v-tiers')) {
      paint();
      updateGenerateButton();
      return;
    }
    var host =
      document.getElementById('vid-adv-col') ||
      document.getElementById('vid-prompt-col') ||
      document.getElementById('vid-panel');
    if (!host) return;

    var wrap = document.createElement('div');
    wrap.id = 'pf-i2v-tiers-wrap';
    wrap.className = 'pf-spicy-only';
    wrap.innerHTML =
      '<div class="photos-adv-label">Model</div>' +
      '<div id="pf-i2v-tiers" class="pf-opt style-chips" data-opt="tier_id" role="group" aria-label="Video model tier"></div>';

    var chips = wrap.querySelector('#pf-i2v-tiers');
    TIERS.forEach(function (t, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'style-chip' + (i === 0 ? ' active' : '');
      b.setAttribute('data-val', t.id);
      b.textContent = chipLabel(t);
      b.addEventListener('click', function () { setSelected(t.id); });
      chips.appendChild(b);
    });

    host.insertBefore(wrap, host.firstChild);
    paint();
    updateGenerateButton();
  }

  function watchDuration() {
    var el = document.getElementById('vid-duration-chips');
    if (el) el.addEventListener('click', function () { setTimeout(updateGenerateButton, 0); });
    var prompt = document.getElementById('vid-prompt');
    if (prompt) {
      prompt.addEventListener('input', updateGenerateButton);
      prompt.addEventListener('change', updateGenerateButton);
    }
    var orig = window.PercfectPrices && window.PercfectPrices.refresh;
    if (orig) {
      window.PercfectPrices.refresh = function () {
        orig();
        setTimeout(updateGenerateButton, 150);
      };
    }
    setInterval(updateGenerateButton, 1000);
  }

  global.PF_SPICY_I2V = {
    options: options,
    labelFor: labelFor,
    estimateCredits: estimateCredits,
    creditsPerSec: creditsPerSec,
    getSelected: getSelected,
    setSelected: setSelected,
    tiers: TIERS,
    updateGenerateButton: updateGenerateButton
  };

  function start() {
    inject();
    watchDuration();
    var tries = 0;
    var t = setInterval(function () {
      inject();
      if (++tries > 25) clearInterval(t);
    }, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(typeof window !== 'undefined' ? window : this);
