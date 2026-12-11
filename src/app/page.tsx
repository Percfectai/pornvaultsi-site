"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  getStoredSession,
  loginWithPercfectAI,
  startSignup,
  finishSignup,
  resendSignupCode,
} from "@/lib/spicy-api";

const CSS = `
.pvh{--bg:#07050d;--pur:#9b4dff;--red:#ff2d55;--tx:#eee8f6;--mut:#b3a8c4;background:var(--bg);color:var(--tx);min-height:100vh;font-family:system-ui,sans-serif;overflow-x:hidden}
.pvh *{box-sizing:border-box}
.pvh header{display:flex;align-items:center;gap:24px;padding:14px 28px;border-bottom:1px solid #9b4dff55;background:#07050dcc;position:sticky;top:0;z-index:5}
.pvh .logo{font-weight:900;font-style:italic;font-size:1.5rem;color:#ddd;text-decoration:none}.pvh .logo b{color:var(--red)}
.pvh nav{display:flex;gap:22px;margin-left:auto}.pvh nav a{color:var(--tx);text-decoration:none}
.pvh .join{border:2px solid var(--red);border-radius:12px;padding:8px 16px;color:#fff;background:none;font-weight:700;font-size:1rem;cursor:pointer;box-shadow:0 0 16px #ff2d5566}
.pvh .hero{display:grid;grid-template-columns:1fr 1.15fr;min-height:78vh}
.pvh .art{background:url(/static/home-hero.jpg) center/cover;-webkit-mask-image:linear-gradient(90deg,transparent,#000 22%);mask-image:linear-gradient(90deg,transparent,#000 22%)}
.pvh .left{padding:60px 28px 30px 48px;display:flex;flex-direction:column;justify-content:center;gap:18px}
.pvh h1{margin:0;font-size:clamp(2.6rem,7vw,5.6rem);font-style:italic;font-weight:900;letter-spacing:-.03em;background:linear-gradient(#fff,#8d8d9c);-webkit-background-clip:text;background-clip:text;color:transparent}
.pvh .tag{font-size:clamp(1.1rem,2.4vw,1.9rem);letter-spacing:.06em;color:var(--pur);text-shadow:0 0 14px #9b4dff}.pvh .tag b{color:var(--red);font-weight:400}
.pvh .lib{align-self:flex-start;font-size:1.9rem;font-weight:700;color:#fff;text-decoration:none;padding:14px 46px;border:2px solid var(--pur);border-radius:16px;box-shadow:0 0 22px #9b4dff77}
.pvh .row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;padding:24px 48px 40px;align-items:center}
.pvh .big{font-size:clamp(2.4rem,5vw,4.4rem);font-weight:900;font-style:italic;margin:0}.pvh .big span{color:var(--red)}.pvh .big i{color:var(--pur)}
.pvh .card{border:2px solid var(--pur);border-radius:14px;padding:20px;text-decoration:none;color:#fff;box-shadow:0 0 18px #9b4dff55;background:#120a1f}
.pvh .card h3{margin:0;font-size:1.6rem}.pvh .card h3 span{color:var(--red)}.pvh .card p{margin:6px 0 0;color:var(--mut);letter-spacing:.2em;font-size:.8rem}
.pvh .ov{position:fixed;inset:0;background:#000b;display:flex;align-items:center;justify-content:center;z-index:50;padding:16px}
.pvh .box{width:100%;max-width:400px;background:#120a1f;border:2px solid var(--pur);border-radius:18px;padding:26px;box-shadow:0 0 40px #9b4dff66;position:relative}
.pvh .tabs{display:flex;gap:8px;margin-bottom:18px}.pvh .tabs button{flex:1;padding:10px;border-radius:10px;border:1px solid #9b4dff66;background:none;color:var(--mut);font-weight:700;cursor:pointer}.pvh .tabs button.on{background:var(--pur);color:#fff}
.pvh .box input{width:100%;margin:0 0 12px;padding:12px;border-radius:10px;border:1px solid #9b4dff55;background:#07050d;color:#fff;font-size:1rem}
.pvh .go{width:100%;padding:13px;border:0;border-radius:10px;background:var(--red);color:#fff;font-weight:800;font-size:1rem;cursor:pointer}.pvh .go:disabled{opacity:.6}
.pvh .x{position:absolute;top:10px;right:14px;background:none;border:0;color:#fff;font-size:1.5rem;cursor:pointer}
.pvh .err{color:#ff7b93;min-height:1.2em;font-size:.9rem;margin-bottom:6px}
.pvh .fine{margin:14px 0 0;text-align:center;font-size:.75rem;color:var(--mut)}
@media(max-width:800px){.pvh header{flex-wrap:wrap;padding:12px 16px}.pvh nav{order:3;width:100%;justify-content:space-between;margin:0}
.pvh .join{margin-left:auto}.pvh .hero{grid-template-columns:1fr}
.pvh .art{height:60vh;order:-1;-webkit-mask-image:linear-gradient(transparent,#000 15%,#000 80%,transparent);mask-image:linear-gradient(transparent,#000 15%,#000 80%,transparent)}
.pvh .left{padding:10px 16px}.pvh .row{grid-template-columns:1fr;padding:20px 16px}}
`;

