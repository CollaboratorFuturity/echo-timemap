import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import * as THREE from "three";
import { SOURCES, RECORDS, SITE_RECORDS, POINT_RECORDS, EU_MAP, INSETS } from "./data";
import CountrySelect from "./CountrySelect";
import { trapTab } from "./focusTrap";
import JourneyBar from "./JourneyBar";
import JourneyStart from "./JourneyStart";
import JourneyStops from "./JourneyStops";
import MenuSection from "./MenuSection";
import Tutorial from "./Tutorial";
import { buildJourneyPath, disposeJourneyPath } from "./journeyPath";
import { FONT_BODY, FONT_UI } from "./panelTheme";
import PhotoGallery from "./PhotoGallery";
import RelatedPlaces from "./RelatedPlaces";
import { useRecordExtras } from "./recordExtras";
import { TILT, DRAG_PX, DRAG_PX_TOUCH, groundPlane, placeCamera, snapshotCamera, panTarget, screenStep } from "./cameraRig";

/* ================= DATA =================
   SOURCES (registry), RECORDS, SITE_RECORDS, POINT_RECORDS, EU_MAP and
   INSETS come from ./data, which loads them from the API (/api/v1) before
   this component mounts. Record fields keep the prototype short keys:
     n (name) c (country) ci (city) la/lo (lat/lon, WGS84)
     k kind tag · src source id
   kind:"site"  = time-spanning record. Extra fields:
     sy/ey (active span years, neg = BCE) ap (period text)
     ht (heritage layer -> color) cf (period confidence)
     fl (period parse flag) og (ongoing) ov (overseas -> inset)
     uc/cr/yi/up/ow (UNESCO category, criteria, inscribed, urls)
     Drawn as a stem + marker whose height encodes start year.
   kind:"point" = present-day record, no time span. Extra:
     ot (org type) w (website) gx (geocoding provenance)
     Drawn at ground level with the source's shape + color.
   A new source registered in the database automatically gets a panel
   toggle, a marker shape/color, a legend row and a screen-reader table.
   ========================================================= */
const SHAPE_GEO = {
  sphere: () => new THREE.SphereGeometry(0.3, 12, 10),
  diamond: () => new THREE.OctahedronGeometry(0.32),
  cube: () => new THREE.BoxGeometry(0.42, 0.42, 0.42),
  cone: () => new THREE.ConeGeometry(0.3, 0.58, 8),
  ring: () => new THREE.TorusGeometry(0.26, 0.1, 8, 16),
};

// Heritage-layer colors, Immersive ECHO palette (docs/STYLEGUIDE.md).
// LC: the 3D markers, in both themes. Each is its layer's tint with saturation +0.3 and lightness -0.17;
// military and other stay neutral gray.
const LC = { architecture: "#FF824C", art: "#F456DF", commerce: "#FFD646", "food/agriculture": "#E7AB4C", language: "#4B8EFF", military: "#94A0AE", music: "#A42468", "politics/government": "#FF4A42", religion: "#775FF9", technology: "#CAF23D", urban: "#41E4EF", natural: "#5FE953", other: "#A0A6B0" };
// LC_TINT: layer-colored text on dark panels. Music is lightened from its tint (#B56A92) to keep 4.5:1.
const LC_TINT = { architecture: "#F4C3AE", art: "#EBB5E4", commerce: "#F4E3A8", "food/agriculture": "#E0CBAA", language: "#AFC8F2", military: "#CCD2DB", music: "#D48CB3", "politics/government": "#F2A9A6", religion: "#C6BEF0", technology: "#D6E5A0", urban: "#A3E0E4", natural: "#B4E3B0", other: "#D5D7DC" };
// Darkened variants so layer-colored TEXT keeps >=4.5:1 contrast on light panels, including the tinted filter rows
function darkenForLight(hex) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = 0.45; r = Math.round(r * f); g = Math.round(g * f); b = Math.round(b * f);
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
const LC_LIGHT = Object.fromEntries(Object.entries(LC).map(([k, v]) => [k, darkenForLight(v)]));
const LI = { architecture: "\u{1F3DB}️", art: "\u{1F3A8}", commerce: "\u{1F4B0}", "food/agriculture": "\u{1F33E}", language: "\u{1F4DC}", military: "⚔️", music: "\u{1F3B5}", "politics/government": "⚖️", religion: "⛪", technology: "⚙️", urban: "\u{1F3D7}️", natural: "\u{1F3DE}️", other: "\u{1F4CD}" };

/* ================= THEMES =================
   Every UI color flows through these tokens; the Three.js
   scene colors live under .scene and are re-applied live
   when the theme switches. */
const THEMES = {
  dark: {
    bg: "#1E1F22", header: "#26272B", footer: "#26272B",
    panel: "#26272B", panelSolid: "#26272B", popover: "#2C2D32", tooltip: "#2C2D32",
    text: "#F7F3E0", body: "#DDD9C8", strong: "#C9C5B6", muted: "#A9A69A", muted2: "#A9A69A", faint: "#A9A69A", off: "#77756D",
    border: "rgba(247,243,224,0.09)", border2: "rgba(247,243,224,0.12)", borderRow: "rgba(247,243,224,0.09)", border3: "rgba(247,243,224,0.18)",
    inputBg: "rgba(247,243,224,0.05)", inputBorder: "rgba(247,243,224,0.38)", btnBg: "rgba(247,243,224,0.06)", chipBg: "#2C2D32", barBg: "#2C2D32",
    accent: "#DA80FF", accentDim: "#DA80FF66", accentBg: "#33263D", highlight: "#4B2F60", hot: "#DA80FF", hotBorder: "rgba(218,128,255,0.4)", danger: "#F2787F",
    histA: "rgba(218,128,255,0.4)", histB: "rgba(136,67,163,0.3)", thumbBorder: "#F7F3E0", optionBg: "#26272B",
    titleGrad: "linear-gradient(90deg,#F7F3E0,#DA80FF)", playGrad: "linear-gradient(135deg,#8843A3,#DA80FF)",
    lc: LC_TINT, srcAccent: "#DA80FF",
    scene: { bg: 0x161719, ocean: 0x1b1c1f, gridA: 0x2c2d32, gridB: 0x26272b, gridOp: 0.5, land: 0x35363d, coast: 0x7d6c97, tile: 0x35363d, frame: 0x7d6c97, insetOutline: 0x9a88b5, label: "#F7F3E0", labelBg: "rgba(38,39,43,0.92)", plane: 0xda80ff, planeOp: 0.06, amb: 0x8f8c96, ambI: 1.2, fog: 0.0062 },
  },
  light: {
    bg: "#FBF9F2", header: "#FFFFFF", footer: "#FFFFFF",
    panel: "#FFFFFF", panelSolid: "#FFFFFF", popover: "#FFFFFF", tooltip: "#FFFFFF",
    text: "#202124", body: "#33353A", strong: "#3C3E44", muted: "#5A5C63", muted2: "#62646B", faint: "#62646B", off: "#8A8C93",
    border: "rgba(32,33,36,0.1)", border2: "rgba(32,33,36,0.14)", borderRow: "rgba(32,33,36,0.1)", border3: "rgba(32,33,36,0.2)",
    inputBg: "#FFFFFF", inputBorder: "rgba(32,33,36,0.52)", btnBg: "rgba(32,33,36,0.04)", chipBg: "#F6F7FA", barBg: "#F6F7FA",
    accent: "#8843A3", accentDim: "#8843A366", accentBg: "#F7EFFC", highlight: "#EAD7F7", hot: "#8843A3", hotBorder: "rgba(136,67,163,0.4)", danger: "#b01c28",
    histA: "rgba(136,67,163,0.38)", histB: "rgba(218,128,255,0.28)", thumbBorder: "#202124", optionBg: "#FFFFFF",
    titleGrad: "linear-gradient(90deg,#202124,#8843A3)", playGrad: "linear-gradient(135deg,#8843A3,#DA80FF)",
    lc: LC_LIGHT, srcAccent: "#8843A3",
    scene: { bg: 0xf4f0fa, ocean: 0xefe9f7, gridA: 0xe1d7ee, gridB: 0xe1d7ee, gridOp: 0.6, land: 0xfffefa, coast: 0xa796bd, tile: 0xfffefa, frame: 0x8a78a3, insetOutline: 0x8a78a3, label: "#202124", labelBg: "rgba(255,255,255,0.94)", plane: 0x8843a3, planeOp: 0.025, amb: 0xffffff, ambI: 2.1, fog: 0.003 },
  },
};

