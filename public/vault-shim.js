// Runs before the copied PercfectAI page. The page is the same front end; this sends the calls
// it makes to PercfectAI's functions through the vault backend (spicy-actions), signed in with
// the person's vault session. Credits, prices, tasks and consent all come from PercfectAI.
(function () {
  'use strict';
  var BASE = 'https://fyxofxprzffcdgbkdyax.supabase.co/functions/v1/spicy-actions';
  var KEY = 'sb_publishable_5o30X5hHJkjinb3hEl7xsQ_QbJqcFaD';
  var SESSION = 'spicy_api_session_v1';
  var realFetch = window.fetch.bind(window);

  // A phone photo can arrive with an empty or odd type (HEIC, HEIF). Accept it by file name too.
  window.pfIsImg = function (f) {
    if (!f) return false;
    var t = String(f.type || '').toLowerCase();
    if (t.indexOf('image/') === 0) return true;
    return /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i.test(String(f.name || ''));
  };


  function token() {
    try { var s = JSON.parse(localStorage.getItem(SESSION) || 'null'); return s && s.token || ''; } catch (e) { return ''; }
  }
  if (!token()) { location.replace('/'); return; }
  try { localStorage.setItem('pf_mode', 'spicy'); } catch (e) {}

  function call(route, body) {
    var h = { apikey: KEY, Authorization: 'Bearer ' + token() };
    var init = { method: 'POST', headers: h };
    if (body instanceof FormData) init.body = body;
    else { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body || {}); }
    return realFetch(BASE + route, init).then(function (r) {
      if (r.status === 401) { try { localStorage.removeItem(SESSION); } catch (e) {} location.replace('/'); }
      return r;
    });
  }
  function jsonRes(obj, status) {
    return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  function bodyJson(init) { try { return JSON.parse((init && init.body) || '{}'); } catch (e) { return {}; } }

  window.pfVaultCredits = function () {
    return call('/balance', {}).then(function (r) { return r.json(); }).then(function (d) {
      var el = document.getElementById('pfCredits');
      if (el && d && typeof d.balance === 'number') el.textContent = d.balance.toLocaleString();
      // The copied pages read the wallet from #img-credits (Character page checks it before each step).
      var ic = document.getElementById('img-credits');
      if (ic && d && typeof d.balance === 'number') ic.textContent = String(d.balance);
      return d;
    }).catch(function () {});
  };

  // Not enough credits: the vault has no checkout, so send the person to PercfectAI's credits page.
  window.addEventListener('load', function () {
    window.openCreditPayModal = function (opts) {
      var need = (opts && opts.needed) || '';
      if (confirm('You need ' + need + ' credits for this step. Add credits on PercfectAI?')) {
        window.open('https://percfectai.com/credits', '_blank', 'noopener');
      }
    };
    window.pfVaultCredits();
  });

  window.fetch = function (input, init) {
    var raw = typeof input === 'string' ? input : (input && input.url) || '';
    var u;
    try { u = new URL(raw, location.href); } catch (e) { return realFetch(input, init); }
    if (u.origin !== location.origin) return realFetch(input, init);
    var p = u.pathname, method = ((init && init.method) || 'GET').toUpperCase();

    if (p === '/api/price') return call('/price', { query: u.search.replace(/^\?/, '') });
    if (p === '/api/spicy/consent') return call('/consent', method === 'POST' ? { accept: true } : {});
    if (p === '/api/spicy/upload-ref') return call('/upload', init.body);
    if (p === '/percfectstudios/generate-spicy') {
      var b = bodyJson(init);
      if (b.kind === 'extend_spicy') return Promise.resolve(jsonRes({ ok: false, error: 'To extend a video, open it in your Library and press Extend.' }, 400));
      // The relay only forwards the fields it knows. photo_model rides along in `look` (as "model:<id>")
      // and the server reads it from there; the edge function also forwards photo_model itself.
      if (b.kind === 'image_spicy' && b.photo_model) b.look = 'model:' + String(b.photo_model).slice(0, 20);
      return call('/generate', b).then(function (r) { setTimeout(window.pfVaultCredits, 1500); return r; });
    }
    var m = p.match(/^\/api\/spicy\/task-status\/(.+)$/);
    if (m) return call('/task-status', { task_id: decodeURIComponent(m[1]) }).then(function (r) { setTimeout(window.pfVaultCredits, 500); return r; });
    if (p === '/api/user-credits') {
      return call('/balance', {}).then(function (r) { return r.json(); })
        .then(function (d) { return jsonRes({ credits: d.balance || 0, picture_credits: d.balance || 0, video_credits: d.balance || 0 }); })
        .catch(function () { return jsonRes({ credits: 0 }); });
    }
    // Spicy Characters: the real Character page, every step run Spicy on PercfectAI.
    var cm = p.match(/^\/studios\/percfectcharacter\/([a-z0-9-]+(?:\/\d+)?)$/) || p.match(/^\/studios\/(generation-job\/[A-Za-z0-9_-]+)$/);
    if (cm) {
      var step = cm[1], extra = window.pfCharSpicy ? window.pfCharSpicy() : {};
      var b2;
      if (init && init.body instanceof FormData) {
        b2 = init.body; for (var k in extra) if (extra[k] != null && extra[k] !== '' && !b2.has(k)) b2.append(k, extra[k]);
      } else {
        b2 = bodyJson(init); for (var k2 in extra) if (extra[k2] != null && extra[k2] !== '' && b2[k2] == null) b2[k2] = extra[k2];
      }
      return call('/character/' + step, b2).then(function (r) { setTimeout(window.pfVaultCredits, 1500); return r; });
    }
    // Bottom strip ("your last photos / videos"): the person's vault library.
    if ((p === '/percfectstudios/library' || p === '/api/my-library') && method === 'GET') {
      return realFetch('https://fyxofxprzffcdgbkdyax.supabase.co/functions/v1/spicy-api/library/items', {
        headers: { apikey: KEY, Authorization: 'Bearer ' + token() }
      }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (d) {
        var out = (d.items || []).map(function (it) {
          var url = it.resolved_url || it.media_url || '';
          var thumb = it.resolved_thumbnail_url || it.thumbnail_url || '';
          return { id: it.id, type: it.media_type === 'video' ? 'video' : 'image', output_url: url,
                   preview_url: it.media_type === 'video' ? thumb : (thumb || url), thumb: thumb,
                   prompt: it.prompt || it.title || '', created_at: it.created_at, chain_id: String(it.id) };
        }).filter(function (x) { return x.output_url; });
        return jsonRes(out);
      }).catch(function () { return jsonRes([]); });
    }
    // Saved prompts (Save / Saved under the prompt box): kept in this browser.
    if (p.indexOf('/api/saved-prompts/') === 0) {
      var PK = 'pv_saved_prompts', list;
      try { list = JSON.parse(localStorage.getItem(PK) || '[]'); } catch (e) { list = []; }
      var keep = function () { try { localStorage.setItem(PK, JSON.stringify(list)); } catch (e) {} };
      if (p === '/api/saved-prompts/list') return Promise.resolve(jsonRes({ status: 'ok', prompts: list }));
      if (p === '/api/saved-prompts/save') {
        var sb = bodyJson(init), txt = String(sb.prompt_text || '').trim();
        if (!txt) return Promise.resolve(jsonRes({ status: 'error', message: 'Please enter a prompt to save' }, 400));
        if (list.some(function (x) { return x.prompt_text === txt; })) return Promise.resolve(jsonRes({ status: 'error', message: 'This prompt is already saved' }, 409));
        var item = { id: Date.now(), prompt_text: txt, prompt_type: sb.prompt_type || null, created_at: new Date().toISOString() };
        list.unshift(item); list = list.slice(0, 100); keep();
        return Promise.resolve(jsonRes({ status: 'ok', id: item.id, message: 'Prompt saved' }, 201));
      }
      var m = p.match(/^\/api\/saved-prompts\/delete\/(\d+)$/);
      if (m) { list = list.filter(function (x) { return String(x.id) !== m[1]; }); keep(); return Promise.resolve(jsonRes({ status: 'ok' })); }
    }
    if (/^\/(percfectstudios|api|auth|share|studios)\//.test(p)) return Promise.resolve(jsonRes({ ok: false, error: 'Not available here.' }, 404));
    return realFetch(input, init);
  };

  // Character pack download is a plain link on the page: fetch it through the vault and save it.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="/studios/percfectcharacter/download/"]');
    if (!a) return;
    e.preventDefault();
    var id = a.getAttribute('href').split('/').pop();
    call('/character/download/' + id, {}).then(function (r) { return r.blob(); }).then(function (b) {
      var u = URL.createObjectURL(b), x = document.createElement('a');
      x.href = u; x.download = 'character-' + id + '.zip'; document.body.appendChild(x); x.click(); x.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 8000);
    });
  }, true);

  document.addEventListener('visibilitychange', function () { if (!document.hidden) window.pfVaultCredits(); });
  window.addEventListener('focus', function () { window.pfVaultCredits(); });
  setInterval(function () { if (!document.hidden) window.pfVaultCredits(); }, 30000);
  document.addEventListener('DOMContentLoaded', function () {
    window.pfVaultCredits();
    var path = location.pathname.replace(/\/+$/, '').split('/').pop();
    document.querySelectorAll('.vault-nav a').forEach(function (a) { if (a.getAttribute('data-nav') === path) a.classList.add('on'); });
  });

  // Load Spicy i2v tier chips (Model buttons with ¢/s + total on Generate)
  (function loadI2vTiers() {
    if (document.querySelector('script[data-pf-i2v]')) return;
    var s = document.createElement('script');
    s.src = '/static/js/spicy_i2v_tiers.js?v=2';
    s.setAttribute('data-pf-i2v', '1');
    s.async = false;
    (document.head || document.documentElement).appendChild(s);
  })();

})();
