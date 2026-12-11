/* ================= FLAT MAP =================
   The map of the TimeMap page, drawn with Three.js: Europe seen from straight
   above, north up. It never tilts or turns; "dist" is the zoom level.

   This module owns the scene, the camera, the markers, the journey path and the
   pointer and keyboard controls. The React page tells it what to show through
   the object createFlatMap() returns, and hears about clicks and hovers through
   callbacks. It knows nothing about panels, filters or the API.

   Markers are flat dots with a white rim, the same size on screen at any zoom:
     site records    round dot, color = heritage layer; a ring when the period is not standardized
     point records   the source's shape (diamond, square, triangle, ring) in the source's color
   A marker is small and faded until its start year has arrived on the timeline,
   and when it began before the start of the span the timeline shows. A source
   with no start year on any record is not on the timeline: it is never faded.

   Controls: drag moves the map, the wheel zooms, a click on a marker selects it
   (on release, so a drag that starts on a marker moves the map instead).
   Keys while the map has focus: arrows move, plus and minus zoom.
   ============================================ */
import * as THREE from "three";

const SURF = 0.55;                     // height of the land surface
const VIEW_H = 0.36;                   // half the visible map height = dist * VIEW_H
const DRAG_PX = 4, DRAG_PX_TOUCH = 10; // movement below this is a click, not a drag
const STOP_DIST = 52;                  // zoom level when flying to a journey stop
const SAMPLES = 28;                    // points per leg of the journey path
const SIZE = { begun: 18, waiting: 13, stop: 27, selected: 32 };   // marker diameters in screen pixels

// Overseas territories: a block of equal tiles in the Atlantic west of the mainland, two per row, or three
// per row when there are more than eight (the block would otherwise reach below the mainland).
// Two per row: the block sits close to the mainland, below Iceland and west of Ireland, about 5 units off
// the Irish coast. Three per row: the block is wider and taller, so it starts further west, below Iceland,
// which the right-hand column would otherwise touch.
const INSET = { width: 10, depth: 8, gapX: 2, gapZ: 3.4 };
const insetLayout = count => (count > 8 ? { columns: 3, left: -43, top: -42 } : { columns: 2, left: -28, top: -40 });

