/**
 * Spicy image-to-video tiers – UI chips for Videos Advanced settings.
 * Labels only: Tier 1 · $  /  Tier 1 · $$  /  Tier 2 · $  /  …
 * Real model IDs stay server-side.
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

  var selected = 't1_low';

  function options() {
    return TIERS.map(function (t) { return { id: t.id, label: t.label }; });
  }

  function labelFor(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i].label;
    return id;
  }

  function estimateCredits(id, durationSeconds) {
    var t = null;
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) { t = TIERS[i]; break; }
    if (!t) return 1;
    var sec = Math.max(1, durationSeconds || 5);
    return Math.max(1, Math.ceil(t.credits5s * (sec / 5)));
  }

  function getSelected() { return selected; }

  function setSelected(id) {
    for (var i = 0; i < TIERS.length; i++) {
      if (TIERS[i].id === id) { selected = id; break; }
    }
    paint();
    if (window.PercfectPrices && window.PercfectPrices.refresh) {
      try { window.PercfectPrices.refresh(); } catch (e) {}
    }
  }

  function paint() {
    var root = document.getElementById('pf-i2v-tiers');
    if (!root) return;
    var chips = root.querySelectorAll('.style-chip');
    Array.prototype.forEach.call(chips, function (c) {
      c.classList.toggle('active', c.getAttribute('data-val') === selected);
    });
  }

  function inject() {
    if (document.getElementById('pf-i2v-tiers')) return;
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
      b.textContent = t.label;
      b.addEventListener('click', function () { setSelected(t.id); });
      chips.appendChild(b);
    });

    host.insertBefore(wrap, host.firstChild);
    paint();
  }

  global.PF_SPICY_I2V = {
    options: options,
    labelFor: labelFor,
    estimateCredits: estimateCredits,
    getSelected: getSelected,
    setSelected: setSelected,
    tiers: TIERS
  };

  function start() {
    inject();
    var tries = 0;
    var t = setInterval(function () {
      inject();
      if (++tries > 20) clearInterval(t);
    }, 500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(typeof window !== 'undefined' ? window : this);
