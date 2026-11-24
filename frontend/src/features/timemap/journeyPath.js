/* ================= JOURNEY PATH =================
   Draws a journey on the map: a line along the ground from stop to stop and a
   numbered badge above each stop's marker. The part already travelled is solid,
   the part ahead is faint, and the current stop's badge is filled.

   TimeMap.jsx owns the scene; it calls buildJourneyPath() when the journey, the
   current stop or the theme changes, and disposeJourneyPath() on the old group.
   ================================================ */
import * as THREE from "three";

const LINE_RADIUS = 0.07;
const BADGE_PX = 96;      // badge texture size
const BADGE_SIZE = 1.5;   // badge size in scene units
const BADGE_LIFT = 1.0;   // how far above the marker a badge floats

function badgeTexture(number, filled, colors) {
  const cv = document.createElement("canvas"); cv.width = cv.height = BADGE_PX;
  const ctx = cv.getContext("2d"), r = BADGE_PX / 2;
  ctx.beginPath(); ctx.arc(r, r, r - 6, 0, Math.PI * 2);
  ctx.fillStyle = filled ? colors.line : colors.badge; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = colors.line; ctx.stroke();
  ctx.fillStyle = filled ? colors.badge : colors.line;
  ctx.font = "700 46px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(number), r, r + 3);
  return new THREE.CanvasTexture(cv);
}

/* points: [{ x, z, top }] in stop order (scene coordinates; `top` is the marker's height).
   current: index of the stop the visitor is at.
   colors: { line, badge } as CSS colors. `groundY` is the map surface. */
export function buildJourneyPath(points, current, colors, groundY) {
  const group = new THREE.Group();
  const y = groundY + 0.1;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const curve = new THREE.LineCurve3(new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z));
    const mat = new THREE.MeshBasicMaterial({ color: colors.line, transparent: true, opacity: i < current ? 0.95 : 0.45 });
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 1, LINE_RADIUS, 6, false), mat));
  }
  points.forEach((p, i) => {
    const here = i === current;
    const mat = new THREE.SpriteMaterial({ map: badgeTexture(i + 1, here, colors), depthTest: false, transparent: true });
    const badge = new THREE.Sprite(mat);
    const size = here ? BADGE_SIZE * 1.3 : BADGE_SIZE;
    badge.scale.set(size, size, 1); badge.position.set(p.x, p.top + BADGE_LIFT, p.z); badge.renderOrder = 10;
    group.add(badge);
  });
  return group;
}

export function disposeJourneyPath(group) {
  group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}
