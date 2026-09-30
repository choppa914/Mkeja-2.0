"use client";

/* ==========================================================================
   The demonstration sign-in.

   Five people, five pages. Pick one and you land on that person's own screens.

   There are two ways this page can work, and it says which one it is using.
   With Supabase connected, these are real accounts and this is a real sign-in:
   the password still has to be right and every screen is still filtered by
   row-level security. Without Supabase the app runs on sample data and a cookie
   remembers which person you chose.
   ========================================================================== */

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { HOME_PATH, type DemoPerson } from "@/lib/demo";

const C = {
  stone: "#E9EAE4", paper: "#FFFFFF", sunk: "#F2F3EE", line: "#E0E1DA",
  ink: "#1A1B24", ink2: "#474956", dim: "#7C7F8B", faint: "#A9ACB5",
  night: "#1E2038", night2: "#292C4A", nightDim: "#A4A7C4",
  light: "#FFC845", jac: "#7760D6", sage: "#2E8656", murram: "#C4502C",
};
const FONT = "Poppins, system-ui, sans-serif";

const ROLE_COLOUR: Record<string, string> = {
  tenant: C.light, homeowner: C.sage, ihs: C.jac, caretaker: "#3A78AA", buyer: C.murram,
};

const CSS = `
.d-wrap { width: 100%; margin-inline: auto; max-width: 1140px }
@media (min-width: 1700px) { .d-wrap { max-width: 1320px } }
.d-grid { display: grid; gap: 14px; grid-template-columns: 1fr }
@media (min-width: 620px)  { .d-grid { grid-template-columns: repeat(2, 1fr) } }
@media (min-width: 1000px) { .d-grid { grid-template-columns: repeat(3, 1fr) } }
@media (min-width: 1400px) { .d-grid { grid-template-columns: repeat(5, 1fr) } }
.d-card { transition: transform .25s cubic-bezier(.2,.8,.2,1), box-shadow .25s }
.d-card:hover:not(:disabled) { transform: translateY(-4px); box-shadow: 0 20px 38px -24px rgba(20,21,40,.45) }
.d-card:focus-visible, .d-btn:focus-visible, input:focus-visible { outline: 2px solid ${C.jac}; outline-offset: 2px }
.d-btn { transition: filter .2s, transform .15s } .d-btn:hover:not(:disabled) { filter: brightness(1.07) }
.d-btn:active:not(:disabled) { transform: scale(.98) }
@keyframes din { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
.d-in { animation: din .45s cubic-bezier(.2,.8,.2,1) backwards }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important } }
`;