const HMIN = -5000, HMAX = 2025, HSPAN = HMAX - HMIN, TOP = 17;
// ---- vertical model ----
// All map surfaces (mainland land-top and the overseas inset tiles) sit at SURF,
// so every node shares one start elevation. A column's height above SURF encodes
// the age of its origin. The sqrt curve stretches recent centuries apart (so the
// 1800-2025 museums are distinguishable) while still pushing ancient origins high.
const SURF = 0.55;          // shared map-surface elevation
const MAXH = 15.6;          // tallest column above the surface
const age01 = y => Math.max(0, Math.min(1, (HMAX - Math.max(HMIN, Math.min(HMAX, y))) / HSPAN));
const ageH = y => MAXH * Math.sqrt(age01(y));
const topY = y => SURF + ageH(y);   // absolute Y of a marker for origin year y
const NAT_Y = SURF + MAXH;          // natural sites pinned to the very top (no start year)
const UNDATED_Y = SURF + 0.45;      // undated non-natural records sit just above the surface
const yToH = y => topY(y);          // used by the sweep plane + axis ticks
const fy = y => y == null ? "undated" : (y < 0 ? Math.abs(y) + " BCE" : y + " CE");
const rem = px => (px / 16) + "rem";
// Inset-tile label: dark/light pill behind the text so it stays legible over any background.
function drawInsetLabel(ctx, label, sc) {
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = sc.labelBg;
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(6, 14, 244, 36, 10); ctx.fill(); } else ctx.fillRect(6, 14, 244, 36);
  let fs = 25; ctx.font = "600 " + fs + "px sans-serif";
  while (ctx.measureText(label).width > 224 && fs > 11) { fs -= 1; ctx.font = "600 " + fs + "px sans-serif"; }
  ctx.fillStyle = sc.label; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, 128, 32);
}
function geo(lat, lon) { return [(lon + 10) * 1.15, -(lat - 34) * 1.55]; }
const [CX, CZ] = geo(50, 12);
const TGT_X = CX - 7, TGT_Z = CZ + 2;
const GROUND = groundPlane(SURF);   // the map surface, grabbed by drag-to-pan
function insetFor(lat, lon) {
  for (const k in INSETS) { const [a, b, c, d] = INSETS[k].bbox; if (lat >= a && lat <= b && lon >= c && lon <= d) return k; }
  return null;
}
function insetXZ(key, lat, lon) {
  const it = INSETS[key], [a, b, c, d] = it.bbox, [sx, sz, w, dp] = it.tile;
  const fx = (lon - c) / (d - c), fz = (lat - a) / (b - a);
  return [sx - w / 2 + Math.max(0, Math.min(1, fx)) * w, sz + dp / 2 - Math.max(0, Math.min(1, fz)) * dp];
}
function sceneXZ(s) { if (s.ov) { const k = insetFor(s.la, s.lo); if (k) return insetXZ(k, s.la, s.lo); } return geo(s.la, s.lo); }
const ERAS = [["Antiquity", -3000], ["Classical", -500], ["Medieval", 1000], ["Renaissance", 1500], ["Industrial", 1850], ["Now", 2025]];
const AXIS_TICKS = [-5000, -3000, -1000, 0, 1000, 2025].map(y => [y <= -5000 ? "5000+ BCE" : fy(y), (1 - ageH(y) / MAXH) * 86]);

// The tutorial runs with a visitor's first journey, once per browser.
const TUTORIAL_KEY = "tm-tutorial";
function tutorialSeen() {
  try { return localStorage.getItem(TUTORIAL_KEY) === "seen"; } catch (e) { return false; }
}

// The welcome card opens on arrival, once per browser session.
const WELCOME_KEY = "tm-journey-welcome";
function initWelcome() {
  try { return sessionStorage.getItem(WELCOME_KEY) !== "seen"; } catch (e) { return true; }
}

function initTheme() {
  try { if (localStorage.getItem("tm-theme") === "dark") return "dark"; } catch (e) { }
  return "light";
}

