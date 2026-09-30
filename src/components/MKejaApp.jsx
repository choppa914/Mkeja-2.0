"use client";

import React, { useState, useEffect, useLayoutEffect, useRef, createContext, useContext } from "react";
import {
  Home, Wallet, Wrench, Droplets, Zap, Bell, Search, Check, Plus, Share2, ChevronRight,
  ChevronDown, Sparkles, Receipt, CreditCard, User, Users, Building2, Store, Wifi, Trash2,
  X, Camera, KeyRound, PawPrint, Package, Landmark, Smartphone, ShieldCheck, Download,
  UserPlus, Truck, Car, Copy, Monitor, Flame, Box, Send, Phone, LayoutGrid, HandCoins, Heart, Star, Clock,
} from "lucide-react";
import { api } from "@/lib/api-client";

/* ==========================================================================
   MKeja, "Lit windows" concept
   Every home is a window. Lit means settled (paid, let, all good); dark or
   red means it needs attention. Each role opens on one scene in that
   language: a building for residents, a skyline of rentals for owners, a
   lit-window heatmap for the operator. Keja, the assistant, lives in the
   jacaranda button in the dock.

   Data: with `initial.demo` (no Supabase keys) every screen runs on the sample
   data below. Signed in, `initial` comes from /api/bootstrap and actions call
   the API through lib/api-client.js. Panels that still show sample content in
   live mode are listed in the README.
   ========================================================================== */

const T = {
  stone: "#E9EAE4", paper: "#FFFFFF", sunk: "#F2F3EE", line: "#E0E1DA",
  ink: "#1A1B24", ink2: "#474956", dim: "#7C7F8B", faint: "#A9ACB5",
  night: "#1E2038", night2: "#292C4A", cell: "#24274A", nightLine: "rgba(255,255,255,.1)", nightDim: "#A4A7C4",
  light: "#FFC845", lightSoft: "#FFF2CC", lightDk: "#8F6A00",
  jac: "#7760D6", jacSoft: "#EDEAFB",
  sage: "#2E8656", sageSoft: "#E1F0E6", murram: "#C4502C", murramSoft: "#F8E4DC", sky: "#3A78AA", skySoft: "#E2EDF6",
};
const FONT = "Poppins, system-ui, sans-serif";
const t = (s, w = 400, c = T.ink2, x = {}) => ({ fontFamily: FONT, fontSize: s, fontWeight: w, color: c, lineHeight: 1.45, ...x });
const display = (s, c = T.ink) => t(s, 600, c, { lineHeight: 1.14, letterSpacing: "-0.025em" });
const num = { fontVariantNumeric: "tabular-nums" };
const kes = (n) => Math.round(n).toLocaleString("en-KE");
const fmt = (n) => "KES " + kes(n);
const short = (n) => (n >= 1e6 ? `KES ${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `KES ${Math.round(n / 1e3)}k` : fmt(n));
const cx = (...a) => a.filter(Boolean).join(" ");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

/* ---------------------------------------------------------------- motion */
const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const reduced = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const useMounted = (delay = 40) => {
  const [m, setM] = useState(false);
  useEffect(() => { const id = setTimeout(() => setM(true), delay); return () => clearTimeout(id); }, []);
  return m;
};
const useCount = (target, dur = 900) => {
  const [v, setV] = useState(typeof window !== "undefined" && !reduced() ? 0 : target);
  const from = useRef(0);
  useEffect(() => {
    if (reduced()) { setV(target); from.current = target; return; }
    let raf, start; const a = from.current;
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min(1, (ts - start) / dur);
      setV(a + (target - a) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step); else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
};
const AnimNum = ({ text }) => {
  const str = String(text), m = str.match(/\d[\d,]*\.?\d*/);
  const n = m ? parseFloat(m[0].replace(/,/g, "")) : 0;
  const v = useCount(n);
  if (!m) return str;
  const dec = (m[0].split(".")[1] || "").length;
  const out = m[0].includes(",") || n >= 1000 ? v.toLocaleString("en-KE", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
  return str.replace(m[0], out);
};

const TONE = {
  neutral: [T.sunk, T.ink2], ok: [T.sageSoft, T.sage], due: [T.lightSoft, T.lightDk], bad: [T.murramSoft, T.murram],
  info: [T.skySoft, T.sky], ai: [T.jacSoft, T.jac], dark: ["rgba(255,255,255,.1)", "#fff"], paper: [T.paper, T.ink2],
};
const DOT = { ok: T.sage, due: T.lightDk, bad: T.murram, info: T.sky, ai: T.jac, neutral: T.faint };

/* ------------------------------------------------------------------ data */
const NET = 0.775;
const UNITS0 = [
  { id: "A-12", estate: "Kilimani Heights", beds: "2 bed", status: "occupied", tenant: "Kevin Otieno", since: "January 2026", rent: 48000, value: 8600000, bought: 7800000, leaseLeft: 9, onTime: 83 },
  { id: "C-09", estate: "Riverside Villas", beds: "3 bed", status: "occupied", tenant: "Mwikali Onyango", since: "March 2026", rent: 62000, value: 11200000, bought: 9500000, leaseLeft: 5, onTime: 100 },
  { id: "G-02", estate: "Ngong View", beds: "1 bed", status: "vacant", rent: 32000, value: 5400000, bought: 5100000, vacantDays: 18 },
];
const netOf = (u) => (u.status === "occupied" ? Math.round(u.rent * NET) : 0);
const potOf = (u) => Math.round(u.rent * NET);
const yieldOf = (u) => (netOf(u) * 12 / u.value) * 100;
const portfolio = (units) => {
  const occ = units.filter((u) => u.status === "occupied");
  const gross = occ.reduce((s, u) => s + u.rent, 0);
  const net = occ.reduce((s, u) => s + netOf(u), 0);
  const value = units.reduce((s, u) => s + u.value, 0);
  const bought = units.reduce((s, u) => s + u.bought, 0);
  const pot = units.reduce((s, u) => s + potOf(u), 0);
  return { gross, net, value, bought, n: units.length, occ: occ.length, yld: (net * 12 / value) * 100, potYld: (pot * 12 / value) * 100, growth: ((value - bought) / bought) * 100 };
};
const split = (gross) => [
  ["Net to you", NET, T.sage], ["Management fee", 0.08, T.sky], ["Service charge", 0.1, T.lightDk], ["Maintenance reserve", 0.045, T.jac],
].map(([label, share, color]) => ({ label, value: Math.round(gross * share), color }));

const LISTINGS0 = [
  { id: 1, t: "5-seater sofa", p: 22000, c: "Good", seller: "Brian O.", area: "Kilimani", cat: "furniture" },
  { id: 2, t: "43-inch smart TV", p: 28000, c: "Like new", seller: "Cynthia W.", area: "Lavington", cat: "electronics" },
  { id: 3, t: "Gas cooker, 4 burner", p: 12500, c: "Fair", seller: "Aisha M.", area: "South B", cat: "appliances" },
  { id: 4, t: "Study desk", p: 8000, c: "Good", seller: "Faith A.", area: "Kilimani", cat: "furniture", views: 84, saves: 9 },
  { id: 5, t: "Microwave", p: 6500, c: "Good", seller: "Faith A.", area: "Kilimani", cat: "appliances", views: 61, saves: 4 },
  { id: 6, t: "3-seater sofa", p: 16500, c: "Good", seller: "Peter K.", area: "Kileleshwa", cat: "furniture" },
  { id: 7, t: "Bookshelf", p: 9500, c: "Good", seller: "Faith A.", area: "Kilimani", cat: "furniture", views: 112, saves: 15 },
  { id: 8, t: "Dining set, 6 seats", p: 18000, c: "Good", seller: "Grace N.", area: "Riverside", cat: "furniture", views: 47, saves: 6 },
  { id: 9, t: "Standing fan", p: 3500, c: "Like new", seller: "Faith A.", area: "Kilimani", cat: "electronics", views: 23, saves: 2 },
  { id: 10, t: "Office chair", p: 5500, c: "Good", seller: "Grace N.", area: "Riverside", cat: "furniture", views: 30, saves: 3 },
];
const CAT = {
  furniture: { label: "Furniture", bg: "#E4DFD3", icon: Box },
  electronics: { label: "Electronics", bg: "#DAE2EA", icon: Monitor },
  appliances: { label: "Appliances", bg: "#ECE3CF", icon: Flame },
};
const KIND = {
  Guest: { icon: User, bg: "#2A2D4A" }, Delivery: { icon: Truck, bg: "#1F3D36" },
  Rideshare: { icon: Car, bg: "#43352A" }, Service: { icon: Wrench, bg: "#35295F" },
};
const PASSES0 = [
  { id: "p1", name: "James Mwangi", kind: "Guest", when: "Today, 2 to 6 PM", code: "4827" },
  { id: "p2", name: "Aunt Wanjiru", kind: "Guest", when: "Today, from 5:30 PM", code: "6190" },
  { id: "p3", name: "David Kamau", kind: "Service", when: "Tomorrow, 10 AM", code: "3352" },
];
const GATE0 = [{ id: "g1", name: "Glovo rider", kind: "Delivery", status: "waiting", time: "Arrived 2 minutes ago" }];
const LOG0 = [
  ["Yesterday, 11:04 AM", "David the plumber signed out", "neutral"],
  ["Yesterday, 9:20 AM", "Sendy courier dropped a parcel", "neutral"],
  ["Sunday, 4:12 PM", "Brian O. visited for 2 hours", "neutral"],
];
const ORDERS0 = [
  { id: 1024, t: "Gas cooker, 4 burner", p: 12500, at: 2, note: "Arriving by 4 PM today" },
  { id: 1023, t: "Microwave", p: 6500, at: 1, note: "The seller is packing it" },
  { id: 1019, t: "Bookshelf", p: 9500, at: 3, note: "Delivered on 20 September" },
];
const estate = (name, n, late, vacant, due) => {
  const base = [...Array(late).fill("late"), ...Array(vacant).fill("vacant"), ...Array(due).fill("due")];
  while (base.length < n) base.push("paid");
  return { name, units: base.map((_, i) => base[(i * 7) % n]) };
};
const ESTATES = [estate("Kilimani Heights", 24, 3, 2, 3), estate("Riverside Villas", 12, 2, 1, 1), estate("Ngong View", 18, 3, 2, 2)];

/* ------------------------------------------------------------ primitives */
const Panel = ({ children, pad = 20, className = "", style }) => (
  <section className={className} style={{ background: T.paper, borderRadius: 20, padding: pad, ...style }}>{children}</section>
);
const PanelHead = ({ title, note, action }) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div>
      <h2 style={t(15, 600, T.ink, { letterSpacing: "-0.01em" })}>{title}</h2>
      {note && <p style={t(12.5, 400, T.dim)} className="mt-0.5">{note}</p>}
    </div>
    {action}
  </div>
);
const Scene = ({ children }) => (
  <section style={{ background: `radial-gradient(110% 90% at 85% 100%, ${T.night2} 0%, ${T.night} 62%)`, borderRadius: 28, color: "#fff" }} className="p-6 lg:p-8 relative overflow-hidden">{children}</section>
);
const Title = ({ children, sub, action }) => (
  <header className="flex items-end justify-between gap-4 flex-wrap">
    <div style={{ maxWidth: 700 }}>
      <h1 style={display(28)}>{children}</h1>
      {sub && <p style={t(14, 400, T.dim)} className="mt-2">{sub}</p>}
    </div>
    {action}
  </header>
);
const Chip = ({ tone = "neutral", children }) => {
  const [bg, fg] = TONE[tone];
  return <span style={{ background: bg, borderRadius: 999, ...t(11.5, 600, fg) }} className="inline-flex items-center gap-1 px-2.5 py-1 whitespace-nowrap">{children}</span>;
};
const BTN = {
  ink: { background: T.night, color: "#fff" },
  light: { background: T.light, color: T.night },
  line: { background: "transparent", color: T.ink, boxShadow: `inset 0 0 0 1px ${T.line}` },
  onDark: { background: "rgba(255,255,255,.08)", color: "#fff", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.16)" },
  soft: { background: T.sunk, color: T.ink },
  ai: { background: T.jac, color: "#fff" },
};
const Btn = ({ kind = "ink", sm, full, icon: I, children, onClick, label, disabled }) => (
  <button onClick={onClick} aria-label={label} disabled={disabled}
    className={cx("k-btn inline-flex items-center justify-center gap-2 transition active:scale-95 whitespace-nowrap", full && "w-full")}
    style={{ ...BTN[kind], borderRadius: 999, padding: sm ? "7px 14px" : "11px 20px", opacity: disabled ? 0.4 : 1, cursor: disabled ? "not-allowed" : "pointer", ...t(sm ? 12 : 13.5, 600, BTN[kind].color) }}>
    {I && <I size={sm ? 14 : 16} />}{children}
  </button>
);
const Seg = ({ value, onChange, options, dark, soft, label }) => {
  const wrap = useRef(null);
  const [pos, setPos] = useState(null);
  const measure = () => {
    const el = wrap.current && wrap.current.querySelector('[aria-selected="true"]');
    if (el) setPos({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
  };
  useIso(measure, [value, options.map((o) => o[1]).join("|")]);
  useEffect(() => { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, []);
  return (
    <div ref={wrap} role="tablist" aria-label={label} className="relative inline-flex p-1 flex-wrap" style={{ background: dark ? "rgba(255,255,255,.08)" : soft ? T.sunk : T.paper, borderRadius: 999 }}>
      {pos && <span aria-hidden="true" style={{ position: "absolute", ...pos, borderRadius: 999, background: dark ? T.light : T.night, transition: "left .38s cubic-bezier(.2,.8,.2,1), top .38s cubic-bezier(.2,.8,.2,1), width .38s cubic-bezier(.2,.8,.2,1)" }} />}
      {options.map(([k, l]) => {
        const on = value === k;
        return (
          <button key={k} role="tab" aria-selected={on} onClick={() => onChange(k)} className="k-btn relative px-4 py-1.5"
            style={{ borderRadius: 999, background: !pos && on ? (dark ? T.light : T.night) : "transparent", ...t(12.5, 600, on ? (dark ? T.night : "#fff") : dark ? T.nightDim : T.dim), transition: "color .3s" }}>{l}</button>
        );
      })}
    </div>
  );
};
const Lead = ({ icon: I, tone = "neutral" }) => {
  const [bg, fg] = TONE[tone];
  return <span className="shrink-0 flex items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, background: bg }}><I size={17} color={fg} /></span>;
};
const Item = ({ lead, title, detail, right, onClick, last }) => {
  const El = onClick ? "button" : "div";
  return (
    <El onClick={onClick} className={cx("w-full text-left flex items-center gap-3 py-3", onClick && "k-btn k-row")} style={{ borderBottom: last ? "none" : `1px solid ${T.line}` }}>
      {lead}
      <div className="flex-1 min-w-0">
        <div style={t(13.5, 500, T.ink)} className="truncate">{title}</div>
        {detail && <div style={t(12, 400, T.dim)} className="truncate mt-0.5">{detail}</div>}
      </div>
      {right}
    </El>
  );
};
const Money = ({ v, size = 28, c = T.ink }) => {
  const n = useCount(v);
  return <span style={{ ...display(size, c), ...num }}><span style={t(size * 0.42, 500, c, { opacity: 0.6, marginRight: 5 })}>KES</span>{kes(n)}</span>;
};
const Bar = ({ pct, color = T.night, track = T.sunk, h = 8 }) => {
  const m = useMounted();
  return (
    <div style={{ height: h, borderRadius: 999, background: track, overflow: "hidden" }}>
      <div style={{ width: m ? `${Math.min(100, pct)}%` : "0%", height: "100%", borderRadius: 999, background: color, transition: "width 1s cubic-bezier(.2,.8,.2,1)" }} />
    </div>
  );
};
const Figures = ({ items, cols2 }) => (
  <div className={cx("grid gap-px overflow-hidden", cols2 ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")} style={{ background: T.line, borderRadius: 20 }}>
    {items.map(([label, value, note, tone]) => (
      <div key={label} className="p-4 lg:p-5" style={{ background: T.paper }}>
        <div style={t(12.5, 500, T.dim)}>{label}</div>
        <div style={{ ...display(22), ...num }} className="mt-1.5"><AnimNum text={value} /></div>
        {note && <div style={t(12, 500, tone === "bad" ? T.murram : tone === "ok" ? T.sage : T.dim)} className="mt-1">{note}</div>}
      </div>
    ))}
  </div>
);
const Strip = ({ items }) => (
  <div className="grid grid-cols-3 gap-px mt-7 overflow-hidden" style={{ background: T.nightLine, borderRadius: 16 }}>
    {items.map(([I, l, v]) => (
      <div key={l} className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-2" style={{ background: T.cell }}>
        <I size={16} color={T.nightDim} />
        <div className="min-w-0"><div style={t(11.5, 500, T.nightDim)}>{l}</div><div style={t(13, 600, "#fff")} className="truncate">{v}</div></div>
      </div>
    ))}
  </div>
);
const Timeline = ({ items }) => (
  <ol className="k-stag">
    {items.map(([time, text, tone], i) => (
      <li key={i} className="flex gap-3">
        <div className="flex flex-col items-center">
          <span style={{ width: 9, height: 9, borderRadius: 999, background: DOT[tone] || T.faint, marginTop: 6 }} />
          {i < items.length - 1 && <span style={{ width: 1, flex: 1, background: T.line, marginTop: 4 }} />}
        </div>
        <div className="flex-1 pb-4"><div style={t(13, 500, T.ink)}>{text}</div><div style={t(12, 400, T.dim)}>{time}</div></div>
      </li>
    ))}
  </ol>
);
const Steps = ({ steps, at }) => (
  <div className="flex items-center gap-1.5 w-full mt-2.5">
    {steps.map((s, i) => (
      <React.Fragment key={s}>
        <div className="flex items-center gap-1.5 shrink-0">
          <span style={{ width: 8, height: 8, borderRadius: 999, background: i <= at ? T.sage : T.line }} />
          <span style={t(11.5, i === at ? 600 : 500, i <= at ? T.ink : T.faint)} className={i === at ? "" : "hidden sm:inline"}>{s}</span>
        </div>
        {i < steps.length - 1 && <span style={{ flex: 1, height: 1, minWidth: 8, background: i < at ? T.sage : T.line }} />}
      </React.Fragment>
    ))}
  </div>
);
const Ring = ({ pct, size = 128, stroke = 10, color = T.night, track = T.sunk, children }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const m = useMounted(80);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={m ? c * (1 - pct / 100) : c} style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
};
const Spark = ({ vals, color = T.night, w = 120, h = 40 }) => {
  const mx = Math.max(...vals), mn = Math.min(...vals), sx = (w - 8) / (vals.length - 1);
  const pts = vals.map((v, i) => [4 + i * sx, h - 5 - ((v - mn) / (mx - mn || 1)) * (h - 10)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} />
    </svg>
  );
};
const Switch = ({ on, onChange, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="k-btn relative shrink-0"
    style={{ width: 42, height: 24, borderRadius: 999, background: on ? T.sage : T.line, transition: "background .2s" }}>
    <span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: 999, background: "#fff", transition: "left .2s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
  </button>
);
const Field = ({ label, value, onChange, placeholder, area, defaultValue, type = "text" }) => {
  const El = area ? "textarea" : "input";
  return (
    <label className="block">
      <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">{label}</span>
      <El type={area ? undefined : type} rows={area ? 3 : undefined} value={value} defaultValue={defaultValue}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined} placeholder={placeholder} className="w-full outline-none"
        style={{ ...t(14, 400, T.ink), background: T.sunk, borderRadius: 14, padding: "11px 14px", border: "none", resize: "none" }} />
    </label>
  );
};
const Drop = ({ label, done }) => {
  const [d, setD] = useState(!!done);
  return (
    <button type="button" onClick={() => setD(true)} className="k-btn flex flex-col items-center justify-center gap-1.5 text-center p-3"
      style={{ borderRadius: 16, minHeight: 84, background: d ? T.sageSoft : "transparent", border: d ? "1.5px solid transparent" : `1.5px dashed ${T.faint}` }}>
      {d ? <Check size={18} color={T.sage} /> : <Camera size={18} color={T.dim} />}
      <span style={t(12, 500, d ? T.sage : T.dim)}>{d ? `${label} added` : `Add ${label.toLowerCase()}`}</span>
    </button>
  );
};
const Insight = ({ children, action, last }) => (
  <div className="flex gap-3 py-3.5" style={{ borderBottom: last ? "none" : `1px solid ${T.line}` }}>
    <span className="shrink-0 flex items-center justify-center" style={{ width: 28, height: 28, borderRadius: 999, background: T.jacSoft }}><Sparkles size={14} color={T.jac} /></span>
    <div className="flex-1"><div style={t(13.5, 400, T.ink)}>{children}</div>{action && <div className="mt-2.5">{action}</div>}</div>
  </div>
);

/* --------------------------------------------------------- illustrations */
const Building = ({ floors = 6, cols = 4, mark = [2, 1], tag = "B-04", w = 230 }) => {
  const W = 236, bx = 36, bw = 140, top = 44, fh = 24, H = top + floors * fh + 40;
  const ridges = []; let k = 0;
  for (let x = bx - 8; x <= bx + bw + 8; x += 6, k++) ridges.push(`${x},${top - (k % 2 ? 13 : 6)}`);
  const ww = 20, wh = 12, gx = (bw - 24 - cols * ww) / (cols - 1);
  const wins = []; let mx = 0, my = 0;
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = bx + 12 + c * (ww + gx), y = top + 12 + f * fh, isM = f === mark[0] && c === mark[1];
    if (isM) { mx = x + ww / 2; my = y + wh / 2; }
    const lit = (f * 5 + c * 3) % 7 < 3;
    wins.push(<rect key={`${f}-${c}`} className="k-win" style={{ animationDelay: `${isM ? floors * cols * 40 + 300 : 150 + (f * cols + c) * 40}ms` }} x={x} y={y} width={ww} height={wh} rx="2" fill={isM ? T.light : lit ? "rgba(255,200,69,.34)" : "rgba(255,255,255,.07)"} />);
  }
  const base = top + floors * fh + 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: w, maxWidth: "100%", height: "auto" }} role="img" aria-label={`Your building, with unit ${tag} highlighted`}>
      <defs><radialGradient id="kglow"><stop offset="0" stopColor={T.light} stopOpacity=".6" /><stop offset="1" stopColor={T.light} stopOpacity="0" /></radialGradient></defs>
      <polyline points={ridges.join(" ")} fill="none" stroke={T.nightDim} strokeOpacity=".7" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x={bx} y={top} width={bw} height={base - top} rx="4" fill={T.night2} />
      <circle className="k-glow" cx={mx} cy={my} r="30" fill="url(#kglow)" />
      {wins}
      <rect x={bx + bw / 2 - 11} y={base - 22} width="22" height="22" rx="3" fill={T.night} />
      <line x1="6" x2={W - 6} y1={base} y2={base} stroke="rgba(255,255,255,.16)" />
      <line x1={mx + 12} x2={bx + bw + 8} y1={my} y2={my} stroke={T.light} strokeOpacity=".7" />
      <rect x={bx + bw + 8} y={my - 10} width="46" height="20" rx="10" fill={T.light} />
      <text x={bx + bw + 31} y={my + 4} textAnchor="middle" fontFamily={FONT} fontSize="11" fontWeight="600" fill={T.night}>{tag}</text>
    </svg>
  );
};
const Skyline = ({ units, sel, onPick, onAdd, h = 236 }) => {
  const bw = 78, gap = 34, base = h - 40;
  const maxV = Math.max(...units.map((u) => u.value));
  const W = units.length * (bw + gap) + (onAdd ? bw + 8 : 0) + 8;
  return (
    <svg viewBox={`0 0 ${W} ${h}`} style={{ width: "100%", maxWidth: W * 1.15, height: "auto" }} role="group" aria-label="Your rental units. Lit windows mean the unit is let.">
      <line x1="0" x2={W} y1={base} y2={base} stroke="rgba(255,255,255,.16)" />
      {units.map((u, i) => {
        const x = i * (bw + gap) + 4, bh = 74 + (u.value / maxV) * (base - 118), y = base - bh, on = sel === u.id, occ = u.status === "occupied";
        const rows = Math.max(1, Math.floor((bh - (occ ? 24 : 48)) / 18)), wins = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
          const lit = occ && (r * 3 + c + i) % 5 !== 0;
          wins.push(<rect key={`${r}-${c}`} className="k-win" style={{ animationDelay: `${520 + i * 120 + (r * 3 + c) * 26}ms` }} x={x + 12 + c * 20} y={y + 14 + r * 18} width="14" height="9" rx="1.5" fill={lit ? T.light : "rgba(255,255,255,.08)"} opacity={lit && !on && sel !== "all" && sel ? 0.55 : 1} />);
        }
        const pick = () => onPick && onPick(u.id);
        return (
          <g key={u.id} onClick={pick} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && pick()} className="k-bld" role="button" tabIndex={0}
            aria-label={`${u.id}, ${u.estate}, ${occ ? "let" : u.status === "listed" ? "listed for rent" : "vacant"}`} style={{ cursor: "pointer", outline: "none" }}>
            {on && <rect className="k-fadein" x={x - 7} y={y - 7} width={bw + 14} height={bh + 7} rx="9" fill="rgba(255,200,69,.08)" stroke={T.light} strokeOpacity=".6" />}
            <rect className="k-grow k-body" style={{ animationDelay: `${i * 120}ms` }} x={x} y={y} width={bw} height={bh} rx="4" fill={on ? "#353963" : T.night2} />
            {wins}
            {!occ && (
              <g className="k-pop" style={{ animationDelay: `${800 + i * 120}ms` }}>
                <rect x={x + bw / 2 - 27} y={base - 28} width="54" height="18" rx="9" fill={u.status === "listed" ? T.jac : T.murram} />
                <text x={x + bw / 2} y={base - 15} textAnchor="middle" fontFamily={FONT} fontSize="10.5" fontWeight="600" fill="#fff">{u.status === "listed" ? "Listed" : "Vacant"}</text>
              </g>
            )}
            <text x={x + bw / 2} y={base + 17} textAnchor="middle" fontFamily={FONT} fontSize="12.5" fontWeight="600" fill={on ? "#fff" : T.nightDim}>{u.id}</text>
            <text x={x + bw / 2} y={base + 32} textAnchor="middle" fontFamily={FONT} fontSize="10" fill={T.nightDim}>{u.estate}</text>
          </g>
        );
      })}
      {onAdd && (() => {
        const x = units.length * (bw + gap) + 4, bh = 92;
        return (
          <g onClick={onAdd} onKeyDown={(e) => e.key === "Enter" && onAdd()} role="button" tabIndex={0} aria-label="Add a unit" style={{ cursor: "pointer" }}>
            <rect x={x} y={base - bh} width={bw} height={bh} rx="4" fill="none" stroke="rgba(255,255,255,.3)" strokeDasharray="4 4" />
            <text x={x + bw / 2} y={base - bh / 2 + 6} textAnchor="middle" fontFamily={FONT} fontSize="22" fill={T.nightDim}>+</text>
            <text x={x + bw / 2} y={base + 17} textAnchor="middle" fontFamily={FONT} fontSize="12" fontWeight="600" fill={T.nightDim}>Add unit</text>
          </g>
        );
      })()}
    </svg>
  );
};
const Flow = ({ total, parts, label = "Rent collected" }) => {
  const W = 560, nx = 170, rx = 350, gap = 12, minH = 32, H = 150;
  const rh = parts.map((p) => Math.max(minH, (p.value / total) * H));
  const rTotal = rh.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
  const svgH = rTotal + 16, lTop = 8 + (rTotal - H) / 2;
  let ly = lTop, ry = 8;
  const nodes = parts.map((p, i) => {
    const lh = (p.value / total) * H;
    const n = { ...p, ly0: ly, ly1: ly + lh, ry0: ry, ry1: ry + rh[i] };
    ly += lh; ry += rh[i] + gap; return n;
  });
  const mid = (nx + rx) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${svgH}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={`${label}: ${fmt(total)}, split into ${parts.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")}`}>
      <text x="0" y={lTop + 14} fontFamily={FONT} fontSize="12.5" fill={T.dim}>{label}</text>
      <text x="0" y={lTop + 36} fontFamily={FONT} fontSize="18" fontWeight="600" fill={T.ink}>{fmt(total)}</text>
      <rect className="k-grow" x={nx - 12} y={lTop} width="12" height={H} rx="3" fill={T.night} />
      {nodes.map((n, i) => (
        <g key={n.label} className="k-fadein" style={{ animationDelay: `${150 + i * 140}ms` }}>
          <path d={`M${nx},${n.ly0} C${mid},${n.ly0} ${mid},${n.ry0} ${rx},${n.ry0} L${rx},${n.ry1} C${mid},${n.ry1} ${mid},${n.ly1} ${nx},${n.ly1} Z`} className="k-ribbon" style={{ animationDelay: `${i * 140}ms` }} fill={n.color} fillOpacity=".2" />
          <rect x={rx} y={n.ry0} width="10" height={n.ry1 - n.ry0} rx="2.5" fill={n.color} />
          <text x={rx + 22} y={(n.ry0 + n.ry1) / 2 - 3} fontFamily={FONT} fontSize="13" fontWeight="600" fill={T.ink}>{n.label}</text>
          <text x={rx + 22} y={(n.ry0 + n.ry1) / 2 + 14} fontFamily={FONT} fontSize="12" fill={T.dim}>{fmt(n.value)}, {Math.round((n.value / total) * 100)}%</text>
        </g>
      ))}
    </svg>
  );
};
const QR = ({ seed = 7, size = 112 }) => {
  const n = 21, cells = [];
  const finder = (r, c) => {
    for (const [zr, zc] of [[0, 0], [0, 14], [14, 0]]) {
      const a = r - zr, b = c - zc;
      if (a >= -1 && a <= 7 && b >= -1 && b <= 7) {
        if (a < 0 || b < 0 || a > 6 || b > 6) return 0;
        return a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4) ? 1 : 0;
      }
    }
    return null;
  };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const f = finder(r, c);
    const on = f !== null ? f : (((Math.sin((r * n + c + 1) * seed * 12.9898) * 43758.5453) % 1) + 1) % 1 > 0.5;
    if (on) cells.push(<rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" />);
  }
  return <svg viewBox="0 0 21 21" width={size} height={size} shapeRendering="crispEdges" fill={T.night} role="img" aria-label="Gate pass QR code">{cells}</svg>;
};