const SKIN = {
  light: { land: 0xfffefa, shadow: 0xe7def1, coast: 0xa796bd, tile: 0xffffff, frame: 0xa796bd, outline: 0x6b5a85, path: 0x202124, ghost: 0x9aa8ba, ink: "#202124", badge: "#FFFFFF" },
  dark: { land: 0x35363d, shadow: 0x0f1012, coast: 0x7d6c97, tile: 0x35363d, frame: 0x7d6c97, outline: 0xc9b8e0, path: 0xf7f3e0, ghost: 0x77756d, ink: "#F7F3E0", badge: "#26272B" },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const geo = (lat, lon) => [(lon + 10) * 1.15, -(lat - 34) * 1.55];
const [CX, CZ] = geo(50, 12), TGT_X = CX - 7, TGT_Z = CZ + 2;
const isNatural = r => r.natural_top || r.ht === "natural";

// A marker texture: white disc with a soft shadow, and the shape on top.
function markerTexture(shape, color, hollow) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const c = cv.getContext("2d");
  c.shadowColor = "rgba(60,40,90,0.38)"; c.shadowBlur = 6; c.shadowOffsetY = 2;
  c.beginPath(); c.arc(32, 30, 19, 0, Math.PI * 2); c.fillStyle = "#fff"; c.fill(); c.shadowColor = "transparent";
  c.fillStyle = hollow ? "#fff" : color; c.strokeStyle = color; c.lineWidth = 5;
  c.beginPath();
  if (shape === "diamond") { c.moveTo(32, 16); c.lineTo(46, 30); c.lineTo(32, 44); c.lineTo(18, 30); c.closePath(); }
  else if (shape === "cube") c.rect(21, 19, 22, 22);
  else if (shape === "cone") { c.moveTo(32, 16); c.lineTo(46, 41); c.lineTo(18, 41); c.closePath(); }
  else c.arc(32, 30, hollow || shape === "ring" ? 10 : 13.5, 0, Math.PI * 2);
  if (shape === "ring") { c.fillStyle = "#fff"; c.fill(); c.stroke(); }
  else { c.fill(); if (hollow) c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Poly extends THREE.Curve {
  constructor(points) { super(); this.p = points; }
  getPoint(t, out = new THREE.Vector3()) { const f = t * (this.p.length - 1), i = Math.min(this.p.length - 2, Math.floor(f)); return out.lerpVectors(this.p[i], this.p[i + 1], f - i); }
}

/* wrap: the element the canvas goes into (it must have a size).
   data: { countries, insets, records, look(record) -> { shape, color } }
   on:   { pick(record), hover(record | null) } */
export function createFlatMap(wrap, data, on) {
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let skin = SKIN.light;

  // ---- where things are ----
  const insets = {}, layout = insetLayout(Object.keys(data.insets).length);
  Object.entries(data.insets).forEach(([key, it], i) => {
    const col = i % layout.columns, row = Math.floor(i / layout.columns);
    insets[key] = { ...it, tile: [layout.left + INSET.width / 2 + col * (INSET.width + INSET.gapX), layout.top + INSET.depth / 2 + row * (INSET.depth + INSET.gapZ), INSET.width, INSET.depth] };
  });
  const insetXZ = (key, lat, lon) => {
    const it = insets[key], [a, b, c, d] = it.bbox, [sx, sz, w, dp] = it.tile;
    return [sx - w / 2 + clamp((lon - c) / (d - c), 0, 1) * w, sz + dp / 2 - clamp((lat - a) / (b - a), 0, 1) * dp];
  };
  const place = r => {
    if (r.ov) for (const key in insets) { const [a, b, c, d] = insets[key].bbox; if (r.la >= a && r.la <= b && r.lo >= c && r.lo <= d) return insetXZ(key, r.la, r.lo); }
    return geo(r.la, r.lo);
  };

  // ---- scene ----
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 700); cam.up.set(0, 0, -1);   // north up
  const rndr = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // the sea is the page behind the canvas
  rndr.setClearColor(0x000000, 0); rndr.setPixelRatio(Math.min(window.devicePixelRatio, 2)); rndr.domElement.style.display = "block";
  wrap.appendChild(rndr.domElement);

  const mats = {
    land: new THREE.MeshBasicMaterial({ color: skin.land }), shadow: new THREE.MeshBasicMaterial({ color: skin.shadow }),
    coast: new THREE.LineBasicMaterial({ color: skin.coast }), tile: new THREE.MeshBasicMaterial({ color: skin.tile }),
    frame: new THREE.LineDashedMaterial({ color: skin.frame, dashSize: 0.8, gapSize: 0.5 }), outline: new THREE.LineBasicMaterial({ color: skin.outline }),
  };
  const bounds = [Infinity, -Infinity, Infinity, -Infinity];
  const grow = (x, z) => { bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.max(bounds[1], x); bounds[2] = Math.min(bounds[2], z); bounds[3] = Math.max(bounds[3], z); };

  data.countries.forEach(([, rings]) => rings.forEach(ring => {
    const shape = new THREE.Shape();
    ring.forEach(([lon, lat], i) => { const [x, z] = geo(lat, lon); grow(x, z); if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z); });
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: SURF, bevelEnabled: false }); geom.rotateX(-Math.PI / 2);
    scene.add(new THREE.Mesh(geom, mats.land));
    const under = new THREE.Mesh(geom, mats.shadow); under.position.set(0.5, -0.7, 0.6); scene.add(under);   // an offset copy underneath reads as a soft shadow
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring.map(([lon, lat]) => { const [x, z] = geo(lat, lon); return new THREE.Vector3(x, SURF + 0.02, z); })), mats.coast));
  }));

  const labels = [];
  Object.entries(insets).forEach(([key, it]) => {
    const [sx, sz, w, d] = it.tile, hw = w / 2, hd = d / 2; grow(sx - hw, sz - hd); grow(sx + hw, sz + hd);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, SURF, d), mats.tile); slab.position.set(sx, SURF / 2, sz); scene.add(slab);
    const under = new THREE.Mesh(slab.geometry, mats.shadow); under.position.set(sx + 0.5, SURF / 2 - 0.7, sz + 0.6); scene.add(under);
    const frame = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(([dx, dz]) => new THREE.Vector3(sx + dx, SURF + 0.04, sz + dz));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(frame), mats.frame).computeLineDistances());
    (it.outline || []).forEach(ring => {
      const v = ring.map(([lon, lat]) => { const [x, z] = insetXZ(key, lat, lon); return new THREE.Vector3(x, SURF + 0.06, z); });
      if (v.length > 1) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), mats.outline));
    });
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
    const ctx = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv), text = it.label.toUpperCase();
    const draw = () => {
      ctx.clearRect(0, 0, 256, 64);
      let size = 21; const font = n => "700 " + n + "px Montserrat,sans-serif"; ctx.font = font(size);
      while (ctx.measureText(text).width > 240 && size > 10) { size--; ctx.font = font(size); }
      ctx.fillStyle = skin.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 128, 36); tex.needsUpdate = true;
    };
    draw(); labels.push(draw);
    if (document.fonts) document.fonts.load("700 21px Montserrat").then(draw);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, w * 0.95 * 0.25), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    lab.rotation.x = -Math.PI / 2; lab.position.set(sx, SURF + 0.1, sz - d / 2 - 1.0); scene.add(lab);
  });

  // ---- markers ----
  const textures = new Map();
  const datedSources = new Set(data.records.filter(r => r.sy != null).map(r => r.src));
  const pins = data.records.map(rec => {
    const [x, z] = place(rec), look = data.look(rec), hollow = rec.sy == null && !isNatural(rec) && look.shape === "sphere";
    const key = look.shape + look.color + hollow;
    if (!textures.has(key)) textures.set(key, markerTexture(look.shape, look.color, hollow));
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.get(key), transparent: true, depthTest: false }));
    head.position.set(x, SURF + 0.2, z); head.userData.rec = rec; scene.add(head);
    return { rec, head, x, z, timeless: !datedSources.has(rec.src), shown: true, size: SIZE.waiting };
  });
  const pinOf = new Map(pins.map(p => [p.rec.id, p]));

  // ---- state the page sets ----
  let year = 2025, from = -Infinity, selectedId = null, tour = [], tourIds = new Set(), at = -1, follow = null;

  // ---- camera ----
  const home = { tx: CX - TGT_X, tz: CZ - TGT_Z, dist: 70 }, limit = { min: 30, max: 110 };   // opens on continental Europe
  const view = { ...home };
  let fly = null, drag = null, moved = false, aspect = 1;
  let edges = null;   // the element's box on screen (left, right, top, bottom) and size when the canvas was last sized
  const unitsPerPx = dist => 2 * dist * VIEW_H / Math.max(1, wrap.clientHeight);
  // `aimX`: where on screen (viewport x) the marker should end up, when the element is about to change width,
  // e.g. while the details panel slides in. The target is then held to the screen, not to the map, as the
  // element resizes (see the ResizeObserver), so the view makes one movement instead of chasing a moving middle.
  const flyTo = (p, dist, done, aimX) => {
    const off = edges && aimX != null ? (aimX - (edges.left + edges.right) / 2) * unitsPerPx(dist || view.dist) : 0;
    moved = true; fly = { tx: p.x - TGT_X - off, tz: p.z - TGT_Z, dist, done };
    if (reduce) { view.tx = fly.tx; view.tz = fly.tz; if (dist) view.dist = dist; fly = null; if (done) done(); }
  };
  const flyHome = () => { moved = false; fly = { ...home }; if (reduce) { Object.assign(view, home); fly = null; } };

  // ---- journey path: a line that draws itself forward from stop to stop, with a numbered badge on each stop ----
  let pathMesh = null, ghost = null, pathSeg = 0, pathShown = 0, pathGoal = 0, pathAt = [], badges = [];
  const clearPath = () => {
    [pathMesh, ghost, ...badges.map(b => b.sprite)].forEach(o => { if (!o) return; scene.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); });
    pathMesh = ghost = null; badges = [];
  };
  const paintBadges = () => badges.forEach(b => {
    const ctx = b.cv.getContext("2d"), here = b.i === at, done = b.i < at;
    ctx.clearRect(0, 0, 96, 96);
    ctx.beginPath(); ctx.arc(48, 48, here ? 40 : 34, 0, Math.PI * 2);
    ctx.fillStyle = here ? "#EAD7F7" : (done ? data.look(b.rec).tint || "#EAD7F7" : skin.badge); ctx.fill();
    ctx.lineWidth = here ? 6 : 5; ctx.strokeStyle = skin.ink; ctx.stroke();
    ctx.fillStyle = here || done ? "#202124" : skin.ink; ctx.font = "700 " + (here ? 44 : 38) + "px Montserrat,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(b.i + 1), 48, 51); b.sprite.material.map.needsUpdate = true;
  });
  const buildPath = () => {
    clearPath();
    const stops = tour.map(r => pinOf.get(r.id)).filter(Boolean);
    if (stops.length < 2) return;
    const pts = [];
    for (let k = 0; k < stops.length - 1; k++) {
      const a = stops[k], b = stops[k + 1];
      for (let j = (k ? 1 : 0); j <= SAMPLES; j++) { const t = j / SAMPLES; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, SURF + 0.3, a.z + (b.z - a.z) * t)); }
    }
    pathSeg = (pts.length - 1) * 3;
    // Share of the path travelled on arrival at each stop (the stops are unevenly far apart).
    const cum = [0]; for (let n = 1; n < pts.length; n++) cum.push(cum[n - 1] + pts[n].distanceTo(pts[n - 1]));
    pathAt = stops.map((_, k) => cum[k * SAMPLES] / cum[cum.length - 1]);
    const curve = new Poly(pts); curve.arcLengthDivisions = pts.length * 4;
    pathMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, pathSeg, 0.13, 6, false), new THREE.MeshBasicMaterial({ color: skin.path }));
    pathMesh.geometry.setDrawRange(0, 0); scene.add(pathMesh);
    ghost = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: skin.ghost, dashSize: 0.6, gapSize: 0.5 }));
    ghost.computeLineDistances(); scene.add(ghost);
    pathShown = pathGoal = 0;
    badges = stops.map((p, i) => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 96;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
      sprite.position.set(p.x, SURF + 0.4, p.z); sprite.center.set(0.5, -0.25); sprite.renderOrder = 10; scene.add(sprite);
      return { sprite, cv, i, rec: p.rec };
    });
    paintBadges();
  };

  // ---- pointer and keyboard ----
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const hit = e => {
    const r = wrap.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(mouse, cam);
    const found = ray.intersectObjects(pins.filter(p => p.head.visible).map(p => p.head));
    return found.length ? found[0].object.userData.rec : null;
  };
  const onCanvas = e => e.target === rndr.domElement || e.target === wrap;
  let hoveredId = null;   // the marker under the cursor shows through while faded
  const hover = rec => { hoveredId = rec ? rec.id : null; on.hover(rec); };
  const down = e => {
    if (!onCanvas(e) || drag || e.button !== 0) return;
    fly = null; moved = true;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: view.tx, tz: view.tz, moved: false, slop: e.pointerType === "touch" ? DRAG_PX_TOUCH : DRAG_PX };
    wrap.setPointerCapture(e.pointerId);
  };
  const move = e => {
    if (!drag) {
      if (!onCanvas(e)) { hover(null); return; }
      const rec = hit(e); hover(rec); wrap.style.cursor = rec ? "pointer" : "grab"; return;
    }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) { if (Math.hypot(dx, dy) < drag.slop) return; drag.moved = true; hover(null); wrap.style.cursor = "grabbing"; }
    const k = 2 * view.dist * VIEW_H / wrap.clientHeight;   // the map follows the cursor exactly
    view.tx = drag.tx - dx * k; view.tz = drag.tz - dy * k;
  };
  const up = e => {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    drag = null; wrap.style.cursor = "grab";
    if (!d.moved) { const rec = hit(e); if (rec) on.pick(rec); }
  };
  const cancel = e => { if (drag && e.pointerId === drag.id) { drag = null; wrap.style.cursor = "grab"; } };
  const leave = () => { if (!drag) hover(null); };
  const wheel = e => { if (!onCanvas(e)) return; e.preventDefault(); moved = true; if (fly) delete fly.dist; view.dist *= Math.exp(e.deltaY * 0.0012); };
  const key = e => {
    if (e.target !== wrap) return;   // keys typed in a dialog or the sites table inside the map are theirs
    const step = view.dist * 0.04, k = e.key;
    if (k === "ArrowLeft") view.tx -= step; else if (k === "ArrowRight") view.tx += step;
    else if (k === "ArrowUp") view.tz -= step; else if (k === "ArrowDown") view.tz += step;
    else if (k === "+" || k === "=") view.dist *= 0.9; else if (k === "-" || k === "_") view.dist *= 1.1;
    else return;
    fly = null; moved = true; e.preventDefault();
  };
  const menu = e => { if (onCanvas(e)) e.preventDefault(); };
  wrap.addEventListener("pointerdown", down); wrap.addEventListener("pointermove", move); wrap.addEventListener("pointerup", up);
  wrap.addEventListener("pointercancel", cancel); wrap.addEventListener("lostpointercapture", cancel); wrap.addEventListener("pointerleave", leave);
  wrap.addEventListener("wheel", wheel, { passive: false }); wrap.addEventListener("keydown", key); wrap.addEventListener("contextmenu", menu);
  wrap.style.cursor = "grab";


  // ---- frame loop ----
  const v3 = new THREE.Vector3();
  let raf = 0, last = performance.now(), dtN = 1;
  const ease = k => 1 - Math.pow(1 - k, dtN);   // factors are per 60 fps frame, rescaled to the real frame time
  const draw = now => {
    dtN = clamp((now - last) / 16.67, 0.2, 12); last = now;
    if (fly) {
      const k = ease(0.07);
      view.tx += (fly.tx - view.tx) * k; view.tz += (fly.tz - view.tz) * k; if (fly.dist) view.dist += (fly.dist - view.dist) * k;
      if (Math.abs(fly.tx - view.tx) + Math.abs(fly.tz - view.tz) + (fly.dist ? Math.abs(fly.dist - view.dist) * 0.3 : 0) < 0.12) { const done = fly.done; fly = null; if (done) done(); }
    }
    view.tx = clamp(TGT_X + view.tx, bounds[0], bounds[1]) - TGT_X; view.tz = clamp(TGT_Z + view.tz, bounds[2], bounds[3]) - TGT_Z;
    view.dist = clamp(view.dist, limit.min, limit.max);
    const hh = view.dist * VIEW_H, hw = hh * aspect;
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
    cam.position.set(TGT_X + view.tx, 320, TGT_Z + view.tz); cam.lookAt(TGT_X + view.tx, 0, TGT_Z + view.tz); cam.updateMatrixWorld();
    const px = 2 * hh / Math.max(1, wrap.clientHeight);   // map units per screen pixel
    badges.forEach(b => b.sprite.scale.setScalar(34 * px));
    const touring = tour.length > 0, k18 = ease(0.18);
    pins.forEach(p => {
      const r = p.rec, isStop = touring && tourIds.has(r.id), isSel = selectedId === r.id;
      p.head.visible = p.shown || isStop || isSel; if (!p.head.visible) return;
      const begun = p.timeless || isNatural(r) || (r.sy != null && r.sy >= from && r.sy <= year);   // inside the span on the timeline
      const faded = hoveredId === r.id ? 0.5 : (touring ? 0.05 : 0.1);
      const opacity = isSel || isStop ? 1 : (begun ? (touring ? 0.5 : 1) : faded);
      const size = isSel ? SIZE.selected : (isStop ? SIZE.stop : (begun ? SIZE.begun : SIZE.waiting));
      p.head.material.opacity += (opacity - p.head.material.opacity) * k18; p.size += (size - p.size) * k18;
      p.head.scale.setScalar(p.size * px); p.head.renderOrder = isSel || isStop ? 5 : (begun ? 2 : 1);
    });
    if (pathMesh) {
      pathShown += (pathGoal - pathShown) * (reduce ? 1 : ease(0.05)); if (Math.abs(pathGoal - pathShown) < 0.003) pathShown = pathGoal;
      pathMesh.geometry.setDrawRange(0, Math.round(pathShown * pathSeg) * 36);
    }
    if (follow) {   // tell the page where on screen the followed marker is, for its callout
      v3.set(follow.pin.x, SURF + 0.7, follow.pin.z).project(cam);
      follow.at(Math.round((v3.x * 0.5 + 0.5) * wrap.clientWidth), Math.round((-v3.y * 0.5 + 0.5) * wrap.clientHeight));
    }
    rndr.render(scene, cam);
  };
  const frame = now => { raf = requestAnimationFrame(frame); draw(now); };
  raf = requestAnimationFrame(frame);

  // The opening zoom depends on the shape of the element, so the mainland and the inset block always fit.
  // Once the visitor has moved the map, a panel opening or closing beside it (details, side menu) must not
  // shift what is on screen: the view moves by as much as the element's middle did, so the map stays where
  // it was and the strip the panel covered or uncovered simply appears or disappears.
  // A fly under way moves its target the same way, measured at the zoom it is heading for, so a marker aimed at a
  // point on screen still lands there.
  // A change of height (the timeline opening or closing below the map) keeps the zoom and what is on screen,
  // whether or not the map was moved: the visible map height follows the element's height, so a map unit keeps
  // its size in pixels, and the view moves by as much as the element's middle did. Only a change of width
  // (window, side menu) fits the opening view again.
  const resize = new ResizeObserver(() => {
    const w = wrap.clientWidth, h = wrap.clientHeight; if (w < 2 || h < 2) return;
    const box = wrap.getBoundingClientRect();
    if (edges && h !== edges.h) { const k = h / edges.h; view.dist *= k; limit.min *= k; if (fly && fly.dist) fly.dist *= k; }   // the closest zoom keeps its size in pixels too
    const shift = edges ? ((box.left + box.right) - (edges.left + edges.right)) / 2 : 0;
    const shiftY = edges ? ((box.top + box.bottom) - (edges.top + edges.bottom)) / 2 : 0;
    if (shift && moved) view.tx += shift * unitsPerPx(view.dist);
    if (shift && fly) fly.tx += shift * unitsPerPx(fly.dist || view.dist);
    if (shiftY) view.tz += shiftY * unitsPerPx(view.dist);
    if (shiftY && fly) fly.tz += shiftY * unitsPerPx(fly.dist || view.dist);
    const widthChanged = !edges || w !== edges.w;
    edges = { left: box.left, right: box.right, top: box.top, bottom: box.bottom, w, h };
    rndr.setSize(w, h); aspect = w / h;
    home.dist = Math.max(24, 30 / aspect) / VIEW_H; limit.max = Math.max(Math.max(37, 63 / aspect) / VIEW_H * 1.06, view.dist);   // zooms out far enough for the overseas tiles;   // never zooms in on its own
    if (!moved && !fly && widthChanged) view.dist = home.dist;
    // Resizing the canvas clears it, and the browser may paint before the next frame: the map would blink
    // (opening the timeline resizes it many times). So it is drawn again here, before that paint.
    draw(performance.now());
  });
  resize.observe(wrap);

  return {
    /** Which records the filters allow. Journey stops and the selected record are always shown. */
    setVisible(ids) { pins.forEach(p => { p.shown = ids.has(p.rec.id); }); },
    setYear(y) { year = y; },
    setFrom(y) { from = y; },
    setSelected(id) { selectedId = id; },
    /** The stops of the journey being followed, or an empty list. */
    setJourney(records) { tour = records; tourIds = new Set(records.map(r => r.id)); at = -1; buildPath(); },
    /** The stop the visitor is at: the path draws up to it and its badge fills. -1 = before the first stop. */
    setStop(index) { at = index; pathGoal = pathAt[index] || 0; paintBadges(); },
    setTheme(name) {
      skin = SKIN[name] || SKIN.light;
      mats.land.color.set(skin.land); mats.shadow.color.set(skin.shadow); mats.coast.color.set(skin.coast);
      mats.tile.color.set(skin.tile); mats.frame.color.set(skin.frame); mats.outline.color.set(skin.outline);
      labels.forEach(draw => draw());
      if (pathMesh) pathMesh.material.color.set(skin.path);
      if (ghost) ghost.material.color.set(skin.ghost);
      paintBadges();
    },
    /** Move the view to a record; `done` runs on arrival. `close` zooms in as for a journey stop. */
    flyTo(record, close, done, aimX) { const p = pinOf.get(record.id); if (p) flyTo(p, close ? STOP_DIST : Math.min(view.dist, 56), done, aimX); else if (done) done(); },
    flyHome,
    /** Report the screen position of a record's marker every frame through `at(x, y)`; null stops it. */
    follow(record, atFn) { const p = record && pinOf.get(record.id); follow = p ? { pin: p, at: atFn } : null; },
    dispose() {
      cancelAnimationFrame(raf); resize.disconnect(); clearPath();
      wrap.removeEventListener("pointerdown", down); wrap.removeEventListener("pointermove", move); wrap.removeEventListener("pointerup", up);
      wrap.removeEventListener("pointercancel", cancel); wrap.removeEventListener("lostpointercapture", cancel); wrap.removeEventListener("pointerleave", leave);
      wrap.removeEventListener("wheel", wheel); wrap.removeEventListener("keydown", key); wrap.removeEventListener("contextmenu", menu);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      Object.values(mats).forEach(m => m.dispose()); textures.forEach(t => t.dispose());
      if (wrap.contains(rndr.domElement)) wrap.removeChild(rndr.domElement);
      rndr.dispose();
    },
  };
}
