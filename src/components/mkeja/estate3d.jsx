"use client";

/* ==========================================================================
   The estate world in real 3D.

   React Three Fiber draws the same scene the SVG map describes (estates,
   blocks, homes, vans, pins) as a lit, shadowed model: white apartment blocks
   with blue roofs, rooftop water tanks and solar, entrances and wall signs, a
   gatehouse and boom at every estate, fenced roads with traffic, and moving
   vans with boxes stacked beside them. Ambient occlusion and soft shadows give
   it the clay-model look; fog fades the world out at the edges.

   Every home is a window you can click, lit the app's way: amber when the
   rent is in, pale when it is due, pulsing red when it is behind, dark when
   nobody lives there. The camera is driven from outside through `rig`, so the
   floating cards (site switcher, table rows, the tracker) can fly it around.

   Loaded only in the browser (next/dynamic, ssr: false); estatemap.jsx falls
   back to the SVG drawing where WebGL isn't available.
   ========================================================================== */

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls, CameraControlsImpl, RoundedBox, Html, Billboard, useCursor, PerformanceMonitor } from "@react-three/drei";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";

const FONT = "Poppins, system-ui, sans-serif";
const WORLD = 54;
const X = (x) => x - WORLD / 2;
const Z = (y) => y - WORLD / 2;
const C = {
  ground: "#E6EAF9", pad: "#F0F3FE", lot: "#F8F9FF", road: "#D3DAF3", lane: "#FFFFFF", grass: "#CDEBD7",
  wall: "#F9FAFE", wall2: "#EEF1FB", blue: "#2F5BEA", blueDk: "#2347C4", roof: "#3562EE", seam: "#4C77F5",
  glass: "#C9D5F2", bay: "#F2B53A", trunk: "#9A7556", leaf: "#58C281", leaf2: "#7AD39B", tank: "#273352",
  solar: "#1D2B6E", box: "#D6A464", tape: "#BE8A4C", pallet: "#B98D62", tyre: "#262A3B", ghost: "#DCE2F6",
};
const SEV = { bad: "#E0472F", due: "#E9A019", ai: "#7760D6", ok: "#22A06B", info: "#2F5BEA" };

/* ------------------------------------------------------------ textures */
const texCache = new Map();
const canvasTex = (key, w, h, draw) => {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
};
const mark = (g, x, y, s) => {             // the MKeja house mark
  g.fillStyle = C.blue; g.beginPath(); g.roundRect(x, y, s, s, s * 0.28); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = s * 0.055; g.lineJoin = "round";
  g.beginPath(); g.moveTo(x + s * 0.26, y + s * 0.49); g.lineTo(x + s * 0.5, y + s * 0.3); g.lineTo(x + s * 0.74, y + s * 0.49); g.lineTo(x + s * 0.74, y + s * 0.74); g.lineTo(x + s * 0.26, y + s * 0.74); g.closePath(); g.stroke();
  g.fillStyle = "#FFC845"; g.fillRect(x + s * 0.43, y + s * 0.5, s * 0.14, s * 0.14);
};
const roofLogo = () => canvasTex("roof", 256, 256, (g, w) => {
  g.fillStyle = "#fff"; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
  mark(g, w * 0.24, w * 0.24, w * 0.52);
});
const signTex = (name, letter) => canvasTex(`sign-${name}-${letter}`, 512, 160, (g, w, h) => {
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill();
  mark(g, 22, 22, 116);
  g.fillStyle = "#161A38"; g.font = `700 46px ${FONT}`; g.fillText(name, 158, 78);
  g.fillStyle = "#6B7194"; g.font = `500 32px ${FONT}`; g.fillText(`Block ${letter} · MKeja`, 160, 124);
});
const vanTex = (label) => canvasTex(`van-${label}`, 512, 256, (g, w, h) => {
  g.fillStyle = "#FBFCFF"; g.fillRect(0, 0, w, h);
  g.fillStyle = C.blue; g.fillRect(0, h - 46, w, 46);
  g.fillStyle = "#8FB0FF"; g.fillRect(0, h - 58, w, 10);
  mark(g, 34, 46, 104);
  g.fillStyle = "#161A38"; g.font = `700 64px ${FONT}`; g.fillText("MKeja", 158, 112);
  g.fillStyle = C.blue; g.font = `600 34px ${FONT}`; g.fillText(label === "KEYS" ? "Keys & handover" : label === "MOVE" ? "Moving you in" : "Estate services", 160, 158);
});