type Mode = "in" | "up" | "code" | null;

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ u: "", pw: "", su: "", se: "", sb: "", sp: "", sp2: "", code: "" });
  const [pid, setPid] = useState("");
  const [mail, setMail] = useState("");

  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => { setLoggedIn(Boolean(getStoredSession())); }, []);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const open = (m: Mode) => { setErr(""); setMode(m); };
  const run = async (e: FormEvent, fn: () => Promise<void>) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await fn(); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
    setBusy(false);
  };
  const goIn = () => { window.location.href = "/photos/"; };

  return (
    <div className="pvh">
      <style>{CSS}</style>
      <header>
        <Link className="logo" href="/">PornVault<b>.Si</b></Link>
        <nav>
          <a href="/photos/">Photos</a><a href="/videos/">Videos</a>
          <a href="/characters/">Characters</a><a href="/library/">Library</a>
        </nav>
        {loggedIn
          ? <button className="join" onClick={() => router.push("/photos/")}>My Vault</button>
          : <button className="join" onClick={() => open("in")}>Login / Join</button>}
      </header>

      <section className="hero">
        <div className="left">
          <h1>PornVault.Si</h1>
          <div className="tag">PREMIUM <b>ADULT ENTERTAINMENT</b></div>
          <p style={{ color: "var(--mut)", fontSize: "1.15rem", maxWidth: "30em", margin: 0 }}>
            Make your own photos and videos of your own characters, kept in your private vault.
          </p>
          <a className="lib" href="/library/">Library</a>
          <div style={{ fontSize: "1.3rem" }}>Ultra-realistic 3D animations</div>
        </div>
        <div className="art" />
      </section>

      <section className="row">
        <p className="big">IMG<i>2</i><span>VID</span><br />
          <small style={{ fontSize: "1rem", letterSpacing: ".2em" }}>⚡ GENERATE WITHOUT LIMITS</small></p>
        <a className="card" href="/videos/"><h3>🔒 IMG2VID <span>GENERATOR</span></h3><p>TURN IMAGES INTO VIDEOS</p></a>
        <a className="card" href="/library/"><h3>Private personal storage</h3><p>ONLY YOU CAN SEE IT</p></a>
      </section>

      {mode && (
        <div className="ov" onClick={(e) => { if (e.target === e.currentTarget) setMode(null); }}>
          <div className="box">
            <button className="x" onClick={() => setMode(null)} aria-label="Close">×</button>
            {mode !== "code" && (
              <div className="tabs">
                <button className={mode === "in" ? "on" : ""} onClick={() => open("in")}>Log in</button>
                <button className={mode === "up" ? "on" : ""} onClick={() => open("up")}>Create account</button>
              </div>
            )}
            {mode === "in" && (
              <form onSubmit={(e) => run(e, async () => { await loginWithPercfectAI(f.u.trim(), f.pw); goIn(); })}>
                <input placeholder="Username or email" value={f.u} onChange={set("u")} required autoComplete="username" />
                <input type="password" placeholder="Password" value={f.pw} onChange={set("pw")} required autoComplete="current-password" />
                <div className="err">{err}</div>
                <button className="go" disabled={busy}>{busy ? "…" : "Log in"}</button>
              </form>
            )}
            {mode === "up" && (
              <form onSubmit={(e) => run(e, async () => {
                const d = await startSignup({ username: f.su.trim(), email: f.se.trim(), birthday: f.sb, password: f.sp, confirm_password: f.sp2 });
                setPid(d.pid); setMail(d.email); setMode("code");
              })}>
                <input placeholder="Username" value={f.su} onChange={set("su")} required autoComplete="username" />
                <input type="email" placeholder="Email" value={f.se} onChange={set("se")} required autoComplete="email" />
                <label style={{ fontSize: ".8rem", color: "var(--mut)" }}>Date of birth</label>
                <input type="date" value={f.sb} onChange={set("sb")} required />
                <input type="password" placeholder="Password" value={f.sp} onChange={set("sp")} required autoComplete="new-password" />
                <input type="password" placeholder="Confirm password" value={f.sp2} onChange={set("sp2")} required autoComplete="new-password" />
                <div className="err">{err}</div>
                <button className="go" disabled={busy}>{busy ? "…" : "Create account"}</button>
              </form>
            )}
            {mode === "code" && (
              <form onSubmit={(e) => run(e, async () => { await finishSignup(pid, f.code.trim()); goIn(); })}>
                <p style={{ margin: "0 0 10px" }}>We emailed a 6-digit code to <b>{mail}</b>. Enter it here.</p>
                <input inputMode="numeric" maxLength={6} placeholder="Code" value={f.code} onChange={set("code")} required />
                <div className="err">{err}</div>
                <button className="go" disabled={busy}>{busy ? "…" : "Verify and create account"}</button>
                <p style={{ textAlign: "center", margin: "10px 0 0" }}>
                  <a href="#" style={{ color: "var(--pur)" }} onClick={async (e) => {
                    e.preventDefault(); setErr("");
                    try { const d = await resendSignupCode(pid); setPid(d.pid); setErr("New code sent."); }
                    catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
                  }}>Resend email</a>
                </p>
              </form>
            )}
            <p className="fine">Same login as percfectai.com</p>
          </div>
        </div>
      )}
    </div>
  );
}