export default function DemoAuth({
  people, sampleMode, current, password,
}: {
  people: DemoPerson[];
  sampleMode: boolean;
  current: string | null;
  password: string;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<DemoPerson | null>(null);
  const [pass, setPass] = useState(password);
  const [error, setError] = useState<string | null>(null);

  // Arriving from a page you weren't signed in for, you go back to the page
  // that belongs to whoever you pick, not the one you were turned away from.
  const wanted = search.get("next");
  const land = (p: DemoPerson) => HOME_PATH[p.role];

  /** Sample mode: remember the choice in a cookie and open that person's page. */
  const openSample = async (p: DemoPerson) => {
    setBusy(p.key); setError(null);
    try {
      const res = await fetch("/api/demo/session", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: p.key }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "We couldn't open that page.");
      router.push(land(p));
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    }
  };

  /** Live mode: a real sign-in with this person's email and password. */
  const signIn = async (p: DemoPerson, pw: string) => {
    setBusy(p.key); setError(null);
    const { error: err } = await supabaseBrowser().auth.signInWithPassword({ email: p.email, password: pw });
    if (err) {
      setBusy(null); setPicked(p);
      setError(/invalid/i.test(err.message) ? `That password isn't right for ${p.email}.` : err.message);
      return;
    }
    router.push(land(p));
    router.refresh();
  };

  const choose = (p: DemoPerson) => {
    if (sampleMode) return openSample(p);
    if (password) return signIn(p, password);
    setPicked(p); setPass(""); setError(null);
  };

  return (
    <main style={{ minHeight: "100vh", background: C.stone, fontFamily: FONT, color: C.ink2, padding: "20px 16px 56px", overflowX: "clip" }}>
      <style>{CSS}</style>

      <header className="d-wrap" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="10" fill={C.night} />
            <path d="M9 16.5 17 10l8 6.5V25H9z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
            <rect x="14.5" y="17" width="5" height="5" rx="1" fill={C.light} />
          </svg>
          <span style={{ fontSize: 18, fontWeight: 600, color: C.ink, letterSpacing: "-0.02em" }}>MKeja</span>
        </div>
        <a href="/login" className="d-btn" style={{ fontSize: 13, fontWeight: 600, color: C.ink2, textDecoration: "none", background: C.paper, borderRadius: 999, padding: "9px 16px" }}>
          Sign in with your own account
        </a>
      </header>

      <section
        className="d-wrap d-in"
        style={{
          marginTop: 20, borderRadius: 28, color: "#fff", padding: "clamp(24px, 4vw, 44px)",
          background: `radial-gradient(110% 90% at 85% 100%, ${C.night2} 0%, ${C.night} 62%)`,
        }}
      >
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 500, color: C.nightDim }}>A demonstration</p>
        <h1 style={{ margin: "10px 0 0", fontSize: "clamp(27px, 1.2rem + 2.4vw, 40px)", fontWeight: 600, letterSpacing: "-0.025em", lineHeight: 1.12, maxWidth: 780 }}>
          Five people share one estate. Open the app as any of them.
        </h1>
        <p style={{ margin: "14px 0 0", fontSize: 14.5, lineHeight: 1.6, color: C.nightDim, maxWidth: 680 }}>
          A tenant paying rent with a penalty on it, an owner watching three homes, the estate office
          collecting and selling, the caretaker answering residents, and a shopper who rents nothing.
          Each one has their own page, with only their own screens on it.
        </p>
        {wanted && (
          <p style={{ margin: "14px 0 0", fontSize: 13, color: C.light }}>
            That page belongs to someone. Pick who you want to be and we&apos;ll open theirs.
          </p>
        )}
        <p style={{ margin: "18px 0 0", fontSize: 12.5, fontWeight: 500, color: sampleMode ? C.light : "#8FE0AE", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: sampleMode ? C.light : "#8FE0AE", flexShrink: 0 }} />
          {sampleMode
            ? "Running on sample data. No back end is connected, so nothing you do here is saved."
            : "Connected to a live back end. These are real accounts, and every screen is filtered by row-level security."}
        </p>
      </section>

      {error && (
        <p role="alert" className="d-wrap" style={{ marginTop: 16, background: "#F8E4DC", color: C.murram, fontSize: 13, fontWeight: 500, borderRadius: 14, padding: "12px 16px" }}>
          {error}
        </p>
      )}

      <div className="d-wrap d-grid" style={{ marginTop: 18 }}>
        {people.map((p, i) => {
          const loading = busy === p.key;
          const here = current === p.key;
          return (
            <article key={p.key} className="d-in" style={{ animationDelay: `${80 + i * 70}ms`, display: "flex" }}>
              <button
                type="button"
                onClick={() => choose(p)}
                disabled={!!busy}
                aria-label={`Open MKeja as ${p.name}, ${p.roleName}`}
                className="d-card"
                style={{
                  flex: 1, textAlign: "left", border: "none", cursor: busy ? "wait" : "pointer",
                  background: C.paper, borderRadius: 22, padding: 20, fontFamily: FONT,
                  display: "flex", flexDirection: "column", gap: 10,
                  boxShadow: here ? `inset 0 0 0 2px ${C.night}` : "none", opacity: busy && !loading ? 0.5 : 1,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: ROLE_COLOUR[p.role] ?? C.faint }} />
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: C.dim, textTransform: "uppercase", letterSpacing: "0.06em" }}>{p.roleName}</span>
                  {here && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600, color: C.sage }}>You&apos;re here</span>}
                </span>
                <span style={{ fontSize: 17, fontWeight: 600, color: C.ink, letterSpacing: "-0.015em" }}>{p.name}</span>
                <span style={{ fontSize: 12.5, color: C.dim }}>{p.where}</span>
                <span style={{ fontSize: 13, lineHeight: 1.55, color: C.ink2 }}>{p.blurb}</span>
                <span style={{ marginTop: "auto", paddingTop: 12, borderTop: `1px solid ${C.line}`, display: "grid", gap: 4 }}>
                  {p.sees.map((x) => (
                    <span key={x} style={{ fontSize: 12, color: C.ink2, display: "flex", gap: 7, alignItems: "flex-start" }}>
                      <span aria-hidden="true" style={{ width: 4, height: 4, borderRadius: 999, background: C.faint, marginTop: 6, flexShrink: 0 }} />
                      {x}
                    </span>
                  ))}
                </span>
                <span style={{ marginTop: 6, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: C.night, color: "#fff", fontSize: 13, fontWeight: 600, padding: "10px 16px" }}>
                  {loading ? "Opening…" : `Open as ${p.name.split(" ")[0]}`}
                </span>
                <span style={{ fontSize: 11.5, color: C.faint }}>{sampleMode ? `/demo/${p.key}` : p.email}</span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Live mode with no shared password: ask for this person's, rather than
          pretending a demonstration button can sign anyone in. */}
      {picked && !sampleMode && !password && (
        <form
          className="d-wrap d-in"
          onSubmit={(e) => { e.preventDefault(); signIn(picked, pass); }}
          style={{ marginTop: 18, background: C.paper, borderRadius: 22, padding: 22, maxWidth: 460 }}
        >
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: C.ink }}>Sign in as {picked.name}</h2>
          <p style={{ margin: "6px 0 16px", fontSize: 13, color: C.dim }}>
            These are real accounts, so the password is still needed. It is the one the seed script printed.
          </p>
          <label style={{ display: "grid", gap: 6, fontSize: 12.5, fontWeight: 500, color: C.ink2 }}>
            Email
            <input value={picked.email} readOnly style={{ width: "100%", background: C.sunk, border: "none", borderRadius: 14, padding: "12px 14px", fontSize: 14, color: C.dim, fontFamily: "inherit" }} />
          </label>
          <label style={{ display: "grid", gap: 6, fontSize: 12.5, fontWeight: 500, color: C.ink2, marginTop: 12 }}>
            Password
            <input
              type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoFocus autoComplete="current-password"
              style={{ width: "100%", background: C.sunk, border: "none", borderRadius: 14, padding: "12px 14px", fontSize: 15, color: C.ink, fontFamily: "inherit", outline: "none" }}
            />
          </label>
          <button
            type="submit" disabled={!pass || !!busy} className="d-btn"
            style={{ width: "100%", marginTop: 16, borderRadius: 999, border: "none", padding: "12px 20px", background: C.night, color: "#fff", fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", opacity: !pass || busy ? 0.5 : 1 }}
          >
            {busy ? "Signing in…" : `Open ${picked.name.split(" ")[0]}'s page`}
          </button>
        </form>
      )}

      <footer className="d-wrap" style={{ marginTop: 28, fontSize: 12.5, color: C.dim, lineHeight: 1.65, maxWidth: 760 }}>
        <p style={{ margin: 0 }}>
          This page exists so the app can be shown without setting up five accounts. It grants nothing on its
          own: signed in, every screen is filled from the database through row-level security, and every action
          goes back through the API, which checks who is asking. Running on sample data, nothing is saved at all.
        </p>
      </footer>
    </main>
  );
}