export default function TimeMap() {
  const wrapRef = useRef(null);
  const sceneRef = useRef(null), rendererRef = useRef(null), cameraRef = useRef(null);
  const ray = useRef(new THREE.Raycaster()), mouse = useRef(new THREE.Vector2());
  const pins = useRef([]), ptPins = useRef([]);
  const planeRef = useRef(null);
  // Camera state, see cameraRig.js. North up (theta 0), elevation locked at 45 degrees.
  const orbit = useRef({ theta: 0, phi: TILT, dist: 74, tx: 0, tz: 0 });
  const drag = useRef(null);
  const flyRef = useRef(null), reduceRef = useRef(false);
  const yearRef = useRef(2025), playRef = useRef(false), lastSet = useRef(2025);
  const themedRefs = useRef(null);

  const [year, setYear] = useState(2025);
  const [playing, setPlaying] = useState(false);
  const [focusMode, setFocusMode] = useState(true);
  const [srcOn, setSrcOn] = useState(() => new Set(Object.keys(SOURCES).filter(k => SOURCES[k].defaultOn)));
  const [ly, setLy] = useState(() => new Set(Object.keys(LC)));
  const [sq, setSq] = useState("");
  const [co, setCo] = useState("All");
  const [sel, setSel] = useState(null);
  const [hov, setHov] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [theme, setTheme] = useState(initTheme);
  const [journey, setJourney] = useState(null);   // the journey being followed: { query, stops, index }
  const [startOpen, setStartOpen] = useState(initWelcome);
  const [timeOpen, setTimeOpen] = useState(false);   // the timeline track is folded away until asked for
  const [tutorial, setTutorial] = useState(false);
  const journeyRef = useRef(null), journeyIds = useRef(null), pathRef = useRef(null);
  const askBtnRef = useRef(null);
  const seekRef = useRef(null), seekDrag = useRef(false);
  const helpRef = useRef(null), helpBtnRef = useRef(null);
  const themeRef = useRef(theme);

  const T = THEMES[theme];
  const TLC = T.lc;

  const cs = useMemo(() => ["All", ...[...new Set(RECORDS.map(r => r.c))].sort()], []);
  const tl = useCallback(l => setLy(p => { const n = new Set(p); n.has(l) ? n.delete(l) : n.add(l); return n; }), []);
  const tSrc = useCallback(id => setSrcOn(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }), []);

  const fl = useMemo(() => SITE_RECORDS.filter(s => {
    if (!srcOn.has(s.src)) return false;
    if (!ly.has(s.ht)) return false;
    if (co !== "All" && s.c !== co) return false;
    if (sq) { const q = sq.toLowerCase(); if (!s.n.toLowerCase().includes(q) && !(s.d || "").toLowerCase().includes(q) && !s.c.toLowerCase().includes(q)) return false; }
    return true;
  }), [srcOn, ly, co, sq]);

  const flPts = useMemo(() => POINT_RECORDS.filter(p => {
    if (!srcOn.has(p.src)) return false;
    if (co !== "All" && p.c !== co) return false;
    if (sq) { const q = sq.toLowerCase(); if (!p.n.toLowerCase().includes(q) && !p.c.toLowerCase().includes(q)) return false; }
    return true;
  }), [srcOn, co, sq]);

  const lc = useMemo(() => { const c = {}; Object.keys(LC).forEach(l => c[l] = 0); fl.forEach(s => c[s.ht]++); return c; }, [fl]);
  // "born and persists": a site is present once its origin year has arrived; heritage doesn't switch off.
  const activeCount = useMemo(() => fl.filter(s => s.sy != null && s.sy <= year).length, [fl, year]);
  const undatedCount = useMemo(() => fl.filter(s => s.sy == null && !(s.natural_top || s.ht === "natural")).length, [fl]);
  const srcCounts = useMemo(() => { const c = {}; Object.keys(SOURCES).forEach(k => c[k] = 0); RECORDS.forEach(r => { if (co !== "All" && r.c !== co) return; c[r.src]++; }); return c; }, [co]);

  const hg = useMemo(() => {
    const n = 120, lo = -3000, hi = 2025, span = hi - lo, bs = span / n, b = new Array(n).fill(0);
    fl.forEach(s => { if (s.sy == null) return; if (s.ey < lo) return; const a = Math.max(0, Math.floor((s.sy - lo) / bs)); const e = Math.min(n - 1, Math.floor((s.ey - lo) / bs)); for (let i = a; i <= e; i++) b[i]++; });
    const mx = Math.max(1, ...b); return { bars: b.map(v => v / mx) };
  }, [fl]);

  useEffect(() => {
    const wrap = wrapRef.current; if (!wrap) return;
    reduceRef.current = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sc = THEMES[themeRef.current].scene;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(sc.bg);
    scene.fog = new THREE.FogExp2(sc.bg, sc.fog);
    const cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 400);
    const rndr = new THREE.WebGLRenderer({ antialias: true });
    rndr.setSize(W, H); rndr.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rndr.domElement.style.display = "block";
    wrap.appendChild(rndr.domElement);

    const R = { scene, landMats: [], coastMats: [], tileMats: [], frameMats: [], outlineMats: [], labels: [] };

    const amb = new THREE.AmbientLight(sc.amb, sc.ambI); scene.add(amb); R.amb = amb;
    const d1 = new THREE.DirectionalLight(0xfff0dd, 0.7); d1.position.set(30, 45, 18); scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x5577cc, 0.45); d2.position.set(-25, 30, -20); scene.add(d2);

    const oceanMat = new THREE.MeshStandardMaterial({ color: sc.ocean, roughness: 1 });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), oceanMat);
    ocean.rotation.x = -Math.PI / 2; ocean.position.set(CX, -0.4, CZ); scene.add(ocean);
    R.oceanMat = oceanMat;
    const grid = new THREE.GridHelper(220, 55, sc.gridA, sc.gridB); grid.position.set(CX, -0.02, CZ);
    grid.material.transparent = true; grid.material.opacity = sc.gridOp; scene.add(grid);
    R.grid = grid;

    EU_MAP.forEach(([name, rings]) => {
      rings.forEach(ring => {
        const shape = new THREE.Shape();
        ring.forEach(([lon, lat], i) => { const [x, z] = geo(lat, lon); if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z); });
        shape.closePath();
        const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false });
        geom.rotateX(-Math.PI / 2);
        const landMat = new THREE.MeshStandardMaterial({ color: sc.land, roughness: 0.85, metalness: 0.05, transparent: true, opacity: 0.95 });
        scene.add(new THREE.Mesh(geom, landMat)); R.landMats.push(landMat);
        const pts = ring.map(([lon, lat]) => { const [x, z] = geo(lat, lon); return new THREE.Vector3(x, 0.57, z); });
        const coastMat = new THREE.LineBasicMaterial({ color: sc.coast, transparent: true, opacity: 0.7 });
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), coastMat)); R.coastMats.push(coastMat);
      });
    });

    // Overseas insets are raised to the same SURF elevation as the mainland, as a solid
    // slab, so every node (mainland or overseas) starts from one consistent surface height.
    Object.entries(INSETS).forEach(([key, it]) => {
      const [sx, sz, w, d] = it.tile;
      const tileMat = new THREE.MeshStandardMaterial({ color: sc.tile, roughness: 0.9, transparent: true, opacity: 0.95 });
      const plat = new THREE.Mesh(new THREE.BoxGeometry(w, SURF, d), tileMat);
      plat.position.set(sx, SURF / 2, sz); scene.add(plat); R.tileMats.push(tileMat);
      const hw = w / 2, hd = d / 2;
      const frame = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(([dx, dz]) => new THREE.Vector3(sx + dx, SURF + 0.04, sz + dz));
      const frameMat = new THREE.LineDashedMaterial({ color: sc.frame, dashSize: 0.8, gapSize: 0.5, transparent: true, opacity: 0.6 });
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(frame), frameMat).computeLineDistances()); R.frameMats.push(frameMat);
      (it.outline || []).forEach(ring => {
        const v = ring.map(([lon, lat]) => { const [x, z] = insetXZ(key, lat, lon); return new THREE.Vector3(x, SURF + 0.06, z); });
        if (v.length > 1) { const om = new THREE.LineBasicMaterial({ color: sc.insetOutline, transparent: true, opacity: 0.8 }); scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), om)); R.outlineMats.push(om); }
      });
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      const ctx = cv.getContext('2d'); drawInsetLabel(ctx, it.label, sc);
      const tex = new THREE.CanvasTexture(cv);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, w * 0.95 * 0.25), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96, depthWrite: false }));
      lab.rotation.x = -Math.PI / 2; lab.position.set(sx, SURF + 0.1, sz - d / 2 - 1.0); scene.add(lab);
      R.labels.push({ ctx, tex, label: it.label });
    });

    const planeGeo = new THREE.PlaneGeometry(170, 150);
    const planeMat = new THREE.MeshBasicMaterial({ color: sc.plane, transparent: true, opacity: sc.planeOp, side: THREE.DoubleSide, depthWrite: false });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2; plane.position.set(CX, yToH(2025), CZ); scene.add(plane);
    const edgeMat = new THREE.LineBasicMaterial({ color: sc.plane, transparent: true, opacity: 0.4 });
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(planeGeo), edgeMat);
    edge.rotation.x = -Math.PI / 2; plane.add(edge);
    planeRef.current = plane;
    R.planeMat = planeMat; R.edgeMat = edgeMat;

    sceneRef.current = scene; rendererRef.current = rndr; cameraRef.current = cam;
    themedRefs.current = R;

    let raf;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (playRef.current) {
        yearRef.current += 8;
        if (yearRef.current > 2025) yearRef.current = -3000;
        const ry = Math.round(yearRef.current);
        if (Math.abs(ry - lastSet.current) >= 12) { lastSet.current = ry; setYear(ry); }
      }
      const cy = yearRef.current;
      if (planeRef.current) planeRef.current.position.y = yToH(cy);
      const focus = playRef.current || focusModeRef.current;
      pins.current.forEach(p => {
        const s = p.rec, natural = s.natural_top || s.ht === "natural", dated = s.sy != null;
        // natural sites have no start year, so they read as always-present
        const act = natural || (dated && s.sy <= cy), isSel = selRef.current && selRef.current.id === s.id;
        const playing = playRef.current;
        const dimO = playing ? 0.12 : (focus ? 0.42 : 0.6), dimStem = playing ? 0.04 : 0.14, dimSc = playing ? 0.85 : 1.0;
        const off = !isSel && journeyIds.current && !journeyIds.current.has(s.id);   // not part of the journey being followed
        const tgt = off ? 0.07 : isSel ? 1 : (!dated && !natural ? 0.55 : act ? 0.95 : dimO);
        p.sphere.material.opacity += (tgt - p.sphere.material.opacity) * 0.18;
        p.sphere.material.emissiveIntensity += ((isSel ? 1.1 : act ? 0.7 : 0.14) - p.sphere.material.emissiveIntensity) * 0.18;
        p.stem.material.opacity += ((off ? 0.02 : isSel ? 0.7 : act ? 0.45 : dimStem) - p.stem.material.opacity) * 0.18;
        const sc2 = isSel ? 2.0 : act ? 1.45 : dimSc; p.sphere.scale.x += (sc2 - p.sphere.scale.x) * 0.18; p.sphere.scale.y = p.sphere.scale.x; p.sphere.scale.z = p.sphere.scale.x;
      });
      ptPins.current.forEach(p => {
        const s = p.rec, dated = s.sy != null, act = dated && s.sy <= cy, isSel = selRef.current && selRef.current.id === s.id;
        const playing = playRef.current;
        const dimO = playing ? 0.12 : (focus ? 0.4 : 0.6), dimStem = playing ? 0.04 : 0.12;
        const off = !isSel && journeyIds.current && !journeyIds.current.has(s.id);
        const tgt = off ? 0.07 : isSel ? 1 : (!dated ? 0.5 : act ? 0.95 : dimO);
        p.mesh.material.opacity += (tgt - p.mesh.material.opacity) * 0.18;
        p.mesh.material.emissiveIntensity += ((isSel ? 1.0 : act ? 0.6 : 0.2) - p.mesh.material.emissiveIntensity) * 0.18;
        if (p.stem) p.stem.material.opacity += ((off ? 0.02 : isSel ? 0.6 : act ? 0.4 : dimStem) - p.stem.material.opacity) * 0.18;
        const sc2 = isSel ? 1.8 : act ? 1.3 : 1.0; p.mesh.scale.x += (sc2 - p.mesh.scale.x) * 0.18; p.mesh.scale.y = p.mesh.scale.x; p.mesh.scale.z = p.mesh.scale.x;
        if (!reduceRef.current) p.mesh.rotation.y += 0.01;
      });
      if (flyRef.current) {
        const f = flyRef.current, o = orbit.current;
        if (reduceRef.current) { o.tx = f.tx; o.tz = f.tz; flyRef.current = null; }
        else {
          o.tx += (f.tx - o.tx) * 0.07; o.tz += (f.tz - o.tz) * 0.07;
          if (Math.abs(f.tx - o.tx) + Math.abs(f.tz - o.tz) < 0.08) flyRef.current = null;
        }
      }
      placeCamera(cam, orbit.current, TGT_X, TGT_Z);
      rndr.render(scene, cam);
    };
    tick();
    const onResize = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (w < 2 || h < 2) return; cam.aspect = w / h; cam.updateProjectionMatrix(); rndr.setSize(w, h); };
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize); ro.observe(wrap);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); ro.disconnect(); if (wrap.contains(rndr.domElement)) wrap.removeChild(rndr.domElement); rndr.dispose(); };
  }, []);

  // live re-color of the Three.js scene when the theme changes
  useEffect(() => {
    themeRef.current = theme;
    try { localStorage.setItem("tm-theme", theme); } catch (e) { }
    const R = themedRefs.current; if (!R) return;
    const sc = THEMES[theme].scene;
    R.scene.background.set(sc.bg); R.scene.fog.color.set(sc.bg); R.scene.fog.density = sc.fog;
    R.oceanMat.color.set(sc.ocean);
    R.amb.color.set(sc.amb); R.amb.intensity = sc.ambI;
    R.landMats.forEach(m => m.color.set(sc.land));
    R.coastMats.forEach(m => m.color.set(sc.coast));
    R.tileMats.forEach(m => m.color.set(sc.tile));
    R.frameMats.forEach(m => m.color.set(sc.frame));
    R.outlineMats.forEach(m => m.color.set(sc.insetOutline));
    R.planeMat.color.set(sc.plane); R.planeMat.opacity = sc.planeOp; R.edgeMat.color.set(sc.plane);
    R.labels.forEach(L => { drawInsetLabel(L.ctx, L.label, sc); L.tex.needsUpdate = true; });
    const old = R.grid;
    const g = new THREE.GridHelper(220, 55, sc.gridA, sc.gridB); g.position.copy(old.position);
    g.material.transparent = true; g.material.opacity = sc.gridOp;
    R.scene.add(g); R.scene.remove(old); old.geometry.dispose(); old.material.dispose(); R.grid = g;
  }, [theme]);

  const focusModeRef = useRef(focusMode); useEffect(() => { focusModeRef.current = focusMode; }, [focusMode]);
  const selRef = useRef(sel); useEffect(() => { selRef.current = sel; }, [sel]);
  useEffect(() => { playRef.current = playing; }, [playing]);
  useEffect(() => { if (!playing) yearRef.current = year; }, [year, playing]);

  useEffect(() => {
    if (!sel) return;
    const [x, z] = sceneXZ(sel);
    flyRef.current = { tx: x - TGT_X, tz: z - TGT_Z };
  }, [sel]);

  const helpWasOpen = useRef(false);
  useEffect(() => {
    if (helpOpen && helpRef.current) { helpRef.current.focus(); helpWasOpen.current = true; }
    else if (!helpOpen && helpWasOpen.current) { helpWasOpen.current = false; if (helpBtnRef.current) helpBtnRef.current.focus(); }
  }, [helpOpen]);

  useEffect(() => {
    const scene = sceneRef.current; if (!scene) return;
    pins.current.forEach(p => { scene.remove(p.group); p.group.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); });
    pins.current = [];
    fl.forEach(s => {
      const [x, z] = sceneXZ(s);
      const natural = s.natural_top || s.ht === "natural";
      const dated = s.sy != null;
      // Column runs from the shared map surface (SURF) up to the origin year.
      // Natural sites have no human start year, so they're pinned to the very top.
      const top = natural ? NAT_Y : (dated ? topY(s.sy) : UNDATED_Y), bot = SURF;
      const col = new THREE.Color(LC[s.ht] || "#999");
      const group = new THREE.Group();
      const h = Math.max(0.15, top - bot);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18 }));
      stem.position.y = bot + h / 2; group.add(stem);
      const sph = new THREE.Mesh(SHAPE_GEO[SOURCES[s.src].shape](), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.12, roughness: 0.35, metalness: 0.3, transparent: true, opacity: 0.55, wireframe: !dated && !natural }));
      sph.position.y = top; sph.userData = { rec: s }; group.add(sph);
      const base = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }));
      base.rotation.x = -Math.PI / 2; base.position.y = SURF + 0.05; group.add(base);
      group.position.set(x, 0, z); scene.add(group);
      pins.current.push({ group, rec: s, sphere: sph, stem });
    });
  }, [fl]);

  useEffect(() => {
    const scene = sceneRef.current; if (!scene) return;
    ptPins.current.forEach(p => { scene.remove(p.group); p.group.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); });
    ptPins.current = [];
    flPts.forEach(s => {
      const def = SOURCES[s.src];
      const col = new THREE.Color(def.color);
      const [x, z] = sceneXZ(s);
      const dated = s.sy != null;
      // Museums get the same temporal column as sites: from the surface up to the founding year.
      const top = dated ? topY(s.sy) : UNDATED_Y, bot = SURF;
      const group = new THREE.Group();
      const h = Math.max(0.15, top - bot);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16 }));
      stem.position.y = bot + h / 2; group.add(stem);
      const m = new THREE.Mesh(SHAPE_GEO[def.shape](), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.4, transparent: true, opacity: 0.6, wireframe: !dated }));
      m.position.y = top; m.userData = { rec: s }; group.add(m);
      const base = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }));
      base.rotation.x = -Math.PI / 2; base.position.y = SURF + 0.05; group.add(base);
      group.position.set(x, 0, z); scene.add(group);
      ptPins.current.push({ group, mesh: m, stem, rec: s });
    });
  }, [flPts]);

  /* ---- journeys ----
     A journey is a list of stops in order of start year (see journeys.ts). Showing a stop opens its
     details, which flies the camera there, and moves the timeline to the stop's start year. Opening
     any other record that is not a stop is a detour: the journey stays, and its strip offers the way
     back. Closing the details panel ends the journey. */
  const journeyFilters = useMemo(() => ({
    sources: [...srcOn], layers: ly.size === Object.keys(LC).length ? null : [...ly], country: co === "All" ? null : co,
  }), [srcOn, ly, co]);
  const focusDetails = useCallback(() => requestAnimationFrame(() => { const p = document.getElementById("tm-details"); if (p) p.focus(); }), []);
  const closeStart = useCallback(() => {
    setStartOpen(false);
    try { sessionStorage.setItem(WELCOME_KEY, "seen"); } catch (e) { }
    if (askBtnRef.current) askBtnRef.current.focus();   // keyboard focus returns to the button that opens the card
  }, []);
  const showStop = useCallback((j, i) => {
    if (i < 0 || i >= j.stops.length) return;
    const id = j.stops[i].record.id, rec = RECORDS.find(r => r.id === id) || j.stops[i].record;
    setJourney({ ...j, index: i }); setSel(rec);
    if (rec.sy != null) { const y = Math.max(-3000, Math.min(2025, rec.sy)); setPlaying(false); setYear(y); yearRef.current = y; }
  }, []);
  const startJourney = useCallback(result => {
    closeStart();
    showStop({ query: result.query, matches: result.matches, stops: result.stops, index: 0 }, 0);
    if (!tutorialSeen()) {   // the tutorial points at the side menu and the timeline, so both are opened for it
      try { localStorage.setItem(TUTORIAL_KEY, "seen"); } catch (e) { }
      setPanelOpen(true); setTimeOpen(true); setTutorial(true);   // the tutorial takes the focus
    } else focusDetails();
  }, [closeStart, showStop, focusDetails]);
  const endTutorial = useCallback(() => { setTutorial(false); setTimeOpen(false); focusDetails(); }, [focusDetails]);
  const tutorialTips = useMemo(() => !journey ? [] : [
    { target: "tm-map", side: "center", title: "Your journey is on the map", text: `We found ${journey.matches} places for “${journey.query}” and picked ${journey.stops.length}. The numbered path is the order you will visit them, oldest first. The map still works as always: click any pin, drag to move, right-drag to rotate, scroll to zoom.` },
    { target: "tm-time", side: "top", title: "Time travels with you", text: "The time bar moves to the year each place began. The small markers are your stops. Open the timeline whenever you like to see what existed when." },
    { target: "tm-filters", side: "right", title: "Your stops and the usual filters", text: "Your stops are listed at the top of the side menu. Search and filters still work if you want to wander off the path." },
    { target: "tm-details", side: "left", title: "A story at every stop", text: "Photos, a short description, a few facts and the reason the next stop follows. Use Previous and Next, or let it play by itself." },
  ], [journey && journey.query, journey && journey.stops]);
  // Countries with how many records each has in the sources that are switched on.
  const countryOptions = useMemo(() => {
    const counts = {}; let total = 0;
    RECORDS.forEach(r => { if (srcOn.has(r.src)) { counts[r.c] = (counts[r.c] || 0) + 1; total++; } });
    return cs.filter(c => c === "All" || counts[c] || c === co)   // a country with nothing to show is left out, unless it is the one chosen
      .map(c => c === "All" ? { value: c, label: "All countries", count: total } : { value: c, label: c, count: counts[c] || 0 });
  }, [cs, srcOn, co]);
  const goToStop = useCallback(i => { if (journeyRef.current) showStop(journeyRef.current, i); }, [showStop]);
  const endJourney = useCallback(() => setJourney(null), []);
  useEffect(() => {
    journeyRef.current = journey;
    journeyIds.current = journey ? new Set(journey.stops.map(s => s.record.id)) : null;
  }, [journey]);
  // Closing the details ends the journey; opening one of its stops (from the map, a note or the table) moves the journey there.
  useEffect(() => {
    if (!sel) { setJourney(null); return; }
    const j = journeyRef.current, i = j ? j.stops.findIndex(s => s.record.id === sel.id) : -1;
    if (i >= 0 && i !== j.index) showStop(j, i);
  }, [sel, showStop]);
  // The path on the map: redrawn when the journey, the current stop or the theme changes.
  useEffect(() => {
    const scene = sceneRef.current; if (!scene) return;
    if (pathRef.current) { scene.remove(pathRef.current); disposeJourneyPath(pathRef.current); pathRef.current = null; }
    if (!journey) return;
    const points = journey.stops.map(({ record: r }) => { const [x, z] = sceneXZ(r); return { x, z, top: r.sy != null ? topY(r.sy) : UNDATED_Y }; });
    pathRef.current = buildJourneyPath(points, journey.index, { line: THEMES[theme].accent, badge: THEMES[theme].bg }, SURF);
    scene.add(pathRef.current);
  }, [journey, theme]);

  /* ---- pointer controls ----
     Left-drag pans (grab the ground). Right-drag rotates; Alt+drag or Ctrl+drag does the same,
     for trackpads with no right button. A press that moves less than the slop is a click, and a
     left click on a marker selects it. Selection happens on release, so a drag that starts on a
     marker pans instead of selecting. Only events that start on the canvas itself drive the
     camera; the sites list and the help dialog sit inside the same element and keep their own clicks. */
  const toNdc = useCallback(e => {
    const r = wrapRef.current.getBoundingClientRect();
    mouse.current.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.current.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    return mouse.current;
  }, []);
  const pick = useCallback(e => {
    ray.current.setFromCamera(toNdc(e), cameraRef.current);
    const objs = [...pins.current.map(p => p.sphere), ...ptPins.current.map(p => p.mesh)];
    const hits = ray.current.intersectObjects(objs);
    return hits.length ? hits[0].object.userData.rec : null;
  }, [toNdc]);
  // The canvas, or the wrapper itself: while a pointer is captured the browser retargets its events (including contextmenu) to the wrapper.
  const onCanvas = e => e.target === rendererRef.current?.domElement || e.target === wrapRef.current;
  const endDrag = useCallback(() => { drag.current = null; if (wrapRef.current) wrapRef.current.style.cursor = "grab"; }, []);

  const pd = useCallback(e => {
    if (!onCanvas(e) || drag.current || (e.button !== 0 && e.button !== 2)) return;
    const rotate = e.button === 2 || e.altKey || e.ctrlKey;
    const nd = toNdc(e), cam0 = snapshotCamera(cameraRef.current, orbit.current, TGT_X, TGT_Z);
    let grab = null;
    if (!rotate) { ray.current.setFromCamera(nd, cam0); grab = ray.current.ray.intersectPlane(GROUND, new THREE.Vector3()); }
    flyRef.current = null;
    drag.current = { id: e.pointerId, rotate, x: e.clientX, y: e.clientY, start: { ...orbit.current }, cam0, grab, moved: false, slop: e.pointerType === "touch" ? DRAG_PX_TOUCH : DRAG_PX };
    e.currentTarget.setPointerCapture(e.pointerId);
  }, [toNdc]);
  const pm = useCallback(e => {
    const d = drag.current;
    if (d) {
      if (e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved) { if (Math.hypot(dx, dy) < d.slop) return; d.moved = true; setHov(null); wrapRef.current.style.cursor = "grabbing"; }
      const o = orbit.current;
      if (d.rotate) o.theta = d.start.theta + dx * 0.005;
      else { const nd = toNdc(e), t = panTarget(d.cam0, d.grab, nd.x, nd.y, GROUND, d.start); if (t) { o.tx = t.tx; o.tz = t.tz; } }
      return;
    }
    if (!onCanvas(e)) { setHov(null); return; }
    const s = pick(e);
    if (s) { setHov(s); wrapRef.current.style.cursor = "pointer"; }
    else { setHov(null); wrapRef.current.style.cursor = "grab"; }
  }, [toNdc, pick]);
  const pu = useCallback(e => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    endDrag();
    if (!d.rotate && !d.moved) { const s = pick(e); if (s) setSel(p => p && p.id === s.id ? null : s); }
  }, [pick, endDrag]);
  const pc = useCallback(e => { if (drag.current && e.pointerId === drag.current.id) endDrag(); }, [endDrag]);
  const pl = useCallback(() => { if (!drag.current) setHov(null); }, []);
  const ctxMenu = useCallback(e => { if (onCanvas(e)) e.preventDefault(); }, []);
  const wheel = useCallback(e => { if (!onCanvas(e)) return; e.preventDefault(); orbit.current.dist = Math.max(22, Math.min(150, orbit.current.dist + e.deltaY * 0.06)); }, []);
  // React registers onWheel as a passive listener, where preventDefault() is ignored and logs a console error.
  // A native non-passive listener makes the preventDefault() above work.
  useEffect(() => {
    const wrap = wrapRef.current; if (!wrap) return;
    wrap.addEventListener("wheel", wheel, { passive: false });
    return () => wrap.removeEventListener("wheel", wheel);
  }, [wheel]);

  useEffect(() => {
    const mv = e => {
      if (!seekDrag.current) return; const r = seekRef.current?.getBoundingClientRect(); if (!r) return;
      const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); const y = Math.round(-3000 + p * 5025);
      setPlaying(false); setYear(y); yearRef.current = y;
    };
    const up = () => { seekDrag.current = false; };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
  }, []);

  const seekPct = ((year + 3000) / 5025) * 100;
  const selDef = sel ? SOURCES[sel.src] : null;
  const isPt = sel && selDef.kind === "point";
  const selAccent = sel ? (isPt ? selDef.color : TLC[sel.ht]) : null;
  // Photos and related places of the open record; only records the map holds can be opened from a note.
  const extras = useRecordExtras(sel ? sel.id : null);
  const relatedHere = useMemo(() => { const ids = new Set(RECORDS.map(r => r.id)); return extras.related.filter(r => ids.has(r.id)); }, [extras]);
  const openRecord = useCallback(id => { const r = RECORDS.find(x => x.id === id); if (r) setSel(r); }, []);
  const S = {
    lbl: { display: "block", fontSize: rem(10), fontFamily: FONT_UI, textTransform: "uppercase", letterSpacing: "0.13em", color: T.muted, marginBottom: 7, fontWeight: 600 },
    inp: { width: "100%", padding: "7px 10px", background: T.inputBg, border: "1px solid " + T.inputBorder, borderRadius: 6, color: T.text, fontSize: rem(12), fontFamily: FONT_UI, boxSizing: "border-box" },
    btn: { background: T.btnBg, border: "1px solid " + T.border2, borderRadius: 4, color: T.muted, fontSize: rem(10), cursor: "pointer", fontFamily: FONT_UI }
  };
  const shapeGlyph = (shape, color, on) => {
    const base = { width: 9, height: 9, boxSizing: "border-box", flexShrink: 0, background: on ? color : "transparent", border: "1.5px solid " + (on ? color : T.off) };
    if (shape === "diamond") return <span aria-hidden="true" style={{ ...base, transform: "rotate(45deg)" }} />;
    if (shape === "cube") return <span aria-hidden="true" style={base} />;
    if (shape === "cone") return <span aria-hidden="true" style={{ width: 0, height: 0, flexShrink: 0, borderLeft: "5px solid transparent", borderRight: "5px solid transparent", borderBottom: "9px solid " + (on ? color : T.off) }} />;
    if (shape === "ring") return <span aria-hidden="true" style={{ ...base, borderRadius: "50%", background: "transparent", borderWidth: 2.5 }} />;
    return <span aria-hidden="true" style={{ ...base, borderRadius: "50%" }} />;
  };

  const onSeekKey = useCallback(e => {
    let y = yearRef.current; const k = e.key;
    if (k === "ArrowLeft" || k === "ArrowDown") y -= 10;
    else if (k === "ArrowRight" || k === "ArrowUp") y += 10;
    else if (k === "PageDown") y -= 100;
    else if (k === "PageUp") y += 100;
    else if (k === "Home") y = -3000;
    else if (k === "End") y = 2025;
    else return;
    y = Math.max(-3000, Math.min(2025, Math.round(y)));
    setPlaying(false); setYear(y); yearRef.current = y; e.preventDefault();
  }, []);

  const onCanvasKey = useCallback(e => {
    // Arrows pan along the screen axes (step grows with zoom); Shift+Left/Right rotates. Elevation is locked.
    const o = orbit.current, k = e.key, step = o.dist * 0.03;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
    if (arrow && e.shiftKey) { if (arrow[0] === 0) return; o.theta += arrow[0] * 0.12; }
    else if (arrow) { const [dx, dz] = screenStep(o.theta, arrow[0] * step, arrow[1] * step); o.tx += dx; o.tz += dz; }
    else if (k === "+" || k === "=") { o.dist = Math.max(22, o.dist - 4); }
    else if (k === "-" || k === "_") { o.dist = Math.min(150, o.dist + 4); }
    else return;
    flyRef.current = null;
    e.preventDefault();
  }, []);

  return (
    <div className="tm-root" lang="en" style={{ fontFamily: FONT_BODY, background: T.bg, color: T.text, height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden", colorScheme: theme }}>
      <style>{`
        .tm-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;}
        .tm-root :focus-visible{outline:2px solid ${T.accent};outline-offset:2px;border-radius:4px;}
        .tm-root a:focus-visible,.tm-root button:focus-visible,.tm-root [role="slider"]:focus-visible,.tm-root input:focus-visible,.tm-root select:focus-visible{outline:2px solid ${T.accent};outline-offset:2px;}
        .tm-root .tm-filters input:focus-visible,.tm-root .tm-filters select:focus-visible{outline:none;border-color:${T.accent};box-shadow:0 0 0 3px ${T.highlight};}
        .tm-sites:focus-within{position:absolute;left:14px;top:14px;bottom:14px;width:360px;max-width:calc(100% - 28px);height:auto;clip:auto;overflow:auto;white-space:normal;background:${T.popover};border:1px solid ${T.accent};border-radius:9px;padding:14px;z-index:40;}
        .tm-sites table{width:100%;border-collapse:collapse;font-size:0.75rem;color:${T.body};}
        .tm-sites caption{text-align:left;color:${T.strong};font-size:0.75rem;margin-bottom:8px;}
        .tm-sites th,.tm-sites td{text-align:left;padding:4px 6px;border-bottom:1px solid ${T.borderRow};vertical-align:top;}
        .tm-sites thead th{color:${T.muted};font-weight:600;}
        .tm-sites button{background:${T.btnBg};border:1px solid ${T.border3};border-radius:5px;color:${T.text};font:inherit;font-size:0.75rem;padding:4px 8px;cursor:pointer;text-align:left;}
        .tm-filters{width:240px;flex-shrink:0;border-right:1px solid ${T.border};overflow-y:auto;background:${T.panel};}
        .tm-hdr{display:flex;align-items:stretch;flex-shrink:0;background:${T.header};border-bottom:1px solid ${T.border2};z-index:5;}
        .tm-hbrand{display:flex;align-items:center;gap:12px;padding:10px 20px 10px 14px;min-width:240px;box-sizing:border-box;border-right:1px solid ${T.border2};}
        .tm-hdata{flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:14px;padding:4px 22px;background:${T.barBg};overflow:hidden;white-space:nowrap;}
        .tm-hact{display:flex;align-items:center;gap:10px;padding:10px 18px;border-left:1px solid ${T.border2};}
        .tm-maphint{position:absolute;right:14px;bottom:14px;padding:5px 11px;border-radius:14px;background:${T.popover};border:1px solid ${T.border3};font-size:0.6875rem;color:${T.muted};pointer-events:none;}
        .tm-details{width:312px;flex-shrink:0;border-left:1px solid ${T.border};overflow-y:auto;background:${T.panelSolid};}
        .tm-legend{position:absolute;left:14px;bottom:14px;background:${T.popover};border:1px solid ${T.border3};border-radius:9px;padding:10px 13px;font-size:0.6875rem;color:${T.strong};line-height:1.7;pointer-events:none;backdrop-filter:blur(6px);max-width:240px;}
        .tm-hint{display:inline;}
        @media (max-width:980px){
          .tm-filters{position:absolute;left:0;top:0;bottom:0;z-index:30;background:${T.panelSolid};box-shadow:4px 0 24px rgba(0,0,0,0.35);}
          .tm-details{position:absolute;right:0;top:0;bottom:0;z-index:30;box-shadow:-4px 0 24px rgba(0,0,0,0.35);}
          .tm-hint{display:none;}
          .tm-hdata,.tm-maphint{display:none;}
          .tm-hbrand{min-width:0;border-right:none;flex:1;}
        }
        @media (max-width:560px){
          .tm-hdr{flex-wrap:wrap;}
          .tm-hbrand{flex:1 1 100%;padding:8px 12px;}
          .tm-hact{flex:1 1 100%;justify-content:flex-end;border-left:none;border-top:1px solid ${T.border2};padding:6px 12px;}
          .tm-details{width:100%;}
          .tm-legend{display:none;}
        }
      `}</style>
      <div className="tm-sr" aria-live="polite">{`${activeCount} of ${fl.length} shown sites had begun by ${fy(year)}`}</div>
      <header className="tm-hdr">
        <div className="tm-hbrand">
          <button onClick={() => setPanelOpen(v => !v)} aria-expanded={panelOpen} aria-controls="tm-filters" aria-label={panelOpen ? "Hide the side menu" : "Show the side menu"} style={{ ...S.btn, minHeight: 34, minWidth: 34, padding: "4px 9px", fontSize: rem(14), borderRadius: 8 }}><span aria-hidden="true">{String.fromCharCode(9776)}</span></button>
          <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 10, backgroundImage: T.playGrad, color: "#fff", fontFamily: FONT_UI, fontSize: rem(14), fontWeight: 700, flexShrink: 0 }}>5D</span>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontFamily: FONT_UI, fontSize: rem(18), fontWeight: 700, margin: 0, lineHeight: 1.15, letterSpacing: "-0.01em", color: T.text }}><span className="tm-sr">5D </span>TimeMap</h1>
            <div style={{ fontFamily: FONT_UI, fontSize: rem(10), fontWeight: 500, color: T.muted, whiteSpace: "nowrap" }}>Immersive ECHO {String.fromCharCode(183)} Creative Europe</div>
          </div>
        </div>
        <div className="tm-hdata">
          <span style={{ fontFamily: FONT_UI, fontSize: rem(9), fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: T.accent }}>The collection</span>
          <span style={{ fontFamily: FONT_UI, fontSize: rem(12), fontWeight: 500, color: T.body }}><b style={{ color: T.text, fontWeight: 700 }}>{SITE_RECORDS.length}</b> sites {String.fromCharCode(183)} <b style={{ color: T.text, fontWeight: 700 }}>{POINT_RECORDS.length}</b> institutions {String.fromCharCode(183)} real coordinates</span>
        </div>
        <div className="tm-hact">
          <button onClick={() => setTheme(t => t === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} style={{ ...S.btn, width: 36, height: 36, borderRadius: "50%", fontSize: rem(15) }}><span aria-hidden="true">{theme === "dark" ? "☀️" : "\u{1F319}"}</span></button>
          <button ref={helpBtnRef} onClick={() => setHelpOpen(v => !v)} aria-expanded={helpOpen} aria-label="How to read this map" style={{ ...S.btn, width: 36, height: 36, borderRadius: "50%", fontSize: rem(14), fontWeight: 700, color: T.accent, borderColor: T.accentDim }}>?</button>
          <button ref={askBtnRef} onClick={() => setStartOpen(true)} aria-haspopup="dialog" style={{ minHeight: 36, padding: "7px 16px", borderRadius: 18, border: "none", backgroundImage: T.playGrad, color: "#fff", fontFamily: FONT_UI, fontSize: rem(12), fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>Ask for a journey</button>
        </div>
      </header>

      <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>
        {panelOpen && <nav id="tm-filters" className="tm-filters" aria-label="Search and filters">
          {journey && <MenuSection title="Your journey" T={T}>
            <JourneyStops journey={journey} onDetour={!sel || sel.id !== journey.stops[journey.index].record.id} onGo={goToStop} T={T} />
          </MenuSection>}
          <MenuSection title="Search" T={T}>
          <label htmlFor="tm-search" className="tm-sr">Search sites and countries</label>
          <input id="tm-search" type="search" value={sq} onChange={e => setSq(e.target.value)} placeholder="Search sites, countries..." style={S.inp} />
          </MenuSection>
          <MenuSection title="Country" T={T}>
            <CountrySelect value={co} options={countryOptions} onChange={setCo} T={T} />
          </MenuSection>

          <MenuSection title="Data sources" T={T}>
          <div role="group" aria-label="Data sources" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {Object.entries(SOURCES).map(([id, def]) => {
              const on = srcOn.has(id);
              const accent = def.kind === "point" ? (theme === "light" ? darkenForLight(def.color) : def.color) : T.srcAccent;
              const markerColor = def.color || T.srcAccent;
              return (
                <button key={id} onClick={() => tSrc(id)} aria-pressed={on} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 30, padding: "7px 9px", background: on ? accent + "18" : "transparent", border: "1px solid " + (on ? accent + "40" : T.border2), borderRadius: 6, cursor: "pointer", color: on ? accent : T.strong, fontSize: rem(11.5), fontFamily: FONT_UI, textAlign: "left" }}>
                  {shapeGlyph(def.shape, markerColor, on)}
                  <span style={{ flex: 1 }}>{def.label}</span><span style={{ fontSize: rem(10), opacity: 0.7 }}>{srcCounts[id]}</span>
                </button>
              );
            })}
          </div>

          </MenuSection>
          <MenuSection title="Heritage layer (5th D)" T={T}>
          <div role="group" aria-label="Heritage layer" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {Object.entries(LC).map(([l, markerColor]) => {
              const textColor = TLC[l];
              return (
                <button key={l} onClick={() => tl(l)} aria-pressed={ly.has(l)} style={{ display: "flex", alignItems: "center", gap: 7, minHeight: 26, padding: "5px 8px", background: ly.has(l) ? textColor + "14" : "transparent", border: "1px solid " + (ly.has(l) ? textColor + "33" : T.border), borderRadius: 5, cursor: "pointer", color: ly.has(l) ? textColor : T.strong, fontSize: rem(11), textAlign: "left", fontFamily: FONT_UI }}>
                  <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", background: ly.has(l) ? markerColor : "transparent", border: "1.5px solid " + (ly.has(l) ? markerColor : T.off), boxSizing: "border-box", flexShrink: 0 }} /><span style={{ flex: 1 }}>{l}</span><span style={{ fontSize: rem(10), opacity: 0.7 }}>{lc[l] || 0}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 5, marginTop: 7 }}>
            <button onClick={() => setLy(new Set(Object.keys(LC)))} aria-label="Show all heritage layers" style={{ ...S.btn, flex: 1, minHeight: 28, padding: "6px 4px" }}>All</button>
            <button onClick={() => setLy(new Set())} aria-label="Hide all heritage layers" style={{ ...S.btn, flex: 1, minHeight: 28, padding: "6px 4px" }}>None</button>
          </div>

          </MenuSection>
          <MenuSection title="Vertical axis" T={T}>
          <div style={{ position: "relative", height: 118, marginLeft: 6, marginTop: 2 }}>
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 16, width: 3, borderRadius: 2, background: T.titleGrad.replace("90deg", "180deg") }} />
            {AXIS_TICKS.map(([l, p]) => (
              <div key={l} style={{ position: "absolute", left: 11, top: p + "%", fontSize: rem(9.5), color: T.muted, lineHeight: 1 }}>{l}</div>
            ))}
            <div style={{ position: "absolute", left: 0, bottom: -2, fontSize: rem(9), color: T.muted, fontStyle: "italic" }}>older is taller {String.fromCharCode(183)} natural sites pinned to top</div>
          </div>
          </MenuSection>
        </nav>}

        <main style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative", minWidth: 0 }}>
          <div ref={wrapRef} id="tm-map" tabIndex={0} role="application"
            aria-roledescription="Interactive 3D time map"
            aria-label={`3D map of ${fl.length} UNESCO heritage sites${flPts.length ? ` and ${flPts.length} institutions` : ""}, ${activeCount} already begun by ${fy(year)}. Each site's column rises from the map to its origin year, so older sites are taller. Arrow keys pan the view, Shift plus left or right arrow rotates it, plus and minus keys zoom. Tab to the sites list that follows for a text version you can browse and select.`}
            onKeyDown={onCanvasKey}
            style={{ flex: 1, minWidth: 0, position: "relative", cursor: "grab", touchAction: "none", overflow: "hidden" }} onPointerDown={pd} onPointerMove={pm} onPointerUp={pu} onPointerCancel={pc} onLostPointerCapture={pc} onPointerLeave={pl} onContextMenu={ctxMenu}>
            <div className="tm-sites tm-sr">
              <table>
                <caption>{`Sites currently shown (${fl.length}). This table is the text alternative to the 3D map. Activate a site name to open its details panel.`}</caption>
                <thead><tr><th scope="col">Site</th><th scope="col">Country</th><th scope="col">Heritage layer</th><th scope="col">Period</th><th scope="col">Origin → present</th></tr></thead>
                <tbody>
                  {fl.map(s => (
                    <tr key={s.id}>
                      <th scope="row"><button type="button" onClick={() => setSel(s)}>{s.n}</button></th>
                      <td>{s.c}</td>
                      <td>{s.ht}</td>
                      <td>{s.ap || "undated"}</td>
                      <td>{(s.natural_top || s.ht === "natural") ? "natural (no start)" : s.sy != null ? `${fy(s.sy)} to present` : "undated"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {flPts.length > 0 && (
                <table style={{ marginTop: 14 }}>
                  <caption>{`Institutions and other point records currently shown (${flPts.length}).`}</caption>
                  <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Founded</th><th scope="col">City</th><th scope="col">Country</th><th scope="col">Source</th></tr></thead>
                  <tbody>
                    {flPts.map(i => (
                      <tr key={i.id}>
                        <th scope="row"><button type="button" onClick={() => setSel(i)}>{i.n}</button></th>
                        <td>{i.ot || ""}</td>
                        <td>{i.sy != null ? fy(i.sy) : "no data"}</td>
                        <td>{i.ci || ""}</td>
                        <td>{i.c}</td>
                        <td>{SOURCES[i.src].label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="tm-maphint" aria-hidden="true">click a pin {String.fromCharCode(183)} drag to move {String.fromCharCode(183)} right-drag to rotate {String.fromCharCode(183)} scroll to zoom</div>
            <div className="tm-legend" aria-hidden="true">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 9, height: 9, borderRadius: "50%", background: LC.architecture, flexShrink: 0 }} /><span>dated site {String.fromCharCode(183)} color = heritage layer</span></div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 9, height: 9, borderRadius: "50%", border: "1.5px dashed " + T.muted, boxSizing: "border-box", flexShrink: 0 }} /><span>wireframe = period not yet standardized</span></div>
              {Object.entries(SOURCES).filter(([id, d]) => d.kind === "point" && srcOn.has(id)).map(([id, d]) => (
                <div key={id} style={{ display: "flex", alignItems: "center", gap: 8 }}>{shapeGlyph(d.shape, d.color, true)}<span>{d.label}</span></div>
              ))}
              <div style={{ color: T.muted2, marginTop: 2 }}>taller column = older origin {String.fromCharCode(183)} bright = already begun by {fy(year)}</div>
            </div>
            {hov && (!sel || sel.id !== hov.id) && (
              <div aria-hidden="true" style={{ position: "absolute", top: 14, right: 14, background: T.tooltip, border: "1px solid " + (SOURCES[hov.src].kind === "point" ? SOURCES[hov.src].color : LC[hov.ht]) + "66", borderRadius: 9, padding: "10px 14px", maxWidth: 300, pointerEvents: "none", zIndex: 20, backdropFilter: "blur(8px)" }}>
                <div style={{ fontSize: rem(13), fontWeight: 600, marginBottom: 3, color: T.text }}>{hov.n}</div>
                {SOURCES[hov.src].kind === "point"
                  ? <div style={{ fontSize: rem(11), color: theme === "light" ? darkenForLight(SOURCES[hov.src].color) : SOURCES[hov.src].color, marginTop: 2 }}>{hov.ot} {String.fromCharCode(183)} {hov.ci ? hov.ci + ", " : ""}{hov.c}</div>
                  : <><div style={{ fontSize: rem(11), color: T.muted }}>{hov.c} {String.fromCharCode(183)} {hov.ap || "undated"}</div>
                    <div style={{ fontSize: rem(11), color: TLC[hov.ht], marginTop: 3 }}>{LI[hov.ht]} {hov.ht}</div></>}
              </div>
            )}
            {startOpen && <JourneyStart filters={journeyFilters} onStart={startJourney} onClose={closeStart} T={T} />}
            {helpOpen && (
              <div ref={helpRef} role="dialog" aria-modal="true" aria-label="How to read this map" tabIndex={-1}
                onKeyDown={e => { if (e.key === "Escape") setHelpOpen(false); trapTab(e); }}
                style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 420, maxWidth: "calc(100% - 40px)", maxHeight: "calc(100% - 40px)", overflowY: "auto", background: T.popover, border: "1px solid " + T.accentDim, borderRadius: 12, padding: "20px 24px", zIndex: 50, boxShadow: "0 12px 48px rgba(0,0,0,0.4)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                  <h2 style={{ fontFamily: FONT_UI, fontSize: rem(18), margin: 0, color: T.text }}>How to read this map</h2>
                  <button onClick={() => setHelpOpen(false)} aria-label="Close help" style={{ background: "none", border: "none", color: T.strong, fontSize: rem(20), cursor: "pointer", minWidth: 28, minHeight: 28 }}><span aria-hidden="true">{String.fromCharCode(215)}</span></button>
                </div>
                <div style={{ fontSize: rem(12.5), color: T.body, lineHeight: 1.7 }}>
                  <p style={{ margin: "0 0 10px" }}>Five dimensions, one scene:</p>
                  <p style={{ margin: "0 0 10px" }}><b style={{ color: T.text }}>1–2. Where.</b> Longitude and latitude on the base map. Overseas territories sit on the dashed inset tiles in the Atlantic.</p>
                  <p style={{ margin: "0 0 10px" }}><b style={{ color: T.text }}>3. When it began.</b> Pin height: the older a site's origin, the taller its pin. Sites older than 5000 BCE clamp to the top.</p>
                  <p style={{ margin: "0 0 10px" }}><b style={{ color: T.text }}>4. Time itself.</b> The timeline sweeps a translucent "now" plane down through history. A site lights up when its origin year arrives and stays lit, since heritage sites still exist today, so as you sweep forward you watch them accumulate. The detail panel still shows each site's original period of creation or use.</p>
                  <p style={{ margin: "0 0 10px" }}><b style={{ color: T.text }}>5. What kind.</b> Color encodes the heritage layer (religion, technology, urban...). Marker shape encodes the data source.</p>
                  <p style={{ margin: "0 0 6px", color: T.muted }}>Drag to pan, right-drag (or Alt-drag) to rotate, scroll to zoom. Keyboard: arrows pan, Shift+left/right arrows rotate, plus/minus zoom. Click any pin or use the sites table (reachable by Tab) to open details. The sun/moon button switches between light and dark mode.</p>
                </div>
              </div>
            )}
          </div>

          <div id="tm-time" style={{ padding: timeOpen ? "12px 22px 15px" : "10px 22px 1px", borderTop: "1px solid " + T.border, background: T.footer, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 9, flexWrap: "wrap" }}>
              <button onClick={() => setPlaying(p => !p)} aria-pressed={playing} aria-label={playing ? "Pause the time sweep" : "Play the time sweep"} style={{ width: 40, height: 40, borderRadius: "50%", border: "none", background: playing ? T.danger : T.playGrad, color: "#fff", fontSize: rem(15), cursor: "pointer", flexShrink: 0 }}><span aria-hidden="true">{playing ? String.fromCharCode(10074, 10074) : String.fromCharCode(9654)}</span></button>
              <div style={{ flexShrink: 0, minWidth: 128 }}>
                <div style={{ fontFamily: FONT_UI, fontSize: rem(24), fontWeight: 700, lineHeight: 1, color: T.text }}>{fy(year)}</div>
                <div style={{ fontSize: rem(10), color: T.muted, marginTop: 2, fontFamily: FONT_UI, textTransform: "uppercase", letterSpacing: "0.1em" }}>Sweep year {String.fromCharCode(183)} {activeCount} of {fl.length} sites begun</div>
              </div>
              <button onClick={() => setFocusMode(f => !f)} aria-pressed={focusMode} style={{ ...S.btn, minHeight: 28, padding: "6px 12px", borderRadius: 16, color: focusMode ? T.accent : T.muted, borderColor: focusMode ? T.accentDim : T.border2, background: focusMode ? T.accentBg : T.btnBg }}>Spotlight active</button>
              <button onClick={() => setTimeOpen(o => !o)} aria-expanded={timeOpen} aria-controls="tm-track" style={{ ...S.btn, minHeight: 28, padding: "6px 12px", borderRadius: 16, color: timeOpen ? T.accent : T.muted, borderColor: timeOpen ? T.accentDim : T.border2 }}>Timeline <span aria-hidden="true">{String.fromCharCode(timeOpen ? 9652 : 9662)}</span></button>
              <div style={{ flex: 1 }} />
              <div role="group" aria-label="Jump to era" style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {ERAS.map(([label, y]) => {
                  const on = Math.abs(year - y) < 60; return (
                    <button key={label} onClick={() => { setPlaying(false); setYear(y); yearRef.current = y; }} aria-pressed={on} style={{ ...S.btn, minHeight: 26, padding: "5px 11px", borderRadius: 14, fontWeight: on ? 700 : 400, color: on ? T.hot : T.muted, borderColor: on ? T.hotBorder : T.border2 }}>{label}</button>
                  );
                })}
              </div>
            </div>
            {timeOpen && <div ref={seekRef} id="tm-track" role="slider" tabIndex={0}
              aria-label="Timeline year"
              aria-valuemin={-3000} aria-valuemax={2025} aria-valuenow={year} aria-valuetext={fy(year)}
              onKeyDown={onSeekKey}
              style={{ position: "relative", height: 46, userSelect: "none", cursor: "pointer" }}
              onPointerDown={e => { const r = seekRef.current.getBoundingClientRect(); const p = (e.clientX - r.left) / r.width; const y = Math.round(-3000 + p * 5025); setPlaying(false); setYear(y); yearRef.current = y; seekDrag.current = true; }}>
              <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, height: 28, display: "flex", alignItems: "flex-end", pointerEvents: "none" }}>
                {hg.bars.map((v, i) => <div key={i} style={{ flex: 1, height: (v * 100) + "%", background: `linear-gradient(to top,${T.histA},${T.histB})`, minHeight: v > 0 ? 1 : 0 }} />)}
              </div>
              <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, height: 1, background: T.border3 }} />
              <div style={{ position: "absolute", top: 0, bottom: 8, left: seekPct + "%", width: 2, background: T.accent, boxShadow: "0 0 8px " + T.accent, transform: "translateX(-50%)", pointerEvents: "none" }} />
              <div style={{ position: "absolute", top: -2, left: seekPct + "%", width: 11, height: 11, borderRadius: "50%", background: T.accent, border: "2px solid " + T.thumbBorder, transform: "translateX(-50%)", pointerEvents: "none", boxShadow: "0 0 8px " + T.accent }} />
              {journey && journey.stops.map((s, i) => s.record.sy != null && (
                <div key={s.record.id} aria-hidden="true" style={{ position: "absolute", bottom: 9, left: (Math.max(0, Math.min(1, (s.record.sy + 3000) / 5025)) * 100) + "%", width: 10, height: 10, boxSizing: "border-box", borderRadius: "50%", transform: "translateX(-50%)", background: i === journey.index ? T.accent : T.popover, border: "2px solid " + T.accent, pointerEvents: "none" }} />
              ))}
              {[[-3000, "3000BCE"], [-1000, "1000BCE"], [0, "0"], [1000, "1000"], [1500, "1500"], [2000, "2000"]].map(([y, l]) => (
                <div key={y} style={{ position: "absolute", bottom: 0, left: ((y + 3000) / 5025 * 100) + "%", fontSize: rem(9), color: T.muted2, transform: "translateX(-50%)", pointerEvents: "none" }}>{l}</div>
              ))}
            </div>
            }
            {timeOpen && undatedCount > 0 && <div style={{ fontSize: rem(10), color: T.muted, marginTop: 4 }}>{undatedCount} site{undatedCount > 1 ? "s" : ""} undated (shown as wireframe markers, period needs standardizing)</div>}
          </div>
        </main>

        {sel && (
          <div role="region" aria-label={`Details: ${sel.n}`} id="tm-details" tabIndex={-1} className="tm-details">
            {journey && <JourneyBar journey={journey} onDetour={sel.id !== journey.stops[journey.index].record.id} onGo={goToStop} onEnd={endJourney} T={T} />}
            <div style={{ padding: "18px 20px 14px", borderBottom: "1px solid " + T.border }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 10, background: selAccent + "1c", display: "flex", alignItems: "center", justifyContent: "center", fontSize: rem(20) }}>{isPt ? "\u{1F3DB}️" : (LI[sel.ht] || "\u{1F4CD}")}</div>
                <button onClick={() => setSel(null)} aria-label="Close details panel" style={{ background: "none", border: "none", color: T.strong, fontSize: rem(21), cursor: "pointer", minWidth: 28, minHeight: 28, padding: "0 4px" }}><span aria-hidden="true">{String.fromCharCode(215)}</span></button>
              </div>
              <h2 style={{ fontFamily: FONT_UI, fontSize: rem(19), fontWeight: 700, margin: "10px 0 8px", lineHeight: 1.3, color: T.text }}>{sel.n}</h2>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {isPt
                  ? <><span style={{ padding: "2px 9px", borderRadius: 14, fontSize: rem(10.5), fontWeight: 500, background: selAccent + "1c", color: theme === "light" ? darkenForLight(selDef.color) : selDef.color }}>{sel.ot}</span>
                    <span style={{ padding: "2px 9px", borderRadius: 14, fontSize: rem(10.5), background: T.chipBg, color: T.faint }}>{selDef.label}</span></>
                  : <><span style={{ padding: "2px 9px", borderRadius: 14, fontSize: rem(10.5), fontWeight: 500, background: selAccent + "1c", color: TLC[sel.ht] }}>{sel.ht}</span>
                    <span style={{ padding: "2px 9px", borderRadius: 14, fontSize: rem(10.5), background: T.chipBg, color: T.faint }}>{sel.uc}</span></>}
              </div>
            </div>
            <PhotoGallery key={sel.id} images={extras.images} name={sel.n} T={T} />
            <div style={{ padding: "16px 20px" }}>
              {isPt ? (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 13, marginBottom: 18 }}>
                    {(sel.src === "echo"
                      ? [["City", sel.ci], ["Country", sel.c], ["Role", sel.role], ["Network", sel.net], ["Source", selDef.label]]
                      : [["City", sel.ci], ["Country", sel.c], ["Type", sel.ot], ["Founded", sel.sy != null ? fy(sel.sy) : "no data"], ["Network", sel.net], ["Source", selDef.label]]
                    ).filter(x => x[1]).map(([l, v]) => (
                      <div key={l}><div style={{ fontSize: rem(9), fontFamily: FONT_UI, textTransform: "uppercase", letterSpacing: "0.1em", color: T.muted, marginBottom: 2 }}>{l}</div><div style={{ fontSize: rem(12), color: T.body }}>{v || "N/A"}</div></div>
                    ))}
                  </div>
                  {sel.net && <div style={{ fontSize: rem(10.5), color: theme === "light" ? darkenForLight(selDef.color) : selDef.color, marginBottom: 12, padding: "5px 10px", background: selDef.color + "18", border: "1px solid " + selDef.color + "33", borderRadius: 6, display: "inline-block" }}>Also part of: {sel.net}</div>}
                  <div style={{ fontSize: rem(11), color: T.muted, lineHeight: 1.6, marginBottom: 16 }}>{sel.src === "echo" ? (sel.assoc ? "ECHO associated partner, placed at its location. No time dimension yet." : "ECHO consortium partner, placed at its location. No time dimension yet.") : sel.sy != null ? "Column height marks the founding year; the museum stands from then to the present." : "No founding year on record yet."}</div>
                  {sel.w && <a href={sel.w} target="_blank" rel="noopener noreferrer" style={{ display: "block", padding: "9px 14px", background: T.btnBg, border: "1px solid " + T.border2, borderRadius: 7, color: theme === "light" ? darkenForLight(selDef.color) : selDef.color, fontSize: rem(12), textDecoration: "none", textAlign: "center" }}>{"Visit website " + String.fromCharCode(8594)}</a>}
                </>
              ) : (
                <>
                  <p style={{ fontSize: rem(12.5), color: T.muted, lineHeight: 1.65, margin: "0 0 18px" }}>{sel.d}</p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 13, marginBottom: 18 }}>
                    {[["Country", sel.c], ["City", sel.ci], ["Period", (sel.ap || "undated") + (sel.og ? " (ongoing)" : "")], ["Inscribed", sel.yi], ["UNESCO criteria", sel.cr], ["Source", selDef.label], ["Note", sel.ov ? "overseas territory (shown on inset tile)" : null]].filter(x => x[1] != null).map(([l, v]) => (
                      <div key={l}><div style={{ fontSize: rem(9), fontFamily: FONT_UI, textTransform: "uppercase", letterSpacing: "0.1em", color: T.muted, marginBottom: 2 }}>{l}</div><div style={{ fontSize: rem(12), color: T.body }}>{v || "N/A"}</div></div>
                    ))}
                  </div>
                  {(sel.natural_top || sel.ht === "natural") ? (
                    <div style={{ fontSize: rem(11), color: T.muted, lineHeight: 1.6, marginBottom: 18 }}>Natural site: a landscape or formation with no human start date. It sits at the top of the time axis and reads as always present.</div>
                  ) : sel.sy != null ? (
                    <>
                      <div style={{ fontSize: rem(9), fontFamily: FONT_UI, textTransform: "uppercase", letterSpacing: "0.1em", color: T.muted, marginBottom: 6 }}>Period of creation / use{sel.fl === "geological" ? " (geological, approximate)" : ""}{sel.sy < -3000 ? " (begins before the timeline range)" : ""}</div>
                      <div style={{ position: "relative", height: 26, background: T.barBg, borderRadius: 5, overflow: "hidden", marginBottom: 6 }}>
                        <div style={{ position: "absolute", height: "100%", borderRadius: 5, left: Math.max(0, (sel.sy + 3000) / 5025 * 100) + "%", width: Math.min(100, Math.max(1.5, ((sel.og ? 2025 : sel.ey) - Math.max(sel.sy, -3000)) / 5025 * 100)) + "%", background: "linear-gradient(90deg," + LC[sel.ht] + "66," + LC[sel.ht] + "28)" }} />
                        <span style={{ position: "absolute", left: 6, top: 6, fontSize: rem(10), color: T.muted2 }}>{fy(sel.sy)}</span>
                        <span style={{ position: "absolute", right: 6, top: 6, fontSize: rem(10), color: T.muted2 }}>{sel.og ? "present" : fy(sel.ey)}</span>
                      </div>
                      <div style={{ fontSize: rem(10), color: T.muted, marginBottom: 18, lineHeight: 1.5 }}>Origin <b style={{ color: T.body }}>{fy(sel.sy)}</b>. On the map the site stands from this origin and persists to the present, since it still exists today.</div>
                    </>
                  ) : <div style={{ fontSize: rem(11), color: T.muted, lineHeight: 1.6, marginBottom: 16 }}>No standardized period yet. Source value: {sel.ap ? '"' + sel.ap + '"' : "blank"}. Flagged for the data-cleaning pass.</div>}
                  <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                    {sel.up && <a href={sel.up} target="_blank" rel="noopener noreferrer" style={{ display: "block", padding: "9px 14px", background: T.btnBg, border: "1px solid " + T.border2, borderRadius: 7, color: T.faint, fontSize: rem(12), textDecoration: "none", textAlign: "center" }}>{"UNESCO listing " + String.fromCharCode(8594)}</a>}
                    {sel.ow && <a href={sel.ow} target="_blank" rel="noopener noreferrer" style={{ display: "block", padding: "9px 14px", background: T.btnBg, border: "1px solid " + T.border2, borderRadius: 7, color: T.faint, fontSize: rem(12), textDecoration: "none", textAlign: "center" }}>{"Official site " + String.fromCharCode(8594)}</a>}
                  </div>
                </>
              )}
              <RelatedPlaces related={relatedHere} onSelect={openRecord} T={T} />
            </div>
          </div>
        )}
      </div>
      {tutorial && journey && <Tutorial tips={tutorialTips} onDone={endTutorial} T={T} />}
    </div>
  );
}
