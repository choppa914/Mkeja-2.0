"use client";

/* ==========================================================================
   MKeja's design system.

   One language, shared by every role's screens: the colour scale, the type
   scale, the motion, and the pieces built from them. "Lit windows" is the
   idea behind it — a home that is settled glows, one that needs attention
   goes dark or red — so the same palette carries a tenant's building, an
   owner's skyline and the operator's heatmap.

   Everything here is presentational. Screens live in their own files and read
   their data from the app context (`useApp`).
   ========================================================================== */

import React, { useState, useEffect, useLayoutEffect, useRef, createContext, useContext } from "react";
import {
  Check, Sparkles, User, X, Camera, Truck, Car, Wrench, Monitor, Flame, Box,
} from "lucide-react";

export const T = {
  stone: "#E9EAE4", paper: "#FFFFFF", sunk: "#F2F3EE", line: "#E0E1DA",
  ink: "#1A1B24", ink2: "#474956", dim: "#7C7F8B", faint: "#A9ACB5",
  night: "#1E2038", night2: "#292C4A", cell: "#24274A", nightLine: "rgba(255,255,255,.1)", nightDim: "#A4A7C4",
  light: "#FFC845", lightSoft: "#FFF2CC", lightDk: "#8F6A00",
  jac: "#7760D6", jacSoft: "#EDEAFB",
  sage: "#2E8656", sageSoft: "#E1F0E6", murram: "#C4502C", murramSoft: "#F8E4DC", sky: "#3A78AA", skySoft: "#E2EDF6",
};
export const FONT = "Poppins, system-ui, sans-serif";
export const t = (s, w = 400, c = T.ink2, x = {}) => ({ fontFamily: FONT, fontSize: s, fontWeight: w, color: c, lineHeight: 1.45, ...x });
/**
 * Display type is fluid. A 34px headline reads as 34px on a laptop and as 25px
 * on a 360px phone, moving smoothly between the two rather than snapping at a
 * breakpoint. Small sizes are left alone: body text should not move.
 */
