#!/usr/bin/env python3
"""Copies PercfectAI's real Photos and Videos pages into this site (Spicy only).

Run from a PercfectAI checkout:  python3 scripts-build-pages.py /path/to/v2
It renders the real template, swaps the top bar for the vault's, adds vault-shim.js (which
sends the page's calls to the vault backend), and copies the JS, CSS and images they use."""
import os, re, shutil, sys
import flask, jinja2

V2 = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "../v2")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "public")
sys.path.insert(0, V2)

app = flask.Flask("x", template_folder=os.path.join(V2, "templates"), static_folder=os.path.join(V2, "static"))
app.jinja_env.undefined = jinja2.ChainableUndefined


class U:
    is_authenticated = True; is_admin = False; id = 1; picture_credits = 0; video_credits = 0; username = ""; email = ""
    def __getattr__(self, k): return ""


@app.route("/<path:p>")
def _any(p): return ""


HEADER = '''<link rel="stylesheet" href="/vault-nav.css?v=1">
<header class="pf-header" id="pfHeader">
  <a class="pf-logo vault-logo" href="/photos/" aria-label="pornvault.SI home"><span>pornvault<b>.SI</b></span></a>
  <nav class="vault-nav" aria-label="Vault">
    <a href="/photos/" data-nav="photos">Photos</a>
    <a href="/videos/" data-nav="videos">Videos</a>
    <a href="/characters/" data-nav="characters">Characters</a>
    <a href="/library/" data-nav="library">Library</a>
    <a href="/settings/" data-nav="settings">Settings</a>
  </nav>
  <div class="pf-right">
    <a class="pf-chip" id="vaultCredits" href="https://percfectai.com/credits" target="_blank" rel="noopener"><span id="pfCredits">…</span>&nbsp;credits</a>
  </div>
</header>
'''


def build(mode):
    with app.test_request_context("/"):
        flask.g.user = U()
        if mode == "characters":
            # The real Character page; every step runs Spicy through vault-shim.js (/character/<step>).
            html = flask.render_template("percfect_character.html", user=U(), current_user=U(), pack_cost=19)
        else:
            html = flask.render_template("percfectstudios.html", studio_mode=mode, user=U(), current_user=U(), active_tab=mode)
    # top bar: replace from the site_header stylesheet link through the end of the header
    html = re.sub(r'<link rel="stylesheet" href="/static/css/site_header.css\?v=1">\s*<header class="pf-header".*?</header>', HEADER.replace("\\", "\\\\"), html, count=1, flags=re.S)
    assert "vault-nav" in html, "header not replaced"
    html = html.replace('<link href="https://cdn.jsdelivr.net/npm/bootstrap', '<script src="/vault-shim.js"></script>\n  <link href="https://cdn.jsdelivr.net/npm/bootstrap', 1)
    html = html.replace('<link rel="stylesheet" href="/vault-nav.css?v=1">', '<link rel="stylesheet" href="/static/css/site_header.css?v=1"><link rel="stylesheet" href="/vault-nav.css?v=1">', 1)
    html = html.replace("/percfectstudios/photos", "/photos/").replace("/percfectstudios/videos?animate=1", "/videos/").replace("/percfectstudios/videos", "/videos/")
    html = html.replace('href="/studios/library?tab=videos"', 'href="/library/"').replace('href="/credits"', 'href="https://percfectai.com/credits" target="_blank" rel="noopener"')
    html = re.sub(r"<title>[^<]*</title>", "<title>pornvault.SI</title>", html, count=1)
    if mode == "characters":
        # Spicy model + tier pickers (and spin length / quality) for every Character step.
        html = html.replace("</body>", '<script src="/spicy-char-models.js?v=1"></script>\n</body>', 1)
        html = html.replace(">BUILD YOUR CHARACTER</h1>", ">SPICY CHARACTERS</h1>").replace('class="theme-characters', 'class="theme-characters char-rose', 1).replace("Your PERCFECT CHARACTERS", "Your SPICY CHARACTERS")
    else:
        # Percfect Studios console look, in rose (vault-studios.css), with a Studios title and tabs.
        ps, kick, title = {"photos": ("ps-pictures", "IMAGINE · GENERATE · CREATE", "SPICY PICTURES"),
                           "videos": ("ps-videos", "DIRECT · ANIMATE · EXTEND", "SPICY VIDEOS")}[mode]
        html = html.replace("</head>", '<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@700;800;900&family=Rajdhani:wght@600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="/static/css/percfect-studios-skin.css?v=1"><link rel="stylesheet" href="/vault-studios.css?v=1">\n</head>', 1)
        html = html.replace('<body class="theme-%s">' % mode, '<body class="theme-%s ps-embed %s">' % (mode, ps), 1)
        tabs = "".join('<a href="/%s/" class="%s">%s</a>' % (m, "on" if m == mode else "", l)
                       for m, l in (("photos", "PICTURES"), ("videos", "VIDEOS"), ("characters", "CHARACTERS")))
        block = '<div class="vs-title"><div class="k">%s</div><h1>%s</h1><nav class="vs-tabs">%s</nav></div>' % (kick, title, tabs)
        html = re.sub(r'(<header class="pf-header".*?</header>)', lambda m: m.group(1) + block, html, count=1, flags=re.S)
        html = html.replace("/static/css/percfect-studios-skin.css?v=1", "/static/css/percfect-studios-skin.css?v=1", 1)
    # PercfectAI-only widgets: the library corner button and the music player
    for js in ("user_library_sidebar.js", "percfect_playlist.js", "pf_library_tray.js"):
        html = re.sub(r'<script[^>]*src="/static/js/%s[^"]*"[^>]*></script>' % re.escape(js), "", html)
    d = os.path.join(OUT, mode)
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, "index.html"), "w").write(html)
    return html


seen = set()
for mode in ("photos", "videos", "characters"):
    html = build(mode)
    seen |= set(re.findall(r'/static/[A-Za-z0-9_./-]+', html))
for rel in sorted(seen):
    src = os.path.join(V2, rel.lstrip("/"))
    if os.path.isfile(src):
        dst = os.path.join(OUT, rel.lstrip("/"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(src, dst)
print("pages written; copied", len([1 for r in seen if os.path.isfile(os.path.join(V2, r.lstrip('/')))]), "static files")