/* ------------------------------------------------------------ shared UI */
const Needs = ({ items, title = "Needs you" }) => {
  const { toast } = useApp();
  const [gone, setGone] = useState([]);
  const [leaving, setLeaving] = useState([]);
  const left = items.filter((i) => !gone.includes(i.id));
  const live = left.filter((i) => !leaving.includes(i.id)).length;
  const act = (it, a) => {
    toast(a.done);
    if (a.keep) { a.fn && a.fn(); return; }
    setLeaving((l) => [...l, it.id]);
    setTimeout(() => { setGone((g) => [...g, it.id]); a.fn && a.fn(); }, 320);
  };
  return (
    <Panel>
      <PanelHead title={title} note={live ? plural(live, "thing to handle", "things to handle") : "You're all caught up"} />
      {left.length === 0 ? (
        <p className="k-rise" style={t(13.5, 400, T.dim)}>Nothing needs you right now. New requests and alerts will show up here.</p>
      ) : (
        <div className="k-stag">
          {left.map((it, i) => (
            <div key={it.id} className={cx("k-collapse", leaving.includes(it.id) && "is-gone")}>
              <div>
                <div className="flex gap-3 py-3.5" style={{ borderTop: i ? `1px solid ${T.line}` : "none" }}>
                  <Lead icon={it.icon} tone={it.tone} />
                  <div className="flex-1 min-w-0">
                    <div style={t(13.5, 600, T.ink)}>{it.title}</div>
                    <div style={t(12.5, 400, T.dim)} className="mt-0.5">{it.detail}</div>
                    <div className="flex flex-wrap gap-2 mt-2.5">{it.actions.map((a, j) => <Btn key={a.label} sm kind={j === 0 ? "ink" : "line"} disabled={leaving.includes(it.id)} onClick={() => act(it, a)}>{a.label}</Btn>)}</div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
};
const Product = ({ it, onBuy, onOpen, mine }) => {
  const C = CAT[it.cat], I = C.icon;
  return (
    <article className="k-lift" style={{ background: T.paper, borderRadius: 20, overflow: "hidden" }}>
      <button onClick={onOpen} disabled={!onOpen} aria-label={`Open ${it.t}`} className="k-btn w-full relative flex items-center justify-center" style={{ background: C.bg, aspectRatio: "4 / 3", cursor: onOpen ? "pointer" : "default" }}>
        <I size={40} color="rgba(26,27,36,.18)" className="k-zoom" />
        <span className="absolute left-3 top-3"><Chip tone="paper">{it.c}</Chip></span>
      </button>
      <div className="p-4">
        <div style={t(13.5, 600, T.ink)} className="truncate">{it.t}</div>
        <div style={t(12, 400, T.dim)} className="truncate">{mine ? `${it.views || 0} views, ${it.saves || 0} saves` : `${it.seller}, ${it.area}`}</div>
        <div className="flex items-center justify-between mt-3 gap-2">
          <span style={{ ...t(15, 600, T.ink), ...num }}>{fmt(it.p)}</span>
          {mine ? <Chip tone="ok">For sale</Chip> : <Btn sm onClick={onBuy}>Buy</Btn>}
        </div>
      </div>
    </article>
  );
};

const RepairsScreen = () => {
  const { toast, live, fail, role } = useApp();
  const [stage, setStage] = useState(0);
  const [triage, setTriage] = useState(null);
  const [checking, setChecking] = useState(false);
  const URGENCY = { today: "Today", this_week: "This week", this_month: "This month" };
  const TRADE = { plumber: "A plumber", electrician: "An electrician", carpenter: "A carpenter", painter: "A painter", general: "A general fundi" };
  const unitId = role === "tenant" ? live?.tenant?.unit?.id : live?.homeowner?.units?.[0]?.uid;
  const check = async () => {
    if (!live) { setStage(1); return; }
    setChecking(true);
    try { setTriage(await api.triage(text)); setStage(1); } catch (e) { fail(e); } finally { setChecking(false); }
  };
  const [text, setText] = useState("Kitchen tap keeps dripping even when it's fully closed");
  const [reqs, setReqs] = useState([
    { id: 1, t: "Bedroom socket sparks when used", who: "Electrician, Peter M.", at: 1, when: "Reported 2 days ago" },
    { id: 2, t: "Repaint living room wall", who: "Estate painters", at: 3, when: "Fixed on 2 September" },
  ]);
  const open = reqs.filter((r) => r.at < 3).length;
  const book = async () => {
    if (live) {
      if (!unitId) { fail(new Error("We couldn't find a home on your account to report this for.")); return; }
      try { await api.createRepair({ unitId, description: text, triage: triage ?? undefined }); } catch (e) { fail(e); return; }
      setReqs((r) => [{ id: Date.now(), t: text.slice(0, 48), who: "Waiting for the estate to assign someone", at: 0, when: "Reported just now" }, ...r]);
      setStage(0); setText(""); setTriage(null); toast("Repair reported to the estate");
      return;
    }
    setReqs((r) => [{ id: Date.now(), t: text.slice(0, 48) || "Kitchen tap", who: "Plumber, David K.", at: 1, when: "Booked for tomorrow, 10 AM" }, ...r]);
    setStage(0); setText(""); toast("Repair booked for tomorrow, 10 AM");
  };
  return (
    <div className="space-y-6">
      <Title sub="Describe what's wrong and add a photo. Keja works out how urgent it is, what it might cost and who should fix it.">
        {open ? `${plural(open, "repair", "repairs")} in progress.` : "No repairs in progress."}
      </Title>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3" pad={24}>
          <PanelHead title="Report something" />
          <Field label="What's wrong?" area value={text} onChange={(v) => { setText(v); setStage(0); }} placeholder="For example, the bathroom light flickers" />
          <div className="grid grid-cols-3 gap-3 mt-3"><Drop label="Photo" done /><Drop label="Photo" /><Drop label="Video" /></div>
          {stage === 0 ? (
            <div className="mt-5"><Btn kind="ai" icon={Sparkles} disabled={!text.trim() || checking} onClick={check}>{checking ? "Checking…" : "Check what's wrong"}</Btn></div>
          ) : (
            <div className="mt-5 p-4 k-rise" style={{ background: T.jacSoft, borderRadius: 18 }}>
              <div style={t(12.5, 600, T.jac)} className="flex items-center gap-1.5"><Sparkles size={14} /> Keja's read</div>
              <p style={t(14.5, 500, T.ink)} className="mt-1.5">{triage ? triage.summary : "Probably a worn tap cartridge. It isn't urgent, but fix it this week: a steady drip wastes about 20 litres a day."}</p>
              {triage?.safety_note && <p style={t(13, 600, T.murram)} className="mt-2">{triage.safety_note}</p>}
              <div className="grid grid-cols-3 gap-3 mt-4">
                {(triage ? [["Urgency", URGENCY[triage.urgency]], ["Likely cost", `KES ${kes(triage.cost_low_kes)} to ${kes(triage.cost_high_kes)}`], ["Best fit", TRADE[triage.trade]]] : [["Urgency", "This week"], ["Likely cost", "KES 1,500 to 2,500"], ["Best fit", "Estate plumber"]]).map(([a, b]) => (
                  <div key={a}><div style={t(12, 500, T.dim)}>{a}</div><div style={t(13.5, 600, T.ink)}>{b}</div></div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mt-4"><Btn onClick={book}>{live ? "Send to the estate" : "Book David, tomorrow 10 AM"}</Btn><Btn kind="line" onClick={() => setStage(0)}>Edit description</Btn></div>
            </div>
          )}
        </Panel>
        <Panel className="lg:col-span-2">
          <PanelHead title="Your repairs" />
          {reqs.map((r, i) => (
            <div key={r.id} className="py-3.5" style={{ borderTop: i ? `1px solid ${T.line}` : "none" }}>
              <div style={t(13.5, 600, T.ink)}>{r.t}</div>
              <div style={t(12, 400, T.dim)}>{r.who}. {r.when}</div>
              <Steps steps={["Reported", "Assigned", "On the way", "Fixed"]} at={r.at} />
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
};

const MarketScreen = () => {
  const { listings, open, me } = useApp();
  const mine = listings.filter((l) => l.mine ?? l.seller === me);
  return (
    <div className="space-y-6">
      <Title sub="Sell things you no longer need, to neighbours and to anyone shopping on MKeja." action={<Btn icon={Plus} onClick={() => open("list")}>Sell an item</Btn>}>
        {mine.length ? `You have ${plural(mine.length, "item", "items")} for sale.` : "You're not selling anything yet."}
      </Title>
      {mine.length ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 k-stag">{mine.map((it) => <Product key={it.id} it={it} mine />)}</div>
      ) : (
        <Panel><p style={t(13.5, 400, T.dim)}>Add a photo and a price. Keja suggests a fair price from similar items sold nearby.</p></Panel>
      )}
      <Needs title="Buyers waiting on you" items={me === "Grace N." ? [
        { id: "q1", icon: Store, tone: "info", title: "Question about the dining set", detail: "Wanjiku M. asked: do the chairs come with cushions?", actions: [{ label: "Reply yes", done: "Reply sent" }, { label: "Open chat", done: "Chat opened" }] },
      ] : [
        { id: "o1", icon: Package, tone: "ok", title: "Study desk sold for KES 8,000", detail: "Paid by M-Pesa. Kevin will pick it up from B-04 today.", actions: [{ label: "Confirm pickup time", done: "Pickup confirmed for 5 PM" }, { label: "Message buyer", done: "Chat opened" }] },
        { id: "q2", icon: Store, tone: "info", title: "Question about the microwave", detail: "Amina H. asked: is it still available this weekend?", actions: [{ label: "Reply yes", done: "Reply sent" }, { label: "Open chat", done: "Chat opened" }] },
      ]} />
    </div>
  );
};

const Account = ({ who }) => {
  const { toast } = useApp();
  const [prefs, setPrefs] = useState({ remind: true, arrive: true, weekly: false });
  const P = {
    tenant: ["Faith Adhiambo", "0712 345 678", "faith@example.com", "Kilimani Heights, B-04"],
    homeowner: ["Grace Njoroge", "0722 118 440", "grace@example.com", "Riverside Villas, C-05"],
    buyer: ["John Mutua", "0745 998 001", "john@example.com", "Nairobi"],
  }[who];
  const docs = {
    tenant: [["Lease agreement", "Signed 1 March 2026", "ok"], ["National ID", "Checked", "ok"], ["KRA PIN", "Checked", "ok"]],
    homeowner: [["Title deed", "Checked", "ok"], ["National ID", "Checked", "ok"], ["Management agreement", "Needs your signature", "due"]],
    buyer: [["National ID", "Optional, speeds up delivery", "neutral"]],
  }[who];
  return (
    <div className="space-y-6">
      <Title sub={P[3]}>{P[0]}</Title>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Panel pad={24}>
          <PanelHead title="Profile" />
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Full name" defaultValue={P[0]} /><Field label="Phone" defaultValue={P[1]} />
            <Field label="Email" defaultValue={P[2]} /><Field label="Home" defaultValue={P[3]} />
          </div>
          <div className="mt-4"><Btn onClick={() => toast("Changes saved")}>Save changes</Btn></div>
        </Panel>
        <Panel>
          <PanelHead title="Documents" note="Checked automatically when you upload them" />
          {docs.map(([a, b, tone], i) => <Item key={a} title={a} detail={b} last={i === docs.length - 1} right={<Chip tone={tone}>{tone === "ok" ? "Checked" : tone === "due" ? "To do" : "Optional"}</Chip>} />)}
        </Panel>
        {who !== "buyer" && (
          <Panel>
            <PanelHead title="Household" note="People who can use this account" action={<Btn sm kind="line" icon={Plus} onClick={() => toast("Invite sent")}>Add a person</Btn>} />
            <Item title={who === "tenant" ? "Otieno Adhiambo" : "Paul Njoroge"} detail="Full access" last right={<ChevronRight size={16} color={T.faint} />} />
          </Panel>
        )}
        <Panel>
          <PanelHead title="Notifications" />
          {[["remind", "Payment reminders", "Three days before anything is due"], ...(who === "tenant" ? [["arrive", "Visitor arrivals", "When someone you invited reaches the gate"]] : []), ["weekly", "Weekly summary", "A short email every Monday"]].map(([k, a, b], i, arr) => (
            <Item key={k} title={a} detail={b} last={i === arr.length - 1} right={<Switch label={a} on={prefs[k]} onChange={(v) => setPrefs((p) => ({ ...p, [k]: v }))} />} />
          ))}
        </Panel>
        {who === "buyer" && (
          <Panel>
            <PanelHead title="Looking for a home?" note="Browse homes to rent and apply from your account. Once your lease is signed, this account becomes a tenant account." />
            <Btn kind="line" icon={KeyRound} onClick={() => toast("Showing homes to rent")}>See homes to rent</Btn>
          </Panel>
        )}
      </div>
    </div>
  );
};

/* ================================================================ TENANT */
const TN = {};
TN.today = () => {
  const { rent, open, gate, admit, live } = useApp();
  const home = live?.tenant?.unit;
  const dueOn = live?.tenant?.rent?.dueOn ? new Date(live.tenant.rent.dueOn).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
  const waiting = gate.filter((g) => g.status === "waiting");
  return (
    <div className="space-y-6">
      <Scene>
        <div className="grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3">
            <p style={t(13.5, 500, T.nightDim)}>{home ? `${home.estate}, unit ${home.code}` : "Kilimani Heights, unit B-04"}</p>
            <h1 style={display(34, "#fff")} className="mt-2">{rent > 0 ? (dueOn ? `All calm at home. Rent is due on ${dueOn}.` : "All calm at home. Rent is due in 4 days.") : "All calm at home, and rent is paid."}</h1>
            <div className="flex flex-wrap gap-2 mt-6">
              {rent > 0 && <Btn kind="light" icon={Smartphone} onClick={() => open("pay")}>Pay {fmt(rent)}</Btn>}
              <Btn kind="onDark" icon={UserPlus} onClick={() => open("invite")}>Invite a visitor</Btn>
            </div>
          </div>
          <div className="lg:col-span-2 flex justify-center lg:justify-end"><Building mark={[2, 1]} tag={home?.code ?? "B-04"} /></div>
        </div>
        <Strip items={[[Droplets, "Water", "Normal flow"], [Zap, "Power", "38 units left"], [ShieldCheck, "Gate", waiting.length ? "Someone's waiting" : "1 guest expected"]]} />
      </Scene>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3">
          <Needs items={[
            ...waiting.map((g) => ({ id: g.id, icon: UserPlus, tone: "info", title: `A ${g.name.toLowerCase()} is at the gate`, detail: `${g.kind} for ${home?.code ?? "B-04"}. ${g.time}.`, actions: [{ label: "Let them in", done: `${g.name} let in`, fn: () => admit(g.id, true) }, { label: "Turn away", done: `${g.name} turned away`, fn: () => admit(g.id, false) }] })),
            ...(live ? [] : [{ id: "plumb", icon: Wrench, tone: "due", title: "The plumber is coming tomorrow at 10 AM", detail: "David Kamau will fix the kitchen tap. Someone needs to be home.", actions: [{ label: "I'll be home", done: "Visit confirmed" }, { label: "Reschedule", done: "Reschedule request sent" }] }]),
            ...(rent > 0 ? [{ id: "rent", icon: Wallet, tone: "due", title: dueOn ? `Rent is due on ${dueOn}` : "October rent is due on the 5th", detail: `${fmt(rent)} to ${home ? `${home.estate} management` : "Kilimani Heights Management"}`, actions: [{ label: "Pay now", keep: true, fn: () => open("pay") }] }] : []),
          ]} />
        </div>
        <div className="lg:col-span-2 space-y-6">
          <Panel>
            <PanelHead title="Utilities this month" note="12% lower than August" />
            <div className="flex items-end justify-between gap-3"><Money v={6300} size={26} /><Spark vals={[7.2, 6.8, 7.4, 7.1, 6.9, 6.3]} color={T.sage} /></div>
          </Panel>
          <Panel>
            <PanelHead title="Today at home" />
            <Timeline items={[["8:12 AM", "Water bill of KES 1,800 paid", "ok"], ["9:40 AM", "The caretaker checked the kitchen tap", "info"], ["11:04 AM", "A courier left a parcel at the gate", "neutral"]]} />
          </Panel>
        </div>
      </div>
    </div>
  );
};
TN.rent = () => {
  const { rent, open } = useApp();
  const [method, setMethod] = useState("mpesa");
  const detail = { mpesa: "We'll send a payment prompt to 0712 ••• 678.", bank: "Pay by Pesalink to Kilimani Heights Management, account ref B-04.", card: "Visa or Mastercard. A 2.5% card fee applies." }[method];
  return (
    <div className="space-y-6">
      <Title sub="Kilimani Heights, unit B-04. Your lease runs from March 2026 to February 2027.">{rent > 0 ? "October rent is due on the 5th." : "You're paid up through October."}</Title>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3" pad={24}>
          <div className="flex items-center gap-6 flex-wrap">
            <Ring pct={rent > 0 ? 87 : 100} color={rent > 0 ? T.night : T.sage}>
              <span style={display(26)}>{rent > 0 ? "4" : <Check size={28} color={T.sage} />}</span>
              <span style={t(12, 500, T.dim)}>{rent > 0 ? "days left" : "Paid"}</span>
            </Ring>
            <div>
              <div style={t(12.5, 500, T.dim)}>{rent > 0 ? "Amount due" : "Next rent"}</div>
              <div className="mt-1"><Money v={rent || 45000} size={34} /></div>
              <div style={t(12.5, 400, T.dim)} className="mt-1">{rent > 0 ? "Rent only. Water is billed separately." : "Due on 5 November"}</div>
            </div>
          </div>
          <div className="mt-6"><Seg label="Payment method" value={method} onChange={setMethod} options={[["mpesa", "M-Pesa"], ["bank", "Bank"], ["card", "Card"]]} /></div>
          <p style={t(13, 400, T.dim)} className="mt-3">{detail}</p>
          <div className="mt-5"><Btn full disabled={!rent} icon={Smartphone} onClick={() => open("pay")}>{rent ? `Pay ${fmt(rent)}` : "Nothing to pay"}</Btn></div>
        </Panel>
        <Panel className="lg:col-span-2" pad={24}>
          <PanelHead title="On-time record" note="6 of your last 7 payments were on time" />
          <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(12, 1fr)" }}>
            {[["M", "on"], ["A", "on"], ["M", "on"], ["J", "late"], ["J", "on"], ["A", "on"], ["S", "on"], ["O", rent ? "next" : "on"], ["N", "future"], ["D", "future"], ["J", "future"], ["F", "future"]].map(([m, s], i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span title={s} className="k-pop" style={{ animationDelay: `${300 + i * 45}ms`, width: "100%", aspectRatio: "1", borderRadius: 6, background: s === "on" ? T.sage : s === "late" ? T.light : "transparent", boxShadow: s === "next" ? `inset 0 0 0 1.5px ${T.night}` : s === "future" ? `inset 0 0 0 1px ${T.line}` : "none" }} />
                <span style={t(10.5, 500, T.dim)}>{m}</span>
              </div>
            ))}
          </div>
          <div className="mt-6 flex justify-between" style={t(12.5, 500, T.dim)}><span>Lease</span><span style={t(12.5, 600, T.ink)}>Month 7 of 12</span></div>
          <div className="mt-2"><Bar pct={58} /></div>
        </Panel>
      </div>
      <Panel>
        <PanelHead title="Payment history" action={<Btn sm kind="line" icon={Download}>Receipts</Btn>} />
        {[["September rent", "Paid 1 September by M-Pesa", 45000], ["August rent", "Paid 3 August by M-Pesa", 45000], ["Water", "Paid 28 August by M-Pesa", 1800]].map(([a, b, v], i) => (
          <Item key={a} lead={<Lead icon={Check} tone="ok" />} title={a} detail={b} last={i === 2} right={<span style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(v)}</span>} />
        ))}
      </Panel>
    </div>
  );
};
TN.visitors = () => {
  const { passes, setPasses, gate, admit, gateLog, open, toast, live, fail } = useApp();
  const waiting = gate.filter((g) => g.status === "waiting");
  const front = passes[0];
  const title = passes.length ? `${plural(passes.length, "pass", "passes")} active${waiting.length ? `, and someone is at the gate.` : "."}` : "No visitors expected.";
  return (
    <div className="space-y-6">
      <Title sub="Share a code or QR with anyone you invite. The gate checks it and tells you when they arrive." action={<Btn icon={UserPlus} onClick={() => open("invite")}>Invite someone</Btn>}>{title}</Title>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3">
          {!front ? (
            <Panel pad={24}><p style={t(13.5, 400, T.dim)}>Invite someone and their pass will appear here, ready to share by SMS or WhatsApp.</p></Panel>
          ) : (
            <div>
              {passes.slice(1).reverse().map((p) => (
                <button key={p.id} onClick={() => setPasses([p, ...passes.filter((x) => x.id !== p.id)])} aria-label={`Show pass for ${p.name}`}
                  className="k-btn k-peek w-full text-left flex items-center justify-between gap-3 px-6"
                  style={{ background: KIND[p.kind].bg, borderRadius: "22px 22px 0 0", height: 60, marginBottom: -18, paddingBottom: 18 }}>
                  <span style={t(13.5, 600, "#fff")}>{p.name}</span><span style={t(12, 500, T.nightDim)}>{p.when}</span>
                </button>
              ))}
              <div className="p-6 relative k-rise" key={front.id} style={{ background: KIND[front.kind].bg, borderRadius: 22, boxShadow: "0 24px 40px -24px rgba(20,21,40,.7)" }}>
                <div className="flex items-center justify-between gap-3">
                  <Chip tone="dark">{React.createElement(KIND[front.kind].icon, { size: 12 })} {front.kind}</Chip>
                  <button className="k-btn" onClick={() => { setPasses(passes.slice(1)); toast("Pass cancelled"); if (live) api.cancelPass(front.id).catch(fail); }} style={t(12.5, 600, T.nightDim)}>Cancel pass</button>
                </div>
                <div className="flex items-end justify-between gap-5 mt-5 flex-wrap">
                  <div>
                    <div style={display(26, "#fff")}>{front.name}</div>
                    <div style={t(13, 500, T.nightDim)} className="mt-1">{front.when}</div>
                    <div style={t(12, 500, T.nightDim)} className="mt-5">Gate code</div>
                    <div style={{ ...display(34, T.light), letterSpacing: "0.3em", ...num }}>{front.code}</div>
                  </div>
                  <div style={{ background: "#fff", borderRadius: 16, padding: 10 }}><QR seed={Number(front.code)} size={104} /></div>
                </div>
                <div className="flex flex-wrap gap-2 mt-6">
                  <Btn kind="light" sm icon={Share2} onClick={() => toast(`Pass shared with ${front.name}`)}>Share pass</Btn>
                  <Btn kind="onDark" sm icon={Copy} onClick={() => toast("Code copied")}>Copy code</Btn>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="lg:col-span-2 space-y-6">
          {waiting.length > 0 && (
            <Panel style={{ boxShadow: `inset 0 0 0 2px ${T.light}` }}>
              <PanelHead title="At the gate now" />
              {waiting.map((g) => (
                <div key={g.id}>
                  <div style={t(14, 600, T.ink)}>{g.name}</div><div style={t(12.5, 400, T.dim)}>{g.kind}. {g.time}.</div>
                  <div className="flex gap-2 mt-3"><Btn sm onClick={() => { admit(g.id, true); toast(`${g.name} let in`); }}>Let them in</Btn><Btn sm kind="line" onClick={() => { admit(g.id, false); toast(`${g.name} turned away`); }}>Turn away</Btn></div>
                </div>
              ))}
            </Panel>
          )}
          <Panel>
            <PanelHead title="Quick invite" note="Pick a type and the time window fills in for you" />
            <div className="grid grid-cols-4 gap-2">
              {Object.entries(KIND).map(([k, v]) => (
                <button key={k} onClick={() => open("invite", { kind: k })} className="k-btn flex flex-col items-center gap-2 py-3" style={{ borderRadius: 16, background: T.sunk }}>
                  {React.createElement(v.icon, { size: 19, color: T.ink })}<span style={t(12, 500, T.ink2)}>{k}</span>
                </button>
              ))}
            </div>
          </Panel>
          <Panel><PanelHead title="Gate log" /><Timeline items={gateLog} /></Panel>
        </div>
      </div>
    </div>
  );
};
TN.fix = RepairsScreen;
TN.services = () => {
  const { toast, open } = useApp();
  const [tab, setTab] = useState("pets");
  return (
    <div className="space-y-6">
      <Title sub="Pay for utilities, book help around the house, and register pets with the estate.">Home services</Title>
      <Seg label="Service type" value={tab} onChange={setTab} options={[["utilities", "Utilities"], ["help", "Home help"], ["pets", "Pets"]]} />
      <div key={tab} className="k-page">
      {tab === "utilities" && (
        <Panel>
          {[[Droplets, "Water", "Meter 22871, due 10 October", "Pay KES 1,800", "info"], [Zap, "Electricity tokens", "38 units left, about 5 days", "Buy tokens", "due"], [Trash2, "Garbage collection", "Paid to December", null, "ok"], [Wifi, "Internet", "Fibre 20 Mbps, renews 14 October", "Pay KES 2,999", "neutral"]].map(([I, a, b, cta, tone], i) => (
            <Item key={a} lead={<Lead icon={I} tone={tone} />} title={a} detail={b} last={i === 3} right={cta ? <Btn sm kind="line" onClick={() => toast(`${a} paid`)}>{cta}</Btn> : <Chip tone="ok">Paid</Chip>} />
          ))}
        </Panel>
      )}
      {tab === "help" && (
        <Panel>
          {[["Cleaning", "Vetted cleaners, from KES 1,500"], ["Fumigation", "Whole unit, from KES 3,000"], ["Laundry pickup", "KES 150 per kilo, back in 48 hours"], ["Movers", "Get a quote in about 10 minutes"]].map(([a, b], i) => (
            <Item key={a} lead={<Lead icon={Sparkles} tone="neutral" />} title={a} detail={b} last={i === 3} right={<Btn sm onClick={() => toast(`${a} booked`)}>Book</Btn>} />
          ))}
        </Panel>
      )}
      {tab === "pets" && (
        <div className="grid lg:grid-cols-5 gap-6 items-start">
          <Panel className="lg:col-span-3" pad={24}>
            <PanelHead title="Simba, dog" note="Approved by the estate on 14 March" action={<Chip tone="ok">Approved</Chip>} />
            {[["Vaccination certificate", "Checked, valid to March 2027"], ["Vet health certificate", "Checked"], ["Owner ID", "Checked"], ["Estate pet rules", "Signed 12 March"]].map(([a, b], i) => (
              <Item key={a} lead={<Lead icon={Check} tone="ok" />} title={a} detail={b} last={i === 3} />
            ))}
          </Panel>
          <Panel className="lg:col-span-2" pad={24}>
            <PanelHead title="Register another pet" note="You'll need a vaccination certificate, a vet certificate and a photo. Keja checks the dates and details as you upload." />
            <Btn icon={PawPrint} onClick={() => open("pet")}>Register a pet</Btn>
          </Panel>
        </div>
      )}
      </div>
    </div>
  );
};
TN.market = MarketScreen;
TN.account = () => <Account who="tenant" />;

/* ============================================================= HOMEOWNER */
const HO = {};
HO.today = () => {
  const { units, open, go, listUnit, scPaid, live } = useApp();
  const [view, setView] = useState("rentals");
  const P = portfolio(units);
  return (
    <div className="space-y-6">
      <Seg label="View" value={view} onChange={setView} options={[["home", "My home"], ["rentals", `My rentals (${units.length})`]]} />
      <div key={view} className="k-page space-y-6">
      {view === "home" ? (
        <>
          <Scene>
            <div className="grid lg:grid-cols-5 gap-6 items-center">
              <div className="lg:col-span-3">
                <p style={t(13.5, 500, T.nightDim)}>Riverside Villas, unit C-05</p>
                <h1 style={display(34, "#fff")} className="mt-2">{scPaid ? "Your home is in good shape, and everything is paid." : "Your home is in good shape. Service charge is due on the 5th."}</h1>
                <div className="flex flex-wrap gap-2 mt-6">
                  {!scPaid && <Btn kind="light" icon={Smartphone} onClick={() => open("pay", { amount: 18000, what: "Q4 service charge", to: "Riverside Villas Management", kind: "sc" })}>Pay KES 18,000</Btn>}
                  <Btn kind="onDark" icon={Wrench} onClick={() => go("fix")}>Report a repair</Btn>
                </div>
              </div>
              <div className="lg:col-span-2 flex justify-center lg:justify-end"><Building mark={[1, 2]} tag="C-05" /></div>
            </div>
            <Strip items={[[Droplets, "Water", "Up 8% this month"], [Zap, "Power", "KES 3,200 so far"], [Users, "Estate", "AGM on 12 Oct"]]} />
          </Scene>
          <div className="grid lg:grid-cols-5 gap-6 items-start">
            <div className="lg:col-span-3">
              <Needs items={[
                ...(scPaid ? [] : [{ id: "inv", icon: Receipt, tone: "due", title: "Your Q4 service charge invoice is ready", detail: "KES 18,000 to Riverside Villas Management, due 5 October", actions: [{ label: "Pay now", keep: true, fn: () => open("pay", { amount: 18000, what: "Q4 service charge", to: "Riverside Villas Management", kind: "sc" }) }, { label: "See breakdown", keep: true, fn: () => go("charges") }] }]),
                { id: "agm", icon: Users, tone: "info", title: "Estate AGM on Saturday 12 October", detail: "The agenda covers the security budget and repainting block C.", actions: [{ label: "I'll attend", done: "Attendance confirmed" }, { label: "Send a proxy", done: "Proxy form sent to your email" }] },
                { id: "lift", icon: Wrench, tone: "neutral", title: "Lift servicing on Thursday, 9 AM to noon", detail: "The block C lift will be off. The stairs and goods lift stay open.", actions: [{ label: "Got it" }] },
              ]} />
            </div>
            <div className="lg:col-span-2 space-y-6">
              <Panel><PanelHead title="Utilities this month" note="Water is up 8% on August" /><div className="flex items-end justify-between gap-3"><Money v={7200} size={26} /><Spark vals={[6.1, 6.4, 6.2, 6.6, 6.7, 7.2]} color={T.murram} /></div></Panel>
              <Panel><PanelHead title="Around the estate" /><Timeline items={[["7:30 AM", "Water meter read, 14.2 m³ so far this month", "info"], ["10:15 AM", "Guard shift changed at gate B", "neutral"], ["Yesterday", "Water bill of KES 2,100 paid", "ok"]]} /></Panel>
            </div>
          </div>
        </>
      ) : (
        <>
          <Scene>
            <div className="grid lg:grid-cols-5 gap-6 items-end">
              <div className="lg:col-span-2">
                <p style={t(13.5, 500, T.nightDim)}>Rental income, September</p>
                <h1 style={display(32, "#fff")} className="mt-2">Your {plural(units.length, "rental", "rentals")} earned {fmt(P.net)} after costs.</h1>
                <p style={t(13.5, 400, T.nightDim)} className="mt-3">{P.occ} of {P.n} let. {P.yld.toFixed(1)}% net yield on today's value.</p>
                <div className="mt-6"><Btn kind="light" icon={Building2} onClick={() => go("portfolio")}>Open portfolio</Btn></div>
              </div>
              <div className="lg:col-span-3"><Skyline units={units} sel={null} onPick={(id) => go("portfolio", { unit: id })} /></div>
            </div>
          </Scene>
          <div className="grid lg:grid-cols-5 gap-6 items-start">
            <div className="lg:col-span-3">
              <Needs items={[
                ...units.filter((u) => u.status === "vacant").map((u) => ({ id: "v" + u.id, icon: KeyRound, tone: "bad", title: `${u.id} has been empty for ${u.vacantDays} days`, detail: `You're missing about ${fmt(potOf(u))} a month after costs.`, actions: [{ label: "List with IHS leasing", done: `${u.id} listed with IHS leasing`, fn: () => listUnit(u.id) }, { label: "See the unit", keep: true, fn: () => go("portfolio", { unit: u.id }) }] })),
                ...(live ? [] : [{ id: "mkt", icon: HandCoins, tone: "due", title: "C-09 is let 7% below similar homes", detail: "3-bed units at Riverside go for about KES 66,300. The lease renews in 5 months.", actions: [{ label: "Plan a rent review", done: "Rent review added to the renewal" }, { label: "Dismiss" }] },
                { id: "late", icon: Clock, tone: "neutral", title: "Kevin paid September rent 3 days late", detail: "A-12. It's his second late payment this year.", actions: [{ label: "Send a friendly reminder", done: "Reminder sent to Kevin" }, { label: "Dismiss" }] }]),
              ]} />
            </div>
            <div className="lg:col-span-2 space-y-6">
              <Figures cols2 items={[["Net per month", short(P.net)], ["Net yield", `${P.yld.toFixed(1)}%`], ["Value", short(P.value)], ["Growth", `+${P.growth.toFixed(1)}%`, "since purchase", "ok"]]} />
              <Panel><PanelHead title="Payouts" note="Paid to your bank on the 3rd" /><Timeline items={[["3 October", `About ${fmt(P.net)} expected`, "due"], ["3 September", "KES 85,250 paid", "ok"], ["3 August", "KES 85,250 paid", "ok"]]} /></Panel>
            </div>
          </div>
        </>
      )}
      </div>
    </div>
  );
};
const UnitDetail = ({ u }) => {
  const { listUnit, toast } = useApp();
  if (u.status !== "occupied") {
    return (
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3" pad={24}>
          <PanelHead title="Get it let" />
          {u.status === "vacant" ? (
            <>
              <p style={t(13.5, 400, T.ink2)}>Listing with IHS leasing puts {u.id} in front of screened applicants. The fee is one month's rent, taken from the first payment.</p>
              <div className="mt-4"><Btn icon={KeyRound} onClick={() => { listUnit(u.id); toast(`${u.id} listed with IHS leasing`); }}>List with IHS leasing</Btn></div>
            </>
          ) : (
            <>
              <p style={t(13.5, 400, T.ink2)}>Listed with IHS leasing. 3 applicants have been screened, and the strongest scores 84. Viewings are on Saturday.</p>
              <Steps steps={["Listed", "Viewings", "Offer", "Signed"]} at={1} />
            </>
          )}
        </Panel>
        <Panel className="lg:col-span-2" pad={24}>
          <PanelHead title="Asking rent" />
          <Money v={u.rent} size={28} />
          <div className="mt-2"><Insight last>Similar 1-bed homes at {u.estate} let for KES 30,000 to 34,000, so this asking rent is fair.</Insight></div>
        </Panel>
      </div>
    );
  }
  return (
    <>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3" pad={24}><PanelHead title={`Where ${u.id}'s rent goes`} note="Deductions come off before your payout" /><Flow total={u.rent} parts={split(u.rent)} /></Panel>
        <Panel className="lg:col-span-2" pad={24}>
          <PanelHead title="Tenant and lease" />
          <Item lead={<Lead icon={User} />} title={u.tenant} detail={`Tenant since ${u.since}`} />
          <Item lead={<Lead icon={KeyRound} />} title={`${plural(u.leaseLeft, "month", "months")} left on the lease`} detail="12-month lease" right={<Btn sm kind="line" onClick={() => toast("Renewal offer drafted")}>Renew</Btn>} />
          <Item lead={<Lead icon={Check} tone={u.onTime === 100 ? "ok" : "due"} />} title={`Pays on time ${u.onTime}% of the time`} detail={`${fmt(u.rent)} a month by M-Pesa`} last />
        </Panel>
      </div>
      <Panel>
        <PanelHead title="Payouts" action={<Btn sm kind="line" icon={Download} onClick={() => toast("Statement downloaded")}>Statement</Btn>} />
        {["September", "August", "July"].map((m, i) => <Item key={m} lead={<Lead icon={Wallet} tone="ok" />} title={`${m} payout`} detail={`Paid on the 3rd, after ${fmt(u.rent - netOf(u))} in costs`} last={i === 2} right={<span style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(netOf(u))}</span>} />)}
      </Panel>
    </>
  );
};
HO.portfolio = () => {
  const { units, params, open, listUnit, toast, live } = useApp();
  const [sel, setSel] = useState(params.unit || "all");
  const u = units.find((x) => x.id === sel);
  const P = portfolio(units);
  const vac = units.filter((x) => x.status === "vacant");
  const head = !u ? `${plural(P.n, "home", "homes")} worth ${short(P.value)}, earning ${P.yld.toFixed(1)}% a year after costs.`
    : u.status === "occupied" ? `${u.id} brings in ${fmt(netOf(u))} a month after costs.`
    : u.status === "listed" ? `${u.id} is listed and viewings start Saturday.` : `${u.id} has been empty for ${u.vacantDays} days.`;
  const figs = !u
    ? [["Net per month", fmt(P.net), `from ${fmt(P.gross)} rent`], ["Net yield", `${P.yld.toFixed(1)}%`, `${P.potYld.toFixed(1)}% with every home let`], ["Value growth", `+${P.growth.toFixed(1)}%`, `${short(P.value - P.bought)} since purchase`, "ok"], ["Let", `${P.occ} of ${P.n}`, vac.length ? plural(vac.length, "home empty", "homes empty") : "Every home is let", vac.length ? "bad" : "ok"]]
    : [["Net per month", fmt(netOf(u)), u.status === "occupied" ? `from ${fmt(u.rent)} rent` : `asking ${fmt(u.rent)}`, u.status === "occupied" ? null : "bad"], ["Net yield", u.status === "occupied" ? `${yieldOf(u).toFixed(1)}%` : "0%", `${((potOf(u) * 12 / u.value) * 100).toFixed(1)}% when let`], ["Value", short(u.value), `bought for ${short(u.bought)}`], ["Value growth", `+${(((u.value - u.bought) / u.bought) * 100).toFixed(1)}%`, "since purchase", "ok"]];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {[["all", "All homes", null], ...units.map((x) => [x.id, x.id, x.status])].map(([k, l, s]) => {
            const on = sel === k;
            return (
              <button key={k} onClick={() => setSel(k)} aria-pressed={on} className="k-btn inline-flex items-center gap-2 px-4 py-2" style={{ borderRadius: 999, background: on ? T.night : T.paper, ...t(13, 600, on ? "#fff" : T.ink) }}>
                {s && <span style={{ width: 7, height: 7, borderRadius: 999, background: s === "occupied" ? T.sage : s === "listed" ? T.jac : T.murram }} />}{l}
              </button>
            );
          })}
        </div>
        <Btn kind="line" icon={Plus} onClick={() => open("unit")}>Add a unit</Btn>
      </div>
      <Scene>
        <div className="grid lg:grid-cols-5 gap-6 items-end">
          <div className="lg:col-span-2">
            <p style={t(13.5, 500, T.nightDim)}>{u ? `${u.estate}, ${u.beds}` : "All your rentals"}</p>
            <h1 key={sel} style={display(30, "#fff")} className="mt-2 k-rise">{head}</h1>
            <p style={t(12.5, 400, T.nightDim)} className="mt-3">Tap a building to see that home. Lit windows mean it's let.</p>
          </div>
          <div className="lg:col-span-3"><Skyline units={units} sel={sel} onPick={setSel} onAdd={() => open("unit")} /></div>
        </div>
      </Scene>
      <Figures items={figs} />
      <div key={sel} className="k-page space-y-6">
      {u ? <UnitDetail u={u} /> : (
        <>
          <div className="grid lg:grid-cols-5 gap-6 items-start">
            <Panel className="lg:col-span-3" pad={24}><PanelHead title="Where September's rent went" note="Deductions come off before your payout on the 3rd" /><Flow total={P.gross} parts={split(P.gross)} /></Panel>
            <Panel className="lg:col-span-2" pad={24}>
              <PanelHead title="Keja noticed" />
              {vac.map((x) => <Insight key={x.id} action={<Btn sm onClick={() => { listUnit(x.id); toast(`${x.id} listed with IHS leasing`); }}>List with IHS leasing</Btn>}>{x.id} has been empty {x.vacantDays} days. Letting it adds about {fmt(potOf(x))} a month.</Insight>)}
              {units.filter((x) => x.status === "listed").map((x) => <Insight key={x.id}>{x.id} is listed. 3 applicants have been screened, and the strongest scores 84.</Insight>)}
              {!live && <Insight action={<Btn sm kind="line" onClick={() => toast("Rent review added to the renewal")}>Plan a rent review</Btn>}>C-09 is let about 7% below similar 3-bed homes. A review at renewal could add about KES 4,300 a month.</Insight>}
              {!live && <Insight last>A-12's tenant has paid late twice this year. The lease has 9 months left, so there's time to see if it continues.</Insight>}
            </Panel>
          </div>
          <Panel>
            <PanelHead title="Your homes" />
            <div className="hidden sm:grid grid-cols-12 gap-3 pb-2" style={{ ...t(12, 500, T.dim), borderBottom: `1px solid ${T.line}` }}>
              <span className="col-span-4">Home</span><span className="col-span-3">Tenant</span><span className="col-span-2">Rent</span><span className="col-span-2">Net yield</span>
            </div>
            {units.map((x, i) => (
              <button key={x.id} onClick={() => setSel(x.id)} className="k-btn w-full grid grid-cols-12 gap-3 items-center py-3.5 text-left" style={{ borderBottom: i === units.length - 1 ? "none" : `1px solid ${T.line}` }}>
                <span className="col-span-7 sm:col-span-4"><span style={t(13.5, 600, T.ink)} className="block">{x.id}, {x.beds}</span><span style={t(12, 400, T.dim)}>{x.estate}</span></span>
                <span className="hidden sm:block sm:col-span-3" style={t(13, 500, x.tenant ? T.ink2 : T.murram)}>{x.tenant || (x.status === "listed" ? "Listed" : "Empty")}</span>
                <span className="hidden sm:block sm:col-span-2" style={{ ...t(13, 500, T.ink2), ...num }}>{fmt(x.rent)}</span>
                <span className="col-span-4 sm:col-span-2">{x.status === "occupied" ? <span style={{ ...t(13.5, 600, T.ink), ...num }}>{yieldOf(x).toFixed(1)}%</span> : <Chip tone={x.status === "listed" ? "ai" : "bad"}>{x.status === "listed" ? "Listed" : "Vacant"}</Chip>}</span>
                <span className="col-span-1 flex justify-end"><ChevronRight size={16} color={T.faint} /></span>
              </button>
            ))}
          </Panel>
        </>
      )}
      </div>
    </div>
  );
};
HO.charges = () => {
  const { open, scPaid, toast } = useApp();
  const parts = [["Security", 6120, T.night], ["Water", 3600, T.sky], ["Cleaning", 3240, T.sage], ["Lift", 2880, T.jac], ["Admin", 2160, T.faint]];
  return (
    <div className="space-y-6">
      <Title sub="Riverside Villas, unit C-05. Charged every quarter, with a KRA eTIMS invoice for each payment."
        action={!scPaid && <Btn icon={Smartphone} onClick={() => open("pay", { amount: 18000, what: "Q4 service charge", to: "Riverside Villas Management", kind: "sc" })}>Pay KES 18,000</Btn>}>
        {scPaid ? "Q4 service charge is paid." : "Q4 service charge is KES 18,000, due 5 October."}
      </Title>
      <Panel pad={24}>
        <PanelHead title="What it pays for" />
        <div className="flex overflow-hidden" style={{ height: 16, borderRadius: 999, gap: 3 }}>
          {parts.map(([l, v, c]) => <span key={l} style={{ width: `${(v / 18000) * 100}%`, background: c }} />)}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-5">
          {parts.map(([l, v, c]) => (
            <div key={l}><div className="flex items-center gap-1.5" style={t(12.5, 500, T.dim)}><span style={{ width: 8, height: 8, borderRadius: 999, background: c }} />{l}</div><div style={{ ...t(15, 600, T.ink), ...num }} className="mt-0.5">{fmt(v)}</div><div style={t(12, 400, T.dim)}>{Math.round((v / 18000) * 100)}%</div></div>
          ))}
        </div>
      </Panel>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3" pad={24}>
          <PanelHead title="Keja noticed" />
          <Insight>Security is up 12% on Q3 because the estate added a night guard, agreed at the last AGM.</Insight>
          <Insight>Your charge is in line with similar estates in Kileleshwa, which charge KES 16,500 to 19,000 a quarter.</Insight>
          <Insight last>Water is the fastest-growing line this year. The borehole repair on the AGM agenda should bring it down.</Insight>
        </Panel>
        <Panel className="lg:col-span-2" pad={24}>
          <PanelHead title="Statements" note="Sinking fund balance: KES 42,000" />
          {[["Q4 2026", 18000], ["Q3 2026", 18000], ["Q2 2026", 17500]].map(([q, v], i) => (
            <Item key={q} title={`${q} invoice`} detail={`${fmt(v)}, eTIMS receipt`} last={i === 2} right={<button className="k-btn p-2" aria-label={`Download ${q} invoice`} onClick={() => toast(`${q} invoice downloaded`)}><Download size={16} color={T.ink2} /></button>} />
          ))}
        </Panel>
      </div>
    </div>
  );
};
HO.payments = () => {
  const [auto, setAuto] = useState(true);
  const { toast } = useApp();
  return (
    <div className="space-y-6">
      <Title sub="Service charge, utilities and anything else you pay through MKeja.">You've paid KES 126,000 this year, all on time.</Title>
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <Panel className="lg:col-span-3">
          <PanelHead title="History" action={<Btn sm kind="line" icon={Download} onClick={() => toast("Statement downloaded")}>Statement</Btn>} />
          {[["Q3 service charge", "Paid 2 July by M-Pesa", 18000], ["Water", "Paid 28 August by M-Pesa", 2100], ["Q2 service charge", "Paid 3 April by bank", 17500], ["Water", "Paid 29 July by M-Pesa", 1900]].map(([a, b, v], i) => (
            <Item key={i} lead={<Lead icon={Check} tone="ok" />} title={a} detail={b} last={i === 3} right={<span style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(v)}</span>} />
          ))}
        </Panel>
        <div className="lg:col-span-2 space-y-6">
          <Panel>
            <PanelHead title="Pay automatically" note="Service charge is paid on the due date from your default method" action={<Switch label="Pay automatically" on={auto} onChange={(v) => { setAuto(v); toast(v ? "Automatic payments on" : "Automatic payments off"); }} />} />
          </Panel>
          <Panel>
            <PanelHead title="Payment methods" />
            {[[Smartphone, "M-Pesa", "0722 ••• 440", true], [Landmark, "Bank, Pesalink", "Equity ••• 2231"], [CreditCard, "Card", "Visa ••• 8810"]].map(([I, a, b, def], i) => (
              <Item key={a} lead={<Lead icon={I} />} title={a} detail={b} last={i === 2} right={def && <Chip tone="ok">Default</Chip>} />
            ))}
          </Panel>
        </div>
      </div>
    </div>
  );
};
HO.fix = RepairsScreen;
HO.meters = () => {
  const { toast, go } = useApp();
  return (
    <div className="space-y-6">
      <Title sub="Riverside Villas, unit C-05">Water use is up 8% this month.</Title>
      <Panel>
        {[[Droplets, "Water", "14.2 m³ so far, bill on 10 October", [5.8, 6.1, 6.0, 6.4, 6.6, 7.1], T.murram, "Pay KES 2,100", "info"], [Zap, "Electricity", "Postpaid, KES 3,200 so far", [3.4, 3.1, 3.3, 3.0, 3.2, 3.2], T.night, "Pay KES 3,200", "due"], [Trash2, "Garbage", "Paid to December", [1, 1, 1, 1, 1, 1], T.sage, null, "ok"], [Wifi, "Internet", "Fibre 40 Mbps, renews 14 October", [1, 1, 1, 1, 1, 1], T.sky, "Pay KES 3,500", "neutral"]].map(([I, a, b, v, c, cta, tone], i) => (
          <Item key={a} lead={<Lead icon={I} tone={tone} />} title={a} detail={b} last={i === 3}
            right={<div className="flex items-center gap-4"><span className="hidden sm:block"><Spark vals={v} color={c} w={90} h={30} /></span>{cta ? <Btn sm kind="line" onClick={() => toast(`${a} paid`)}>{cta}</Btn> : <Chip tone="ok">Paid</Chip>}</div>} />
        ))}
      </Panel>
      <Panel pad={24}>
        <PanelHead title="Keja noticed" />
        <Insight last action={<Btn sm onClick={() => go("fix")}>Report a repair</Btn>}>Water runs at around 2 AM most nights, when nobody should be using it. That usually means a leaking toilet cistern. The guest toilet is the likeliest.</Insight>
      </Panel>
    </div>
  );
};
HO.market = MarketScreen;
HO.account = () => <Account who="homeowner" />;

/* =================================================================== IHS */
/* The operator works through volume, so this role trades scenes for density:
   a one-line ticker, one-row estate strips, and a work queue with a detail
   pane beside it. Same lit-window colours, a fraction of the space. */
const IH = {};
const HEATL = { paid: T.light, due: "#F4E3B0", late: T.murram, vacant: "transparent" };
const HEAT_LABEL = { paid: "Paid", due: "Due", late: "Behind", vacant: "Empty" };
const TYPE_ICON = { Arrears: HandCoins, Repairs: Wrench, Leasing: KeyRound };
const SEV_TONE = { bad: "bad", due: "due", ai: "ai", ok: "ok" };
const estStats = (e) => {
  const n = e.units.length, c = (k) => e.units.filter((s) => s === k).length;
  const vac = c("vacant");
  return { n, paid: c("paid"), late: c("late"), vac, let: Math.round(((n - vac) / n) * 100) };
};
const Ticker = ({ items }) => (
  <div className="flex overflow-x-auto k-noscroll" style={{ background: T.paper, borderRadius: 18 }}>
    {items.map(([label, value, note, tone], i) => (
      <div key={label} className="px-5 py-3.5 shrink-0" style={{ borderLeft: i ? `1px solid ${T.line}` : "none", flex: "1 0 150px" }}>
        <div style={t(12, 500, T.dim)} className="whitespace-nowrap">{label}</div>
        <div className="flex items-baseline gap-2 mt-0.5 whitespace-nowrap">
          <span style={{ ...display(19), ...num }}><AnimNum text={value} /></span>
          {note && <span style={t(11.5, 500, tone === "bad" ? T.murram : tone === "ok" ? T.sage : T.dim)}>{note}</span>}
        </div>
      </div>
    ))}
  </div>
);
const Dots = ({ units, size = 9, gap = 3, delay = 0 }) => (
  <div className="flex flex-wrap" style={{ gap }}>
    {units.map((s, i) => (
      <span key={i} title={HEAT_LABEL[s]} className="k-pop" style={{ animationDelay: `${delay + i * 16}ms`, width: size, height: size, borderRadius: 2.5, background: HEATL[s], boxShadow: s === "vacant" ? `inset 0 0 0 1.5px ${T.line}` : "none" }} />
    ))}
  </div>
);
const DotLegend = () => (
  <div className="flex flex-wrap gap-x-3.5 gap-y-1">
    {Object.keys(HEATL).map((k) => (
      <span key={k} className="inline-flex items-center gap-1.5" style={t(11.5, 500, T.dim)}>
        <span style={{ width: 8, height: 8, borderRadius: 2.5, background: HEATL[k], boxShadow: k === "vacant" ? `inset 0 0 0 1.5px ${T.line}` : "none" }} />{HEAT_LABEL[k]}
      </span>
    ))}
  </div>
);
const OpsHead = ({ title, sub, action }) => (
  <header className="flex items-end justify-between gap-4 flex-wrap">
    <div><h1 style={display(24)}>{title}</h1>{sub && <p style={t(13, 400, T.dim)} className="mt-1">{sub}</p>}</div>
    {action}
  </header>
);
const StageDots = ({ at, steps }) => (
  <span className="inline-flex items-center gap-1">
    {steps.map((s, i) => <span key={s} title={s} style={{ width: i === at ? 16 : 6, height: 6, borderRadius: 999, background: i <= at ? T.night : T.line, transition: "width .4s cubic-bezier(.2,.8,.2,1), background-color .4s" }} />)}
  </span>
);

const QUEUE0 = [
  { id: "q1", type: "Arrears", sev: "bad", title: "A-11 is two months behind", sub: "Kilimani Heights, tenant Brian Otieno", age: "38 days",
    facts: [["Owed", "KES 76,000"], ["Last payment", "14 July"], ["Reversals", "2 in August"], ["Lease ends", "March 2027"]],
    note: "Tenants with two reversed payments usually respond better to a payment plan than to a formal notice.",
    history: [["Today", "Flagged as high risk for October", "ai"], ["2 September", "SMS reminder sent", "neutral"], ["18 August", "M-Pesa payment reversed", "bad"]],
    actions: [["Offer a payment plan", "Payment plan offered to Brian"], ["Send a notice", "Notice sent by SMS and email"], ["Call the tenant", "Call logged against A-11"]] },
  { id: "q2", type: "Repairs", sev: "bad", title: "The Riverside lift service is 6 days overdue", sub: "Riverside Villas, block C", age: "6 days",
    facts: [["Last service", "3 June"], ["Required", "Every quarter"], ["Usual vendor", "Liftline Services"], ["Quote", "KES 24,000"]],
    note: "Insurance cover for the lift lapses if the service is more than 30 days late.",
    history: [["Today", "Block C residents told about Thursday downtime", "info"], ["24 September", "Service date missed", "bad"]],
    actions: [["Book Thursday, 9 AM", "Lift service booked for Thursday"], ["Get other quotes", "Quote requests sent to 3 vendors"]] },
  { id: "q3", type: "Arrears", sev: "due", title: "D-07 is 12 days late", sub: "Kilimani Heights, tenant Esther Wairimu", age: "12 days",
    facts: [["Owed", "KES 38,000"], ["Late this year", "3 times"], ["Usually pays", "Around the 15th"], ["Lease ends", "June 2027"]],
    history: [["19 September", "Reminder sent", "neutral"], ["15 August", "Paid 9 days late", "due"]],
    actions: [["Send a reminder", "Reminder sent to Esther"], ["Call the tenant", "Call logged against D-07"]] },
  { id: "q4", type: "Leasing", sev: "ai", title: "An owner listed G-02 at Ngong View", sub: "Grace Njoroge, 1 bed, asking KES 32,000", age: "Today",
    facts: [["Applicants", "3 screened"], ["Best score", "84"], ["Asking rent", "KES 32,000"], ["Fee", "One month's rent"]],
    note: "Wambui Kariuki scores 84 and can move in on 15 October.",
    history: [["Today", "Listed by the owner", "ai"]],
    actions: [["Open in leasing", "", "leasing"], ["Book viewings on Saturday", "Viewings booked for Saturday"]] },
  { id: "q5", type: "Repairs", sev: "due", title: "The borehole pump is losing pressure", sub: "Riverside Villas", age: "4 days",
    facts: [["Reported by", "Caretaker"], ["Affects", "12 homes"], ["Quote", "KES 42,000"], ["Budget left", "KES 180,000"]],
    history: [["26 September", "Quote received from Maji Pumps", "info"], ["25 September", "Low pressure reported", "due"]],
    actions: [["Approve the repair", "Borehole repair approved"], ["Book an inspection", "Inspection booked for Friday"]] },
  { id: "q6", type: "Arrears", sev: "due", title: "N-02 asked for a payment plan", sub: "Ngong View, tenant Samuel Kiprono", age: "2 days",
    facts: [["Owed", "KES 40,000"], ["Asked for", "2 instalments"], ["Paid on time", "8 of 8 months"], ["Lease ends", "January 2027"]],
    note: "Samuel has paid on time every month until now, so a short plan carries little risk.",
    history: [["27 September", "Asked for a payment plan in the app", "info"]],
    actions: [["Approve 2 instalments", "Plan approved and Samuel notified"], ["Suggest another plan", "Counter-offer sent"]] },
  { id: "q7", type: "Leasing", sev: "ok", title: "Lilian Chebet's offer expires tomorrow", sub: "B-09, Kilimani Heights, score 91", age: "1 day",
    facts: [["Rent", "KES 45,000"], ["Deposit", "KES 90,000"], ["Move-in", "1 October"], ["Score", "91"]],
    history: [["25 September", "Offer sent", "ok"], ["23 September", "Viewing completed", "neutral"]],
    actions: [["Send a reminder", "Reminder sent to Lilian"], ["Extend by 3 days", "Offer extended to Friday"]] },
];

IH.today = () => {
  const { go, toast, live, fail } = useApp();
  const S = live?.ops?.summary;
  const [queue, setQueue] = useState(live ? (live.ops?.queue ?? []) : QUEUE0);
  const [filter, setFilter] = useState("all");
  const [selId, setSelId] = useState((live ? (live.ops?.queue ?? []) : QUEUE0)[0]?.id ?? null);
  const [leaving, setLeaving] = useState(null);
  const inF = (q, f) => f === "all" || q.type === f;
  const shown = queue.filter((q) => inF(q, filter));
  const sel = shown.find((q) => q.id === selId) || shown[0];
  const count = (f) => queue.filter((q) => inF(q, f)).length;
  const pickFilter = (f) => { setFilter(f); const v = queue.filter((q) => inF(q, f)); setSelId(v[0] ? v[0].id : null); };
  const resolve = (q, [, done, to, call]) => {
    if (to) { go(to); return; }
    if (call && live) api.run(call).catch(fail);
    toast(done);
    setLeaving(q.id);
    setTimeout(() => {
      const rest = queue.filter((x) => x.id !== q.id);
      const vis = rest.filter((x) => inF(x, filter));
      setQueue(rest); setSelId(vis[0] ? vis[0].id : null); setLeaving(null);
    }, 330);
  };
  return (
    <div className="space-y-5">
      <OpsHead title={S ? `Collections are at ${S.pct}% this month.` : "Collections are at 87% with 5 days to go."} sub={S ? `Across ${plural(S.estates, "estate", "estates")} and ${plural(S.homes, "home", "homes")}` : "September, across 3 estates and 54 homes"} action={<Btn sm kind="line" icon={Download} onClick={() => toast("Report exported")}>Export</Btn>} />
      <Ticker items={S
        ? [["Collected", short(S.collectedKes), `${S.pct}%`], ["Behind on rent", short(S.behindKes), plural(S.behindHomes, "home", "homes"), S.behindHomes ? "bad" : "ok"], ["Let", `${S.letPct}%`], ["Open repairs", String(S.openRepairs)], ["In leasing", String((live.ops.applications ?? []).filter((a) => a.st < 3).length), "applicants"]]
        : [["Collected", "KES 1.24M", "87%"], ["Behind on rent", "KES 186k", "8 homes", "bad"], ["Let", "91%", "up 2%", "ok"], ["Open repairs", "5", "2 overdue", "bad"], ["In leasing", "5", "applicants"]]} />
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2.5 flex-wrap"><h2 style={t(14.5, 600, T.ink)}>Estates</h2><DotLegend /></div>
        {(live?.ops?.estates ?? ESTATES).map((e, i) => {
          const s = estStats(e);
          return (
            <button key={e.name} onClick={() => go("estates", { estate: e.name })} className="k-btn k-rowh w-full text-left grid grid-cols-12 gap-3 items-center px-5 py-3" style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="col-span-12 sm:col-span-3"><span style={t(13.5, 600, T.ink)} className="block">{e.name}</span><span style={t(12, 400, T.dim)}>{s.n} homes</span></span>
              <span className="col-span-8 sm:col-span-6"><Dots units={e.units} delay={200 + i * 160} /></span>
              <span className="col-span-4 sm:col-span-3 text-right">
                <span style={{ ...t(13, 600, T.ink), ...num }} className="block">{s.paid} of {s.n - s.vac} paid</span>
                {s.late > 0 && <span style={t(12, 500, T.murram)}>{s.late} behind</span>}
              </span>
            </button>
          );
        })}
      </Panel>
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
          <div className="px-4 pt-4 pb-3 space-y-3">
            <h2 style={t(14.5, 600, T.ink)}>Work queue</h2>
            <Seg soft label="Filter the queue" value={filter} onChange={pickFilter} options={[["all", `All ${count("all")}`], ["Arrears", `Arrears ${count("Arrears")}`], ["Repairs", `Repairs ${count("Repairs")}`], ["Leasing", `Leasing ${count("Leasing")}`]]} />
          </div>
          <div key={filter} className="k-stag">
            {shown.length === 0 && <p style={t(13.5, 400, T.dim)} className="px-4 pb-5 k-fadein">Nothing here. The queue is clear.</p>}
            {shown.map((q) => {
              const on = sel && sel.id === q.id;
              return (
                <div key={q.id} className={cx("k-collapse", leaving === q.id && "is-gone")}>
                  <div>
                    <button onClick={() => setSelId(q.id)} aria-pressed={on} className="k-btn k-rowh w-full text-left flex items-start gap-3 px-4 py-3 relative" style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                      <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: 3, background: T.night, transform: on ? "scaleY(1)" : "scaleY(0)", transition: "transform .3s cubic-bezier(.2,.8,.2,1)" }} />
                      <span className="shrink-0" style={{ width: 8, height: 8, borderRadius: 999, background: DOT[q.sev], marginTop: 7 }} />
                      <span className="flex-1 min-w-0"><span style={t(13.5, 600, T.ink)} className="block truncate">{q.title}</span><span style={t(12, 400, T.dim)} className="block truncate">{q.sub}</span></span>
                      <span style={t(11.5, 500, T.faint)} className="shrink-0 mt-0.5 whitespace-nowrap">{q.age}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
        <div className="lg:col-span-7 lg:sticky" style={{ top: 20 }}>
          {sel ? (
            <Panel pad={24} key={sel.id} className="k-page">
              <div className="flex items-center gap-2 flex-wrap">
                <Chip tone={SEV_TONE[sel.sev]}>{React.createElement(TYPE_ICON[sel.type], { size: 12 })} {sel.type}</Chip>
                <span style={t(12, 500, T.dim)}>Open for {sel.age.toLowerCase()}</span>
              </div>
              <div>
                <h2 style={display(22)} className="mt-3">{sel.title}</h2>
                <p style={t(13.5, 400, T.dim)} className="mt-1">{sel.sub}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 py-4" style={{ borderTop: `1px solid ${T.line}`, borderBottom: `1px solid ${T.line}` }}>
                {sel.facts.map(([a, b]) => <div key={a}><div style={t(12, 500, T.dim)}>{a}</div><div style={t(13.5, 600, T.ink)} className="mt-0.5">{b}</div></div>)}
              </div>
              {sel.note ? <div className="mt-2"><Insight last>{sel.note}</Insight></div> : <div />}
              <div className="mt-3"><h3 style={t(13, 600, T.ink)} className="mb-3">History</h3><Timeline items={sel.history} /></div>
              <div className="flex flex-wrap gap-2 mt-1">
                {sel.actions.map((a, j) => <Btn key={a[0]} kind={j === 0 ? "ink" : "line"} disabled={!!leaving} onClick={() => resolve(sel, a)}>{a[0]}</Btn>)}
              </div>
            </Panel>
          ) : (
            <Panel pad={24} className="k-rise">
              <p style={t(14, 600, T.ink)}>The queue is clear.</p>
              <p style={t(13, 400, T.dim)} className="mt-1">New arrears, repairs and leasing items will show up here as they come in.</p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};

const DAYS = [38, 64, 118, 140, 126, 72, 40, 28, 20, 16, 14, 18, 22, 15, 34, 46, 26, 18, 14, 10, 9, 12, 16, 24, 30, 22, 14, 11, 9];
const TX = [
  ["Rent, B-04 Kilimani Heights", "M-Pesa", "Today", 45000, true],
  ["Plumbing, kitchen tap at B-04", "Paid to David Kamau", "Today", 6500, false],
  ["Rent, C-09 Riverside Villas", "M-Pesa", "28 Sep", 62000, true],
  ["Rent, A-12 Kilimani Heights", "Bank", "28 Sep", 48000, true],
  ["Security, September", "Paid to Kinga Guards", "27 Sep", 96000, false],
  ["Rent, N-02 Ngong View, part", "M-Pesa", "26 Sep", 20000, true],
];
IH.money = () => {
  const { toast, live, fail } = useApp();
  const m = useMounted(120);
  const [un, setUn] = useState(live ? (live.ops?.unmatched ?? []) : [
    { id: 1, ref: "SJK4X2L9QA", amt: 45000, from: "0712 ••• 678", guess: "B-04" },
    { id: 2, ref: "SJK7P1M3DE", amt: 38000, from: "0733 ••• 102", guess: "A-11" },
    { id: 3, ref: "SJL2R8V6TT", amt: 15000, from: "0701 ••• 559", guess: "D-12" },
  ]);
  const [leavingU, setLeavingU] = useState(null);
  const [dir, setDir] = useState("all");
  const alloc = [["Owner payouts", 620000, T.sage], ["Maintenance", 248000, T.sky], ["Salaries", 198400, T.lightDk], ["Reserve", 173600, T.jac]];
  const match = (p) => {
    if (live) {
      if (!p.invoiceId) { toast("No open bill matches this payment's account number.", "error"); return; }
      api.matchPayment(p.id, p.invoiceId).catch(fail);
    }
    setLeavingU(p.id); toast(`Matched to ${p.guess}`);
    setTimeout(() => { setUn((s) => s.filter((x) => x.id !== p.id)); setLeavingU(null); }, 330);
  };
  return (
    <div className="space-y-5">
      <OpsHead title={`KES 1.24M collected${un.length ? `, ${plural(un.length, "payment", "payments")} still to match.` : ". Every payment is matched."}`}
        sub="September, across 3 estates and 54 homes" action={<Btn sm kind="line" icon={Download} onClick={() => toast("Report exported")}>Export</Btn>} />
      <Ticker items={[["Collected", "KES 1.24M", "87% of expected"], ["Expected", "KES 1.43M"], ["Outstanding", "KES 186k", "8 homes", "bad"], ["To owners", "KES 620k", "paid on the 3rd"], ["Reserve", "KES 174k", "14%"]]} />
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Panel className="lg:col-span-7" pad={22}>
          <PanelHead title="Collected by day" note="Most rent lands in the first week of the month" />
          <div className="flex items-end gap-1" style={{ height: 84 }}>
            {DAYS.map((v, i) => (
              <span key={i} title={`${i + 1} September: ${fmt(v * 1000)}`} className="flex-1"
                style={{ height: m ? `${Math.max(4, (v / 140) * 100)}%` : "4%", background: i < 5 ? T.night : "#C9CBDA", borderRadius: 3, transition: `height .7s cubic-bezier(.2,.8,.2,1) ${i * 18}ms` }} />
            ))}
          </div>
          <div className="flex justify-between mt-2" style={t(11.5, 500, T.faint)}><span>1 Sep</span><span>15 Sep</span><span>Today</span></div>
          <div className="mt-6">
            <div style={t(13, 600, T.ink)} className="mb-2.5">Where it goes</div>
            <div className="flex overflow-hidden" style={{ height: 12, borderRadius: 999, gap: 3 }}>
              {alloc.map(([l, v, c], i) => <span key={l} title={`${l}: ${fmt(v)}`} style={{ width: m ? `${(v / 1240000) * 100}%` : "0%", background: c, transition: `width .9s cubic-bezier(.2,.8,.2,1) ${i * 90}ms` }} />)}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 k-stag">
              {alloc.map(([l, v, c]) => (
                <div key={l}><div className="flex items-center gap-1.5" style={t(12, 500, T.dim)}><span style={{ width: 8, height: 8, borderRadius: 999, background: c }} />{l}</div><div style={{ ...t(13.5, 600, T.ink), ...num }}>{short(v)}</div></div>
              ))}
            </div>
          </div>
        </Panel>
        <Panel className="lg:col-span-5" pad={22}>
          <PanelHead title="Payments to match" note={un.length ? "Keja suggests a home for each one" : "Every M-Pesa payment is matched"} />
          {un.length === 0 && <div className="k-pop flex items-center gap-2" style={t(13.5, 600, T.sage)}><Check size={16} /> All clear</div>}
          {un.map((p) => (
            <div key={p.id} className={cx("k-collapse", leavingU === p.id && "is-gone")}>
              <div>
                <div className="flex items-center gap-3 py-3" style={{ borderTop: `1px solid ${T.line}` }}>
                  <div className="flex-1 min-w-0"><div style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(p.amt)}</div><div style={t(12, 400, T.dim)} className="truncate">{p.ref} from {p.from}</div></div>
                  <Chip tone="ai">{p.guess}</Chip>
                  <Btn sm disabled={!!leavingU} onClick={() => match(p)}>Match</Btn>
                </div>
              </div>
            </div>
          ))}
        </Panel>
      </div>
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 flex-wrap">
          <h2 style={t(14.5, 600, T.ink)}>Transactions</h2>
          <Seg soft label="Direction" value={dir} onChange={setDir} options={[["all", "All"], ["in", "Money in"], ["out", "Money out"]]} />
        </div>
        <div className="hidden sm:grid grid-cols-12 gap-3 px-5 pb-2" style={t(12, 500, T.dim)}>
          <span className="col-span-5">Description</span><span className="col-span-3">Method</span><span className="col-span-2">Date</span><span className="col-span-2 text-right">Amount</span>
        </div>
        <div key={dir} className="k-stag">
          {TX.filter((x) => dir === "all" || (dir === "in") === x[4]).map(([a, b, d, v, inn]) => (
            <div key={a + d} className="grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh" style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="col-span-8 sm:col-span-5" style={t(13.5, 500, T.ink)}>{a}</span>
              <span className="hidden sm:block sm:col-span-3" style={t(12.5, 400, T.dim)}>{b}</span>
              <span className="hidden sm:block sm:col-span-2" style={t(12.5, 400, T.dim)}>{d}</span>
              <span className="col-span-4 sm:col-span-2 text-right" style={{ ...t(13.5, 600, inn ? T.sage : T.ink), ...num }}>{inn ? "+" : "−"}{fmt(v)}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

IH.leasing = () => {
  const { toast, live, fail } = useApp();
  const STAGES = ["New", "Screening", "Offer", "Signed"];
  const NEXT = { New: "Start screening", Screening: "Send offer", Offer: "Mark signed" };
  const [apps, setApps] = useState(live ? (live.ops?.applications ?? []) : [
    { id: 1, n: "Amina Hassan", u: "D-12", s: 88, st: 0, note: "Payslip and ID checked" },
    { id: 2, n: "Brian Otieno", u: "B-09", s: 71, st: 0, note: "Rent would be 42% of income" },
    { id: 3, n: "Wambui Kariuki", u: "G-02", s: 84, st: 1, note: "Can move in on 15 October" },
    { id: 4, n: "Mohamed Ali", u: "C-14", s: 79, st: 1, note: "Waiting on one reference" },
    { id: 5, n: "Lilian Chebet", u: "B-09", s: 91, st: 2, note: "Offer expires tomorrow" },
    { id: 6, n: "Joseph Ndirangu", u: "N-07", s: 86, st: 3, note: "Moves in on 1 October" },
  ]);
  const [stage, setStage] = useState("all");
  const [flash, setFlash] = useState(null);
  const counts = STAGES.map((_, i) => apps.filter((a) => a.st === i).length);
  const active = counts[0] + counts[1] + counts[2];
  const shown = apps.filter((a) => stage === "all" || a.st === stage).sort((a, b) => b.s - a.s);
  const move = (a) => {
    setApps((s) => s.map((x) => (x.id === a.id ? { ...x, st: x.st + 1 } : x)));
    if (live) api.advanceApplication(a.id).catch(fail);
    setFlash(a.id); toast(`${a.n} moved to ${STAGES[a.st + 1].toLowerCase()}`);
    setTimeout(() => setFlash(null), 1300);
  };
  return (
    <div className="space-y-5">
      <OpsHead title={`5 homes empty, ${plural(active, "applicant", "applicants")} in progress.`} sub="Scores combine ID and payslip checks, rent-to-income ratio and references." />
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {[["all", "Everyone", apps.length], ...STAGES.map((s, i) => [i, s, counts[i]])].map(([k, l, c]) => {
          const on = stage === k;
          return (
            <button key={l} onClick={() => setStage(k)} aria-pressed={on} className="k-btn text-left px-4 py-2.5" style={{ borderRadius: 14, background: on ? T.night : T.paper, transition: "background-color .3s" }}>
              <div style={t(12, 500, on ? T.nightDim : T.dim)}>{l}</div>
              <div style={{ ...display(20, on ? "#fff" : T.ink), ...num }}><AnimNum text={String(c)} /></div>
            </button>
          );
        })}
      </div>
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="hidden sm:grid grid-cols-12 gap-3 px-5 pt-4 pb-2" style={t(12, 500, T.dim)}>
          <span className="col-span-4">Applicant</span><span className="col-span-1">Home</span><span className="col-span-2">Score</span><span className="col-span-3">Stage</span><span className="col-span-2" />
        </div>
        <div key={String(stage)} className="k-stag">
          {shown.length === 0 && <p className="px-5 py-5 k-fadein" style={t(13.5, 400, T.dim)}>Nobody is at this stage right now.</p>}
          {shown.map((a) => (
            <div key={a.id} className={cx("grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh", flash === a.id && "k-flash")} style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="col-span-8 sm:col-span-4 min-w-0"><span style={t(13.5, 600, T.ink)} className="block truncate">{a.n}</span><span style={t(12, 400, T.dim)} className="block truncate">{a.note}</span></span>
              <span className="hidden sm:block sm:col-span-1" style={t(13, 500, T.ink2)}>{a.u}</span>
              <span className="col-span-4 sm:col-span-2 flex items-center gap-2">
                <span style={{ ...t(13.5, 600, T.ink), ...num, width: 22 }}>{a.s}</span>
                <span className="flex-1"><Bar pct={a.s} h={5} color={a.s >= 85 ? T.sage : a.s >= 75 ? T.jac : T.lightDk} /></span>
              </span>
              <span className="col-span-6 sm:col-span-3 flex items-center gap-2"><StageDots at={a.st} steps={STAGES} /><span style={t(12.5, 500, T.ink2)}>{STAGES[a.st]}</span></span>
              <span className="col-span-6 sm:col-span-2 flex justify-end">
                {NEXT[STAGES[a.st]] ? <Btn sm kind="line" onClick={() => move(a)}>{NEXT[STAGES[a.st]]}</Btn> : <span className="k-pop"><Chip tone="ok"><Check size={12} /> Signed</Chip></span>}
              </span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <PanelHead title="Empty homes" />
        {[["B-09, Kilimani Heights", "2 bed, empty 6 days", 45000], ["C-14, Riverside Villas", "3 bed, empty 11 days", 62000], ["D-12, Kilimani Heights", "Bedsitter, empty 3 days", 15000], ["G-02, Ngong View", "1 bed, listed by the owner today", 32000], ["N-07, Ngong View", "2 bed, lease signed, moving in 1 October", 40000]].map(([a, b, v], i) => (
          <Item key={a} title={a} detail={b} last={i === 4} right={<span style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(v)}</span>} />
        ))}
      </Panel>
    </div>
  );
};

const WO0 = [
  { id: 118, t: "Kitchen tap leak", where: "Kilimani Heights, B-04", who: "David Kamau", st: 1, age: "1 day" },
  { id: 117, t: "Socket sparks when used", where: "Kilimani Heights, B-04", who: "Peter Mwangi", st: 1, age: "2 days" },
  { id: 116, t: "Lift service overdue", where: "Riverside Villas, block C", who: "Unassigned", st: 0, age: "6 days" },
  { id: 115, t: "Borehole pump pressure", where: "Riverside Villas", who: "Maji Pumps", st: 2, age: "4 days" },
  { id: 114, t: "Gate motor noise", where: "Ngong View", who: "Unassigned", st: 0, age: "3 days" },
  { id: 112, t: "Repaint living room", where: "Riverside Villas, C-05", who: "Estate painters", st: 3, age: "2 Sep" },
  { id: 110, t: "Roof gutter", where: "Kilimani Heights", who: "Hamisi Fundi", st: 3, age: "29 Aug" },
];
IH.estates = () => {
  const { toast, params, live, fail } = useApp();
  const STEPS = ["Requested", "Assigned", "In progress", "Done"];
  const ACT = ["Assign", "Start work", "Mark done"];
  const [openE, setOpenE] = useState(params.estate || null);
  const [wf, setWf] = useState("open");
  const [wos, setWos] = useState(live ? (live.ops?.workOrders ?? []) : WO0);
  const [flash, setFlash] = useState(null);
  const openCount = wos.filter((w) => w.st < 3).length;
  const shownW = wos.filter((w) => wf === "all" || (wf === "open" ? w.st < 3 : w.st === 3));
  const advance = (w) => {
    setWos((s) => s.map((x) => (x.id === w.id ? { ...x, st: x.st + 1, who: x.who === "Unassigned" ? "Hamisi Fundi" : x.who } : x)));
    if (live) api.advanceRepair(w.id).catch(fail);
    setFlash(w.id); toast(`WO-${w.ref ?? w.id} moved to ${STEPS[w.st + 1].toLowerCase()}`);
    setTimeout(() => setFlash(null), 1300);
  };
  return (
    <div className="space-y-5">
      <OpsHead title={`3 estates, 54 homes, ${plural(openCount, "open repair", "open repairs")}.`} sub="Tap an estate to see every home in it." action={<Btn sm icon={Plus} onClick={() => toast("New estate form opened")}>Add an estate</Btn>} />
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2.5 flex-wrap"><h2 style={t(14.5, 600, T.ink)}>Estates</h2><DotLegend /></div>
        {(live?.ops?.estates ?? ESTATES).map((e) => {
          const s = estStats(e), on = openE === e.name;
          return (
            <div key={e.name} style={{ borderTop: `1px solid ${T.line}` }}>
              <button onClick={() => setOpenE(on ? null : e.name)} aria-expanded={on} className="k-btn k-rowh w-full text-left grid grid-cols-12 gap-3 items-center px-5 py-3.5">
                <span className="col-span-6 sm:col-span-4"><span style={t(13.5, 600, T.ink)} className="block">{e.name}</span><span style={t(12, 400, T.dim)}>{s.n} homes</span></span>
                <span className="hidden sm:block sm:col-span-4"><Bar pct={s.let} h={6} color={T.sage} /></span>
                <span className="col-span-5 sm:col-span-3 text-right" style={{ ...t(13, 600, T.ink), ...num }}>{s.let}% let, <span style={{ color: s.late ? T.murram : T.ink }}>{s.late} behind</span></span>
                <span className="col-span-1 flex justify-end"><ChevronDown size={16} color={T.dim} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .3s cubic-bezier(.2,.8,.2,1)" }} /></span>
              </button>
              <div className={cx("k-collapse", !on && "is-gone")}>
                <div>
                  <div className="px-5 pb-4 pt-1 grid sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-8">{on && <Dots units={e.units} size={16} gap={5} />}</div>
                    <div className="sm:col-span-4 grid grid-cols-3 gap-3">
                      {[["Paid", s.paid, T.ink], ["Behind", s.late, T.murram], ["Empty", s.vac, T.ink]].map(([a, b, c]) => <div key={a}><div style={t(12, 500, T.dim)}>{a}</div><div style={{ ...display(18, c), ...num }}>{b}</div></div>)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </Panel>
      <Panel pad={0} style={{ overflow: "hidden" }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 flex-wrap">
          <h2 style={t(14.5, 600, T.ink)}>Repairs</h2>
          <Seg soft label="Repair status" value={wf} onChange={setWf} options={[["open", "Open"], ["done", "Done"], ["all", "All"]]} />
        </div>
        <div key={wf} className="k-stag">
          {shownW.length === 0 && <p className="px-5 pb-5 k-fadein" style={t(13.5, 400, T.dim)}>No repairs here.</p>}
          {shownW.map((w) => (
            <div key={w.id} className={cx("grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh", flash === w.id && "k-flash")} style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="col-span-7 sm:col-span-4 min-w-0"><span style={t(13.5, 600, T.ink)} className="block truncate">{w.t}</span><span style={t(12, 400, T.dim)} className="block truncate">WO-{w.ref ?? w.id}, {w.where}</span></span>
              <span className="hidden sm:block sm:col-span-2" style={t(12.5, 500, w.who === "Unassigned" ? T.murram : T.ink2)}>{w.who}</span>
              <span className="col-span-5 sm:col-span-3 flex items-center gap-2"><StageDots at={w.st} steps={STEPS} /><span style={t(12.5, 500, T.ink2)} className="whitespace-nowrap">{STEPS[w.st]}</span></span>
              <span className="hidden sm:block sm:col-span-1" style={t(12, 400, T.faint)}>{w.age}</span>
              <span className="col-span-12 sm:col-span-2 flex sm:justify-end">{w.st < 3 ? <Btn sm kind="line" onClick={() => advance(w)}>{ACT[w.st]}</Btn> : <span className="k-pop"><Chip tone="ok"><Check size={12} /> Fixed</Chip></span>}</span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <PanelHead title="Vendors" />
        {[["David Kamau", "Plumbing", "4.8", 42], ["Peter Mwangi", "Electrical", "4.6", 31], ["Safi Cleaners", "Cleaning", "4.7", 88], ["Hamisi Fundi", "General repairs", "4.5", 19]].map(([a, b, r, j], i) => (
          <Item key={a} title={a} detail={`${b}, ${j} jobs this year`} last={i === 3} right={<span className="inline-flex items-center gap-1" style={t(13, 600, T.ink)}><Star size={14} color={T.lightDk} fill={T.light} /> {r}</span>} />
        ))}
      </Panel>
    </div>
  );
};

/* ================================================================= BUYER */
const BY = {};
const STOP = ["in", "for", "the", "and", "near", "with", "a", "an", "some", "need"];
BY.shop = () => {
  const { listings, go, open } = useApp();
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const m = q.match(/under\s*(\d+)\s*k/i), max = m ? Number(m[1]) * 1000 : Infinity;
  const words = q.toLowerCase().replace(/under\s*\d+\s*k/i, "").split(/\s+/).filter((w) => w.length > 2 && !STOP.includes(w));
  const shown = listings.filter((it) => (cat === "all" || it.cat === cat) && it.p <= max && (!words.length || words.some((w) => `${it.t} ${it.cat} ${it.area}`.toLowerCase().includes(w))));
  return (
    <div className="space-y-6">
      <Scene>
        <h1 style={{ ...display(34, "#fff"), maxWidth: 600 }}>Second-hand things for your home, from people who live nearby.</h1>
        <div className="mt-6 flex items-center gap-3 px-5" style={{ background: T.paper, borderRadius: 999, height: 56, maxWidth: 640 }}>
          <Search size={18} color={T.dim} />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the marketplace" placeholder="Describe what you need, like a sofa under 20k in Kilimani" className="flex-1 min-w-0 outline-none bg-transparent" style={t(14, 400, T.ink)} />
          {q && <button className="k-btn" aria-label="Clear search" onClick={() => setQ("")}><X size={16} color={T.dim} /></button>}
        </div>
        <p style={t(13, 400, T.nightDim)} className="mt-3">No tenancy needed to shop. Pay by M-Pesa, then pick it up or have it delivered.</p>
      </Scene>
      <Seg label="Category" value={cat} onChange={setCat} options={[["all", "Everything"], ...Object.entries(CAT).map(([k, v]) => [k, v.label])]} />
      {shown.length ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 k-stag">
          {shown.map((it) => <Product key={it.id} it={it} onOpen={() => go("item", { id: it.id })} onBuy={() => open("pay", { amount: it.p, what: it.t, to: it.seller, kind: "order", order: it })} />)}
        </div>
      ) : (
        <Panel pad={24}>
          <p style={t(14, 500, T.ink)}>Nothing matches "{q}" yet.</p>
          <p style={t(13, 400, T.dim)} className="mt-1">Try a higher budget or fewer words, or clear the search to see everything.</p>
          <div className="mt-4"><Btn kind="line" onClick={() => { setQ(""); setCat("all"); }}>Clear search</Btn></div>
        </Panel>
      )}
    </div>
  );
};
BY.item = () => {
  const { listings, params, go, open, toast } = useApp();
  const it = listings.find((x) => x.id === params.id) || listings[0];
  const [how, setHow] = useState("pickup");
  const [saved, setSaved] = useState(false);
  const C = CAT[it.cat], I = C.icon, total = it.p + (how === "delivery" ? 800 : 0);
  return (
    <div className="space-y-6">
      <button className="k-btn inline-flex items-center gap-1" style={t(13, 600, T.dim)} onClick={() => go("shop")}><ChevronDown size={16} style={{ transform: "rotate(90deg)" }} /> Back to shop</button>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-3">
          <div className="flex items-center justify-center" style={{ background: C.bg, borderRadius: 24, aspectRatio: "4 / 3" }}><I size={72} color="rgba(26,27,36,.16)" /></div>
          <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} style={{ background: C.bg, borderRadius: 14, aspectRatio: "1", opacity: i ? 0.65 : 1, boxShadow: i ? "none" : `inset 0 0 0 2px ${T.night}` }} />)}</div>
        </div>
        <div className="space-y-5">
          <div><h1 style={display(28)}>{it.t}</h1><div className="mt-2"><Money v={it.p} size={30} /></div><div className="mt-2"><Chip>{it.c} condition</Chip></div></div>
          <Panel pad={16}><div className="flex items-center gap-3"><span className="flex items-center justify-center" style={{ width: 40, height: 40, borderRadius: 999, background: T.sunk, ...t(14, 600, T.ink) }}>{it.seller[0]}</span><div className="flex-1"><div style={t(13.5, 600, T.ink)}>{it.seller}</div><div style={t(12, 400, T.dim)}>Lives in {it.area}, sold 6 items, rated 4.8</div></div><Btn sm kind="line" icon={Phone} onClick={() => toast("Message sent to the seller")}>Message</Btn></div></Panel>
          <p style={t(14, 400, T.ink2, { lineHeight: 1.65 })}>Two years old, frame is solid and the cushions have been cleaned. The owner is moving out, so it needs to go this week.</p>
          <div className="p-4" style={{ background: T.jacSoft, borderRadius: 18 }}><div style={t(12.5, 600, T.jac)} className="flex items-center gap-1.5"><Sparkles size={14} /> Price check</div><p style={t(13.5, 400, T.ink)} className="mt-1">This is a fair price. Similar items nearby sold for KES {kes(it.p * 0.82)} to {kes(it.p * 1.18)} in the last 60 days.</p></div>
          <div><Seg label="Delivery" value={how} onChange={setHow} options={[["pickup", "Pick up"], ["delivery", "Deliver, KES 800"]]} /></div>
          <div className="flex gap-2">
            <div className="flex-1"><Btn full icon={Smartphone} onClick={() => open("pay", { amount: total, what: it.t, to: it.seller, kind: "order", order: it, delivery: how })}>Buy for {fmt(total)}</Btn></div>
            <button onClick={() => { setSaved(!saved); toast(saved ? "Removed from saved" : "Saved"); }} aria-label="Save item" aria-pressed={saved} className="k-btn flex items-center justify-center" style={{ width: 46, height: 46, borderRadius: 999, boxShadow: `inset 0 0 0 1px ${T.line}` }}><Heart size={18} color={saved ? T.murram : T.ink2} fill={saved ? T.murram : "none"} /></button>
          </div>
        </div>
      </div>
    </div>
  );
};
BY.orders = () => {
  const { orders } = useApp();
  const moving = orders.filter((o) => o.at < 3).length;
  return (
    <div className="space-y-6">
      <Title sub="Track anything you've bought on MKeja.">{moving ? `${plural(moving, "order", "orders")} on the way.` : "Everything you ordered has arrived."}</Title>
      <Panel>
        {orders.map((o, i) => (
          <div key={o.id} className="py-4" style={{ borderTop: i ? `1px solid ${T.line}` : "none" }}>
            <div className="flex justify-between gap-3"><div><div style={t(14, 600, T.ink)}>{o.t}</div><div style={t(12, 400, T.dim)}>Order {o.id}. {o.note}</div></div><span style={{ ...t(14, 600, T.ink), ...num }}>{fmt(o.p)}</span></div>
            <Steps steps={["Paid", "Picked up", "On the way", "Delivered"]} at={o.at} />
          </div>
        ))}
      </Panel>
    </div>
  );
};
BY.account = () => <Account who="buyer" />;

/* ================================================================== ASK */
const ASK = {
  tenant: [
    { q: "When is my rent due?", a: "October rent of KES 45,000 is due on 5 October, 4 days from now. You've paid on time 6 of the last 7 months.", act: { label: "Pay rent", modal: "pay" } },
    { q: "Let my cousin in on Saturday", a: "I've started a guest pass for Saturday, 10 AM to 8 PM. Add their name and phone and I'll text them the code.", act: { label: "Finish the pass", modal: "invite", data: { kind: "Guest" } } },
    { q: "My kitchen tap is dripping", a: "That's usually a worn cartridge. The estate plumber can come tomorrow at 10 AM, and it typically costs KES 1,500 to 2,500.", act: { label: "Report it", to: "fix" } },
  ],
  homeowner: [
    { q: "Which rental is underperforming?", a: "G-02 at Ngong View has been empty 18 days, which costs about KES 24,800 a month after costs. C-09 is let about 7% below similar 3-bed homes.", act: { label: "Open portfolio", to: "portfolio" } },
    { q: "What's my yield this year?", a: "Across your 3 rentals you're earning 4.1% net on today's value. With G-02 let it would be 5.2%.", act: { label: "See the numbers", to: "portfolio" } },
    { q: "Explain my service charge", a: "Q4 is KES 18,000. Security is the biggest share at 34%, and it's up 12% since the estate added a night guard.", act: { label: "See the breakdown", to: "charges" } },
  ],
  ihs: [
    { q: "Who is likely to fall behind?", a: "A-11 is already two months behind. D-07 has paid late 3 times this year and is the next most likely.", act: { label: "See overview", to: "today" } },
    { q: "Summarise collections", a: "KES 1.24M collected, 87% of expected, with 5 days left. 3 M-Pesa payments still need matching to a home.", act: { label: "Open finance", to: "money" } },
    { q: "Which empty home can we fill fastest?", a: "B-09 has an offer out to Lilian Chebet, who scores 91. D-12 has Amina Hassan at 88 waiting for screening.", act: { label: "Open leasing", to: "leasing" } },
  ],
  buyer: [
    { q: "A sofa under 20k near Kilimani", a: "One match: a 3-seater in Kileleshwa for KES 16,500. There's also a 5-seater in Kilimani for KES 22,000, a little over budget.", act: { label: "See sofas", to: "shop" } },
    { q: "Is this sofa fairly priced?", a: "Yes. Similar sofas nearby sold for KES 18,000 to 26,000 in the last 60 days.", act: { label: "Open the sofa", to: "item", params: { id: 1 } } },
    { q: "Where's my cooker?", a: "Your gas cooker left the seller at 11:20 and should arrive by 4 PM today.", act: { label: "Track orders", to: "orders" } },
  ],
};
const AskSheet = () => {
  const { ask, setAsk, role, go, open, live } = useApp();
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const body = useRef(null);
  useEffect(() => { setMsgs([]); }, [role]);
  useEffect(() => { if (body.current && body.current.scrollTo) body.current.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" }); }, [msgs]);
  if (!ask) return null;
  const out = ask === "closing";
  const list = ASK[role];
  const send = (text) => {
    if (!text.trim()) return;
    const low = text.toLowerCase();
    const hit = list.find((x) => x.q === text) || list.find((x) => low.split(/\s+/).some((w) => w.length > 3 && x.q.toLowerCase().includes(w)));
    const reply = hit ? { text: hit.a, act: hit.act } : { text: "I can help with rent, payments, visitors, repairs, your rentals and the marketplace. Try one of the suggestions below." };
    setMsgs((m) => [...m, { me: true, text }, { typing: true }]);
    setQ("");
    const answer = (r) => setMsgs((m) => [...m.filter((x) => !x.typing), r]);
    if (live) {
      api.ask(text, role).then((r) => answer({ text: r.text, act: r.action })).catch((e) => answer({ text: e.message }));
      return;
    }
    setTimeout(() => answer(reply), 850);
  };
  const doAct = (a) => { setAsk(false); if (a.to) go(a.to, a.params); if (a.modal) open(a.modal, a.data); };
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Ask Keja">
      <div className={cx("absolute inset-0", out ? "k-fadeout" : "k-fadein")} style={{ background: "rgba(20,21,36,.5)" }} onClick={() => setAsk(false)} />
      <div className={cx("relative w-full sm:max-w-lg flex flex-col rounded-t-3xl sm:rounded-3xl", out ? "k-out" : "k-rise")} style={{ background: T.paper, maxHeight: "86vh" }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div className="flex items-center gap-2.5"><span className="k-orb flex items-center justify-center" style={{ width: 34, height: 34, borderRadius: 999, background: T.jac }}><Sparkles size={16} color="#fff" /></span><span style={t(16, 600, T.ink)}>Ask Keja</span></div>
          <button className="k-btn p-2" aria-label="Close" onClick={() => setAsk(false)}><X size={18} color={T.dim} /></button>
        </div>
        <div ref={body} className="flex-1 overflow-y-auto px-5 space-y-3" style={{ minHeight: 140 }}>
          {msgs.length === 0 && <p className="k-fadein" style={t(14, 400, T.ink2)}>Ask about your home in plain words. Keja can also do things for you, like paying rent or letting a guest in.</p>}
          {msgs.map((m, i) => (
            <div key={i} className={cx("flex", m.me && "justify-end")}>
              {m.typing ? (
                <div className="k-dots k-fadein px-4 py-3.5" aria-label="Keja is typing" style={{ background: T.sunk, borderRadius: 18 }}><span /><span /><span /></div>
              ) : (
                <div className="px-4 py-3 k-rise" style={{ maxWidth: "85%", borderRadius: 18, background: m.me ? T.night : T.sunk, ...t(13.5, 400, m.me ? "#fff" : T.ink) }}>
                  {m.text}
                  {m.act && <div className="mt-3"><Btn sm kind="ai" onClick={() => doAct(m.act)}>{m.act.label}</Btn></div>}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="px-5 pt-3 pb-5 space-y-3">
          <div className="flex flex-wrap gap-2 k-stag">{list.map((x) => <button key={x.q} onClick={() => send(x.q)} className="k-btn k-chip px-3 py-1.5" style={{ borderRadius: 999, background: T.jacSoft, ...t(12.5, 500, T.jac) }}>{x.q}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex items-center gap-2 pl-4 pr-1.5" style={{ background: T.sunk, borderRadius: 999, height: 50 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything" aria-label="Ask Keja" className="flex-1 min-w-0 bg-transparent outline-none" style={t(14, 400, T.ink)} />
            <button type="submit" aria-label="Send" className="k-btn flex items-center justify-center" style={{ width: 38, height: 38, borderRadius: 999, background: T.night }}><Send size={16} color="#fff" /></button>
          </form>
        </div>
      </div>
    </div>
  );
};

/* =============================================================== MODALS */
const Sheet = ({ title, onClose, children }) => {
  const { modal } = useApp();
  const out = modal && modal.closing;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={cx("absolute inset-0", out ? "k-fadeout" : "k-fadein")} style={{ background: "rgba(20,21,36,.5)" }} onClick={onClose} />
      <div className={cx("relative w-full sm:max-w-md p-6 rounded-t-3xl sm:rounded-3xl overflow-y-auto", out ? "k-out" : "k-rise")} style={{ background: T.paper, maxHeight: "90vh" }}>
        <div className="flex items-center justify-between mb-5"><h2 style={t(17, 600, T.ink)}>{title}</h2><button className="k-btn p-1" aria-label="Close" onClick={onClose}><X size={18} color={T.dim} /></button></div>
        <div className="k-page">{children}</div>
      </div>
    </div>
  );
};
const PayModal = ({ data, close }) => {
  const { rent, payRent, toast, setScPaid, addOrder, live } = useApp();
  const kind = data.kind ?? "rent";
  const bill = live && (kind === "rent" ? live.tenant?.rent : kind === "sc" ? live.homeowner?.scInvoice : null);
  const [stage, setStage] = useState("form");
  const [amount, setAmount] = useState(bill?.amount ?? data.amount ?? rent);
  const [phone, setPhone] = useState(live?.me?.phone || "0712 345 678");
  const [err, setErr] = useState(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const what = data.what ?? (live ? "Rent" : "October rent");
  const to = data.to ?? (live?.tenant?.unit ? `${live.tenant.unit.estate} management` : "Kilimani Heights Management");
  const finish = (paid = amount) => {
    setStage("done");
    if (kind === "rent") payRent(); if (kind === "sc") setScPaid(true); if (kind === "order") addOrder(data.order, paid);
    toast(`Paid ${fmt(paid)}`);
  };
  // Demo mode: pretend M-Pesa answers after a moment.
  useEffect(() => {
    if (live || stage !== "waiting") return;
    const id = setTimeout(() => finish(), 1800);
    return () => clearTimeout(id);
  }, [stage]);
  const start = async () => {
    if (!live) { setStage("waiting"); return; }
    setErr(null); setStage("sending");
    try {
      let invoiceId = data.invoiceId ?? bill?.invoiceId;
      let due = amount;
      if (kind === "order") {
        const o = await api.createOrder(data.order.id, data.delivery || "pickup");
        invoiceId = o.invoiceId; due = o.amount; setAmount(o.amount);
      }
      if (!invoiceId) throw new Error("There's nothing to pay right now.");
      const { paymentId } = await api.stk(invoiceId, phone);
      if (!alive.current) return;
      setStage("waiting");
      const started = Date.now();
      while (alive.current && Date.now() - started < 120_000) {
        await new Promise((r) => setTimeout(r, 3000));
        const s = await api.payment(paymentId);
        if (s.status === "success") return finish(due);
        if (s.status === "failed") throw new Error(s.message || "M-Pesa could not complete the payment.");
        if (s.status === "unmatched") throw new Error("M-Pesa sent a different amount. The estate office will sort it out.");
      }
      if (alive.current) throw new Error("M-Pesa hasn't confirmed yet. If money left your account, it will show here within a few minutes.");
    } catch (e) {
      if (alive.current) { setErr(e.message); setStage("form"); }
    }
  };
  return (
    <Sheet title={stage === "done" ? "Payment received" : "Pay with M-Pesa"} onClose={close}>
      {stage === "form" && (
        <div className="space-y-4">
          <div className="p-4" style={{ background: T.sunk, borderRadius: 18 }}><div style={t(12.5, 500, T.dim)}>{what} to {to}</div><div className="mt-1"><Money v={amount} size={30} /></div></div>
          <Field label="M-Pesa number" value={phone} onChange={setPhone} type="tel" />
          {err && <p role="alert" style={t(13, 500, T.murram)}>{err}</p>}
          <Btn full icon={Smartphone} onClick={start}>{err ? "Try again" : "Send payment prompt"}</Btn>
        </div>
      )}
      {stage === "sending" && (
        <div className="text-center py-6"><div className="k-dots" aria-label="Sending"><span /><span /><span /></div><p style={t(13.5, 400, T.dim)} className="mt-3">Contacting M-Pesa…</p></div>
      )}
      {stage === "waiting" && (
        <div className="text-center py-4">
          <span className="k-pulse inline-block" style={{ width: 14, height: 14, borderRadius: 999, background: T.sage }} />
          <p style={t(15, 600, T.ink)} className="mt-4">Check your phone</p>
          <p style={t(13.5, 400, T.dim)} className="mt-1">Enter your M-Pesa PIN to approve {fmt(amount)}.</p>
        </div>
      )}
      {stage === "done" && (
        <div className="text-center py-2">
          <span className="k-pop inline-flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, background: T.sageSoft }}><Check size={26} color={T.sage} /></span>
          <p style={t(15, 600, T.ink)} className="mt-4">{fmt(amount)} paid to {to}</p>
          <p style={t(13, 400, T.dim)} className="mt-1">{kind === "order" ? "The seller has been told. You'll get tracking updates by SMS." : (live ? "Your receipt will appear under Payments." : "Your eTIMS receipt is in your email and under Payments.")}</p>
          <div className="mt-5"><Btn full onClick={close}>Done</Btn></div>
        </div>
      )}
    </Sheet>
  );
};
const InviteModal = ({ data, close }) => {
  const { addPass, toast, go, screen, live, fail } = useApp();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState(data.kind || "Guest");
  const [name, setName] = useState("");
  const [day, setDay] = useState("today");
  const WIN = { Guest: "2 to 8 PM", Delivery: "Anytime", Rideshare: "Next 30 minutes", Service: "9 AM to 5 PM" };
  const [win, setWin] = useState(WIN[data.kind || "Guest"]);
  // Real passes need exact times. Each visitor type maps to a sensible window, starting no earlier than now.
  const windowFor = () => {
    const HOURS = { Guest: [14, 20], Delivery: [8, 20], Service: [9, 17] };
    const now = new Date(), base = new Date(now);
    if (day === "tomorrow") base.setDate(base.getDate() + 1);
    if (kind === "Rideshare") return [now, new Date(now.getTime() + 45 * 60_000)];
    const [a, b] = HOURS[kind];
    let from = new Date(base); from.setHours(a, 0, 0, 0);
    let until = new Date(base); until.setHours(b, 0, 0, 0);
    if (from < now) from = now;
    if (until <= from) until = new Date(from.getTime() + 2 * 3600_000);
    return [from, until];
  };
  const create = async () => {
    if (live) {
      const unitId = live.tenant?.unit?.id;
      if (!unitId) { fail(new Error("You need an active lease to invite visitors.")); return; }
      const [from, until] = windowFor();
      setBusy(true);
      try {
        addPass(await api.createPass({ unitId, name: name || (kind === "Guest" ? "Guest" : `${kind} visit`), phone, kind, validFrom: from.toISOString(), validTo: until.toISOString() }));
      } catch (e) { fail(e); setBusy(false); return; }
      close(); toast(phone ? "Pass created and sent by SMS" : "Pass created"); if (screen !== "visitors") go("visitors");
      return;
    }
    addPass({ id: "p" + Date.now(), name: name || (kind === "Guest" ? "Your guest" : `${kind} visit`), kind, when: `${day === "today" ? "Today" : "Tomorrow"}, ${win}`, code: String(1000 + Math.floor(Math.random() * 9000)) });
    close(); toast("Pass created and sent by SMS"); if (screen !== "visitors") go("visitors");
  };
  return (
    <Sheet title="Invite a visitor" onClose={close}>
      <div className="space-y-4">
        <Seg label="Visitor type" value={kind} onChange={(k) => { setKind(k); setWin(WIN[k]); }} options={Object.keys(KIND).map((k) => [k, k])} />
        <Field label="Name" value={name} onChange={setName} placeholder={kind === "Delivery" ? "For example, Glovo" : "For example, James Mwangi"} />
        <Field label="Phone, to send the code" placeholder="07..." value={phone} onChange={setPhone} type="tel" />
        <div><span style={t(12.5, 500, T.ink2)} className="block mb-1.5">When</span><Seg label="Day" value={day} onChange={setDay} options={[["today", "Today"], ["tomorrow", "Tomorrow"]]} /></div>
        <Field label="Time window" value={win} onChange={setWin} />
        <Btn full icon={ShieldCheck} disabled={busy} onClick={create}>{busy ? "Creating…" : "Create pass"}</Btn>
      </div>
    </Sheet>
  );
};
const ListModal = ({ close }) => {
  const { addListing, toast, live, fail } = useApp();
  const [f, setF] = useState({ t: "", p: "", cat: "furniture" });
  return (
    <Sheet title="Sell an item" onClose={close}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3"><Drop label="Photo" /><Drop label="Photo" /><Drop label="Photo" /></div>
        <Field label="What is it?" value={f.t} onChange={(v) => setF({ ...f, t: v })} placeholder="For example, a dining set" />
        <Field label="Price in KES" type="number" value={f.p} onChange={(v) => setF({ ...f, p: v })} placeholder="Keja suggests a price after you add a photo" />
        <Seg label="Category" value={f.cat} onChange={(v) => setF({ ...f, cat: v })} options={Object.entries(CAT).map(([k, v]) => [k, v.label])} />
        <Btn full icon={Store} disabled={!f.t || !f.p} onClick={async () => {
          if (live) {
            try { addListing(await api.createListing({ title: f.t, priceKes: Number(f.p), category: f.cat, condition: "Good" })); } catch (e) { fail(e); return; }
          } else addListing({ t: f.t, p: Number(f.p), cat: f.cat });
          close(); toast(`${f.t} is now for sale`);
        }}>Put it up for sale</Btn>
      </div>
    </Sheet>
  );
};
const UnitModal = ({ close }) => {
  const { addUnit, toast, live, fail } = useApp();
  const [f, setF] = useState({ id: "", estate: "", beds: "2 bed", rent: "", value: "" });
  const ok = f.id && f.estate && f.rent && f.value;
  return (
    <Sheet title="Add a unit" onClose={close}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3"><Field label="Unit number" value={f.id} onChange={(v) => setF({ ...f, id: v.toUpperCase() })} placeholder="K-07" /><Field label="Estate" value={f.estate} onChange={(v) => setF({ ...f, estate: v })} placeholder="Lavington Court" /></div>
        <Seg label="Bedrooms" value={f.beds} onChange={(v) => setF({ ...f, beds: v })} options={[["1 bed", "1 bed"], ["2 bed", "2 bed"], ["3 bed", "3 bed"], ["4 bed", "4+"]]} />
        <div className="grid grid-cols-2 gap-3"><Field label="Monthly rent, KES" type="number" value={f.rent} onChange={(v) => setF({ ...f, rent: v })} /><Field label="Estimated value, KES" type="number" value={f.value} onChange={(v) => setF({ ...f, value: v })} /></div>
        <p style={t(12.5, 400, T.dim)}>New units start as vacant. Add the tenant later, or list it with IHS leasing.</p>
        <Btn full icon={Plus} disabled={!ok} onClick={async () => {
          if (live) {
            try { addUnit(await api.addUnit({ code: f.id, estate: f.estate, beds: f.beds, rentKes: Number(f.rent), valueKes: Number(f.value) })); } catch (e) { fail(e); return; }
          } else addUnit({ id: f.id, estate: f.estate, beds: f.beds, status: "vacant", rent: Number(f.rent), value: Number(f.value), bought: Number(f.value), vacantDays: 0 });
          close(); toast(`${f.id} added to your portfolio`);
        }}>Add unit</Btn>
      </div>
    </Sheet>
  );
};
const PetModal = ({ close }) => {
  const { toast } = useApp();
  return (
    <Sheet title="Register a pet" onClose={close}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3"><Field label="Pet's name" placeholder="Simba" /><Field label="Type and breed" placeholder="Dog, Labrador" /></div>
        <div className="grid grid-cols-3 gap-3"><Drop label="Photo" /><Drop label="Vaccination" /><Drop label="Vet letter" /></div>
        <Btn full icon={PawPrint} onClick={() => { close(); toast("Sent to the estate for approval"); }}>Send for approval</Btn>
      </div>
    </Sheet>
  );
};
const Modals = () => {
  const { modal, close } = useApp();
  if (!modal) return null;
  const P = { pay: PayModal, invite: InviteModal, list: ListModal, unit: UnitModal, pet: PetModal }[modal.type];
  return P ? <P data={modal.data || {}} close={close} key={modal.type + JSON.stringify(modal.data || {})} /> : null;
};

/* ================================================================ SHELL */
const ROLES = {
  tenant: { name: "Tenant", person: "Faith Adhiambo", me: "Faith A.", pulse: "All calm at B-04. A guest is expected at 2 PM.", screens: TN, nav: [["today", "Today", Home], ["rent", "Rent", Wallet], ["visitors", "Visitors", UserPlus], ["fix", "Repairs", Wrench], ["services", "Services", PawPrint], ["market", "Sell", Store], ["account", "Account", User]] },
  homeowner: { name: "Homeowner", person: "Grace Njoroge", me: "Grace N.", pulse: "2 of 3 rentals let. Service charge due 5 October.", screens: HO, nav: [["today", "Today", Home], ["portfolio", "Portfolio", Building2], ["charges", "Service charge", Receipt], ["payments", "Payments", CreditCard], ["fix", "Repairs", Wrench], ["meters", "Utilities", Droplets], ["market", "Sell", Store], ["account", "Account", User]] },
  ihs: { name: "IHS operator", person: "MKeja Ops", me: "Ops", pulse: "Collections at 87%. 8 homes behind on rent.", screens: IH, nav: [["today", "Overview", LayoutGrid], ["money", "Finance", HandCoins], ["leasing", "Leasing", KeyRound], ["estates", "Estates", Building2]] },
  buyer: { name: "Shopper", person: "John Mutua", me: "John M.", pulse: "3 new items listed near Kilimani today.", screens: BY, nav: [["shop", "Shop", Store], ["item", "Item", Package], ["orders", "Orders", Truck], ["account", "Account", User]] },
};
const Mark = () => (
  <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
    <rect width="34" height="34" rx="10" fill={T.night} />
    <path d="M9 16.5 17 10l8 6.5V25H9z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    <rect x="14.5" y="17" width="5" height="5" rx="1" fill={T.light} />
  </svg>
);
const RoleMenu = () => {
  const { role, setRole, live } = useApp();
  const [o, setO] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setO(!o)} aria-expanded={o} aria-haspopup="menu" className="k-btn flex items-center gap-2 pl-3 pr-2.5 py-2" style={{ background: T.paper, borderRadius: 999 }}>
        <span style={t(12.5, 600, T.ink)}>{ROLES[role].name}</span><ChevronDown size={15} color={T.dim} />
      </button>
      {o && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setO(false)} />
          <div role="menu" className="absolute right-0 mt-2 w-64 z-50 p-1.5 k-rise" style={{ background: T.paper, borderRadius: 18, boxShadow: "0 18px 40px -16px rgba(20,21,40,.35)" }}>
            <p style={t(12, 500, T.dim)} className="px-3 pt-2 pb-1">{live ? "Switch view" : "Demo: view the app as"}</p>
            {Object.entries(ROLES).filter(([k]) => !live || live.roles.includes(k)).map(([k, v]) => (
              <button key={k} role="menuitem" onClick={() => { setRole(k); setO(false); }} className="k-btn w-full flex items-center justify-between px-3 py-2.5 text-left" style={{ borderRadius: 12, background: role === k ? T.sunk : "transparent" }}>
                <span><span style={t(13.5, 600, T.ink)} className="block">{v.name}</span><span style={t(12, 400, T.dim)}>{v.person}</span></span>
                {role === k && <Check size={16} color={T.sage} />}
              </button>
            ))}
            {live && (
              <form action="/auth/signout" method="post" className="mt-1 pt-1" style={{ borderTop: `1px solid ${T.line}` }}>
                <button type="submit" className="k-btn w-full text-left px-3 py-2.5" style={{ borderRadius: 12, ...t(13.5, 600, T.murram) }}>Sign out</button>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
};
const Dock = () => {
  const { role, screen, go, setAsk } = useApp();
  const nav = ROLES[role].nav, mid = Math.ceil(nav.length / 2);
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const measure = () => {
    const el = ref.current && ref.current.querySelector('[aria-current="page"]');
    setPos(el ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : null);
  };
  useIso(measure, [screen, role]);
  useEffect(() => { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, []);
  const item = ([k, l, I]) => {
    const on = screen === k;
    return (
      <button key={k} onClick={() => go(k)} aria-label={l} aria-current={on ? "page" : undefined} title={l}
        className="k-btn k-dockbtn relative flex items-center gap-2 shrink-0" style={{ height: 44, padding: on ? "0 14px 0 12px" : "0 11px", borderRadius: 999 }}>
        <I size={19} color={on ? T.night : T.nightDim} style={{ transition: "color .3s" }} />
        {on && <span className="hidden sm:inline whitespace-nowrap k-fadein" style={t(12.5, 600, T.night)}>{l}</span>}
      </button>
    );
  };
  return (
    <nav ref={ref} aria-label="Main" className="fixed z-40 flex items-center gap-1 p-1.5 k-dock k-dockin"
      style={{ bottom: 16, left: "50%", transform: "translateX(-50%)", background: T.night, borderRadius: 999, boxShadow: "0 18px 40px -12px rgba(20,21,40,.55)", maxWidth: "calc(100vw - 20px)", overflowX: "auto" }}>
      {pos && <span aria-hidden="true" style={{ position: "absolute", ...pos, borderRadius: 999, background: T.light, transition: "left .42s cubic-bezier(.2,.8,.2,1), width .42s cubic-bezier(.2,.8,.2,1)" }} />}
      {nav.slice(0, mid).map(item)}
      <button onClick={() => setAsk(true)} aria-label="Ask Keja" title="Ask Keja" className="k-btn k-orb relative shrink-0 flex items-center justify-center mx-1"
        style={{ width: 46, height: 46, borderRadius: 999, background: `radial-gradient(circle at 35% 30%, #A392F2, ${T.jac} 58%, #5B45B8)` }}>
        <Sparkles size={19} color="#fff" />
      </button>
      {nav.slice(mid).map(item)}
    </nav>
  );
};
const STAGGER = Array.from({ length: 12 }, (_, i) => `.k-screen > * > *:nth-child(${i + 1}), .k-page > *:nth-child(${i + 1}) { animation-delay: ${i * 70}ms } .k-stag > *:nth-child(${i + 1}) { animation-delay: ${i * 45}ms }`).join("\n");
const CSS = `
.k-btn { transition: transform .15s ease, filter .2s ease, background-color .25s ease, box-shadow .25s ease }
.k-btn:hover:not(:disabled) { filter: brightness(1.06) }
.k-btn:focus-visible, input:focus-visible, textarea:focus-visible, g[role="button"]:focus-visible { outline: 2px solid ${T.jac}; outline-offset: 2px; }
.k-dock::-webkit-scrollbar, .k-noscroll::-webkit-scrollbar { display: none } .k-dock, .k-noscroll { scrollbar-width: none }

@keyframes kin { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
.k-screen > * > *, .k-page > *, .k-stag > * { animation: kin .5s cubic-bezier(.2,.8,.2,1) backwards }
${STAGGER}
@keyframes kfade { from { opacity: 0 } to { opacity: 1 } }
@keyframes kfadeout { to { opacity: 0 } }
.k-fadein { animation: kfade .35s ease backwards }
.k-fadeout { animation: kfadeout .2s ease forwards }
@keyframes krise { from { transform: translateY(16px); opacity: 0 } to { transform: none; opacity: 1 } }
.k-rise { animation: krise .34s cubic-bezier(.2,.8,.2,1) backwards }
@keyframes kout { to { transform: translateY(14px); opacity: 0 } }
.k-out { animation: kout .2s ease-in forwards }
@keyframes kpop { 0% { transform: scale(.4); opacity: 0 } 70% { transform: scale(1.1); opacity: 1 } 100% { transform: none } }
.k-pop { transform-box: fill-box; transform-origin: center; animation: kpop .45s cubic-bezier(.2,.8,.2,1) backwards }
@keyframes kgrow { from { transform: scaleY(0) } to { transform: none } }
.k-grow { transform-box: fill-box; transform-origin: 50% 100%; animation: kgrow .8s cubic-bezier(.2,.8,.2,1) backwards }
@keyframes kwin { from { opacity: 0 } to { opacity: 1 } }
.k-win { animation: kwin .5s ease backwards }
@keyframes kribbon { from { opacity: 0; transform: scaleX(.25) } to { opacity: 1; transform: none } }
.k-ribbon { transform-box: fill-box; transform-origin: 0 50%; animation: kribbon .9s cubic-bezier(.2,.8,.2,1) backwards }
@keyframes kglow { 0%,100% { opacity: .5 } 50% { opacity: 1 } }
.k-glow { animation: kglow 3.2s ease-in-out infinite }
@keyframes kpulse { 0%,100% { box-shadow: 0 0 0 0 rgba(46,134,86,.45) } 60% { box-shadow: 0 0 0 7px rgba(46,134,86,0) } }
.k-pulse { animation: kpulse 2.4s ease-out infinite }
@keyframes korb { 0%,100% { box-shadow: 0 0 0 4px rgba(119,96,214,.3) } 50% { box-shadow: 0 0 0 9px rgba(119,96,214,.1) } }
.k-orb { animation: korb 3s ease-in-out infinite; transition: transform .25s cubic-bezier(.2,.8,.2,1) }
.k-orb:hover { transform: scale(1.08) rotate(10deg) }
@keyframes kdockin { from { transform: translate(-50%, 48px); opacity: 0 } to { transform: translate(-50%, 0); opacity: 1 } }
.k-dockin { animation: kdockin .6s cubic-bezier(.2,.8,.2,1) .2s backwards }
.k-dockbtn:hover:not([aria-current]) svg { transform: translateY(-2px); transition: transform .2s }

.k-lift { transition: transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s }
.k-lift:hover { transform: translateY(-4px); box-shadow: 0 18px 34px -22px rgba(20,21,40,.45) }
.k-zoom { transition: transform .5s cubic-bezier(.2,.8,.2,1) }
.k-lift:hover .k-zoom { transform: scale(1.15) rotate(-4deg) }
.k-chip { transition: transform .2s, background-color .2s } .k-chip:hover { transform: translateY(-2px) }
.k-row { margin-left: -10px; margin-right: -10px; padding-left: 10px !important; padding-right: 10px !important; width: calc(100% + 20px) !important; border-radius: 12px; transition: background-color .18s }
.k-row:hover { background-color: ${T.sunk} }
.k-rowh { transition: background-color .18s } .k-rowh:hover { background-color: ${T.sunk} }
.k-peek { transition: transform .25s cubic-bezier(.2,.8,.2,1) } .k-peek:hover { transform: translateY(-5px) }
.k-bld .k-body { transition: fill .25s } .k-bld:hover .k-body { fill: #34385F }
.k-collapse { display: grid; grid-template-rows: 1fr; transition: grid-template-rows .34s cubic-bezier(.2,.8,.2,1) }
.k-collapse > div { overflow: hidden; min-height: 0; transition: opacity .25s, transform .3s }
.k-collapse.is-gone { grid-template-rows: 0fr } .k-collapse.is-gone > div { opacity: 0; transform: translateX(24px) }
@keyframes kdots { 0%,80%,100% { opacity: .25; transform: none } 40% { opacity: 1; transform: translateY(-3px) } }
.k-dots span { display: inline-block; width: 6px; height: 6px; border-radius: 999px; background: ${T.dim}; margin: 0 2px; animation: kdots 1.1s infinite }
.k-dots span:nth-child(2) { animation-delay: .15s } .k-dots span:nth-child(3) { animation-delay: .3s }
@keyframes kflash { from { background-color: ${T.lightSoft} } to { background-color: rgba(255,255,255,0) } }
.k-flash { animation: kflash 1.3s ease }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-delay: 0ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important }
}
input::placeholder, textarea::placeholder { color: ${T.faint} }
`;

/** @param {{ initial?: { demo?: boolean } & Record<string, any> | null }} props */
export default function MKejaApp({ initial = null }) {
  const live = initial && !initial.demo ? initial : null;
  const [role, setRoleRaw] = useState(live?.role ?? "tenant");
  const [nav, setNav] = useState({ screen: "today", params: {} });
  const [modal, setModal] = useState(null);
  const [ask, setAskRaw] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [rent, setRent] = useState(live ? (live.tenant?.rent?.amount ?? 0) : 45000);
  const [scPaid, setScPaid] = useState(live ? !live.homeowner?.scInvoice : false);
  const [listings, setListings] = useState(live ? live.listings : LISTINGS0);
  const [passes, setPasses] = useState(live ? (live.tenant?.passes ?? []) : PASSES0);
  const [gate, setGate] = useState(live ? (live.tenant?.gate ?? []) : GATE0);
  const [gateLog, setGateLog] = useState(live ? (live.tenant?.gateLog ?? []) : LOG0);
  const [units, setUnits] = useState(live ? (live.homeowner?.units ?? []) : UNITS0);
  const [orders, setOrders] = useState(live ? live.orders : ORDERS0);

  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap";
    document.head.appendChild(l);
    return () => document.head.removeChild(l);
  }, []);

  const setAsk = (v) => {
    if (v) { setAskRaw(true); return; }
    setAskRaw((a) => (a ? "closing" : a));
    setTimeout(() => setAskRaw((a) => (a === "closing" ? false : a)), 200);
  };
  const go = (screen, params = {}) => { setNav({ screen, params }); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" }); };
  const setRole = (r) => { setRoleRaw(r); setNav({ screen: ROLES[r].nav[0][0], params: {} }); setAsk(false); };
  const toast = (text, kind = "ok") => {
    if (!text) return;
    const id = Math.random();
    setToasts((s) => [...s, { id, text, kind }]);
    setTimeout(() => setToasts((s) => s.map((x) => (x.id === id ? { ...x, out: true } : x))), 2400);
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), 2650);
  };
  const r = ROLES[role];

  const store = {
    role, setRole, screen: nav.screen, params: nav.params, go, toast, me: live ? live.me.short : r.me,
    live, fail: (e) => toast(e?.message || "Something went wrong. Try again.", "error"),
    modal, open: (type, data = {}) => setModal({ type, data }), ask, setAsk,
    close: () => { setModal((m) => (m ? { ...m, closing: true } : m)); setTimeout(() => setModal((m) => (m && m.closing ? null : m)), 200); },
    rent, payRent: () => setRent(0), scPaid, setScPaid,
    listings, addListing: (it) => setListings((s) => [{ id: Date.now(), c: "Good", seller: r.me, area: role === "homeowner" ? "Riverside" : "Kilimani", views: 0, saves: 0, ...it }, ...s]),
    passes, setPasses, addPass: (p) => setPasses((s) => [p, ...s]),
    gate, gateLog, admit: (id, ok) => {
      const g = gate.find((x) => x.id === id);
      setGate((s) => s.map((x) => (x.id === id ? { ...x, status: ok ? "in" : "away" } : x)));
      if (live) api.gateDecision(id, ok).catch((e) => toast(e.message, "error"));
      if (g) setGateLog((l) => [["Just now", `${g.name} ${ok ? "let in" : "turned away"}`, ok ? "ok" : "neutral"], ...l]);
    },
    units, listUnit: (id) => {
      const u = units.find((x) => x.id === id);
      setUnits((s) => s.map((x) => (x.id === id ? { ...x, status: "listed" } : x)));
      if (live && u?.uid) api.listUnit(u.uid).catch((e) => toast(e.message, "error"));
    }, addUnit: (u) => setUnits((s) => [...s, u]),
    orders, addOrder: (it, p) => it && setOrders((s) => [{ id: 1025 + s.length, t: it.t, p, at: 0, note: "The seller has been told" }, ...s]),
  };
  const Screen = r.screens[nav.screen] || r.screens[r.nav[0][0]];

  return (
    <Ctx.Provider value={store}>
      <style>{CSS}</style>
      <div style={{ background: T.stone, minHeight: "100vh", fontFamily: FONT, color: T.ink2 }}>
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 pt-5">
          <div className="flex items-center gap-2.5"><Mark /><span style={t(18, 600, T.ink, { letterSpacing: "-0.02em" })}>MKeja</span></div>
          <div className="hidden md:flex items-center gap-2.5 px-4 py-2" style={{ background: T.paper, borderRadius: 999 }}>
            <span className="k-pulse" style={{ width: 8, height: 8, borderRadius: 999, background: T.sage }} /><span style={t(12.5, 500, T.ink2)}>{live ? `Signed in as ${live.me.name}` : r.pulse}</span>
          </div>
          <div className="flex items-center gap-2">
            <RoleMenu />
            <button className="k-btn relative flex items-center justify-center" aria-label="Notifications" style={{ width: 38, height: 38, borderRadius: 999, background: T.paper }}>
              <Bell size={17} color={T.ink2} /><span style={{ position: "absolute", top: 9, right: 10, width: 7, height: 7, borderRadius: 999, background: T.murram }} />
            </button>
          </div>
        </header>
        <p className="md:hidden px-4 pt-3 flex items-center gap-2" style={t(12.5, 500, T.ink2)}><span style={{ width: 7, height: 7, borderRadius: 999, background: T.sage }} />{live ? `Signed in as ${live.me.name}` : r.pulse}</p>
        <main className="px-4 sm:px-6 lg:px-10 pt-6" style={{ paddingBottom: 120 }}>
          <div className="mx-auto k-screen" style={{ maxWidth: 1180 }} key={role + nav.screen + JSON.stringify(nav.params)}>
            <Screen />
          </div>
        </main>
        <Dock />
        <div className="fixed z-50 left-1/2 flex flex-col items-center gap-2" style={{ bottom: 88, transform: "translateX(-50%)" }} aria-live="polite">
          {toasts.map((x) => (
            <div key={x.id} className={cx("flex items-center gap-2.5 px-4 py-2.5", x.out ? "k-out" : "k-rise")} style={{ background: T.ink, borderRadius: 999, boxShadow: "0 12px 30px -12px rgba(20,21,40,.5)" }}>
              {x.kind === "error" ? <X size={15} color="#FF9B85" /> : <Check size={15} color={T.light} />}<span style={t(13, 500, "#fff")} className="whitespace-nowrap">{x.text}</span>
            </div>
          ))}
        </div>
        <Modals />
        <AskSheet />
      </div>
    </Ctx.Provider>
  );
}