const fluid = (px) => (px < 20 ? px : `clamp(${Math.round(px * 0.72)}px, ${(px * 0.6).toFixed(1)}px + 1.5vw, ${px}px)`);
export const display = (s, c = T.ink) => ({ ...t(s, 600, c, { lineHeight: 1.14, letterSpacing: "-0.025em" }), fontSize: fluid(s) });
export const num = { fontVariantNumeric: "tabular-nums" };
export const kes = (n) => Math.round(n).toLocaleString("en-KE");
export const fmt = (n) => "KES " + kes(n);
export const short = (n) => (n >= 1e6 ? `KES ${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `KES ${Math.round(n / 1e3)}k` : fmt(n));
export const cx = (...a) => a.filter(Boolean).join(" ");
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

/* ---------------------------------------------------------------- motion */
export const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
export const reduced = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const useMounted = (delay = 40) => {
  const [m, setM] = useState(false);
  useEffect(() => { const id = setTimeout(() => setM(true), delay); return () => clearTimeout(id); }, []);
  return m;
};
export const useCount = (target, dur = 900) => {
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
export const AnimNum = ({ text }) => {
  const str = String(text), m = str.match(/\d[\d,]*\.?\d*/);
  const n = m ? parseFloat(m[0].replace(/,/g, "")) : 0;
  const v = useCount(n);
  if (!m) return str;
  const dec = (m[0].split(".")[1] || "").length;
  const out = m[0].includes(",") || n >= 1000 ? v.toLocaleString("en-KE", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
  return str.replace(m[0], out);
};

export const TONE = {
  neutral: [T.sunk, T.ink2], ok: [T.sageSoft, T.sage], due: [T.lightSoft, T.lightDk], bad: [T.murramSoft, T.murram],
  info: [T.skySoft, T.sky], ai: [T.jacSoft, T.jac], dark: ["rgba(255,255,255,.1)", "#fff"], paper: [T.paper, T.ink2],
};
export const DOT = { ok: T.sage, due: T.lightDk, bad: T.murram, info: T.sky, ai: T.jac, neutral: T.faint };

/* ------------------------------------------------- categories and visitors */
export const CAT = {
  furniture: { label: "Furniture", bg: "#E4DFD3", icon: Box },
  electronics: { label: "Electronics", bg: "#DAE2EA", icon: Monitor },
  appliances: { label: "Appliances", bg: "#ECE3CF", icon: Flame },
};
export const KIND = {
  Guest: { icon: User, bg: "#2A2D4A" }, Delivery: { icon: Truck, bg: "#1F3D36" },
  Rideshare: { icon: Car, bg: "#43352A" }, Service: { icon: Wrench, bg: "#35295F" },
};

/* ------------------------------------------------------------ primitives */
export const Panel = ({ children, pad = 20, className = "", style }) => (
  <section className={className} style={{ background: T.paper, borderRadius: 20, padding: pad, ...style }}>{children}</section>
);
export const PanelHead = ({ title, note, action }) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div>
      <h2 style={t(15, 600, T.ink, { letterSpacing: "-0.01em" })}>{title}</h2>
      {note && <p style={t(12.5, 400, T.dim)} className="mt-0.5">{note}</p>}
    </div>
    {action}
  </div>
);
export const Scene = ({ children }) => (
  <section style={{ background: `radial-gradient(110% 90% at 85% 100%, ${T.night2} 0%, ${T.night} 62%)`, borderRadius: 28, color: "#fff" }} className="p-6 lg:p-8 relative overflow-hidden">{children}</section>
);
export const Title = ({ children, sub, action }) => (
  <header className="flex items-end justify-between gap-4 flex-wrap">
    <div style={{ maxWidth: 700 }}>
      <h1 style={display(28)}>{children}</h1>
      {sub && <p style={t(14, 400, T.dim)} className="mt-2">{sub}</p>}
    </div>
    {action}
  </header>
);
export const Chip = ({ tone = "neutral", children }) => {
  const [bg, fg] = TONE[tone];
  return <span style={{ background: bg, borderRadius: 999, ...t(11.5, 600, fg) }} className="inline-flex items-center gap-1 px-2.5 py-1 whitespace-nowrap">{children}</span>;
};
export const BTN = {
  ink: { background: T.night, color: "#fff" },
  light: { background: T.light, color: T.night },
  line: { background: "transparent", color: T.ink, boxShadow: `inset 0 0 0 1px ${T.line}` },
  onDark: { background: "rgba(255,255,255,.08)", color: "#fff", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.16)" },
  soft: { background: T.sunk, color: T.ink },
  ai: { background: T.jac, color: "#fff" },
};
export const Btn = ({ kind = "ink", sm, full, icon: I, children, onClick, label, disabled }) => (
  <button onClick={onClick} aria-label={label} disabled={disabled}
    className={cx("k-btn inline-flex items-center justify-center gap-2 transition active:scale-95 whitespace-nowrap", full && "w-full")}
    style={{ ...BTN[kind], borderRadius: 999, padding: sm ? "7px 14px" : "11px 20px", opacity: disabled ? 0.4 : 1, cursor: disabled ? "not-allowed" : "pointer", ...t(sm ? 12 : 13.5, 600, BTN[kind].color) }}>
    {I && <I size={sm ? 14 : 16} />}{children}
  </button>
);
export const Seg = ({ value, onChange, options, dark, soft, label }) => {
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
export const Lead = ({ icon: I, tone = "neutral" }) => {
  const [bg, fg] = TONE[tone];
  return <span className="shrink-0 flex items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, background: bg }}><I size={17} color={fg} /></span>;
};
export const Item = ({ lead, title, detail, right, onClick, last }) => {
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
export const Money = ({ v, size = 28, c = T.ink }) => {
  const n = useCount(v);
  return <span style={{ ...display(size, c), ...num }}><span style={t(size * 0.42, 500, c, { opacity: 0.6, marginRight: 5 })}>KES</span>{kes(n)}</span>;
};
export const Bar = ({ pct, color = T.night, track = T.sunk, h = 8 }) => {
  const m = useMounted();
  return (
    <div style={{ height: h, borderRadius: 999, background: track, overflow: "hidden" }}>
      <div style={{ width: m ? `${Math.min(100, pct)}%` : "0%", height: "100%", borderRadius: 999, background: color, transition: "width 1s cubic-bezier(.2,.8,.2,1)" }} />
    </div>
  );
};
export const Figures = ({ items, cols2 }) => (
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
export const Strip = ({ items }) => (
  <div className="grid grid-cols-3 gap-px mt-7 overflow-hidden" style={{ background: T.nightLine, borderRadius: 16 }}>
    {items.map(([I, l, v]) => (
      <div key={l} className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-2" style={{ background: T.cell }}>
        <I size={16} color={T.nightDim} />
        <div className="min-w-0"><div style={t(11.5, 500, T.nightDim)}>{l}</div><div style={t(13, 600, "#fff")} className="truncate">{v}</div></div>
      </div>
    ))}
  </div>
);
export const Timeline = ({ items }) => (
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
export const Steps = ({ steps, at }) => (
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
export const Ring = ({ pct, size = 128, stroke = 10, color = T.night, track = T.sunk, children }) => {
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
export const Spark = ({ vals, color = T.night, w = 120, h = 40 }) => {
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
export const Switch = ({ on, onChange, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="k-btn relative shrink-0"
    style={{ width: 42, height: 24, borderRadius: 999, background: on ? T.sage : T.line, transition: "background .2s" }}>
    <span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: 999, background: "#fff", transition: "left .2s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
  </button>
);
export const Field = ({ label, value, onChange, placeholder, area, defaultValue, type = "text" }) => {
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
export const Drop = ({ label, done }) => {
  const [d, setD] = useState(!!done);
  return (
    <button type="button" onClick={() => setD(true)} className="k-btn flex flex-col items-center justify-center gap-1.5 text-center p-3"
      style={{ borderRadius: 16, minHeight: 84, background: d ? T.sageSoft : "transparent", border: d ? "1.5px solid transparent" : `1.5px dashed ${T.faint}` }}>
      {d ? <Check size={18} color={T.sage} /> : <Camera size={18} color={T.dim} />}
      <span style={t(12, 500, d ? T.sage : T.dim)}>{d ? `${label} added` : `Add ${label.toLowerCase()}`}</span>
    </button>
  );
};
export const Insight = ({ children, action, last }) => (
  <div className="flex gap-3 py-3.5" style={{ borderBottom: last ? "none" : `1px solid ${T.line}` }}>
    <span className="shrink-0 flex items-center justify-center" style={{ width: 28, height: 28, borderRadius: 999, background: T.jacSoft }}><Sparkles size={14} color={T.jac} /></span>
    <div className="flex-1"><div style={t(13.5, 400, T.ink)}>{children}</div>{action && <div className="mt-2.5">{action}</div>}</div>
  </div>
);

/* --------------------------------------------------------- illustrations */
export const Building = ({ floors = 6, cols = 4, mark = [2, 1], tag = "B-04", w = 230 }) => {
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
export const Skyline = ({ units, sel, onPick, onAdd, h = 236 }) => {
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
export const Flow = ({ total, parts, label = "Rent collected" }) => {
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
export const QR = ({ seed = 7, size = 112 }) => {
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
export const Needs = ({ items, title = "Needs you" }) => {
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
export const Product = ({ it, onBuy, onOpen, mine }) => {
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

/* ------------------------------------------------- operator-density pieces */
export const Ticker = ({ items }) => (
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
export const OpsHead = ({ title, sub, action }) => (
  <header className="flex items-end justify-between gap-4 flex-wrap">
    <div><h1 style={display(24)}>{title}</h1>{sub && <p style={t(13, 400, T.dim)} className="mt-1">{sub}</p>}</div>
    {action}
  </header>
);
export const StageDots = ({ at, steps }) => (
  <span className="inline-flex items-center gap-1">
    {steps.map((s, i) => <span key={s} title={s} style={{ width: i === at ? 16 : 6, height: 6, borderRadius: 999, background: i <= at ? T.night : T.line, transition: "width .4s cubic-bezier(.2,.8,.2,1), background-color .4s" }} />)}
  </span>
);

/* ----------------------------------------------------------- modal shell */
export const Sheet = ({ title, onClose, children }) => {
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

/* ------------------------------------------------------------- animations */
export const STAGGER = Array.from({ length: 12 }, (_, i) => `.k-screen > * > *:nth-child(${i + 1}), .k-page > *:nth-child(${i + 1}) { animation-delay: ${i * 70}ms } .k-stag > *:nth-child(${i + 1}) { animation-delay: ${i * 45}ms }`).join("\n");
export const CSS = `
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

/* ---------------------------------------------------------------- the frame
   The app runs from a 320px phone to an ultrawide desktop. One wrapper decides
   how wide the content may get, widening in steps rather than stretching a
   two-column layout across 2,500px. Nothing may ever scroll sideways: tables
   and the dock scroll inside themselves instead. */
.k-wrap { width: 100%; margin-inline: auto; max-width: 1180px; min-width: 0 }
@media (min-width: 1536px) { .k-wrap { max-width: 1340px } }
@media (min-width: 1800px) { .k-wrap { max-width: 1520px } }
@media (min-width: 2200px) { .k-wrap { max-width: 1680px } }
.k-app { overflow-x: clip }
.k-app img, .k-app svg { max-width: 100% }
.k-app table { width: 100% }

/* Phones with a rounded chin: keep the dock and the page clear of it. */
.k-dock { bottom: calc(16px + env(safe-area-inset-bottom, 0px)) !important }
.k-main { padding-bottom: calc(120px + env(safe-area-inset-bottom, 0px)) }

/* Very short landscape phones: give the sticky detail panes room to scroll. */
@media (max-height: 520px) {
  .lg\\:sticky { position: static !important }
}
`;

