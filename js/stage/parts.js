// Geometry, materials, lettering and light. Nothing here knows about the page.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const SIZE = 10;      // slab width and depth
export const THICK = 1.15;   // slab height
export const ROUND = 1.17;   // radius of its corners
export const RED = '#e01205';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 4);

export const matte = (color, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });
export const gloss = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09 });

export function solid(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export const box = (w, h, d, r = 0.1) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, h / 2.05));

function roundedSquare(half, r) {
  const s = new THREE.Shape(), a = half, q = Math.PI / 2;
  s.moveTo(-a + r, -a);
  s.lineTo(a - r, -a); s.absarc(a - r, -a + r, r, -q, 0);
  s.lineTo(a, a - r); s.absarc(a - r, a - r, r, 0, q);
  s.lineTo(-a + r, a); s.absarc(-a + r, a - r, r, q, 2 * q);
  s.lineTo(-a, -a + r); s.absarc(-a + r, -a + r, r, 2 * q, 3 * q);
  return s;
}

export function slabGeometry() {
  const b = 0.07;
  const g = new THREE.ExtrudeGeometry(roundedSquare(SIZE / 2 - b, ROUND - b), {
    depth: THICK - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 18,
  });
  g.rotateX(-Math.PI / 2).translate(0, -THICK + b, 0);
  return toCreasedNormals(g, 0.6);
}

// The wave that runs down the outside of the stack after a press.
export function hoopGeometry() {
  const pts = roundedSquare(SIZE / 2 + 0.12, 1.2).getPoints(20).map((p) => new THREE.Vector3(p.x, 0, p.y));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.02), 400, 0.085, 10, true);
}

// Profiles run from the axis outwards, top to bottom.
export function turned(points, { dome = false } = {}) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y));
  if (!dome) return toCreasedNormals(new THREE.LatheGeometry(pts.reverse(), 112), 0.5);
  // The curve starts on the far side of the axis, so the top of the dome is level and reflects without a crease.
  const [x, y] = points[1], curve = new THREE.SplineCurve([new THREE.Vector2(-x, y), ...pts]);
  return new THREE.LatheGeometry(curve.getPoints(8 * points.length).slice(8).reverse(), 112);
}

export function lettering(str, { height, color, font, renderer }) {
  const px = 160, c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `${px}px ${font}`;
  c.width = Math.ceil(x.measureText(str).width) + 16;
  c.height = Math.ceil(px * 1.24);
  x.font = `${px}px ${font}`;
  x.fillStyle = color; x.textBaseline = 'middle';
  x.fillText(str, 8, c.height * 0.53);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const h = height * 1.24, w = h * (c.width / c.height);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  m.userData.w = w;
  return m;
}

// A small product-photo studio: a dim room, a wide overhead softbox, a large panel on each
// side, and a wide strip behind the subject that gives the button its highlight.
export function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.3, 0.3, 0.31);
  const light = (w, h, v, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  light(12, 12, 1.9, 0, 10, 0);
  light(7, 2.2, 7, -6, 5.2, -8);
  light(11, 10, 4.6, -9, 1.5, 7);
  light(10, 10, 4.2, 8, 1.5, 7);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0.01).texture;
  pm.dispose();
  return env;
}
