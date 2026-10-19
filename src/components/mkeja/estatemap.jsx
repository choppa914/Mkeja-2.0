"use client";

/* ==========================================================================
   The estate world: property management played like a strategy game.

   The homeowner's and the operator's home screens open on an isometric map of
   the estates. Each block is a building, each window a home, lit the way the
   rest of the app lights a home: amber when the rent is in, pale when it is
   due, red when it is behind, dark when nobody lives there. Pins stand over
   whatever needs a decision, and a moving van parks outside every block with
   someone moving in or a new owner taking the keys.

   Around the map float the instruments: headline numbers top left, a site
   switcher, an inspector for whatever is selected, the camera controls, a
   move-in tracker along the bottom and a tabbed table beside it. Everything
   on the map can be clicked, and everything in the cards finds itself on the
   map.

   The scene is plain SVG drawn from a list of boxes, so it costs nothing to
   load, works on a phone, and redraws in a quarter turn when you rotate it.
   ========================================================================== */

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Search, ChevronDown, ChevronRight, ChevronLeft, Plus, Minus, RotateCcw, RotateCw, Home, X, Crosshair,
  Wallet, Building2, Wrench, KeyRound, HandCoins, Truck, Check, Users, Percent, Landmark, ArrowUpRight,
} from "lucide-react";
import { T, FONT, fmt, short, plural, useApp, reduced } from "./ui";
import { useOnboarding, derive } from "./onboarding";

// The 3D world is browser-only and heavy, so it loads after the page.
const Estate3D = dynamic(() => import("./estate3d"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: "radial-gradient(70% 60% at 50% 45%, #F4F6FF, #DCE3FA)" }}>
      <span className="k-dots" aria-label="Building the estate"><span /><span /><span /></span>
    </div>
  ),
});

/* ---------------------------------------------------------------- the look */
const W = {
  blue: "#2F5BEA", blueDk: "#2445C2", blueSoft: "#E8EEFF", blueLine: "#C9D6FF",
  ground: "#EBEFFC", ground2: "#E1E7FA", road: "#D6DDF5", lane: "#FFFFFF", grass: "#DDF1E4",
  wallR: "#FFFFFF", wallL: "#E3E8F8", roof: "#3A63EA", roofEdge: "#2648C8",
  ink: "#161A38", ink2: "#4A5072", dim: "#7A80A0", line: "#E7EAF5",
  green: "#1F9D63", greenSoft: "#E2F5EB", amber: "#B07A00", amberSoft: "#FFF2D4",
  red: "#D4462F", redSoft: "#FCE6E1", grey: "#5E6487", greySoft: "#EEF0F7",
};
const f = (s, w = 400, c = W.ink, x = {}) => ({ fontFamily: FONT, fontSize: s, fontWeight: w, color: c, lineHeight: 1.35, ...x });
const card = {
  background: "rgba(255,255,255,.94)", borderRadius: 18, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
  boxShadow: "0 14px 34px -16px rgba(38,52,120,.32), 0 1px 2px rgba(38,52,120,.06)",
};
const WIN = { paid: T.light, due: "#FBE6A6", late: "#E2583E", vacant: "#2B3060", ghost: "#EDF0FA", mine: T.light };
const WORD = { paid: "Paid", due: "Due", late: "Behind", vacant: "Empty", listed: "Listed", occupied: "Let" };
const TONE = { paid: "ok", due: "due", late: "bad", vacant: "neutral", listed: "info", occupied: "ok" };
const PILL = { ok: [W.greenSoft, W.green], due: [W.amberSoft, W.amber], bad: [W.redSoft, W.red], info: [W.blueSoft, W.blue], neutral: [W.greySoft, W.grey] };

export const Pill = ({ tone = "neutral", children }) => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap" style={{ background: PILL[tone][0], borderRadius: 8, padding: "3px 9px", ...f(11.5, 600, PILL[tone][1]) }}>{children}</span>
);
const Mini = ({ pct, color = W.green, w = 52 }) => (
  <span className="inline-block align-middle" style={{ width: w, height: 5, borderRadius: 9, background: W.line, overflow: "hidden" }}>
    <span className="block h-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color, borderRadius: 9, transition: "width .8s cubic-bezier(.2,.8,.2,1)" }} />
  </span>
);
const IconTile = ({ icon: I, size = 40 }) => (
  <span className="shrink-0 flex items-center justify-center" style={{ width: size, height: size, borderRadius: 12, background: W.blueSoft }}>
    <I size={size * 0.48} color={W.blue} />
  </span>
);

/* ------------------------------------------------------------ the geometry */
const S = 24;                       // pixels per tile
const C = 0.866;
const P = (x, y, z = 0) => [(x - y) * S * C, (x + y) * S * 0.5 - z * S];
const pts = (a) => a.map((p) => p.join(",")).join(" ");
const WORLD = 54;
const turn = (x, y, k) => {         // a quarter turn about the middle of the world, k times
  let a = x, b = y;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) { const n = WORLD - b; b = a; a = n; }
  return [a, b];
};
const turnBox = (b, k) => {
  const c = [turn(b.x, b.y, k), turn(b.x + b.w, b.y, k), turn(b.x, b.y + b.d, k), turn(b.x + b.w, b.y + b.d, k)];
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { ...b, x, y, w: Math.max(...xs) - x, d: Math.max(...ys) - y };
};

/* --------------------------------------------------------------- the scene
   Up to four estates on a 54-tile square, split by two roads. Each estate gets
   one to three blocks sized to its homes, a car park in front and trees. */
const SLOTS = [[2, 2], [30, 2], [2, 30], [30, 30]];
const CODES = (name) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

// Block letters as the estates use them, so a home's code names its block.
const LETTERS = { "Kilimani Heights": ["A", "B"], "Riverside Villas": ["C"], "Ngong View": ["G", "N"] };

export const buildScene = (estates) => {
  const sites = estates.slice(0, 4).map((e, si) => {
    const [ox, oy] = SLOTS[si];
    const n = e.units.length;
    const nb = Math.min(3, Math.max(1, Math.ceil(n / 12)));
    const per = Math.ceil(n / nb);
    const floors = Math.max(2, Math.ceil(per / 3));
    const blocks = Array.from({ length: nb }, (_, bi) => ({
      id: `${si}-${bi}`, site: si, letter: (e.letters ?? LETTERS[e.name] ?? [])[bi] ?? String.fromCharCode(65 + bi),
      x: ox + 1 + bi * 7, y: oy + 2, w: 5, d: 4, h: floors * 1.15 + 0.5, floors, cr: 2, cl: 1, units: [],
    }));
    e.units.forEach((s, i) => {
      const b = blocks[Math.floor(i / per)] ?? blocks[blocks.length - 1];
      const unit = typeof s === "string" ? { status: s } : s;
      b.units.push({ ...unit, code: unit.code ?? `${b.letter}-${String(b.units.length + 1).padStart(2, "0")}` });
    });
    const trees = [[ox + 0.2, oy + 9.5], [ox + 6.4, oy + 0.6], [ox + 13.4, oy + 0.6], [ox + 20.2, oy + 9.5], [ox + 0.2, oy + 13.5], [ox + 20.4, oy + 13.6]];
    return {
      key: e.name, idx: si, name: e.name, code: CODES(e.name), blocks, trees,
      lot: { x: ox + 1, y: oy + 9, w: 19, d: 5 }, pad: { x: ox, y: oy, w: 21, d: 15 },
      center: [ox + 10.5, oy + 6.5], meta: e.meta ?? {},
    };
  });
  const parks = SLOTS.slice(sites.length).map(([ox, oy], i) => ({
    id: `park${i}`, pad: { x: ox + 2, y: oy + 2, w: 17, d: 12 },
    trees: [[ox + 4, oy + 4], [ox + 8, oy + 3.5], [ox + 13, oy + 4.5], [ox + 17, oy + 4], [ox + 5, oy + 10], [ox + 10, oy + 12], [ox + 16, oy + 11], [ox + 12, oy + 8]],
  }));
  return { sites, parks };
};

/** Every window on a block, with the face it sits on, so we can draw and hit it. */
const windowsOf = (b) => {
  const out = [];
  const perFloor = b.cr + b.cl;
  b.units.forEach((u, i) => {
    const fl = Math.floor(i / perFloor), slot = i % perFloor;
    const z1 = 0.45 + fl * 1.15, z2 = z1 + 0.72;
    if (slot < b.cr) {                                    // the long face, y = y + d
      const span = b.w / b.cr, a = b.x + slot * span + span * 0.22, e = a + span * 0.56;
      out.push({ u, poly: [P(a, b.y + b.d, z1), P(e, b.y + b.d, z1), P(e, b.y + b.d, z2), P(a, b.y + b.d, z2)] });
    } else {                                              // the short face, x = x + w
      const s2 = slot - b.cr, span = b.d / b.cl, a = b.y + s2 * span + span * 0.22, e = a + span * 0.56;
      out.push({ u, poly: [P(b.x + b.w, a, z1), P(b.x + b.w, e, z1), P(b.x + b.w, e, z2), P(b.x + b.w, a, z2)] });
    }
  });
  return out;
};

/* ------------------------------------------------------------ scene pieces */
const Block = ({ b, on, dim, onPick, onUnit, paint }) => {
  const { x, y, w, d, h } = b;
  const top = [P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)];
  const right = [P(x + w, y, 0), P(x + w, y + d, 0), P(x + w, y + d, h), P(x + w, y, h)];
  const left = [P(x, y + d, 0), P(x + w, y + d, 0), P(x + w, y + d, h), P(x, y + d, h)];
  const [lx, ly] = P(x + 0.7, y + 0.6, h);
  return (
    <g className="k-bldg" style={{ cursor: "pointer", opacity: dim ? 0.55 : 1, transition: "opacity .4s" }} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <polygon points={pts([P(x - 0.25, y - 0.25), P(x + w + 0.6, y - 0.25), P(x + w + 0.6, y + d + 0.6), P(x - 0.25, y + d + 0.6)])} fill="rgba(40,56,130,.10)" />
      <polygon points={pts(left)} fill={W.wallL} />
      <polygon points={pts(right)} fill={W.wallR} />
      {/* blue corner trim and plinth, the concept's steel frame */}
      <polyline points={pts([P(x + w, y + d, 0), P(x + w, y + d, h)])} stroke={W.blue} strokeWidth="2.2" />
      <polyline points={pts([P(x, y + d, 0.18), P(x + w, y + d, 0.18), P(x + w, y, 0.18)])} stroke={W.blue} strokeWidth="2" fill="none" opacity=".7" />
      <polygon points={pts(top)} fill={W.roof} />
      <polygon points={pts([P(x + 0.35, y + 0.35, h + 0.02), P(x + w - 0.35, y + 0.35, h + 0.02), P(x + w - 0.35, y + d - 0.35, h + 0.02), P(x + 0.35, y + d - 0.35, h + 0.02)])} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1.2" />
      <polyline points={pts([P(x, y + d, h), P(x + w, y + d, h), P(x + w, y, h)])} stroke={W.roofEdge} strokeWidth="2.4" fill="none" />
      <text transform={`matrix(${C},0.5,${-C},0.5,${lx},${ly})`} style={{ font: `600 11px ${FONT}`, fill: "rgba(255,255,255,.9)", letterSpacing: ".04em" }}>BLOCK {b.letter}</text>
      {windowsOf(b).map(({ u, poly }, wi) => {
        const fill = paint(u);
        return (
          <polygon key={wi} points={pts(poly)} fill={fill} stroke={W.blue} strokeWidth="1.1"
            className={u.status === "late" ? "k-glow" : undefined}
            onClick={onUnit ? (e) => { e.stopPropagation(); onUnit(u); } : undefined} style={{ cursor: onUnit ? "pointer" : "inherit" }}>
            <title>{`${u.code} · ${WORD[u.status] ?? u.status}`}</title>
          </polygon>
        );
      })}
      {on && <polygon points={pts([P(x - 0.4, y - 0.4), P(x + w + 0.4, y - 0.4), P(x + w + 0.4, y + d + 0.4), P(x - 0.4, y + d + 0.4)])} fill="none" stroke={W.blue} strokeWidth="2" strokeDasharray="5 4" className="k-march" />}
    </g>
  );
};

