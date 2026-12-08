// Spicy Characters: Photo model and Video model pickers (by tier), plus 360 spin length / quality.
// Every Character step sends these (vault-shim.js adds them via window.pfCharSpicy).
(function () {
  'use strict';
  var st = { photo_model: '', tier_id: '', duration_seconds: 6, resolution: '480p' };
  window.pfCharSpicy = function () { return st; };
  window.pfCharGenCost = function () { return st.photo_credits || 1; };
  var css = document.createElement('style');
  css.textContent = '.pcm{margin:14px auto;max-width:1200px;padding:14px 16px;border-radius:18px;border:1.5px solid #f43f5e;background:rgba(2,6,11,.7);box-shadow:0 0 26px rgba(244,63,94,.3);font-family:Rajdhani,Inter,sans-serif;color:#eef4f9}' +
    '.pcm h4{margin:0 0 6px;font:800 13px Orbitron,Rajdhani,sans-serif;letter-spacing:.08em;color:#fda4af}.pcm .row{display:grid;grid-template-columns:1fr 1fr;gap:16px}' +
    '.pcm .t{font:700 10.5px Rajdhani;letter-spacing:.12em;text-transform:uppercase;color:#8aa0b2;margin:6px 0 4px}.pcm .c{display:flex;flex-wrap:wrap;gap:6px}' +
    '.pcm button{border:1px solid #263d52;background:rgba(2,6,11,.6);color:#eef4f9;border-radius:999px;padding:7px 11px;font:700 12.5px Rajdhani;cursor:pointer;min-height:34px}' +
    '.pcm button i{font:400 11px "JetBrains Mono",monospace;font-style:normal;color:#8aa0b2;margin-left:5px}.pcm button.on{color:#0a0f16;background:linear-gradient(180deg,#fda4af,#f43f5e);border-color:transparent}.pcm button.on i{color:#0a0f16}.pcm button:disabled{opacity:.35}' +
    '@media(max-width:800px){.pcm .row{grid-template-columns:1fr}}';
  document.head.appendChild(css);
  var f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@800&family=Rajdhani:wght@600;700&family=JetBrains+Mono&display=swap'; document.head.appendChild(f);
  var box = document.createElement('section'); box.className = 'pcm';
  box.innerHTML = '<div class="row"><div><h4>PHOTO MODEL · first shot, stills, refine</h4><div id="pcmP">Loading…</div></div>' +
    '<div><h4>VIDEO MODEL · 360° spin</h4><div id="pcmV">Loading…</div><div class="t">Spin length</div><div class="c" id="pcmS"></div><div class="t">Spin quality</div><div class="c" id="pcmR"></div></div></div>';
  var anchor = document.querySelector('.chars-board') || document.querySelector('.studio-hero');
  (anchor && anchor.parentNode ? anchor.parentNode : document.body).insertBefore(box, anchor || null);
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function chips(el, tiers, sel, key) {
    el.innerHTML = tiers.map(function (t) {
      return '<div class="t">' + esc(t.label) + '</div><div class="c">' + t.models.map(function (m) {
        return '<button type="button" data-id="' + esc(m.id) + '" class="' + (m.id === sel ? 'on' : '') + '"' + (m.enabled === false ? ' disabled' : '') +
          ' title="' + esc(m.hint || m.note || m.name || '') + '">' + esc(m.short || m.name) + '<i>' + esc(m.credits) + ' cr</i></button>';
      }).join('') + '</div>';
    }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (b && !b.disabled) { st[key] = b.dataset.id; load(); } };
  }
  function simple(el, opts, key, fmt) {
    el.innerHTML = opts.map(function (o) { return '<button type="button" data-v="' + o + '" class="' + (String(st[key]) === String(o) ? 'on' : '') + '">' + fmt(o) + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (b) { st[key] = key === 'duration_seconds' ? +b.dataset.v : b.dataset.v; load(); } };
  }
  function load() {
    var q = '/api/price?img_url_refs=1&vid_url_refs=1&duration=' + st.duration_seconds + '&resolution=' + st.resolution +
      (st.photo_model ? '&photo_model=' + encodeURIComponent(st.photo_model) : '') + (st.tier_id ? '&tier_id=' + encodeURIComponent(st.tier_id) : '');
    fetch(q).then(function (r) { return r.json(); }).then(function (j) {
      if (!st.photo_model) st.photo_model = j.photo_model || '';
      var vm = j.video_models || {};
      if (!st.tier_id) st.tier_id = vm.default || '';
      var pm = null; (j.photo_models || []).forEach(function (t) { t.models.forEach(function (m) { if (m.id === st.photo_model) pm = m; }); });
      st.photo_credits = pm ? pm.credits : (j.image_spicy || 0);
      if (typeof window.updateGenCostUI === 'function') window.updateGenCostUI();
      chips(document.getElementById('pcmP'), j.photo_models || [], st.photo_model, 'photo_model');
      chips(document.getElementById('pcmV'), vm.tiers || [], st.tier_id, 'tier_id');
    }).catch(function () { document.getElementById('pcmP').textContent = document.getElementById('pcmV').textContent = "Couldn't load models."; });
    simple(document.getElementById('pcmS'), [6, 10, 15], 'duration_seconds', function (o) { return o + 's'; });
    simple(document.getElementById('pcmR'), ['480p', '720p'], 'resolution', function (o) { return o; });
  }
  load();
})();