const pinFace = (n, col) => canvasTex(`pin-${n}-${col}`, 128, 128, (g, w) => {
  g.fillStyle = "#fff"; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = col; g.font = `700 68px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), w / 2, w / 2 + 4);
});

/* --------------------------------------------------------- the windows
   One shared material per colour, so a block of 30 windows costs 3 materials,
   and the "behind" red can pulse in one place. */
const LIT = { "#FFC845": 0.42, "#FBE6A6": 0.18, "#9CC2FF": 0.35, "#BFD0FF": 0.25, "#E2583E": 0.55 };
const useWindowMats = () => {
  const cache = useRef(new Map());
  const get = (hex) => {
    const key = hex.toUpperCase();
    if (!cache.current.has(key)) {
      const ghost = key === "#EDF0FA";
      const m = new THREE.MeshStandardMaterial({
        color: ghost ? C.glass : key, roughness: ghost ? 0.25 : 0.5, metalness: ghost ? 0.15 : 0,
        emissive: LIT[key] ? key : "#000000", emissiveIntensity: LIT[key] ?? 0,
      });
      cache.current.set(key, m);
    }
    return cache.current.get(key);
  };
  useFrame(({ clock }) => {
    const late = cache.current.get("#E2583E");
    if (late) late.emissiveIntensity = 0.35 + Math.sin(clock.elapsedTime * 3) * 0.3;
  });
  return get;
};

const clickOK = (e) => (e.delta ?? 0) < 6;
// Labels: fixed props, so drei never tears a label's DOM root down mid-render.
const Z_TAG = [20, 0], Z_TIP = [25, 0], NO_POINTER = { pointerEvents: "none" };

/** A selection outline: a slightly larger back-faced shell, drawn in blue. */
const Shell = ({ args, position, pad = 0.12 }) => (
  <mesh position={position} raycast={() => null}>
    <boxGeometry args={args.map((v) => v + pad * 2)} />
    <meshBasicMaterial color="#2F5BEA" side={THREE.BackSide} toneMapped={false} />
  </mesh>
);

/* -------------------------------------------------------------- a block */
const Block = ({ b, site, selected, hovered, setHover, onPick, onUnit, paint, mats, showSign, selCode }) => {
  const { x, y, w, d, h, floors, cr, cl } = b;
  const cx = X(x + w / 2), cz = Z(y + d / 2);
  const body = useRef();
  const perFloor = cr + cl;
  const W_H = 0.62;
  // Real homes sit on the two faces the camera starts on; the far faces carry
  // matching glass so the block reads as a building from every side.
  const wins = [];
  for (let fl = 0; fl < floors; fl++) {
    const yc = 0.45 + fl * 1.15 + 0.36;
    for (let s = 0; s < perFloor; s++) {
      const u = b.units[fl * perFloor + s];
      if (s < cr) {
        const span = w / cr, ax = -w / 2 + span * (s + 0.5);
        wins.push({ key: `f${fl}-${s}`, u, pos: [ax, yc, d / 2], rot: 0, ww: span * 0.52 });
        wins.push({ key: `b${fl}-${s}`, u: null, pos: [ax, yc, -d / 2], rot: Math.PI, ww: span * 0.52 });
      } else {
        const s2 = s - cr, span = d / cl, az = -d / 2 + span * (s2 + 0.5);
        wins.push({ key: `r${fl}-${s2}`, u, pos: [w / 2, yc, az], rot: Math.PI / 2, ww: span * 0.5 });
        wins.push({ key: `l${fl}-${s2}`, u: null, pos: [-w / 2, yc, az], rot: -Math.PI / 2, ww: span * 0.5 });
      }
    }
  }
  const ghostMat = mats("#EDF0FA");
  return (
    <group position={[cx, 0, cz]}>
      <group
        onClick={(e) => { if (!clickOK(e)) return; e.stopPropagation(); onPick(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(b.id); }} onPointerOut={() => setHover(null)}>
        <RoundedBox ref={body} args={[w, h, d]} radius={0.06} smoothness={3} position={[0, h / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={hovered ? "#FFFFFF" : C.wall} roughness={0.9} />
        </RoundedBox>
        {selected && <Shell args={[w + 0.2, h + 0.5, d + 0.2]} position={[0, (h + 0.5) / 2, 0]} pad={0.1} />}
        {/* plinth, corner columns and floor bands: the blue steel frame */}
        <mesh position={[0, 0.14, 0]} castShadow><boxGeometry args={[w + 0.1, 0.28, d + 0.1]} /><meshStandardMaterial color={C.blue} roughness={0.6} /></mesh>
        {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => (
          <mesh key={`${sx}${sz}`} position={[(sx * w) / 2, h / 2, (sz * d) / 2]} castShadow><boxGeometry args={[0.16, h, 0.16]} /><meshStandardMaterial color={C.blue} roughness={0.55} /></mesh>
        ))}
        {Array.from({ length: floors - 1 }, (_, i) => (
          <mesh key={i} position={[0, 0.45 + (i + 1) * 1.15 - 0.2, 0]}><boxGeometry args={[w + 0.03, 0.05, d + 0.03]} /><meshStandardMaterial color={C.wall2} roughness={0.9} /></mesh>
        ))}
        {/* roof: slab, seams, parapet, the MKeja disc, water tanks and solar */}
        <mesh position={[0, h + 0.08, 0]} castShadow receiveShadow><boxGeometry args={[w + 0.12, 0.16, d + 0.12]} /><meshStandardMaterial color={C.roof} roughness={0.45} metalness={0.1} /></mesh>
        {Array.from({ length: Math.floor(d / 0.55) }, (_, i) => (
          <mesh key={i} position={[0, h + 0.18, -d / 2 + 0.3 + i * 0.55]}><boxGeometry args={[w - 0.2, 0.04, 0.07]} /><meshStandardMaterial color={C.seam} roughness={0.4} /></mesh>
        ))}
        {[[0, d / 2 + 0.03, w + 0.18, 0.1], [0, -d / 2 - 0.03, w + 0.18, 0.1]].map(([px, pz, sx, sz], i) => (
          <mesh key={`pz${i}`} position={[px, h + 0.24, pz]}><boxGeometry args={[sx, 0.2, sz]} /><meshStandardMaterial color={C.blueDk} roughness={0.5} /></mesh>
        ))}
        {[w / 2 + 0.03, -w / 2 - 0.03].map((px, i) => (
          <mesh key={`px${i}`} position={[px, h + 0.24, 0]}><boxGeometry args={[0.1, 0.2, d + 0.18]} /><meshStandardMaterial color={C.blueDk} roughness={0.5} /></mesh>
        ))}
        <mesh position={[-w * 0.12, h + 0.215, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}><circleGeometry args={[Math.min(w, d) * 0.24, 40]} /><meshStandardMaterial map={roofLogo()} roughness={0.6} /></mesh>
        {[[w / 2 - 0.7, -d / 2 + 0.7], [w / 2 - 1.5, -d / 2 + 0.7]].map(([tx, tz], i) => (
          <mesh key={`t${i}`} position={[tx, h + 0.55, tz]} castShadow><cylinderGeometry args={[0.32, 0.32, 0.7, 20]} /><meshStandardMaterial color={C.tank} roughness={0.5} /></mesh>
        ))}
        <group position={[w / 2 - 1.1, h + 0.42, d / 2 - 0.9]} rotation={[-0.4, 0, 0]}>
          <mesh castShadow><boxGeometry args={[1.5, 0.05, 0.9]} /><meshStandardMaterial color={C.solar} roughness={0.25} metalness={0.5} /></mesh>
          <mesh position={[0, 0.03, 0]}><boxGeometry args={[1.5, 0.01, 0.02]} /><meshStandardMaterial color="#5A6EC2" /></mesh>
        </group>
        {/* entrance with a canopy, and the estate sign beside it */}
        <group position={[w * 0.05, 0, d / 2]}>
          <mesh position={[0, 0.62, 0.03]}><boxGeometry args={[0.9, 1.05, 0.06]} /><meshStandardMaterial color={C.blue} /></mesh>
          <mesh position={[0, 0.6, 0.065]}><boxGeometry args={[0.7, 0.9, 0.02]} /><meshStandardMaterial color="#27305C" roughness={0.2} metalness={0.3} /></mesh>
          <mesh position={[0, 1.2, 0.3]} castShadow><boxGeometry args={[1.4, 0.08, 0.62]} /><meshStandardMaterial color="#fff" /></mesh>
        </group>
        {showSign && (
          <mesh position={[w / 2 + 0.01, 0.9, d / 2 - 0.35]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.5, 0.47]} /><meshStandardMaterial map={signTex(site.name, b.letter)} roughness={0.6} />
          </mesh>
        )}
      </group>
      {/* the homes */}
      {wins.map(({ key, u, pos, rot, ww }) => (
        <group key={key} position={pos} rotation={[0, rot, 0]}>
          <mesh position={[0, 0, 0.02]}><boxGeometry args={[ww + 0.1, W_H + 0.1, 0.04]} /><meshStandardMaterial color={C.blue} roughness={0.5} /></mesh>
          <mesh position={[0, 0, 0.045]} material={u ? mats(paint(u)) : ghostMat}
            onClick={u && onUnit ? (e) => { if (!clickOK(e)) return; e.stopPropagation(); onUnit(u); } : undefined}
            onPointerOver={u ? (e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; } : undefined}
            onPointerOut={u ? () => { document.body.style.cursor = ""; } : undefined}>
            <boxGeometry args={[ww, W_H, 0.03]} />
          </mesh>
          <mesh position={[0, -W_H / 2 - 0.06, 0.1]} castShadow><boxGeometry args={[ww + 0.2, 0.05, 0.2]} /><meshStandardMaterial color="#fff" /></mesh>
          {u && selCode === u.code && <Shell args={[ww + 0.1, W_H + 0.1, 0.06]} position={[0, 0, 0.03]} pad={0.09} />}
        </group>
      ))}
    </group>
  );
};

/* -------------------------------------------------------- small things */
const Tree = ({ x, y, s = 1 }) => (
  <group position={[X(x), 0, Z(y)]} scale={s}>
    <mesh position={[0, 0.55, 0]} castShadow><cylinderGeometry args={[0.09, 0.12, 1.1, 8]} /><meshStandardMaterial color={C.trunk} roughness={0.9} /></mesh>
    <mesh position={[0, 1.45, 0]} castShadow scale={[1, 1.15, 1]}><sphereGeometry args={[0.62, 18, 14]} /><meshStandardMaterial color={C.leaf} roughness={0.8} /></mesh>
    <mesh position={[-0.18, 1.7, 0.2]}><sphereGeometry args={[0.24, 12, 10]} /><meshStandardMaterial color={C.leaf2} roughness={0.8} /></mesh>
  </group>
);
const Bush = ({ x, y }) => (
  <mesh position={[X(x), 0.22, Z(y)]} castShadow scale={[1.2, 0.8, 1]}><sphereGeometry args={[0.32, 14, 10]} /><meshStandardMaterial color={C.leaf} roughness={0.85} /></mesh>
);

/** A box van: cargo body with the MKeja livery, a blue cab, glass, wheels. */
const Van = ({ color = C.blue, label = "MOVE", boxes, selected, onPick, tag, hover, setHover, id, portal }) => {
  const side = vanTex(label);
  const hot = hover === id;
  useCursor(hot);
  return (
    <group onClick={onPick ? (e) => { if (!clickOK(e)) return; e.stopPropagation(); onPick(); } : undefined}
      onPointerOver={onPick ? (e) => { e.stopPropagation(); setHover?.(id); } : undefined} onPointerOut={onPick ? () => setHover?.(null) : undefined}>
      <RoundedBox args={[2.5, 1.45, 1.2]} radius={0.07} position={[-0.25, 0.98, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#FBFCFF" roughness={0.6} />
      </RoundedBox>
      {selected && <Shell args={[2.5, 1.45, 1.2]} position={[-0.25, 0.98, 0]} pad={0.07} />}
      {[0.605, -0.605].map((z) => (
        <mesh key={z} position={[-0.25, 0.98, z]} rotation={[0, z > 0 ? 0 : Math.PI, 0]}><planeGeometry args={[2.36, 1.18]} /><meshStandardMaterial map={side} roughness={0.6} /></mesh>
      ))}
      <RoundedBox args={[0.95, 1.0, 1.14]} radius={0.12} position={[1.45, 0.76, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />
      </RoundedBox>
      {selected && <Shell args={[0.95, 1.0, 1.14]} position={[1.45, 0.76, 0]} pad={0.07} />}
      <mesh position={[1.93, 0.95, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.95, 0.42]} /><meshStandardMaterial color="#1E2440" roughness={0.1} metalness={0.6} /></mesh>
      {[0.58, -0.58].map((z) => (
        <mesh key={`w${z}`} position={[1.6, 0.98, z]}><boxGeometry args={[0.5, 0.36, 0.02]} /><meshStandardMaterial color="#1E2440" roughness={0.1} metalness={0.6} /></mesh>
      ))}
      {[0.38, -0.38].map((z) => (
        <mesh key={`h${z}`} position={[1.93, 0.48, z]}><boxGeometry args={[0.03, 0.12, 0.2]} /><meshStandardMaterial color="#FFF7D6" emissive="#FFE9A0" emissiveIntensity={0.6} /></mesh>
      ))}
      {[[-1.05, 0.6], [-1.05, -0.6], [1.35, 0.6], [1.35, -0.6]].map(([wx, wz]) => (
        <group key={`${wx}${wz}`} position={[wx, 0.27, wz]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow><cylinderGeometry args={[0.27, 0.27, 0.22, 20]} /><meshStandardMaterial color={C.tyre} roughness={0.8} /></mesh>
          <mesh position={[0, wz > 0 ? 0.115 : -0.115, 0]}><cylinderGeometry args={[0.13, 0.13, 0.01, 16]} /><meshStandardMaterial color="#B9C0D6" metalness={0.6} roughness={0.3} /></mesh>
        </group>
      ))}
      {boxes && (
        <group position={[-2.3, 0, 0.1]}>
          <mesh position={[0, 0.06, 0]} castShadow receiveShadow><boxGeometry args={[1.1, 0.12, 1.0]} /><meshStandardMaterial color={C.pallet} roughness={0.9} /></mesh>
          {[[-0.26, 0.36, -0.22, 0.5], [0.26, 0.36, -0.22, 0.5], [-0.26, 0.36, 0.25, 0.5], [0.25, 0.34, 0.25, 0.45], [0, 0.84, 0, 0.48]].map(([bx, by, bz, s], i) => (
            <group key={i} position={[bx, by, bz]}>
              <RoundedBox args={[s, s * 0.95, s]} radius={0.03} castShadow receiveShadow><meshStandardMaterial color={C.box} roughness={0.85} /></RoundedBox>
              <mesh position={[0, s * 0.476, 0]}><boxGeometry args={[s * 0.18, 0.005, s * 1.01]} /><meshStandardMaterial color={C.tape} /></mesh>
            </group>
          ))}
        </group>
      )}
      {selected && <Ring r={2.4} />}
      {tag && (
        <Html position={[0, 2.35, 0]} center portal={portal} zIndexRange={Z_TAG} style={NO_POINTER}>
          <div style={{ opacity: selected || hot ? 1 : 0, transform: `translateY(${selected || hot ? 0 : 6}px)`, transition: "opacity .25s, transform .25s", background: C.blue, color: "#fff", font: `600 11.5px ${FONT}`, padding: "4px 10px", borderRadius: 8, whiteSpace: "nowrap", boxShadow: "0 6px 16px -6px rgba(47,91,234,.7)" }}>{tag}</div>
        </Html>
      )}
    </group>
  );
};

/** A pulsing selection ring on the ground. */
const Ring = ({ r = 2 }) => {
  const m = useRef();
  useFrame(({ clock }) => { if (m.current) { const k = (clock.elapsedTime % 1.6) / 1.6; m.current.scale.setScalar(1 + k * 0.25); m.current.material.opacity = 0.55 * (1 - k); } });
  return (
    <mesh ref={m} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
      <ringGeometry args={[r * 0.86, r, 48]} /><meshBasicMaterial color={C.blue} transparent opacity={0.5} depthWrite={false} />
    </mesh>
  );
};

/** The concept's teardrop pin, always facing the camera, bobbing gently. */
const Pin = ({ p, selected, onPick, i, portal }) => {
  const g = useRef();
  const [hot, setHot] = useState(false);
  useCursor(hot);
  useFrame(({ clock }) => { if (g.current) g.current.position.y = p.z + 0.2 + Math.sin(clock.elapsedTime * 2 + i) * 0.12; });
  const col = SEV[p.tone] ?? C.blue;
  return (
    <group position={[X(p.x), p.z, Z(p.y)]}>
      <group ref={g} onClick={(e) => { if (!clickOK(e)) return; e.stopPropagation(); onPick(); }} onPointerOver={(e) => { e.stopPropagation(); setHot(true); }} onPointerOut={() => setHot(false)}>
        <mesh position={[0, 1.35, 0]} castShadow scale={selected || hot ? 1.15 : 1}><sphereGeometry args={[0.55, 28, 20]} /><meshStandardMaterial color={col} roughness={0.3} metalness={0.1} /></mesh>
        <mesh position={[0, 0.62, 0]} rotation={[Math.PI, 0, 0]} castShadow><coneGeometry args={[0.43, 1.0, 28]} /><meshStandardMaterial color={col} roughness={0.3} metalness={0.1} /></mesh>
        <Billboard position={[0, 1.35, 0]}>
          <mesh position={[0, 0, 0.52]}><circleGeometry args={[0.34, 32]} /><meshBasicMaterial map={pinFace(p.n, col)} toneMapped={false} /></mesh>
        </Billboard>
        <Html position={[0.7, 2.2, 0]} portal={portal} zIndexRange={Z_TIP} style={NO_POINTER}>
          <div style={{ opacity: selected || hot ? 1 : 0, transition: "opacity .25s", background: "#161A38", color: "#fff", font: `600 11.5px ${FONT}`, padding: "4px 10px", borderRadius: 8, whiteSpace: "nowrap" }}>{p.label}</div>
        </Html>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><circleGeometry args={[0.35, 20]} /><meshBasicMaterial color="#1E2A6B" transparent opacity={0.18} depthWrite={false} /></mesh>
    </group>
  );
};

/** A gatehouse and a red-and-white boom, at the estate's corner nearest the junction. */
const Gate = ({ pad }) => {
  const corners = [[pad.x, pad.y], [pad.x + pad.w, pad.y], [pad.x, pad.y + pad.d], [pad.x + pad.w, pad.y + pad.d]];
  const [gx, gy] = corners.sort((a, b) => Math.hypot(a[0] - 27, a[1] - 26) - Math.hypot(b[0] - 27, b[1] - 26))[0];
  const sx = gx > 27 ? 1 : -1, sy = gy > 26 ? 1 : -1;
  const boom = useRef();
  useFrame(({ clock }) => { if (boom.current) boom.current.rotation.z = Math.max(0, Math.sin(clock.elapsedTime * 0.5)) * 1.2; });
  return (
    <group position={[X(gx - sx * 1.6), 0, Z(gy - sy * 1.2)]}>
      <RoundedBox args={[1.3, 1.1, 1.1]} radius={0.05} position={[0, 0.55, 0]} castShadow receiveShadow><meshStandardMaterial color="#fff" roughness={0.8} /></RoundedBox>
      <mesh position={[0, 1.16, 0]} castShadow><boxGeometry args={[1.5, 0.12, 1.3]} /><meshStandardMaterial color={C.roof} /></mesh>
      <mesh position={[0, 0.65, 0.56 * sy]}><boxGeometry args={[0.8, 0.4, 0.02]} /><meshStandardMaterial color="#27305C" roughness={0.15} metalness={0.4} /></mesh>
      <group position={[0.9 * -sx, 0.6, 0]}>
        <mesh position={[0, -0.3, 0]}><boxGeometry args={[0.18, 0.6, 0.18]} /><meshStandardMaterial color="#fff" /></mesh>
        <group ref={boom}>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[(-sx) * (0.25 + i * 0.4), 0, 0]}><boxGeometry args={[0.4, 0.09, 0.09]} /><meshStandardMaterial color={i % 2 ? "#fff" : "#E0472F"} /></mesh>
          ))}
        </group>
      </group>
    </group>
  );
};

/** A small hatchback, for the traffic. */
const Car = ({ color }) => (
  <group>
    <RoundedBox args={[1.9, 0.5, 0.95]} radius={0.14} position={[0, 0.42, 0]} castShadow><meshStandardMaterial color={color} roughness={0.35} metalness={0.15} /></RoundedBox>
    <RoundedBox args={[1.05, 0.42, 0.86]} radius={0.12} position={[-0.12, 0.84, 0]} castShadow><meshStandardMaterial color="#2A3358" roughness={0.15} metalness={0.5} /></RoundedBox>
    {[[-0.6, 0.48], [-0.6, -0.48], [0.6, 0.48], [0.6, -0.48]].map(([wx, wz]) => (
      <mesh key={`${wx}${wz}`} position={[wx, 0.2, wz]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.2, 0.2, 0.16, 16]} /><meshStandardMaterial color={C.tyre} roughness={0.8} /></mesh>
    ))}
    {[0.3, -0.3].map((z) => <mesh key={z} position={[0.96, 0.46, z]}><boxGeometry args={[0.02, 0.08, 0.18]} /><meshStandardMaterial color="#FFF7D6" emissive="#FFE9A0" emissiveIntensity={0.6} /></mesh>)}
  </group>
);

/* Traffic keeps left, the Kenyan way. The horizontal road runs y 23 to 28.8
   (eastbound in the north lane, westbound in the south), the vertical one x 25
   to 29 (southbound in the east lane, northbound in the west). Two routes turn
   left at the junction. Vehicles keep their distance from the one ahead and
   give way to whoever is already in the junction. */
const ROUTES = [
  { speed: 3.0, pts: [[-40, 24.45], [94, 24.45]] },
  { speed: 2.6, pts: [[94, 27.35], [-40, 27.35]] },
  { speed: 2.8, pts: [[28, -40], [28, 94]] },
  { speed: 2.4, pts: [[26, 94], [26, 40], [26, 32], [26, 30.2], [25.6, 28.6], [24.4, 27.6], [22.8, 27.35], [15, 27.35], [-40, 27.35]] },
  { speed: 2.5, pts: [[-40, 24.45], [10, 24.45], [21.6, 24.45], [23.6, 24.3], [25.2, 23.4], [26, 21.8], [26, 15], [26, -40]] },
].map((r) => {
  const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, y]) => new THREE.Vector3(x, 0, y)), false, "centripetal");
  return { ...r, curve, len: curve.getLength() };
});
const FLEET = [
  { r: 0, u: 0.05, kind: "van", color: C.blue, label: "MOVE" },
  { r: 0, u: 0.47, kind: "car", color: "#E0472F" },
  { r: 1, u: 0.22, kind: "van", color: "#F07C2A", label: "SERVICES" },
  { r: 1, u: 0.71, kind: "car", color: "#FFFFFF" },
  { r: 2, u: 0.15, kind: "van", color: "#17A2A0", label: "SERVICES" },
  { r: 2, u: 0.62, kind: "car", color: "#F2B53A" },
  { r: 3, u: 0.38, kind: "car", color: "#2F5BEA" },
  { r: 4, u: 0.55, kind: "van", color: "#7760D6", label: "KEYS" },
];
const inJunction = (p) => p.x > 24.2 && p.x < 29.8 && p.z > 22.4 && p.z < 29.6;

const Traffic = () => {
  const refs = useRef([]);
  const state = useRef(FLEET.map((v) => ({ ...v, inJ: false })));
  const owner = useRef(null);
  const tan = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    state.current.forEach((v, i) => {
      const R = ROUTES[v.r];
      let next = v.u + (R.speed * dt) / R.len;
      // keep a gap to anyone ahead on the same stretch of road
      const ahead = state.current.some((o, j) => {
        if (j === i) return false;
        const po = ROUTES[o.r].curve.getPointAt(o.u), pv = R.curve.getPointAt(v.u);
        const dist = Math.hypot(po.x - pv.x, po.z - pv.z);
        if (dist > 3.4) return false;
        R.curve.getTangentAt(v.u, tan);
        const along = (po.x - pv.x) * tan.x + (po.z - pv.z) * tan.z;
        const across = Math.abs((po.x - pv.x) * tan.z - (po.z - pv.z) * tan.x);
        return along > 0.5 && across < 1.2;                   // in my lane, in front of me
      });
      if (ahead) next = v.u;
      if (next >= 1) next -= 1;
      const p = R.curve.getPointAt(next);
      const entering = inJunction(p) && !v.inJ;
      if (entering && owner.current !== null && owner.current !== i) next = v.u;   // give way
      else {
        v.u = next;
        v.inJ = inJunction(p);
        if (v.inJ && owner.current === null) owner.current = i;
        if (!v.inJ && owner.current === i) owner.current = null;
      }
      const g = refs.current[i];
      if (!g) return;
      const q = R.curve.getPointAt(v.u);
      R.curve.getTangentAt(v.u, tan);
      g.position.set(X(q.x), 0, Z(q.z));
      g.rotation.y = Math.atan2(-tan.z, tan.x);
    });
  });
  return (
    <>
      {FLEET.map((v, i) => (
        <group key={i} ref={(el) => (refs.current[i] = el)} scale={0.82}>
          {v.kind === "van" ? <Van color={v.color} label={v.label} /> : <Car color={v.color} />}
        </group>
      ))}
    </>
  );
};

/* ----------------------------------------------------------- the ground */
const Flat = ({ x, y, w, d, color, h = 0.02, receive = true }) => (
  <mesh position={[X(x + w / 2), h / 2, Z(y + d / 2)]} receiveShadow={receive}><boxGeometry args={[w, h, d]} /><meshStandardMaterial color={color} roughness={1} /></mesh>
);
const Fence = ({ from, to }) => {
  const n = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.4);
  const ref = useRef();
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      m.setPosition(X(from[0] + (to[0] - from[0]) * k), 0.32, Z(from[1] + (to[1] - from[1]) * k));
      ref.current.setMatrixAt(i, m);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [n, from, to]);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mid = [X((from[0] + to[0]) / 2), Z((from[1] + to[1]) / 2)];
  return (
    <>
      <instancedMesh ref={ref} args={[null, null, n + 1]} castShadow>
        <boxGeometry args={[0.07, 0.64, 0.07]} /><meshStandardMaterial color="#C8CFE6" />
      </instancedMesh>
      {[0.5, 0.25].map((yy) => (
        <mesh key={yy} position={[mid[0], yy, mid[1]]} rotation={[0, -ang, 0]}><boxGeometry args={[len, 0.035, 0.035]} /><meshStandardMaterial color="#C8CFE6" /></mesh>
      ))}
    </>
  );
};

const Ground = ({ scene, sel, setSel }) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow><planeGeometry args={[600, 600]} /><meshStandardMaterial color={C.ground} roughness={1} /></mesh>
    {/* roads, verges and lanes */}
    <Flat x={-40} y={22} w={134} d={7.6} color={C.grass} />
    <Flat x={23.6} y={-40} w={6.8} d={134} color={C.grass} />
    <Flat x={-40} y={23} w={134} d={5.8} color={C.road} h={0.04} />
    <Flat x={25} y={-40} w={4} d={134} color={C.road} h={0.04} />
    {Array.from({ length: 44 }, (_, i) => <Flat key={`h${i}`} x={-40 + i * 3.1} y={25.85} w={1.6} d={0.1} color={C.lane} h={0.05} />).filter((_, i) => { const x = -40 + i * 3.1; return x < 24.5 || x > 29.5; })}
    {Array.from({ length: 44 }, (_, i) => <Flat key={`v${i}`} x={26.95} y={-40 + i * 3.1} w={0.1} d={1.6} color={C.lane} h={0.05} />).filter((_, i) => { const y = -40 + i * 3.1; return y < 22.5 || y > 29; })}
    {/* zebra crossing at the junction */}
    {Array.from({ length: 6 }, (_, i) => <Flat key={`z${i}`} x={25.2 + i * 0.65} y={21.6} w={0.35} d={1.2} color="#fff" h={0.05} />)}
    <Fence from={[-30, 22.2]} to={[23.4, 22.2]} />
    <Fence from={[30.6, 22.2]} to={[84, 22.2]} />
    <Fence from={[-30, 29.6]} to={[23.4, 29.6]} />
    <Fence from={[30.6, 29.6]} to={[84, 29.6]} />
    {scene.sites.map((s) => (
      <group key={s.key}>
        <mesh position={[X(s.pad.x + s.pad.w / 2), 0.07, Z(s.pad.y + s.pad.d / 2)]} receiveShadow
          onClick={(e) => { if (!clickOK(e)) return; e.stopPropagation(); setSel({ type: "site", key: s.key }); }}>
          <boxGeometry args={[s.pad.w, 0.14, s.pad.d]} /><meshStandardMaterial color={sel?.key === s.key ? "#E9EEFF" : C.pad} roughness={1} />
        </mesh>
        <Flat x={s.lot.x} y={s.lot.y} w={s.lot.w} d={s.lot.d} color={C.lot} h={0.17} />
        {Array.from({ length: 5 }, (_, i) => {
          const bx = s.lot.x + 0.6 + i * 3.7, by = s.lot.y + 0.4;
          return (
            <group key={i}>
              <Flat x={bx} y={by} w={3.1} d={0.08} color={C.bay} h={0.19} receive={false} />
              <Flat x={bx} y={by} w={0.08} d={4.2} color={C.bay} h={0.19} receive={false} />
              <Flat x={bx + 3.02} y={by} w={0.08} d={4.2} color={C.bay} h={0.19} receive={false} />
            </group>
          );
        })}
        <Gate pad={s.pad} />
        {sel?.key === s.key && sel?.type === "site" && (
          <group position={[X(s.center[0]), 0.16, Z(s.center[1])]}><Ring r={13} /></group>
        )}
      </group>
    ))}
    {(scene.parks ?? []).map((pk) => (
      <group key={pk.id}>
        <Flat x={pk.pad.x} y={pk.pad.y} w={pk.pad.w} d={pk.pad.d} color={C.grass} h={0.1} />
        {/* a path through the park */}
        <Flat x={pk.pad.x + pk.pad.w / 2 - 0.5} y={pk.pad.y} w={1} d={pk.pad.d} color="#EEF1FB" h={0.12} />
      </group>
    ))}
    {/* the rest of the city, out in the haze */}
    {[[-14, -10, 6, 5, 4], [-16, 6, 5, 6, 6], [-15, 40, 7, 5, 3], [60, -8, 6, 6, 5], [62, 12, 5, 7, 7], [60, 40, 7, 6, 4], [8, -16, 8, 5, 5], [36, -16, 6, 5, 3], [10, 62, 7, 5, 4], [40, 62, 6, 6, 6]].map(([x, y, w, d, h], i) => (
      <mesh key={i} position={[X(x + w / 2), h / 2, Z(y + d / 2)]} castShadow receiveShadow><boxGeometry args={[w, h, d]} /><meshStandardMaterial color={C.ghost} roughness={1} /></mesh>
    ))}
  </group>
);

/* ----------------------------------------------------------- the camera */
const AZ = Math.PI / 4, POLAR = 0.98;
const Rig = ({ rig, scene, wide }) => {
  const ref = useRef();
  const { size } = useThree();
  const center = useMemo(() => {
    const xs = scene.sites.flatMap((s) => [s.pad.x, s.pad.x + s.pad.w]), ys = scene.sites.flatMap((s) => [s.pad.y, s.pad.y + s.pad.d]);
    return [X((Math.min(...xs) + Math.max(...xs)) / 2), Z((Math.min(...ys) + Math.max(...ys)) / 2), Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))];
  }, [scene]);
  const homeDist = () => {
    const aspect = size.width / Math.max(1, size.height);
    return center[2] * (wide ? 1.75 : 2.6) / Math.min(1.35, aspect) * 1.25;
  };
  // The cards cover the right and top on a wide screen; shift the picture so
  // the estates sit in the clear space.
  const offset = (dist) => ref.current?.setFocalOffset(wide ? dist * 0.085 : 0, wide ? dist * 0.02 : 0, 0, true);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // Open close on the first estate, the way the concept opens on one site;
    // the home button pulls back to every estate.
    const first = scene.sites[0];
    const d = wide ? 44 : 52;
    const fx = first ? X(first.center[0] - 1) : center[0], fz = first ? Z(first.center[1] + 0.5) : center[1];
    c.setLookAt(fx + d * Math.sin(POLAR) * Math.sin(AZ), d * Math.cos(POLAR), fz + d * Math.sin(POLAR) * Math.cos(AZ), fx, 0, fz, false);
    offset(d);
    rig.impl = {
      home: () => { const dd = homeDist(); c.rotateTo(AZ, POLAR, true); c.moveTo(center[0], 0, center[1], true); c.dollyTo(dd, true); offset(dd); },
      flyTo: (x, y, level = 1.4) => { const dd = 46 / level; c.moveTo(X(x), 0.5, Z(y), true); c.dollyTo(dd, true); offset(dd); },
      zoom: (dir) => { const dd = c.distance * (dir > 0 ? 0.78 : 1.28); c.dollyTo(dd, true); offset(dd); },
      rotate: (dir) => c.rotate(dir * Math.PI / 2, 0, true),
    };
    return () => { rig.impl = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, wide, size.width, size.height]);
  return (
    <CameraControls ref={ref} makeDefault minPolarAngle={0.45} maxPolarAngle={1.2} minDistance={9} maxDistance={180} smoothTime={0.45}
      dollyToCursor
      mouseButtons={{ left: CameraControlsImpl.ACTION.TRUCK, middle: CameraControlsImpl.ACTION.DOLLY, right: CameraControlsImpl.ACTION.ROTATE, wheel: CameraControlsImpl.ACTION.DOLLY }}
      touches={{ one: CameraControlsImpl.ACTION.TOUCH_TRUCK, two: CameraControlsImpl.ACTION.TOUCH_DOLLY_ROTATE, three: CameraControlsImpl.ACTION.TOUCH_ROTATE }} />
  );
};

/* ------------------------------------------------------------ the world */
const World = ({ scene, sel, setSel, paint, pins, vans, rig, wide, quality, setQuality, portal }) => {
  const mats = useWindowMats();
  const [hover, setHover] = useState(null);
  useCursor(!!hover);
  const high = quality === "high";
  // The block a selected home sits in counts as selected too.
  const unitBlock = sel?.type === "unit"
    ? scene.sites.find((s) => s.key === sel.key)?.blocks.find((b) => b.units.some((u) => u.code === sel.code))?.id : null;
  return (
    <>
      <color attach="background" args={["#E7EBFA"]} />
      <fog attach="fog" args={["#E7EBFA", 95, 210]} />
      <hemisphereLight args={["#FFFFFF", "#B7C2EE", 1.5]} />
      <ambientLight intensity={0.6} />
      <PerformanceMonitor flipflops={3} onDecline={() => setQuality("low")} onFallback={() => setQuality("low")} />
      <directionalLight position={[34, 58, 22]} intensity={2.1} castShadow={high}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-48} shadow-camera-right={48} shadow-camera-top={48} shadow-camera-bottom={-48} shadow-camera-near={1} shadow-camera-far={160} />
      <directionalLight position={[-30, 20, -10]} intensity={0.45} color="#C9D4FF" />
      <Rig rig={rig} scene={scene} wide={wide} />
      <Ground scene={scene} sel={sel} setSel={setSel} />
      {scene.sites.map((s) => (
        <group key={s.key}>
          {s.blocks.map((b, bi) => (
            <Block key={b.id} b={b} site={s} mats={mats} paint={paint} showSign={bi === 0} selCode={sel?.type === "unit" ? sel.code : null}
              selected={(sel?.type === "site" && sel.key === s.key) || (sel?.type === "block" && sel.block === b.id) || unitBlock === b.id}
              hovered={hover === b.id} setHover={setHover}
              onPick={() => setSel({ type: "block", key: s.key, block: b.id })}
              onUnit={(u) => setSel({ type: "unit", key: s.key, code: u.code })} />
          ))}
          {s.trees.map(([tx, ty], i) => <Tree key={i} x={tx} y={ty} s={i % 2 ? 0.85 : 1.05} />)}
          {[[s.pad.x + 0.6, s.pad.y + 0.6], [s.pad.x + 20.2, s.pad.y + 0.7], [s.pad.x + 6.2, s.pad.y + 7.4], [s.pad.x + 13.4, s.pad.y + 7.4]].map(([bx, by], i) => <Bush key={`b${i}`} x={bx} y={by} />)}
        </group>
      ))}
      {(scene.parks ?? []).map((pk) => pk.trees.map(([tx, ty], i) => <Tree key={`${pk.id}${i}`} x={tx} y={ty} s={i % 3 ? 0.95 : 1.25} />))}
      {vans.map((v) => (
        <group key={v.id} position={[X(v.x + 1.6), 0.17, Z(v.y + 0.6)]}>
          <Van id={v.id} color={v.color === "#7760D6" ? "#7760D6" : C.blue} label={v.label} boxes={v.label === "MOVE"} tag={v.tag}
            selected={sel?.type === "van" && sel.id === v.id} hover={hover} setHover={setHover} portal={portal}
            onPick={() => setSel({ type: "van", id: v.id, key: v.site })} />
        </group>
      ))}
      {pins.map((p, i) => <Pin key={p.id} p={p} i={i} portal={portal} selected={sel?.type === "pin" && sel.id === p.id} onPick={() => setSel({ type: "pin", id: p.id, key: p.site })} />)}
      <Traffic />
      {high && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={1.6} distanceFalloff={0.8} intensity={2.4} halfRes color="#1C2560" />
          <SMAA />
        </EffectComposer>
      )}
    </>
  );
};

/* If anything inside the scene throws, catch it here rather than letting the
   canvas vanish: try once more, then hand over to the flat map. */
class Guard extends React.Component {
  constructor(p) { super(p); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error("The 3D estate stopped drawing:", err); this.props.onFail?.(); }
  componentDidUpdate(prev) { if (prev.attempt !== this.props.attempt && this.state.failed) this.setState({ failed: false }); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Estate3D({ scene, sel, setSel, paint, pins, vans, rig, fallback }) {
  const wrap = useRef(null);
  const down = useRef(null);
  const [wide, setWide] = useState(false);
  const [quality, setQuality] = useState("high");
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width > 1000));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A lost GPU context, or a crash, gets a fresh canvas at lower quality; the
  // second time, the flat map takes over.
  const labels = useRef(null);
  const recover = (why) => {
    console.warn(`MKeja 3D: recovering the estate canvas (${why})`);
    setQuality("low");
    setAttempt((a) => { if (a >= 1) setFailed(true); return a + 1; });
  };
  if (failed) return fallback ?? null;
  return (
    <div ref={wrap} className="absolute inset-0" style={{ touchAction: "none", background: "#E7EBFA" }}
      onPointerDown={(e) => { down.current = [e.clientX, e.clientY]; }}>
      <Guard attempt={attempt} onFail={() => recover("render error")}>
        <Canvas key={attempt} shadows={quality === "high"} dpr={quality === "high" ? [1, 1.5] : 1} flat
          camera={{ fov: 30, near: 1, far: 600, position: [60, 55, 60] }}
          gl={{ antialias: quality !== "high", powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            const el = gl.domElement;
            let timer = null;
            el.addEventListener("webglcontextlost", (e) => { e.preventDefault(); console.warn("MKeja 3D: GPU context lost"); timer = setTimeout(() => recover("context lost"), 1500); });
            el.addEventListener("webglcontextrestored", () => clearTimeout(timer));
          }}
          onPointerMissed={(e) => {
            const d = down.current;
            if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 6) return;
            setSel(null);
          }}>
          <World scene={scene} sel={sel} setSel={setSel} paint={paint} pins={pins} vans={vans} rig={rig} wide={wide} quality={quality} setQuality={setQuality} portal={labels} />
        </Canvas>
      </Guard>
      <div ref={labels} className="absolute inset-0 pointer-events-none overflow-hidden" />
    </div>
  );
}