const Tree = ({ x, y, s = 1 }) => {
  const [bx, by] = P(x, y, 0);
  return (
    <g pointerEvents="none">
      <ellipse cx={bx} cy={by + 2} rx={9 * s} ry={4.5 * s} fill="rgba(40,56,130,.12)" />
      <rect x={bx - 1.6 * s} y={by - 16 * s} width={3.2 * s} height={16 * s} rx="1.4" fill="#8A6A4E" />
      <ellipse cx={bx} cy={by - 24 * s} rx={10 * s} ry={13 * s} fill="#5CC384" />
      <ellipse cx={bx - 3 * s} cy={by - 29 * s} rx={4.5 * s} ry={5.5 * s} fill="#8BDBA8" opacity=".75" />
    </g>
  );
};

/** A small van, drawn on the ground at (x, y), pointing along the long face. */
const Van = ({ x, y, color = W.blue, label, on, onPick, tag }) => {
  const box = (x0, y0, w, d, h, z0, colTop, colL, colR) => (
    <>
      <polygon points={pts([P(x0, y0 + d, z0), P(x0 + w, y0 + d, z0), P(x0 + w, y0 + d, z0 + h), P(x0, y0 + d, z0 + h)])} fill={colL} />
      <polygon points={pts([P(x0 + w, y0, z0), P(x0 + w, y0 + d, z0), P(x0 + w, y0 + d, z0 + h), P(x0 + w, y0, z0 + h)])} fill={colR} />
      <polygon points={pts([P(x0, y0, z0 + h), P(x0 + w, y0, z0 + h), P(x0 + w, y0 + d, z0 + h), P(x0, y0 + d, z0 + h)])} fill={colTop} />
    </>
  );
  const [tx, ty] = P(x + 1.2, y + 0.5, 2.6);
  const [lx, ly] = P(x + 0.3, y + 1.2, 0.55);
  return (
    <g style={{ cursor: "pointer" }} onClick={(e) => { e.stopPropagation(); onPick?.(); }}>
      <polygon points={pts([P(x - 0.2, y - 0.1), P(x + 3.6, y - 0.1), P(x + 3.6, y + 1.5), P(x - 0.2, y + 1.5)])} fill="rgba(40,56,130,.14)" />
      {box(x, y, 2.4, 1.2, 1.35, 0.15, "#FFFFFF", "#F2F4FB", "#E2E7F6")}
      {box(x + 2.4, y + 0.05, 0.95, 1.1, 0.95, 0.15, color, color, "#1E3BA8")}
      <polygon points={pts([P(x + 3.35, y + 0.2, 0.62), P(x + 3.35, y + 1.0, 0.62), P(x + 3.35, y + 1.0, 0.98), P(x + 3.35, y + 0.2, 0.98)])} fill="#BFD0FF" />
      <polygon points={pts([P(x, y + 1.2, 0.22), P(x + 2.4, y + 1.2, 0.22), P(x + 2.4, y + 1.2, 0.48), P(x, y + 1.2, 0.48)])} fill={color} />
      <text transform={`matrix(${C},0.5,0,1,${lx},${ly})`} style={{ font: `700 7px ${FONT}`, fill: color }}>{label}</text>
      {[[0.5, 1.2], [2.9, 1.15]].map(([a, bb]) => { const [cx, cy] = P(x + a, y + bb, 0.12); return <ellipse key={a} cx={cx} cy={cy} rx="3.4" ry="3" fill="#2B2F45" />; })}
      {on && <polygon points={pts([P(x - 0.5, y - 0.4), P(x + 3.9, y - 0.4), P(x + 3.9, y + 1.8), P(x - 0.5, y + 1.8)])} fill="none" stroke={W.blue} strokeWidth="1.8" strokeDasharray="4 3" className="k-march" />}
      {tag && (
        <g transform={`translate(${tx},${ty})`} pointerEvents="none">
          <rect x={-4} y={-15} width={tag.length * 5.7 + 16} height={19} rx="6" fill={W.blue} />
          <text x={4} y={-2} style={{ font: `600 10px ${FONT}`, fill: "#fff" }}>{tag}</text>
        </g>
      )}
    </g>
  );
};

const PIN_COL = { bad: W.red, due: "#E09A12", ai: "#7760D6", ok: W.green, info: W.blue };
const Pin = ({ x, y, z, tone, n, on, onPick, label }) => {
  const [px, py] = P(x, y, z);
  const c = PIN_COL[tone] ?? W.blue;
  return (
    <g transform={`translate(${px},${py})`} style={{ cursor: "pointer" }} onClick={(e) => { e.stopPropagation(); onPick(); }} className="k-bob">
      <ellipse cx="0" cy="2" rx="6" ry="2.6" fill="rgba(30,40,100,.22)" />
      <path d="M0 0 C -4 -8 -12 -14 -12 -24 A 12 12 0 1 1 12 -24 C 12 -14 4 -8 0 0 Z" fill={c} stroke="#fff" strokeWidth={on ? 2.6 : 1.6} />
      <circle cx="0" cy="-24" r="6.2" fill="#fff" />
      <text x="0" y="-21" textAnchor="middle" style={{ font: `700 8.5px ${FONT}`, fill: c }}>{n}</text>
      {on && label && (
        <g transform="translate(16,-36)" pointerEvents="none">
          <rect x="0" y="-12" width={label.length * 5.6 + 14} height="18" rx="6" fill={W.ink} />
          <text x="7" y="0" style={{ font: `600 10px ${FONT}`, fill: "#fff" }}>{label}</text>
        </g>
      )}
    </g>
  );
};

/* ================================================================ the map */
const WorldMap = ({ scene, rot, cam, setSize, sel, setSel, mode, paint, pins, vans, focus }) => {
  const ref = useRef(null);
  const drag = useRef(null);
  const dragged = useRef(false);
  const [moving, setMoving] = useState(false);
  const [motion, setMotion] = useState(false);
  useEffect(() => { setMotion(!reduced()); }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]));
    ro.observe(el);
    return () => ro.disconnect();
  }, [setSize]);

  // Rotate everything that sits on the ground, then paint far to near.
  const items = [];
  scene.sites.forEach((s) => {
    s.blocks.forEach((b0) => {
      const b = turnBox(b0, rot);
      items.push({ k: b.x + b.w / 2 + b.y + b.d / 2, el: (
        <Block key={b.id} b={b} on={(sel?.type === "site" && sel.key === s.key) || (sel?.type === "block" && sel.block === b0.id)} dim={focus != null && focus !== s.key}
          onPick={() => setSel({ type: "block", key: s.key, block: b0.id })}
          onUnit={(u) => setSel({ type: "unit", key: s.key, code: u.code })} paint={paint} />
      ) });
    });
    s.trees.forEach(([tx0, ty0], i) => { const [tx, ty] = turn(tx0, ty0, rot); items.push({ k: tx + ty, el: <Tree key={`${s.key}-t${i}`} x={tx} y={ty} s={i % 2 ? 0.85 : 1} /> }); });
  });
  vans.forEach((v) => {
    const [vx, vy] = turn(v.x, v.y, rot);
    items.push({ k: vx + vy + 1.5, el: <Van key={v.id} x={vx} y={vy} color={v.color} label={v.label} on={sel?.type === "van" && sel.id === v.id} tag={sel?.type === "van" && sel.id === v.id ? v.tag : null} onPick={() => setSel({ type: "van", id: v.id, key: v.site })} /> });
  });
  (scene.parks ?? []).forEach((pk) => pk.trees.forEach(([tx0, ty0], i) => { const [tx, ty] = turn(tx0, ty0, rot); items.push({ k: tx + ty, el: <Tree key={`${pk.id}-${i}`} x={tx} y={ty} s={i % 3 ? 0.9 : 1.15} /> }); }));
  items.sort((a, b) => a.k - b.k);

  const lotsAndPads = scene.sites.map((s) => {
    const pad = turnBox(s.pad, rot), lot = turnBox(s.lot, rot);
    const bays = [];
    for (let i = 0; i < 5; i++) {
      const b = turnBox({ x: s.lot.x + 0.6 + i * 3.7, y: s.lot.y + 0.7, w: 3.1, d: 2, h: 0 }, rot);
      bays.push(<polygon key={i} points={pts([P(b.x, b.y), P(b.x + b.w, b.y), P(b.x + b.w, b.y + b.d), P(b.x, b.y + b.d)])} fill="none" stroke="#F2B53A" strokeWidth="1.3" opacity=".85" />);
    }
    return (
      <g key={s.key}>
        <polygon points={pts([P(pad.x, pad.y), P(pad.x + pad.w, pad.y), P(pad.x + pad.w, pad.y + pad.d), P(pad.x, pad.y + pad.d)])} fill={W.ground2}
          stroke={sel?.key === s.key ? W.blueLine : "transparent"} strokeWidth="2" onClick={() => setSel({ type: "site", key: s.key })} style={{ cursor: "pointer" }} />
        <polygon points={pts([P(lot.x, lot.y), P(lot.x + lot.w, lot.y), P(lot.x + lot.w, lot.y + lot.d), P(lot.x, lot.y + lot.d)])} fill="#F6F8FF" pointerEvents="none" />
        {bays}
      </g>
    );
  });

  // Two roads crossing the middle, with dashed lanes; a van drives the long one.
  const road = (x, y, w, d) => { const b = turnBox({ x, y, w, d }, rot); return [P(b.x, b.y), P(b.x + b.w, b.y), P(b.x + b.w, b.y + b.d), P(b.x, b.y + b.d)]; };
  const lane = (a, b) => { const [x1, y1] = turn(...a, rot), [x2, y2] = turn(...b, rot); return [P(x1, y1), P(x2, y2)]; };
  const driveA = turn(26.5, -4, rot), driveB = turn(26.5, 58, rot);
  const [d1, d2] = [P(...driveA), P(...driveB)];

  const onDown = (e) => { if (e.button !== 0) return; drag.current = { x: e.clientX, y: e.clientY, cx: cam.cx, cy: cam.cy, moved: false }; };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true; setMoving(true);
    cam.set({ cx: d.cx - dx / cam.z, cy: d.cy - dy / cam.z }, true);
  };
  // A drag ends in a click; swallow that one so panning never selects or clears.
  const onUp = () => { const d = drag.current; drag.current = null; setMoving(false); if (d?.moved) { dragged.current = true; setTimeout(() => { dragged.current = false; }, 0); } };

  const vb = `${cam.cx - cam.w / (2 * cam.z)} ${cam.cy - cam.h / (2 * cam.z)} ${cam.w / cam.z} ${cam.h / cam.z}`;
  return (
    <div ref={ref} className="absolute inset-0" style={{ cursor: moving ? "grabbing" : "grab", touchAction: "none" }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
      onClickCapture={(e) => { if (dragged.current) e.stopPropagation(); }}>
      <svg width="100%" height="100%" viewBox={vb} role="img" aria-label={mode === "owner" ? "Map of your homes" : "Map of the estates"} style={{ display: "block" }}
        onClick={() => setSel(null)}>
        <defs>
          <radialGradient id="kw-sky" cx="50%" cy="40%" r="75%"><stop offset="0%" stopColor="#F4F6FF" /><stop offset="100%" stopColor="#DCE3FA" /></radialGradient>
        </defs>
        <rect x="-4000" y="-4000" width="8000" height="8000" fill="url(#kw-sky)" />
        <polygon points={pts([P(-6, -6), P(WORLD + 6, -6), P(WORLD + 6, WORLD + 6), P(-6, WORLD + 6)])} fill={W.ground} />
        {/* grass verges */}
        {[[-6, 22, 66, 1.2], [-6, 28.8, 66, 1.2], [23.8, -6, 1.2, 66], [29, -6, 1.2, 66]].map(([x, y, w, d], i) => <polygon key={i} points={pts(road(x, y, w, d))} fill={W.grass} />)}
        <polygon points={pts(road(-6, 23, 66, 5.8))} fill={W.road} />
        <polygon points={pts(road(25, -6, 4, 66))} fill={W.road} />
        {(() => { const [a, b] = lane([-6, 25.9], [60, 25.9]); return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={W.lane} strokeWidth="2" strokeDasharray="12 12" />; })()}
        {(() => { const [a, b] = lane([27, -6], [27, 60]); return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={W.lane} strokeWidth="2" strokeDasharray="12 12" />; })()}
        {(scene.parks ?? []).map((pk) => { const b = turnBox(pk.pad, rot); return <polygon key={pk.id} points={pts([P(b.x, b.y), P(b.x + b.w, b.y), P(b.x + b.w, b.y + b.d), P(b.x, b.y + b.d)])} fill={W.grass} stroke="#CBEAD6" strokeWidth="2" />; })}
        {lotsAndPads}
        {items.map((it) => it.el)}
        {motion && (
          <g pointerEvents="none" opacity=".95">
            <g>
              <Van x={-1.7} y={-0.6} color="#17A2A0" label="NJIA" />
              <animateMotion dur="22s" repeatCount="indefinite" path={`M ${d1[0]} ${d1[1]} L ${d2[0]} ${d2[1]}`} />
            </g>
          </g>
        )}
        {pins.map((p) => {
          const [px, py] = turn(p.x, p.y, rot);
          return <Pin key={p.id} x={px} y={py} z={p.z} tone={p.tone} n={p.n} label={p.label} on={sel?.type === "pin" && sel.id === p.id} onPick={() => setSel({ type: "pin", id: p.id, key: p.site })} />;
        })}
      </svg>
    </div>
  );
};

