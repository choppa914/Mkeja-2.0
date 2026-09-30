"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

const C = { stone: "#E9EAE4", paper: "#FFFFFF", sunk: "#F2F3EE", ink: "#1A1B24", dim: "#7C7F8B", night: "#1E2038", light: "#FFC845", murram: "#C4502C", sage: "#2E8656", nightDim: "#A4A7C4" };
const field: React.CSSProperties = { width: "100%", background: C.sunk, border: "none", borderRadius: 14, padding: "12px 14px", fontSize: 15, color: C.ink, outline: "none", fontFamily: "inherit" };
const btn = (kind: "ink" | "line"): React.CSSProperties => ({
  width: "100%", borderRadius: 999, padding: "12px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  background: kind === "ink" ? C.night : "transparent", color: kind === "ink" ? "#fff" : C.ink, border: kind === "ink" ? "none" : `1px solid #E0E1DA`,
});

type Mode = "email" | "phone";

export default function LoginForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/app";
  const [mode, setMode] = useState<Mode>("email");
  const [signUp, setSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "bad" | "ok"; text: string } | null>(
    params.get("error") === "link" ? { tone: "bad", text: "That sign-in link has expired. Sign in again." } : null,
  );

  if (demo) {
    return (
      <Shell>
        <h1 style={{ fontSize: 26, fontWeight: 600, color: C.ink, letterSpacing: "-0.02em", margin: 0 }}>Demo mode</h1>
        <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6 }}>
          Sign-in turns on once you add your Supabase keys to <code>.env.local</code>. Until then the app runs on
          sample data, and you can open it as any of the five people who share the estate.
        </p>
        <button style={btn("ink")} onClick={() => router.push("/demo")}>Choose who to be</button>
      </Shell>
    );
  }

  const sb = supabaseBrowser();
  const toKenyan = (p: string) => { const d = p.replace(/[\s-]/g, "").replace(/^\+/, ""); return d.startsWith("0") ? `+254${d.slice(1)}` : d.startsWith("254") ? `+${d}` : `+254${d}`; };
  const run = async (fn: () => Promise<{ error: { message: string } | null }>, okText?: string, go = true) => {
    setBusy(true); setMsg(null);
    const { error } = await fn();
    setBusy(false);
    if (error) return setMsg({ tone: "bad", text: error.message });
    if (okText) setMsg({ tone: "ok", text: okText });
    if (go) { router.replace(next); router.refresh(); }
  };

  const emailSubmit = () => signUp
    ? run(() => sb.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } }), "Check your email to confirm your account.", false)
    : run(() => sb.auth.signInWithPassword({ email, password }));
  const sendOtp = () => run(async () => { const r = await sb.auth.signInWithOtp({ phone: toKenyan(phone) }); if (!r.error) setOtpSent(true); return r; }, "We sent a 6-digit code by SMS.", false);
  const verifyOtp = () => run(() => sb.auth.verifyOtp({ phone: toKenyan(phone), token: otp, type: "sms" }));
  const google = () => run(() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } }), undefined, false);

  return (
    <Shell>
      <h1 style={{ fontSize: 26, fontWeight: 600, color: C.ink, letterSpacing: "-0.02em", margin: 0 }}>{signUp ? "Create your account" : "Welcome home"}</h1>
      <p style={{ color: C.dim, fontSize: 14, margin: "6px 0 20px" }}>{signUp ? "Tenants, owners and shoppers all start here." : "Sign in to pay rent, invite visitors and more."}</p>

      <div role="tablist" style={{ display: "flex", gap: 4, background: C.sunk, borderRadius: 999, padding: 4, marginBottom: 18 }}>
        {(["email", "phone"] as Mode[]).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setMsg(null); }}
            style={{ flex: 1, border: "none", borderRadius: 999, padding: "8px 0", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit", background: mode === m ? C.night : "transparent", color: mode === m ? "#fff" : C.dim }}>
            {m === "email" ? "Email" : "Phone"}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); if (mode === "email") emailSubmit(); else if (otpSent) verifyOtp(); else sendOtp(); }} style={{ display: "grid", gap: 12 }}>
        {mode === "email" ? (
          <>
            {signUp && <label style={lab}>Full name<input style={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>}
            <label style={lab}>Email<input style={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
            <label style={lab}>Password<input style={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signUp ? "new-password" : "current-password"} minLength={8} required /></label>
            <button type="submit" disabled={busy} style={{ ...btn("ink"), opacity: busy ? 0.6 : 1 }}>{busy ? "One moment…" : signUp ? "Create account" : "Sign in"}</button>
          </>
        ) : (
          <>
            <label style={lab}>Phone number<input style={field} inputMode="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required /></label>
            {otpSent && <label style={lab}>Code from the SMS<input style={field} inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" required /></label>}
            <button type="submit" disabled={busy} style={{ ...btn("ink"), opacity: busy ? 0.6 : 1 }}>{busy ? "One moment…" : otpSent ? "Verify and sign in" : "Send me a code"}</button>
          </>
        )}
      </form>

      {msg && <p role="status" style={{ fontSize: 13, marginTop: 12, color: msg.tone === "bad" ? C.murram : C.sage }}>{msg.text}</p>}

      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "18px 0", color: C.dim, fontSize: 12 }}><span style={{ flex: 1, height: 1, background: "#E0E1DA" }} />or<span style={{ flex: 1, height: 1, background: "#E0E1DA" }} /></div>
      <button onClick={google} disabled={busy} style={btn("line")}>Continue with Google</button>
      <p style={{ fontSize: 12.5, color: C.dim, marginTop: 14, textAlign: "center" }}>
        Just looking? <a href="/demo" style={{ color: C.ink, fontWeight: 600 }}>Open a demonstration account</a>.
      </p>
      {mode === "email" && (
        <p style={{ textAlign: "center", fontSize: 13, color: C.dim, marginTop: 18 }}>
          {signUp ? "Already have an account? " : "New to MKeja? "}
          <button onClick={() => { setSignUp(!signUp); setMsg(null); }} style={{ background: "none", border: "none", color: C.ink, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13, padding: 0 }}>{signUp ? "Sign in" : "Create an account"}</button>
        </p>
      )}
    </Shell>
  );
}

const lab: React.CSSProperties = { display: "grid", gap: 6, fontSize: 12.5, fontWeight: 500, color: "#474956" };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "100vh", background: C.stone, display: "grid", placeItems: "center", padding: 16, fontFamily: "Poppins, system-ui, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="10" fill={C.night} /><path d="M9 16.5 17 10l8 6.5V25H9z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" /><rect x="14.5" y="17" width="5" height="5" rx="1" fill={C.light} /></svg>
          <span style={{ fontSize: 18, fontWeight: 600, color: C.ink }}>MKeja</span>
        </div>
        <div style={{ background: C.paper, borderRadius: 24, padding: 28 }}>{children}</div>
      </div>
    </main>
  );
}