/* --------------------------------------------------------------- the camera */
const useCamera = (scene, rot) => {
  const [size, setSize] = useState([1200, 720]);
  const [view, setView] = useState({ cx: 0, cy: 380, z: 1 });
  const target = useRef(null);
  const raf = useRef(0);

  const bounds = useMemo(() => {
    const c = [];
    scene.sites.forEach((s) => { const p = turnBox(s.pad, rot); c.push(P(p.x, p.y), P(p.x + p.w, p.y), P(p.x, p.y + p.d), P(p.x + p.w, p.y + p.d, 0), P(p.x + p.w / 2, p.y + p.d / 2, 6)); });
    const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }, [scene, rot]);
  // Frame the estates in the space the floating cards leave clear: on a wide
  // screen that is left of the inspector and between the KPIs and the tracker.
  const fit = () => {
    const [w, h] = size;
    const wide = w > 1000;
    const aw = w - (wide ? 400 : 20), ah = h - (wide ? 280 : 60);
    const z = Math.max(0.18, Math.min(2.6, Math.min(aw / (bounds.x1 - bounds.x0), ah / (bounds.y1 - bounds.y0))));
    return { cx: (bounds.x0 + bounds.x1) / 2 + (wide ? 190 / z : 0), cy: (bounds.y0 + bounds.y1) / 2 - (wide ? 20 / z : 0), z };
  };
  const animate = () => {
    cancelAnimationFrame(raf.current);
    const step = () => {
      setView((v) => {
        const t = target.current;
        if (!t) return v;
        const n = { cx: v.cx + (t.cx - v.cx) * 0.16, cy: v.cy + (t.cy - v.cy) * 0.16, z: v.z + (t.z - v.z) * 0.16 };
        if (Math.abs(n.cx - t.cx) < 0.5 && Math.abs(n.cy - t.cy) < 0.5 && Math.abs(n.z - t.z) < 0.004) { target.current = null; return t; }
        raf.current = requestAnimationFrame(step);
        return n;
      });
    };
    raf.current = requestAnimationFrame(step);
  };
  const set = (next, now = false) => {
    if (now || reduced()) { target.current = null; cancelAnimationFrame(raf.current); setView((v) => ({ ...v, ...next })); return; }
    target.current = { ...view, ...(target.current ?? {}), ...next };
    animate();
  };
  useEffect(() => { set(fit(), true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [size[0], size[1], bounds]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const flyTo = (x, y, z = 1.7) => { const [px, py] = P(...turn(x, y, rot), 2); set({ cx: px + (size[0] > 1000 ? 120 / z : 0), cy: py + 40 / z, z }); };
  return { ...view, w: size[0], h: size[1], setSize, set, fit: () => set(fit()), flyTo };
};

/* ============================================================ the controls */
const Toolbar = ({ rig, home }) => (
  <div className="flex flex-col p-1 gap-0.5" style={{ ...card, borderRadius: 14 }}>
    {[[Plus, "Zoom in", () => rig.zoom(1)], [Minus, "Zoom out", () => rig.zoom(-1)], null,
      [RotateCcw, "Rotate left", () => rig.rotate(-1)], [RotateCw, "Rotate right", () => rig.rotate(1)], [Home, "Show everything", home]].map((b, i) =>
      b ? (
        <button key={b[1]} onClick={b[2]} aria-label={b[1]} title={b[1]} className="k-btn flex items-center justify-center" style={{ width: 34, height: 34, borderRadius: 10 }}>
          {React.createElement(b[0], { size: 17, color: W.ink2 })}
        </button>
      ) : <span key={i} style={{ height: 1, background: W.line, margin: "3px 6px" }} />)}
  </div>
);

const SiteSwitch = ({ sites, sel, onPick, stat }) => {
  const [o, setO] = useState(false);
  const cur = sites.find((s) => s.key === sel);
  return (
    <div className="relative">
      <button onClick={() => setO(!o)} aria-expanded={o} className="k-btn flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 text-left" style={{ ...card, borderRadius: 14, minWidth: 236 }}>
        <span className="flex items-center justify-center shrink-0" style={{ width: 34, height: 30, borderRadius: 9, background: W.blue, ...f(11, 700, "#fff") }}>{cur ? cur.code : "ALL"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate" style={f(13, 600)}>{cur ? cur.name : "All estates"}</span>
          <span className="block truncate" style={f(11, 500, W.dim)}>{stat(cur)}</span>
        </span>
        <ChevronDown size={15} color={W.dim} style={{ transform: o ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
      </button>
      {o && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setO(false)} />
          <div className="absolute left-0 mt-2 z-40 p-1.5 k-rise" style={{ ...card, minWidth: 260 }}>
            {[null, ...sites].map((s) => (
              <button key={s?.key ?? "all"} onClick={() => { onPick(s?.key ?? null); setO(false); }} className="k-btn w-full flex items-center gap-2.5 px-2 py-2 text-left" style={{ borderRadius: 12, background: (s?.key ?? null) === sel ? W.blueSoft : "transparent" }}>
                <span className="flex items-center justify-center shrink-0" style={{ width: 30, height: 26, borderRadius: 8, background: s ? W.blueSoft : W.greySoft, ...f(10.5, 700, s ? W.blue : W.grey) }}>{s ? s.code : "ALL"}</span>
                <span className="min-w-0"><span className="block truncate" style={f(13, 600)}>{s ? s.name : "All estates"}</span><span className="block" style={f(11, 500, W.dim)}>{stat(s)}</span></span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const Clock = () => {
  const [now, setNow] = useState(null);
  useEffect(() => { const tick = () => setNow(new Date()); tick(); const id = setInterval(tick, 30_000); return () => clearInterval(id); }, []);
  return (
    <span className="hidden sm:inline-flex items-center gap-2 px-3" style={{ ...card, borderRadius: 999, height: 36, ...f(12.5, 600, W.green) }}>
      <span className="k-pulse" style={{ width: 7, height: 7, borderRadius: 9, background: W.green }} />
      Live <span style={{ color: W.ink, fontVariantNumeric: "tabular-nums" }}>{now ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "--:--"}</span>
    </span>
  );
};

const Kpi = ({ icon, label, value, delta, note, tone = "ok" }) => (
  <div className="flex items-center gap-3 px-3.5 py-3" style={{ ...card, minWidth: 0 }}>
    <IconTile icon={icon} />
    <div className="min-w-0">
      <div className="truncate" style={f(12, 500, W.ink2)}>{label}</div>
      <div className="flex items-baseline gap-2">
        <span style={{ ...f(21, 700), letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{value}</span>
        {delta && <span style={f(11.5, 600, tone === "bad" ? W.red : W.green)}>{tone === "bad" ? "↓" : "↑"} {delta}</span>}
      </div>
      {note && <div className="truncate" style={f(11, 500, W.dim)}>{note}</div>}
    </div>
  </div>
);

/* The move-in tracker: the onboarding journey as the concept's shipment stepper. */
const SHORT = {
  buyer: ["Vetted", "Reserved", "Diligence", "Agreement", "Finance", "Completion", "Keys"],
  tenant: ["Applied", "Vetted", "Approved", "Lease", "Paid", "Moved in", "Settled"],
};
const Tracker = ({ cases, pick, onOpen, selId }) => {
  const [i, setI] = useState(0);
  useEffect(() => { const k = cases.findIndex((c) => c.id === selId); if (k >= 0) setI(k); }, [selId, cases]);
  const c = cases[Math.min(i, cases.length - 1)];
  if (!c) return null;
  const labels = SHORT[c.type];
  const lastDone = (ph) => ph.tasks.filter((x) => x.s === "done" && x.at).map((x) => x.at).sort().pop();
  const fmtD = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);
  return (
    <div className="p-4" style={card}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <Truck size={18} color={W.blue} />
          <span style={f(14.5, 700)}>{c.type === "buyer" ? "Handover tracking" : "Move-in tracking"}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span style={f(11.5, 500, W.dim)} className="hidden sm:inline">{c.ref} · {i + 1} of {cases.length}</span>
          <button aria-label="Previous" onClick={() => { const n = (i - 1 + cases.length) % cases.length; setI(n); pick(cases[n]); }} className="k-btn flex items-center justify-center" style={{ width: 26, height: 26, borderRadius: 8, background: W.greySoft }}><ChevronLeft size={14} color={W.ink2} /></button>
          <button aria-label="Next" onClick={() => { const n = (i + 1) % cases.length; setI(n); pick(cases[n]); }} className="k-btn flex items-center justify-center" style={{ width: 26, height: 26, borderRadius: 8, background: W.greySoft }}><ChevronRight size={14} color={W.ink2} /></button>
        </div>
      </div>
      <div className="flex flex-col md:flex-row gap-4 md:items-center">
        <div className="flex-1 min-w-0 overflow-x-auto k-noscroll">
          <div className="flex items-start" style={{ minWidth: 430 }}>
            {c.phases.map((ph, k) => {
              const done = ph.pct === 100 && !ph.na, now = k === c.current && c.pct < 100;
              return (
                <React.Fragment key={ph.key}>
                  <div className="flex flex-col items-center text-center shrink-0" style={{ width: 58 }}>
                    <span className="flex items-center justify-center" style={{
                      width: 30, height: 30, borderRadius: 999, background: done ? W.blue : now ? "#fff" : W.greySoft,
                      boxShadow: now ? `0 0 0 3px ${W.blue}, 0 0 0 7px ${W.blueSoft}` : "none", ...f(11, 700, done ? "#fff" : now ? W.blue : W.dim),
                    }}>{done ? <Check size={14} color="#fff" /> : ph.na ? "–" : k + 1}</span>
                    <span className="mt-1.5 truncate w-full" style={f(10.5, 600, done || now ? W.ink : W.dim)} title={ph.label}>{labels[k]}</span>
                    <span style={f(10, 500, now ? W.blue : W.dim)}>{ph.na ? "n/a" : done ? fmtD(lastDone(ph)) ?? "Done" : now ? `${ph.done}/${ph.total}` : "—"}</span>
                  </div>
                  {k < c.phases.length - 1 && <span className="flex-1" style={{ height: 3, minWidth: 6, marginTop: 14, borderRadius: 9, background: done ? W.blue : W.line }} />}
                </React.Fragment>
              );
            })}
          </div>
        </div>
        <button onClick={() => onOpen(c)} className="k-btn flex items-center gap-3 p-3 text-left shrink-0" style={{ background: W.greySoft, borderRadius: 14, minWidth: 0, width: 268, maxWidth: "100%" }}>
          <span className="shrink-0 flex items-center justify-center" style={{ width: 44, height: 44, borderRadius: 12, background: "#fff" }}>{c.type === "buyer" ? <Landmark size={20} color={W.blue} /> : <KeyRound size={20} color={W.blue} />}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate" style={f(13, 700)}>{c.name}</span>
            <span className="block truncate" style={f(11.5, 500, W.ink2)}>To: {c.property.name}</span>
            <span className="flex items-center gap-2 mt-1"><Pill tone={c.pct === 100 ? "ok" : c.flags.length ? "bad" : c.ownerPending ? "due" : "info"}>{c.pct}%</Pill><span className="truncate" style={f(11, 500, W.dim)}>{c.next ? c.next.label : "Done"}</span></span>
          </span>
          <ChevronRight size={16} color={W.dim} />
        </button>
      </div>
    </div>
  );
};

/* The tabbed table, bottom right. */
const Table = ({ tabs, site }) => {
  const [tab, setTab] = useState(tabs[0]?.key);
  const cur = tabs.find((x) => x.key === tab) ?? tabs[0];
  return (
    <div className="p-3.5" style={card}>
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex p-0.5 gap-0.5" style={{ background: W.greySoft, borderRadius: 11 }}>
          {tabs.map((x) => (
            <button key={x.key} onClick={() => setTab(x.key)} aria-pressed={tab === x.key} className="k-btn px-2.5 py-1" style={{ borderRadius: 9, background: tab === x.key ? "#fff" : "transparent", boxShadow: tab === x.key ? "0 1px 3px rgba(30,40,100,.14)" : "none", ...f(12, 600, tab === x.key ? W.ink : W.dim) }}>
              {x.label} <span style={{ color: tab === x.key ? W.blue : W.dim }}>{x.rows.length}</span>
            </button>
          ))}
        </div>
        <span className="truncate" style={f(11.5, 500, W.dim)}>{site}</span>
      </div>
      <div className="overflow-y-auto k-noscroll" style={{ maxHeight: 176 }}>
        {cur.rows.length === 0 && <p className="py-3" style={f(12.5, 500, W.dim)}>{cur.empty ?? "Nothing here."}</p>}
        {cur.rows.map((r, i) => (
          <button key={r.id} onClick={r.onPick} className="k-btn k-rowh w-full grid items-center gap-2 py-2 text-left" style={{ gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1.6fr) auto 64px 14px", borderTop: i ? `1px solid ${W.line}` : "none", borderRadius: 6 }}>
            <span className="min-w-0"><span className="block truncate" style={f(12.5, 700)}>{r.a}</span><span className="block truncate" style={f(10.5, 500, W.dim)}>{r.a2}</span></span>
            <span className="truncate flex items-center gap-1.5" style={f(12, 500, W.ink2)}>{r.dot && <span className="shrink-0" style={{ width: 6, height: 6, borderRadius: 9, background: r.dot }} />}<span className="truncate">{r.b}</span></span>
            <span><Pill tone={r.tone}>{r.pill}</Pill></span>
            <span className="flex flex-col items-start gap-0.5">{r.pct != null && <Mini pct={r.pct} color={r.pct === 100 ? W.green : r.tone === "bad" ? W.red : W.green} />}<span style={f(10.5, 600, W.dim)}>{r.c}</span></span>
            <ChevronRight size={14} color={W.dim} />
          </button>
        ))}
      </div>
    </div>
  );
};

/* The inspector: the concept's right-hand card, for whatever is selected. */
const Inspector = ({ kicker, title, sub, icon = Building2, status, onClose, onLocate, onOpen, children }) => (
  <div className="p-4 k-rise" style={card}>
    <div className="flex items-start gap-3">
      <span className="shrink-0 flex items-center justify-center" style={{ width: 46, height: 46, borderRadius: 13, background: W.blueSoft }}>{React.createElement(icon, { size: 22, color: W.blue })}</span>
      <div className="flex-1 min-w-0">
        <div style={f(10.5, 700, W.blue, { letterSpacing: ".06em", textTransform: "uppercase" })}>{kicker}</div>
        <div className="truncate" style={f(16.5, 700, W.ink, { letterSpacing: "-0.01em" })}>{title}</div>
        {sub && <div className="truncate" style={f(11.5, 500, W.dim)}>{sub}</div>}
      </div>
      <div className="flex gap-1">
        {[[Crosshair, "Find on the map", onLocate], [ArrowUpRight, "Open", onOpen], [X, "Close", onClose]].filter((b) => b[2]).map(([I, l, fn]) => (
          <button key={l} onClick={fn} aria-label={l} title={l} className="k-btn flex items-center justify-center" style={{ width: 28, height: 28, borderRadius: 8, boxShadow: `inset 0 0 0 1px ${W.line}` }}><I size={14} color={W.ink2} /></button>
        ))}
      </div>
    </div>
    {status && <div className="flex items-center gap-2 flex-wrap mt-3">{status}</div>}
    <div className="mt-3">{children}</div>
  </div>
);
const Tile = ({ label, value, of, pct, color = W.blue }) => (
  <div className="p-2.5" style={{ background: "#F6F8FE", borderRadius: 12 }}>
    <div style={f(11, 500, W.dim)}>{label}</div>
    <div style={{ ...f(15, 700), fontVariantNumeric: "tabular-nums" }}>{value}{of && <span style={f(11.5, 500, W.dim)}> {of}</span>}</div>
    {pct != null && <div className="mt-1.5"><Mini pct={pct} color={color} w="100%" /></div>}
  </div>
);
const Row = ({ k, v, accent }) => (
  <div className="flex items-center justify-between gap-3 py-1.5" style={{ borderTop: `1px solid ${W.line}` }}>
    <span style={f(12, 500, W.dim)}>{k}</span><span className="truncate text-right" style={f(12.5, 600, accent ? W.blue : W.ink)}>{v}</span>
  </div>
);
const ActBtn = ({ children, onClick, ghost }) => (
  <button onClick={onClick} className="k-btn px-3 py-1.5" style={{ borderRadius: 10, background: ghost ? "transparent" : W.blue, boxShadow: ghost ? `inset 0 0 0 1px ${W.line}` : "0 6px 14px -8px rgba(47,91,234,.8)", ...f(12, 600, ghost ? W.ink : "#fff") }}>{children}</button>
);

/* ----------------------------------------------------------- the rig
   The cards drive the camera without knowing which map is drawn: the 3D world
   and the SVG fallback each plug their own camera in as `impl`. */
const useRig = () => useRef({
  impl: null,
  flyTo(...a) { this.impl?.flyTo(...a); },
  home() { this.impl?.home(); },
  zoom(d) { this.impl?.zoom(d); },
  rotate(d) { this.impl?.rotate(d); },
}).current;

const SvgMap = ({ rig, ...props }) => {
  const [rot, setRot] = useState(0);
  const cam = useCamera(props.scene, rot);
  rig.impl = {
    flyTo: cam.flyTo, home: cam.fit, rotate: (d) => setRot((r) => r + d),
    zoom: (d) => cam.set({ z: d > 0 ? Math.min(3, cam.z * 1.25) : Math.max(0.18, cam.z / 1.25) }),
  };
  return <WorldMap {...props} rot={rot} cam={cam} setSize={cam.setSize} />;
};

const hasWebGL = () => {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
};
/** The 3D world where the browser can draw it, the flat map where it can't. */
const MapView = (props) => {
  const [gl, setGl] = useState(null);
  useEffect(() => { setGl(hasWebGL() && !/[?&]flat=1/.test(window.location.search)); }, []);
  if (gl === null) return <div className="absolute inset-0" style={{ background: W.ground }} />;
  return gl ? <Estate3D {...props} /> : <SvgMap {...props} />;
};

/* ------------------------------------------------------------ the frame */
const WORLD_CSS = `
@keyframes kmarch { to { stroke-dashoffset: -18 } } .k-march { animation: kmarch 1s linear infinite }
@keyframes kbob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-3px) } }
.k-bob > path, .k-bob > circle, .k-bob > text { animation: kbob 2.6s ease-in-out infinite }
.k-bldg:hover > polygon:nth-child(5) { filter: brightness(1.08) }
.k-world { width: 100vw; margin-left: calc(50% - 50vw); }
@media (min-width: 1024px) { .k-world { height: max(720px, calc(100vh - 96px)); margin-bottom: -120px; } }
`;

const Frame = ({ map, top, kpis, right, tools, bottomLeft, bottomRight }) => (
  <div className="k-world relative -mt-2">
    <style>{WORLD_CSS}</style>
    {/* Small screens: the map is a window, and the cards stack under it. */}
    <div className="relative lg:absolute lg:inset-0 overflow-hidden h-[460px] sm:h-[520px] lg:h-auto" style={{ background: W.ground }}>
      {map}
      <div className="absolute top-3 left-3 right-3 lg:left-6 lg:right-auto flex items-center gap-2 flex-wrap z-10">{top}</div>
      <div className="absolute right-3 top-16 lg:top-4 lg:right-[404px] z-10">{tools}</div>
    </div>
    <div className="relative lg:absolute lg:inset-0 pointer-events-none px-3 lg:px-0 mt-3 lg:mt-0 space-y-3 lg:space-y-0">
      <div className="pointer-events-auto lg:absolute lg:top-[70px] lg:left-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:w-[620px]">{kpis}</div>
      <div className="pointer-events-auto lg:absolute lg:top-4 lg:right-6 lg:w-[370px] lg:max-h-[calc(100%-370px)] lg:overflow-y-auto k-noscroll" style={{ borderRadius: 18 }}>{right}</div>
      {/* The bottom cards sit above the app's dock, which floats over the map. */}
      <div className="pointer-events-auto lg:absolute lg:bottom-[88px] lg:left-6 lg:w-[min(820px,calc(100%-470px))]">{bottomLeft}</div>
      <div className="pointer-events-auto lg:absolute lg:bottom-[88px] lg:right-6 lg:w-[410px]">{bottomRight}</div>
    </div>
  </div>
);

const SearchBox = ({ onFind, placeholder }) => {
  const [q, setQ] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) onFind(q.trim()); }} className="hidden md:flex items-center gap-2 px-3" style={{ ...card, borderRadius: 12, height: 42, width: 300 }}>
      <Search size={16} color={W.dim} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Search the map" className="flex-1 bg-transparent outline-none" style={f(13, 500)} />
      <kbd style={{ ...f(10.5, 600, W.dim), boxShadow: `inset 0 0 0 1px ${W.line}`, borderRadius: 6, padding: "1px 6px" }}>↵</kbd>
    </form>
  );
};

/* ------------------------------------------------------ per-block data
   The sample estates know who lives where for the homes the rest of the app
   talks about (Faith in B-04, Brian behind in A-11, Lilian moving into B-09,
   Grace's G-02 empty), and fill the rest with plausible tenants and rents. A
   known home that lands on the wrong status swaps with another home, so each
   estate's totals stay as they were. */
const RENT = { "Kilimani Heights": 45_000, "Riverside Villas": 62_000, "Ngong View": 36_000 };
const CARETAKER = { "Kilimani Heights": "Musa Kariuki", "Riverside Villas": "Peter Mwangi", "Ngong View": "Hamisi Juma" };
const KNOWN = {
  "Kilimani Heights": { "A-11": ["late", "Brian Otieno"], "A-12": ["paid", "Kevin Otieno"], "B-04": ["paid", "Faith Adhiambo"], "B-09": ["vacant"], "A-03": ["paid", "Grace Njoroge (owner, let out)"] },
  "Riverside Villas": { "C-09": ["paid", "Mwikali Onyango"], "C-05": ["paid", "Grace Njoroge (owner)"] },
  "Ngong View": { "G-02": ["vacant"], "N-07": ["paid", "Joseph Ndirangu"], "N-02": ["due", "Samuel Kiprono"] },
};
const NAMES = ["Achieng Owino", "Brian Kiptoo", "Cynthia Wairimu", "Daniel Mutua", "Esther Nyambura", "Felix Omondi", "Gladys Chepkoech", "Hassan Abdi", "Irene Wanjiru", "James Kamau", "Kevin Ouma", "Lucy Akinyi", "Moses Kibet", "Naomi Muthoni", "Otieno Ochieng", "Purity Njeri", "Rashid Ali", "Sharon Atieno", "Tom Mboya Jr", "Victor Njoroge", "Winnie Jeptoo", "Yusuf Hussein", "Zawadi Mwende", "Allan Gitau"];
const SINCE = ["Jan 2026", "Mar 2025", "Aug 2025", "Nov 2024", "Feb 2026", "Jun 2025", "Sep 2024", "Apr 2026"];
const enrichDemo = (scene) => {
  scene.sites.forEach((site) => {
    const all = site.blocks.flatMap((b) => b.units);
    Object.entries(KNOWN[site.name] ?? {}).forEach(([code, [status, tenant]]) => {
      const u = all.find((x) => x.code === code);
      if (!u) return;
      if (u.status !== status) {
        const swap = all.find((x) => x !== u && x.status === status && !KNOWN[site.name][x.code]);
        if (swap) swap.status = u.status;
        u.status = status;
      }
      if (tenant) u.tenant = tenant;
    });
    all.forEach((u, i) => {
      u.rent = u.rent ?? RENT[site.name] ?? 40_000;
      if (u.status !== "vacant" && !u.tenant) u.tenant = NAMES[(i * 7 + site.idx * 5) % NAMES.length];
      if (u.status !== "vacant") u.since = u.since ?? SINCE[(i + site.idx) % SINCE.length];
    });
  });
  return scene;
};
const statUnits = (all) => {
  const c = (k) => all.filter((u) => u.status === k).length;
  const n = all.length, vac = c("vacant");
  const roll = all.filter((u) => u.status !== "vacant").reduce((a, u) => a + (u.rent ?? 0), 0);
  const inKes = all.filter((u) => u.status === "paid").reduce((a, u) => a + (u.rent ?? 0), 0);
  const owed = all.filter((u) => u.status === "late").reduce((a, u) => a + (u.rent ?? 0), 0);
  return { n, paid: c("paid"), due: c("due"), late: c("late"), vac, let: Math.round(((n - vac) / (n || 1)) * 100), collected: Math.round((c("paid") / ((n - vac) || 1)) * 100), roll, inKes, owed };
};
const statOf = (s) => statUnits(s.blocks.flatMap((b) => b.units));
const blockOf = (site, code) => site?.blocks.find((b) => b.units.some((u) => u.code === code)) ?? null;
const codeIn = (txt) => (txt ?? "").match(/\b([A-Z])-\d{2}\b/)?.[0] ?? null;
const letterIn = (txt) => codeIn(txt)?.[0] ?? (txt ?? "").match(/block ([A-Z])\b/i)?.[1]?.toUpperCase() ?? null;
const blockByLetter = (site, l) => (l ? site?.blocks.find((b) => b.letter === l) ?? null : null);
const floorOf = (b, code) => { const i = b.units.findIndex((u) => u.code === code); return i < 0 ? null : Math.floor(i / (b.cr + b.cl)); };
const floorName = (fl) => (fl === 0 ? "Ground floor" : `Floor ${fl}`);

/** A block's front, floor by floor: every home a cell, coloured as on the map. */
const Elevation = ({ b, paint, onUnit, selCode, mineOnly }) => {
  const per = b.cr + b.cl;
  const rows = Array.from({ length: b.floors }, (_, fl) => [fl, b.units.slice(fl * per, (fl + 1) * per)]).reverse();
  return (
    <div className="p-2.5" style={{ background: "#F6F8FE", borderRadius: 12 }}>
      {rows.map(([fl, r]) => (
        <div key={fl} className="flex items-center gap-1.5 mb-1 last:mb-0">
          <span className="shrink-0 text-right" style={{ ...f(10, 600, W.dim), width: 18 }}>{fl === 0 ? "G" : fl}</span>
          {r.map((u) => {
            const clickable = !mineOnly || u.mine;
            return (
              <button key={u.code} disabled={!clickable} onClick={() => onUnit(u)} title={`${u.code} · ${WORD[u.status] ?? ""}`} className="k-btn flex-1 min-w-0"
                style={{ height: 24, borderRadius: 6, background: paint(u), cursor: clickable ? "pointer" : "default", boxShadow: selCode === u.code ? `0 0 0 2px ${W.blue}, 0 0 0 4px ${W.blueSoft}` : `inset 0 0 0 1.5px ${W.blue}`, ...f(9.5, 700, u.status === "vacant" && (!mineOnly || u.mine) ? "#fff" : W.ink) }}>
                {!mineOnly || u.mine ? u.code : ""}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/* ===================================================== the operator's world */
const siteOfText = (sites, txt) => sites.find((s) => txt && txt.toLowerCase().includes(s.name.toLowerCase()));
const vanSlot = (site, i) => [site.lot.x + 0.9 + Math.floor(i / 2) * 5.2 + (i % 2) * 1.6, site.lot.y + 0.6 + (i % 2) * 2.6];

export const OpsWorld = ({ estates, queue: queue0, repairs, summary }) => {
  const { go, toast, live } = useApp();
  const OB = useOnboarding();
  const scene = useMemo(() => { const sc = buildScene(estates); return live ? sc : enrichDemo(sc); }, [estates, live]);
  const rig = useRig();
  const [sel, setSel] = useState(null);
  const [queue, setQueue] = useState(queue0);
  const focus = sel?.key ?? null;
  const site = scene.sites.find((s) => s.key === focus);
  // The block in view: the one clicked, or the one holding the selected home.
  const blk = site ? (sel?.type === "block" ? site.blocks.find((b) => b.id === sel.block) : sel?.type === "unit" ? blockOf(site, sel.code) : null) : null;

  // Pins: each queue item over its estate, numbered as the queue is.
  // Spread an estate's pins over its roofs: one block after another, then
  // along the roof, so two pins never share a spot.
  const pinCount = {};
  const pins = queue.map((q, i) => {
    const s = siteOfText(scene.sites, `${q.title} ${q.sub}`) ?? scene.sites[0];
    const named = blockByLetter(s, letterIn(`${q.title} ${q.sub}`));
    const b = named ?? s.blocks[(pinCount[s.key] ?? 0) % s.blocks.length];
    const k = (pinCount[b.id] = (pinCount[b.id] ?? -1) + 1);
    pinCount[s.key] = (pinCount[s.key] ?? 0) + 1;
    return { id: q.id, site: s.key, block: b.id, code: codeIn(`${q.title} ${q.sub}`), x: b.x + 0.9 + (k % 3) * 1.6, y: b.y + 1 + Math.floor(k / 3) * 1.6, z: b.h + 0.4, tone: q.sev, n: i + 1, label: q.title.length > 34 ? q.title.slice(0, 33) + "…" : q.title, q };
  });

  // Vans: approved files that are moving in, or taking keys, on these estates.
  const cases = OB.cases.map(derive).filter((c) => c.decision?.ok && c.st !== "declined" && c.pct < 100);
  const perSite = {};
  const vans = cases.map((c) => {
    const s = scene.sites.find((x) => x.name === c.property.estate);
    if (!s) return null;
    const i = (perSite[s.key] = (perSite[s.key] ?? -1) + 1);
    const [x, y] = vanSlot(s, i);
    return { id: c.id, site: s.key, block: blockByLetter(s, c.property.code?.[0])?.id ?? null, x, y, color: c.type === "buyer" ? "#7760D6" : W.blue, label: c.type === "buyer" ? "KEYS" : "MOVE", tag: `${c.property.code} · ${c.pct}%`, c };
  }).filter(Boolean);
  const trackCases = cases.filter((c) => vans.some((v) => v.id === c.id)).concat(cases.filter((c) => !vans.some((v) => v.id === c.id)));

  const paint = (u) => WIN[u.status] ?? WIN.ghost;
  const pickSite = (key) => {
    setSel(key ? { type: "site", key } : null);
    if (key) { const s = scene.sites.find((x) => x.key === key); rig.flyTo(...s.center, 1.3); } else rig.home();
  };
  useEffect(() => {
    if (!sel) return;
    if (sel.type === "site") { const x = scene.sites.find((y) => y.key === sel.key); if (x) rig.flyTo(...x.center, 1.3); }
    if (sel.type === "block" || sel.type === "unit") { const b = sel.type === "block" ? site?.blocks.find((y) => y.id === sel.block) : blockOf(site, sel.code); if (b) rig.flyTo(b.x + b.w / 2, b.y + b.d / 2 + 2, 1.4); }
    if (sel.type === "pin") { const p = pins.find((x) => x.id === sel.id); if (p) rig.flyTo(p.x, p.y, 1.5); }
    if (sel.type === "van") { const v = vans.find((x) => x.id === sel.id); if (v) rig.flyTo(v.x + 1.5, v.y, 1.25); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.type, sel?.id, sel?.key, sel?.block, sel?.code]);

  const st = site ? statOf(site) : null;
  const bst = blk ? statUnits(blk.units) : null;
  const allStat = scene.sites.map(statOf).reduce((a, b) => ({ n: a.n + b.n, paid: a.paid + b.paid, late: a.late + b.late, vac: a.vac + b.vac }), { n: 0, paid: 0, late: 0, vac: 0 });
  const openRepairs = repairs.filter((r) => r.st < 3);
  const repairsAt = (s) => openRepairs.filter((r) => !s || (r.where ?? "").includes(s.name));
  // A repair belongs to a block when it names one of its homes or the block itself.
  const repairsIn = (s, b) => repairsAt(s).filter((r) => letterIn(r.where) === b.letter);
  const pinsIn = (b) => pins.filter((p) => p.block === b.id);
  const vansIn = (b) => vans.filter((v) => v.block === b.id);

  const kpis = blk
    ? [[Wallet, "Rent collected", `${bst.collected}%`, null, bst.roll ? `${short(bst.inKes)} of ${short(bst.roll)} · Block ${blk.letter}` : `${bst.paid} of ${bst.n - bst.vac} homes · Block ${blk.letter}`],
      [Building2, "Homes let", `${bst.let}%`, null, `${bst.n - bst.vac} of ${bst.n} · Block ${blk.letter}`],
      [Wrench, "Open repairs", String(repairsIn(site, blk).length), null, `${plural(pinsIn(blk).length, "item", "items")} need you here`]]
    : site
    ? [[Wallet, "Rent collected", `${st.collected}%`, null, `${st.paid} of ${st.n - st.vac} homes · ${site.code}`],
      [Building2, "Homes let", `${st.let}%`, null, `${st.n - st.vac} of ${st.n} · ${site.code}`],
      [Wrench, "Open repairs", String(repairsAt(site).length), null, `${plural(pins.filter((p) => p.site === site.key).length, "item", "items")} need you`]]
    : [[Wallet, "Rent collected", summary ? `${summary.pct}%` : "87%", summary ? null : "2%", summary ? short(summary.collectedKes) : "KES 1.24M in September"],
      [Building2, "Homes let", summary ? `${summary.letPct}%` : `${Math.round(((allStat.n - allStat.vac) / allStat.n) * 100)}%`, summary ? null : "2%", `${allStat.n - allStat.vac} of ${allStat.n} homes`],
      [Wrench, "Open repairs", String(openRepairs.length), null, `${plural(allStat.late, "home", "homes")} behind on rent`]];

  const resolve = (q, [, done, to]) => {
    if (to) { go(to); return; }
    toast(done);
    setQueue((s) => s.filter((x) => x.id !== q.id));
    setSel(null);
  };

  let right = null;
  if (sel?.type === "pin") {
    const q = pins.find((p) => p.id === sel.id)?.q;
    if (q) right = (
      <Inspector kicker={`${q.type} · ${scene.sites.find((s) => s.key === sel.key)?.code}`} title={q.title} sub={q.sub} icon={q.type === "Repairs" ? Wrench : q.type === "Leasing" ? KeyRound : HandCoins}
        status={<><Pill tone={q.sev === "bad" ? "bad" : q.sev === "ok" ? "ok" : q.sev === "ai" ? "info" : "due"}>{q.type}</Pill><span style={f(11.5, 500, W.dim)}>Open for {q.age.toLowerCase()}</span></>}
        onClose={() => setSel(null)} onLocate={() => setSel({ ...sel })}>
        {q.facts.map(([k, v]) => <Row key={k} k={k} v={v} />)}
        {q.note && <p className="mt-2 p-2.5" style={{ background: "#F3F0FF", borderRadius: 10, ...f(12, 500, "#5B45B8") }}>{q.note}</p>}
        <div className="flex flex-wrap gap-2 mt-3">{q.actions.map((a, j) => <ActBtn key={a[0]} ghost={j > 0} onClick={() => resolve(q, a)}>{a[0]}</ActBtn>)}</div>
      </Inspector>
    );
  } else if (sel?.type === "van") {
    const v = vans.find((x) => x.id === sel.id);
    if (v) {
      const c = v.c;
      right = (
        <Inspector kicker={`${c.type === "buyer" ? "Handover" : "Move-in"} · ${site?.code ?? ""}`} title={c.name} sub={`${c.property.name} · ${c.ref}`} icon={c.type === "buyer" ? Landmark : KeyRound}
          status={<><Pill tone={c.flags.length ? "bad" : c.ownerPending ? "due" : "info"}>{c.ownerPending ? "With the owner" : c.phases[c.current].label}</Pill><span style={f(11.5, 500, W.dim)}>{c.done} of {c.total} steps</span></>}
          onClose={() => setSel(null)} onOpen={() => go(c.type === "buyer" ? "sales" : "leasing")}>
          <div className="flex items-center gap-2 mb-2"><Mini pct={c.pct} color={W.green} w="100%" /><span style={f(11.5, 600, W.dim)}>{c.pct}%</span></div>
          <Row k="Next step" v={c.next?.label ?? "Done"} />
          {c.type === "tenant" ? <><Row k="Rent" v={fmt(c.rent)} /><Row k="Moving in" v={c.moveIn ? new Date(c.moveIn).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—"} /><Row k="Score" v={c.score} /><Row k="Owner" v={c.owner ?? "Estate"} /></>
            : <><Row k="Price" v={fmt(c.price)} /><Row k="Financing" v={c.financing === "mortgage" ? `Mortgage, ${c.lender}` : "Cash"} /><Row k="Advocate" v={c.advocate} /></>}
          <Row k="Phone" v={c.phone ?? "—"} accent />
        </Inspector>
      );
    }
  } else if (sel?.type === "unit" && site && blk) {
    const u = blk.units.find((x) => x.code === sel.code);
    const fl = floorOf(blk, sel.code);
    const mv = vansIn(blk).find((v) => v.c.property.code === sel.code);
    const pn = pins.find((p) => p.code === sel.code);
    if (u) right = (
      <Inspector kicker={`Home · Block ${blk.letter} · ${site.code}`} title={`${site.name}, ${u.code}`} sub={u.tenant ?? (u.status === "vacant" ? "Nobody lives here" : "Tenant on file")} icon={Home}
        status={<><Pill tone={TONE[u.status]}>{WORD[u.status]}</Pill><span style={f(11.5, 500, W.dim)}>{floorName(fl)}{u.since ? ` · since ${u.since}` : ""}</span></>}
        onClose={() => setSel({ type: "block", key: site.key, block: blk.id })}>
        {u.rent != null && <Row k="Monthly rent" v={fmt(u.rent)} />}
        <Row k="This month" v={u.status === "paid" ? "Paid" : u.status === "due" ? "Due on the 5th" : u.status === "late" ? `Behind, ${fmt(u.rent ?? 0)} owed` : "No tenant"} />
        {mv && <Row k="Moving in" v={`${mv.c.name}, ${mv.c.pct}% onboarded`} accent />}
        {pn && <Row k="Open item" v={pn.q.title} />}
        {u.status === "vacant" ? <div className="flex gap-2 mt-3"><ActBtn onClick={() => go("leasing")}>Find a tenant</ActBtn></div>
          : u.status === "late" ? <div className="flex gap-2 mt-3"><ActBtn onClick={() => toast(`Reminder sent for ${u.code}`)}>Send a reminder</ActBtn><ActBtn ghost onClick={() => go("money")}>Open finance</ActBtn></div>
            : <div className="flex gap-2 mt-3"><ActBtn ghost onClick={() => go("estates", { estate: site.name })}>Open the estate</ActBtn></div>}
      </Inspector>
    );
  } else if (sel?.type === "block" && site && blk) {
    const reps = repairsIn(site, blk), here = vansIn(blk), items = pinsIn(blk);
    const needs = blk.units.filter((u) => u.status === "late" || u.status === "vacant" || u.status === "due");
    right = (
      <Inspector kicker={`Block ${blk.letter} · ${site.code}`} title={`${site.name}, Block ${blk.letter}`}
        sub={`${plural(blk.floors, "floor", "floors")} · ${bst.n} homes${CARETAKER[site.name] && !live ? ` · caretaker ${CARETAKER[site.name]}` : ""}`} icon={Building2}
        status={<><Pill tone={bst.late ? "due" : "ok"}>{bst.late ? "Needs attention" : "All in order"}</Pill><span style={f(11.5, 500, W.dim)}>{bst.late} behind · {bst.vac} empty · {here.length} moving in</span></>}
        onClose={() => setSel({ type: "site", key: site.key })} onOpen={() => go("estates", { estate: site.name })} onLocate={() => setSel({ ...sel })}>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Rent collected" value={bst.roll ? short(bst.inKes) : bst.paid} of={bst.roll ? `/ ${short(bst.roll)}` : `/ ${bst.n - bst.vac}`} pct={bst.collected} />
          <Tile label="Homes let" value={bst.n - bst.vac} of={`/ ${bst.n}`} pct={bst.let} color={W.green} />
          <Tile label="Arrears" value={bst.owed ? short(bst.owed) : bst.late} of={bst.owed ? `· ${bst.late} homes` : "homes"} />
          <Tile label="Open repairs" value={reps.length} of={reps.length === 1 ? "job" : "jobs"} />
        </div>
        <div className="flex items-center justify-between mt-3 mb-1.5"><span style={f(12, 700)}>The building, floor by floor</span><span style={f(11, 500, W.dim)}>click a home</span></div>
        <Elevation b={blk} paint={paint} selCode={null} onUnit={(u) => setSel({ type: "unit", key: site.key, code: u.code })} />
        {needs.length > 0 && <div className="mt-3 mb-1" style={f(12, 700)}>Homes that need you</div>}
        {needs.slice(0, 5).map((u) => (
          <button key={u.code} onClick={() => setSel({ type: "unit", key: site.key, code: u.code })} className="k-btn k-rowh w-full flex items-center justify-between gap-2 py-1.5 text-left" style={{ borderTop: `1px solid ${W.line}` }}>
            <span className="flex items-center gap-2 min-w-0"><span className="shrink-0" style={{ width: 14, height: 14, borderRadius: 4, background: WIN[u.status], boxShadow: `inset 0 0 0 1.5px ${W.blue}` }} /><span style={f(12.5, 700)}>{u.code}</span><span className="truncate" style={f(11.5, 500, W.dim)}>{u.tenant ?? "Empty"}</span></span>
            <Pill tone={TONE[u.status]}>{WORD[u.status]}</Pill>
          </button>
        ))}
        {(reps.length > 0 || here.length > 0 || items.length > 0) && <div className="mt-3 mb-1" style={f(12, 700)}>Happening in this block</div>}
        {items.map((p) => <Row key={p.id} k={`#${p.n} ${p.q.type}`} v={p.q.title} />)}
        {reps.map((r) => <Row key={r.id} k={`WO-${r.ref ?? r.id}`} v={`${r.t} · ${["Requested", "Assigned", "In progress", "Done"][r.st]}`} />)}
        {here.map((v) => <Row key={v.id} k={v.c.type === "buyer" ? "Handover" : "Move-in"} v={`${v.c.name} → ${v.c.property.code}, ${v.c.pct}%`} accent />)}
      </Inspector>
    );
  } else if (site) {
    right = (
      <Inspector kicker={`Estate · ${site.code}`} title={site.name} sub={`${plural(site.blocks.length, "block", "blocks")} · ${st.n} homes`} icon={Building2}
        status={<><Pill tone={st.late ? "due" : "ok"}>{st.late ? "Needs attention" : "Operational"}</Pill><span style={f(11.5, 500, W.dim)}>{st.late} behind · {st.vac} empty · {vans.filter((v) => v.site === site.key).length} moving in</span></>}
        onClose={() => pickSite(null)} onOpen={() => go("estates", { estate: site.name })} onLocate={() => pickSite(site.key)}>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Rent collected" value={st.paid} of={`/ ${st.n - st.vac}`} pct={st.collected} />
          <Tile label="Homes let" value={st.n - st.vac} of={`/ ${st.n}`} pct={st.let} color={W.green} />
          <Tile label="Open repairs" value={repairsAt(site).length} of="jobs" />
          <Tile label="Moving in" value={vans.filter((v) => v.site === site.key).length} of="files" />
        </div>
        <div className="flex items-center justify-between mt-3 mb-1"><span style={f(12, 700)}>Blocks</span><span style={f(11, 500, W.dim)}>collected</span></div>
        {site.blocks.map((b) => {
          const x = statUnits(b.units);
          return (
            <button key={b.id} onClick={() => setSel({ type: "block", key: site.key, block: b.id })} className="k-btn k-rowh w-full flex items-center gap-3 py-1.5 text-left" style={{ borderTop: `1px solid ${W.line}` }}>
              <span className="flex items-center justify-center shrink-0" style={{ width: 28, height: 24, borderRadius: 7, background: W.blueSoft, ...f(11, 700, W.blue) }}>{b.letter}</span>
              <span className="flex-1 min-w-0"><span className="block" style={f(12, 600)}>Block {b.letter} · {x.n} homes</span><Mini pct={x.collected} w="100%" color={x.late ? "#E09A12" : W.green} /></span>
              <span className="text-right"><span className="block" style={f(12, 700)}>{x.collected}%</span><span style={f(10.5, 500, x.late ? W.red : W.dim)}>{x.late} behind</span></span>
            </button>
          );
        })}
        <div className="flex items-center justify-between mt-3 mb-1"><span style={f(12, 700)}>Homes that need you</span><span style={f(11, 500, W.dim)}>status</span></div>
        {site.blocks.flatMap((b) => b.units).filter((u) => u.status === "late" || u.status === "vacant" || u.status === "due").slice(0, 6).map((u) => (
          <button key={u.code} onClick={() => setSel({ type: "unit", key: site.key, code: u.code })} className="k-btn k-rowh w-full flex items-center justify-between gap-2 py-1.5" style={{ borderTop: `1px solid ${W.line}` }}>
            <span className="flex items-center gap-2"><span style={{ width: 14, height: 14, borderRadius: 4, background: WIN[u.status], boxShadow: `inset 0 0 0 1.5px ${W.blue}` }} /><span style={f(12.5, 600)}>{u.code}</span></span>
            <Pill tone={TONE[u.status]}>{WORD[u.status]}</Pill>
          </button>
        ))}
      </Inspector>
    );
  } else {
    right = (
      <Inspector kicker="Portfolio · IHS" title="Every estate" sub={`${plural(scene.sites.length, "estate", "estates")} · ${allStat.n} homes`} icon={Building2}
        status={<><Pill tone={allStat.late ? "due" : "ok"}>{allStat.late ? `${allStat.late} behind on rent` : "All paid"}</Pill><span style={f(11.5, 500, W.dim)}>{queue.length} decisions waiting</span></>}>
        {scene.sites.map((s) => {
          const x = statOf(s);
          return (
            <button key={s.key} onClick={() => pickSite(s.key)} className="k-btn k-rowh w-full flex items-center gap-3 py-2 text-left" style={{ borderTop: `1px solid ${W.line}` }}>
              <span className="flex items-center justify-center shrink-0" style={{ width: 32, height: 28, borderRadius: 8, background: W.blueSoft, ...f(10.5, 700, W.blue) }}>{s.code}</span>
              <span className="flex-1 min-w-0"><span className="block truncate" style={f(12.5, 600)}>{s.name}</span><Mini pct={x.collected} w="100%" color={x.late ? "#E09A12" : W.green} /></span>
              <span className="text-right"><span className="block" style={f(12.5, 700)}>{x.collected}%</span><span style={f(10.5, 500, x.late ? W.red : W.dim)}>{x.late} behind</span></span>
            </button>
          );
        })}
        <p className="mt-2" style={f(11.5, 500, W.dim)}>Click a block, a pin or a van on the map.</p>
      </Inspector>
    );
  }

  const scope = (s) => !site || s === site.key;
  const inBlk = (b) => !blk || b.id === blk.id;
  const tabs = [
    { key: "behind", label: "Behind", empty: "Everyone has paid.", rows: scene.sites.filter((s) => scope(s.key)).flatMap((s) => s.blocks.filter(inBlk).flatMap((b) => b.units).filter((u) => u.status === "late").map((u) => ({
      id: `${s.key}-${u.code}`, a: u.code, a2: s.code, b: u.tenant ?? s.name, dot: W.red, pill: "Behind", tone: "bad", c: u.rent ? short(u.rent) : "chase", onPick: () => setSel({ type: "unit", key: s.key, code: u.code }),
    }))) },
    { key: "repairs", label: "Repairs", empty: "No open repairs.", rows: openRepairs.filter((r) => !site || (r.where ?? "").includes(site.name)).filter((r) => !blk || letterIn(r.where) === blk.letter).map((r) => {
      const s = siteOfText(scene.sites, r.where);
      return { id: `r${r.id}`, a: `WO-${r.ref ?? r.id}`, a2: s?.code ?? "", b: r.t, dot: r.st === 0 ? W.red : W.blue, pill: ["Requested", "Assigned", "In progress", "Done"][r.st], tone: r.st === 0 ? "due" : "info", pct: Math.round((r.st / 3) * 100), c: r.who, onPick: () => s && pickSite(s.key) };
    }) },
    { key: "moves", label: "Move-ins", empty: "Nobody moving in.", rows: vans.filter((v) => scope(v.site) && (!blk || v.block === blk.id)).map((v) => ({
      id: v.id, a: v.c.property.code, a2: v.c.type === "buyer" ? "Owner" : "Tenant", b: v.c.name, dot: v.color, pill: v.c.ownerPending ? "Owner" : v.c.flags.length ? "Flag" : v.c.phases[v.c.current].label.split(" ")[0], tone: v.c.flags.length ? "bad" : v.c.ownerPending ? "due" : "info", pct: v.c.pct, c: `${v.c.pct}%`,
      onPick: () => setSel({ type: "van", id: v.id, key: v.site }),
    })) },
  ];

  const find = (q) => {
    const k = q.toLowerCase();
    const s = scene.sites.find((x) => x.name.toLowerCase().includes(k) || x.code.toLowerCase() === k);
    if (s) return pickSite(s.key);
    for (const x of scene.sites) { const u = x.blocks.flatMap((b) => b.units).find((y) => y.code.toLowerCase() === k || y.tenant?.toLowerCase().includes(k)); if (u) { setSel({ type: "unit", key: x.key, code: u.code }); return; } }
    const v = vans.find((x) => x.c.name.toLowerCase().includes(k)); if (v) return setSel({ type: "van", id: v.id, key: v.site });
    const p = pins.find((x) => `${x.q.title} ${x.q.sub}`.toLowerCase().includes(k)); if (p) return setSel({ type: "pin", id: p.id, key: p.site });
    toast(`Nothing on the map matches "${q}"`, "error");
  };

  return (
    <Frame
      map={<MapView scene={scene} rig={rig} sel={sel} setSel={setSel} mode="ops" paint={paint} pins={pins} vans={vans} focus={focus} />}
      top={<><SearchBox onFind={find} placeholder="Search estates, homes, tenants…" /><SiteSwitch sites={scene.sites} sel={focus} onPick={pickSite} stat={(s) => { const x = s ? statOf(s) : allStat; return s ? `${x.let}% let · ${x.late} behind` : `${allStat.n} homes · ${allStat.late} behind`; }} /><Clock /></>}
      tools={<Toolbar rig={rig} home={() => pickSite(null)} />}
      kpis={kpis.map(([i, l, v, d, n]) => <Kpi key={l} icon={i} label={l} value={v} delta={d} note={n} />)}
      right={right}
      bottomLeft={trackCases.length ? <Tracker cases={trackCases} selId={sel?.type === "van" ? sel.id : null} pick={(c) => { const v = vans.find((x) => x.id === c.id); if (v) setSel({ type: "van", id: v.id, key: v.site }); }} onOpen={(c) => go(c.type === "buyer" ? "sales" : "leasing")} /> : null}
      bottomRight={<Table tabs={tabs} site={blk ? `${site.code} · Block ${blk.letter}` : site ? site.name : "All estates"} />}
    />
  );
};

/* ===================================================== the homeowner's world */
export const OwnerWorld = ({ units, estates, home, me, kpis: K }) => {
  const { go, listUnit, toast } = useApp();
  const OB = useOnboarding();
  // Draw every estate the owner has a home in; the owner's own windows are lit,
  // everyone else's are a pale outline, which is all an owner should see.
  const scene = useMemo(() => {
    const names = [...new Set([...units.map((u) => u.estate), ...(home ? [home.estate] : [])])].filter(Boolean);
    const base = names.map((n) => estates.find((e) => e.name === n) ?? { name: n, units: Array(12).fill("paid") });
    const sc = buildScene(base);
    sc.sites.forEach((s) => {
      const all = s.blocks.flatMap((b) => b.units);
      const claim = (code, extra) => {
        const [letter, num] = code.split("-");
        const blk = s.blocks.find((b) => b.letter === letter) ?? s.blocks[(letter?.charCodeAt(0) ?? 65) % s.blocks.length];
        const pool = blk.units.filter((x) => !x.mine);
        const tgt = pool.find((x) => x.code === code) ?? pool[(parseInt(num, 10) || 1) % pool.length] ?? all.find((x) => !x.mine);
        if (!tgt) return;
        // The window takes the owner's real code; any generated window already
        // called that swaps names with it, so codes stay unique on the estate.
        const clash = all.find((x) => x !== tgt && x.code === code);
        if (clash) clash.code = tgt.code;
        Object.assign(tgt, { code, mine: true, ...extra });
      };
      units.filter((u) => u.estate === s.name).forEach((u) => claim(u.id, { owned: u }));
      if (home && home.estate === s.name) claim(home.code, { home: true });
    });
    return sc;
  }, [units, estates, home]);
  const rig = useRig();
  const [sel, setSel] = useState(null);
  const focus = sel?.key ?? null;
  const site = scene.sites.find((s) => s.key === focus);
  const mineAll = scene.sites.flatMap((s) => s.blocks.flatMap((b) => b.units.filter((u) => u.mine).map((u) => ({ ...u, site: s, blockId: b.id, letter: b.letter }))));
  const blk = site ? (sel?.type === "block" ? site.blocks.find((b) => b.id === sel.block) : sel?.type === "unit" ? blockOf(site, sel.code) : null) : null;

  const paint = (u) => {
    if (!u.mine) return WIN.ghost;
    if (u.home) return "#9CC2FF";
    const o = u.owned;
    return o.status === "vacant" ? WIN.vacant : o.status === "listed" ? "#BFD0FF" : o.onTime < 90 ? WIN.due : WIN.paid;
  };

  // Tenants coming into the owner's homes, and the owner's own purchase.
  const cases = OB.cases.map(derive).filter((c) => (c.type === "tenant" && c.owner === me) || (c.type === "buyer" && c.mine === "homeowner")).filter((c) => c.st !== "declined");
  const perSite = {};
  const vans = cases.map((c) => {
    const s = scene.sites.find((x) => x.name === c.property.estate);
    if (!s || c.pct === 100) return null;
    const i = (perSite[s.key] = (perSite[s.key] ?? -1) + 1);
    const [x, y] = vanSlot(s, i);
    return { id: c.id, site: s.key, block: blockByLetter(s, c.property.code?.[0])?.id ?? null, x, y, color: c.type === "buyer" ? "#7760D6" : W.blue, label: c.type === "buyer" ? "KEYS" : "MOVE", tag: `${c.property.code} · ${c.pct}%`, c };
  }).filter(Boolean);
  const pins = mineAll.filter((u) => !u.home && u.owned.status === "vacant").map((u) => {
    const b = u.site.blocks.find((x) => x.id === u.blockId) ?? u.site.blocks[0];
    return { id: `v-${u.code}`, site: u.site.key, block: b.id, x: b.x + 2, y: b.y + 1.5, z: b.h + 0.4, tone: "bad", n: "!", label: `${u.code} empty ${u.owned.vacantDays} days`, u };
  });

  const pickSite = (key) => {
    setSel(key ? { type: "site", key } : null);
    if (key) { const s = scene.sites.find((x) => x.key === key); rig.flyTo(...s.center, 1.3); } else rig.home();
  };
  const pickUnit = (u) => setSel({ type: "unit", key: u.site.key, code: u.code });
  // Someone else's window opens its block instead: an owner sees their own homes only.
  const pick = (n) => {
    if (n?.type === "unit") {
      const b = blockOf(scene.sites.find((x) => x.key === n.key), n.code);
      if (b && !b.units.find((u) => u.code === n.code)?.mine) { setSel({ type: "block", key: n.key, block: b.id }); return; }
    }
    setSel(n);
  };
  useEffect(() => {
    if (!sel) return;
    const x = scene.sites.find((y) => y.key === sel.key);
    const b = sel.type === "block" ? x?.blocks.find((y) => y.id === sel.block) : sel.type === "unit" ? blockOf(x, sel.code) : null;
    if (sel.type === "van") { const v = vans.find((y) => y.id === sel.id); if (v) rig.flyTo(v.x + 1.5, v.y, 1.25); }
    else if (b) rig.flyTo(b.x + b.w / 2, b.y + b.d / 2 + 2, 1.4);
    else if (x) rig.flyTo(...x.center, 1.3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.type, sel?.id, sel?.key, sel?.code, sel?.block]);

  let right = null;
  const selUnit = sel?.type === "unit" ? mineAll.find((u) => u.code === sel.code) : sel?.type === "pin" ? pins.find((p) => p.id === sel.id)?.u : null;
  if (selUnit?.home) {
    right = (
      <Inspector kicker={`Your home · ${selUnit.site.code}`} title={`${selUnit.site.name}, ${selUnit.code}`} sub="You live here" icon={Home} status={<Pill tone="info">Owner-occupied</Pill>} onClose={() => setSel(null)}>
        <Row k="Service charge" v="KES 18,000 a quarter" />
        <Row k="Next AGM" v="Saturday 12 October" />
        <div className="flex gap-2 mt-3"><ActBtn onClick={() => go("charges")}>Service charge</ActBtn><ActBtn ghost onClick={() => go("fix")}>Report a repair</ActBtn></div>
      </Inspector>
    );
  } else if (selUnit) {
    const u = selUnit.owned;
    const let_ = u.status === "occupied";
    right = (
      <Inspector kicker={`Rental · ${selUnit.site.code}`} title={`${selUnit.site.name}, ${u.id}`} sub={let_ ? `${u.tenant}, since ${u.since}` : u.status === "listed" ? "Listed with IHS leasing" : `Empty for ${u.vacantDays} days`} icon={Home}
        status={<><Pill tone={TONE[u.status]}>{WORD[u.status]}</Pill><span style={f(11.5, 500, W.dim)}>{u.beds} · {fmt(u.rent)} a month · Block {selUnit.letter}, {floorName(floorOf(selUnit.site.blocks.find((b) => b.id === selUnit.blockId), u.id) ?? 0).toLowerCase()}</span></>}
        onClose={() => setSel(null)} onOpen={() => go("portfolio", { unit: u.id })} onLocate={() => pickUnit(selUnit)}>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Value" value={short(u.value)} of={`+${(((u.value - u.bought) / u.bought) * 100).toFixed(0)}%`} />
          <Tile label="Net a month" value={let_ ? short(Math.round(u.rent * 0.775)) : "KES 0"} />
          {let_ && <Tile label="Paid on time" value={`${u.onTime}%`} pct={u.onTime} color={u.onTime < 90 ? "#E09A12" : W.green} />}
          {let_ && <Tile label="Lease left" value={u.leaseLeft} of="months" pct={(u.leaseLeft / 12) * 100} />}
        </div>
        {!let_ && u.status === "vacant" && <div className="flex gap-2 mt-3"><ActBtn onClick={() => { listUnit(u.id); toast(`${u.id} listed with IHS leasing`); }}>List with IHS leasing</ActBtn></div>}
        {cases.filter((c) => c.property.code === u.id).map((c) => (
          <div key={c.id} className="mt-3 p-3" style={{ background: "#F6F8FE", borderRadius: 12 }}>
            <div className="flex items-center justify-between"><span style={f(12.5, 700)}>{c.name} is moving in</span><span style={f(12, 700, W.blue)}>{c.pct}%</span></div>
            <div className="my-1.5"><Mini pct={c.pct} w="100%" /></div>
            <div style={f(11.5, 500, c.ownerPending ? W.amber : W.dim)}>{c.ownerPending ? "Waiting on your approval" : `Next: ${c.next?.label ?? "done"}`}</div>
            {c.ownerPending && <div className="mt-2"><ActBtn onClick={() => go("tenants")}>Review and approve</ActBtn></div>}
          </div>
        ))}
      </Inspector>
    );
  } else if (sel?.type === "van") {
    const v = vans.find((x) => x.id === sel.id);
    if (v) {
      const c = v.c;
      right = (
        <Inspector kicker={c.type === "buyer" ? "Your purchase" : "Moving into your home"} title={c.type === "buyer" ? c.property.name : c.name} sub={c.type === "buyer" ? c.ref : `${c.property.name} · ${c.employer}`} icon={c.type === "buyer" ? Landmark : KeyRound}
          status={<><Pill tone={c.ownerPending ? "due" : "info"}>{c.ownerPending ? "Needs your approval" : c.phases[c.current].label}</Pill><span style={f(11.5, 500, W.dim)}>{c.pct}%</span></>}
          onClose={() => setSel(null)} onOpen={() => go(c.type === "buyer" ? "purchase" : "tenants")}>
          <div className="mb-2"><Mini pct={c.pct} w="100%" /></div>
          <Row k="Next" v={c.next?.label ?? "Done"} />
          {c.type === "tenant" && <><Row k="Score" v={c.score} /><Row k="Rent to income" v={`${Math.round((c.rent / c.income) * 100)}%`} /><Row k="Moving in" v={c.moveIn ?? "—"} /></>}
          {c.ownerPending && <div className="mt-3"><ActBtn onClick={() => go("tenants")}>Review and approve</ActBtn></div>}
        </Inspector>
      );
    }
  }
  if (!right && sel?.type === "block" && site && blk) {
    const mine = blk.units.filter((u) => u.mine);
    const occ = statUnits(blk.units);
    const myRent = mine.filter((u) => u.owned?.status === "occupied").reduce((a, u) => a + u.owned.rent, 0);
    const here = vans.filter((v) => v.block === blk.id);
    right = (
      <Inspector kicker={`Block ${blk.letter} · ${site.code}`} title={`${site.name}, Block ${blk.letter}`} sub={`${plural(blk.floors, "floor", "floors")} · ${occ.n} homes · ${plural(mine.length, "is yours", "are yours")}`} icon={Building2}
        status={<><Pill tone={mine.length ? "info" : "neutral"}>{mine.length ? `${plural(mine.length, "home", "homes")} of yours` : "None of yours"}</Pill><span style={f(11.5, 500, W.dim)}>Block {occ.let}% occupied</span></>}
        onClose={() => setSel({ type: "site", key: site.key })} onLocate={() => setSel({ ...sel })}>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Your homes here" value={mine.length} of={`/ ${occ.n}`} />
          <Tile label="Your rent here" value={short(myRent)} of="a month" />
          <Tile label="Block occupancy" value={`${occ.let}%`} pct={occ.let} color={W.green} />
          <Tile label="Caretaker" value={CARETAKER[site.name] ?? "Estate office"} />
        </div>
        <div className="flex items-center justify-between mt-3 mb-1.5"><span style={f(12, 700)}>Your homes in the building</span><span style={f(11, 500, W.dim)}>others stay private</span></div>
        <Elevation b={blk} paint={paint} mineOnly selCode={null} onUnit={(u) => setSel({ type: "unit", key: site.key, code: u.code })} />
        {mine.map((u) => (
          <button key={u.code} onClick={() => setSel({ type: "unit", key: site.key, code: u.code })} className="k-btn k-rowh w-full flex items-center gap-3 py-2 text-left mt-1" style={{ borderTop: `1px solid ${W.line}` }}>
            <span className="shrink-0" style={{ width: 16, height: 16, borderRadius: 4, background: paint(u), boxShadow: `inset 0 0 0 1.5px ${W.blue}` }} />
            <span className="flex-1 min-w-0"><span className="block" style={f(12.5, 700)}>{u.code} · {floorName(floorOf(blk, u.code))}</span><span className="block truncate" style={f(11, 500, W.dim)}>{u.home ? "Your home" : u.owned.status === "occupied" ? `${u.owned.tenant}, since ${u.owned.since}` : u.owned.status === "listed" ? "Listed with IHS" : `Empty ${u.owned.vacantDays} days`}</span></span>
            {!u.home && <span style={f(12.5, 700)}>{fmt(u.owned.rent)}</span>}
          </button>
        ))}
        {here.map((v) => <Row key={v.id} k={v.c.type === "buyer" ? "Your purchase" : "Moving in"} v={`${v.c.type === "buyer" ? v.c.property.code : v.c.name}, ${v.c.pct}%`} accent />)}
        {!mine.length && <p className="mt-2" style={f(11.5, 500, W.dim)}>You don't own a home in this block, so only its occupancy is shown.</p>}
      </Inspector>
    );
  }
  if (!right) {
    right = (
      <Inspector kicker="Your portfolio" title={me} sub={`${plural(units.length, "rental", "rentals")}${home ? " and your home" : ""}`} icon={Building2}
        status={<><Pill tone={units.some((u) => u.status === "vacant") ? "due" : "ok"}>{units.filter((u) => u.status === "occupied").length} of {units.length} let</Pill><span style={f(11.5, 500, W.dim)}>{cases.filter((c) => c.ownerPending).length} approvals waiting</span></>}>
        {mineAll.map((u) => (
          <button key={u.code} onClick={() => pickUnit(u)} className="k-btn k-rowh w-full flex items-center gap-3 py-2 text-left" style={{ borderTop: `1px solid ${W.line}` }}>
            <span style={{ width: 16, height: 16, borderRadius: 4, background: paint(u), boxShadow: `inset 0 0 0 1.5px ${W.blue}` }} />
            <span className="flex-1 min-w-0"><span className="block truncate" style={f(12.5, 700)}>{u.code} <span style={f(11.5, 500, W.dim)}>· {u.site.name}</span></span><span className="block truncate" style={f(11, 500, W.dim)}>{u.home ? "Your home" : u.owned.status === "occupied" ? u.owned.tenant : u.owned.status === "listed" ? "Listed" : `Empty ${u.owned.vacantDays} days`}</span></span>
            <span className="text-right" style={f(12.5, 700)}>{u.home ? "" : fmt(u.owned.rent)}</span>
          </button>
        ))}
        <p className="mt-2" style={f(11.5, 500, W.dim)}>Your homes are the lit windows. Click one.</p>
      </Inspector>
    );
  }

  const tabs = [
    { key: "homes", label: "Homes", rows: mineAll.filter((u) => !u.home).map((u) => ({
      id: u.code, a: u.code, a2: u.site.code, b: u.owned.status === "occupied" ? u.owned.tenant : u.owned.status === "listed" ? "Listed with IHS" : `Empty ${u.owned.vacantDays} days`,
      dot: u.owned.status === "vacant" ? W.red : W.green, pill: WORD[u.owned.status], tone: TONE[u.owned.status], pct: u.owned.status === "occupied" ? u.owned.onTime : 0, c: u.owned.status === "occupied" ? `${u.owned.onTime}% on time` : "no rent", onPick: () => pickUnit(u),
    })) },
    { key: "moves", label: "Move-ins", empty: "Nobody moving in.", rows: cases.filter((c) => c.pct < 100).map((c) => ({
      id: c.id, a: c.property.code, a2: c.type === "buyer" ? "Bought" : "Tenant", b: c.name, dot: c.type === "buyer" ? "#7760D6" : W.blue, pill: c.ownerPending ? "You" : c.phases[c.current].label.split(" ")[0], tone: c.ownerPending ? "due" : "info", pct: c.pct, c: `${c.pct}%`,
      onPick: () => { const v = vans.find((x) => x.id === c.id); if (v) setSel({ type: "van", id: v.id, key: v.site }); },
    })) },
    { key: "payouts", label: "Payouts", rows: [["3 Oct", "Expected", "due", 60], ["3 Sep", "Paid", "ok", 100], ["3 Aug", "Paid", "ok", 100]].map(([d, w, tone, pct]) => ({
      id: d, a: d, a2: "Payout", b: "To Equity ••• 2231", dot: tone === "ok" ? W.green : "#E09A12", pill: w, tone, pct, c: K.netShort, onPick: () => go("payments"),
    })) },
  ];
  const find = (q) => {
    const k = q.toLowerCase();
    const u = mineAll.find((x) => x.code.toLowerCase() === k || x.site.name.toLowerCase().includes(k) || x.owned?.tenant?.toLowerCase().includes(k));
    if (u) return pickUnit(u);
    toast(`None of your homes matches "${q}"`, "error");
  };

  return (
    <Frame
      map={<MapView scene={scene} rig={rig} sel={sel} setSel={pick} mode="owner" paint={paint} pins={pins} vans={vans} focus={focus} />}
      top={<><SearchBox onFind={find} placeholder="Search your homes and tenants…" /><SiteSwitch sites={scene.sites} sel={focus} onPick={pickSite} stat={(s) => {
        const m = mineAll.filter((u) => !s || u.site.key === s.key);
        return `${plural(m.length, "home", "homes")} of yours · ${m.filter((u) => u.owned?.status === "vacant").length} empty`;
      }} /><Clock /></>}
      tools={<Toolbar rig={rig} home={() => pickSite(null)} />}
      kpis={[
        <Kpi key="n" icon={Wallet} label="Net this month" value={K.netShort} note={`from ${K.grossShort} rent`} />,
        <Kpi key="l" icon={Users} label="Homes let" value={K.let} note={K.letNote} />,
        <Kpi key="y" icon={Percent} label="Net yield" value={K.yld} delta={K.growth} note="value growth since purchase" />,
      ]}
      right={right}
      bottomLeft={cases.filter((c) => c.pct < 100).length ? <Tracker cases={cases.filter((c) => c.pct < 100)} selId={sel?.type === "van" ? sel.id : null} pick={(c) => { const v = vans.find((x) => x.id === c.id); if (v) setSel({ type: "van", id: v.id, key: v.site }); }} onOpen={(c) => go(c.type === "buyer" ? "purchase" : "tenants")} /> : null}
      bottomRight={<Table tabs={tabs} site={site ? site.name : "All your estates"} />}
    />
  );
};

