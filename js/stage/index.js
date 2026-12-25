// The stack: six slabs, one button, one red signal.
// Positions run from 0 (the closed block) through 1 to 6 (one layer each) to 7 (closed again).
import * as THREE from 'three';
import { LAYERS } from '../data.js';
import { ROUND, SIZE, THICK, clamp, hoopGeometry, lerp, lettering, matte, slabGeometry, smooth, solid, studio } from './parts.js';
import { buildButton, buildKernels, buildModels, buildPlatform, buildServices, buildSilicon } from './layers.js';

const GAP = 2.05;      // distance between slab tops when the stack is open
const SHUT = THICK + 0.012;
const FAR = 8.5;       // camera distance in subject radii, so the perspective is the same on every screen
const AIR = 1.3;       // a picture is this much wider than its subject, on the stage as in the stills
const TONES = ['#ededeb', '#cfcfcc', '#aeaeab', '#5c5c60', '#303033', '#161618'];
const deg = THREE.MathUtils.degToRad;

export async function createStage(canvas, { font, reduced = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;   // see tick()

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.62;
  const camera = new THREE.PerspectiveCamera(15, 1, 10, 400);
  const sun = new THREE.DirectionalLight('#ffffff', 1.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);   // 2048 looks the same and costs four times as much
  sun.shadow.radius = 3.5;
  sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 60 });
  scene.add(sun, sun.target);

  /* ---------- objects ---------- */

  const kit = { renderer, font };
  const button = buildButton();
  const layers = [null, buildServices(), buildPlatform(), buildModels(kit), buildKernels(), buildSilicon(kit)];
  const [, , platform, models, kernels, silicon] = layers;

  const slabGeo = slabGeometry();
  const slabs = LAYERS.map(({ name, where }, i) => {
    const group = new THREE.Group();
    const color = i < 3 ? '#101012' : '#ffffff';
    const left = lettering(name, { ...kit, height: 0.64, color });
    left.position.set(-SIZE / 2 + 1.2 + left.userData.w / 2, -THICK / 2, SIZE / 2 + 0.012);
    const right = lettering(where, { ...kit, height: 0.46, color });
    right.rotation.y = Math.PI / 2;
    right.position.set(SIZE / 2 + 0.012, -THICK / 2, -SIZE / 2 + 1.2 + right.userData.w / 2);
    group.add(solid(slabGeo, matte(TONES[i], i > 3 ? 0.5 : 0.66)), left, right, i ? layers[i].group : button.group);
    if (i) layers[i].group.visible = false;
    scene.add(group);
    return group;
  });

  const signal = new THREE.MeshBasicMaterial({ color: '#f5220f', toneMapped: false, transparent: true });
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 12), signal);
  const hoop = new THREE.Mesh(hoopGeometry(), signal.clone());
  hoop.visible = false;
  scene.add(wire, hoop);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.15 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Services: the engine. Platform: the first service. Models: the first country.
  // Kernels: the first tile. Silicon: the FFN block.
  const centre = { x: 0, z: 0 };
  const landings = [centre, centre, centre, models.start, kernels.start, silicon.target];

  /* ---------- state ---------- */

  const view = { w: 0, h: 0, ratio: 0, wide: true, places: [] };   // places: centre and width of the picture at each stop, in pixels
  const goal = { p: 0, tx: 0, ty: 0 };
  const now = { p: 0, tx: 0, ty: 0 };
  const cap = { x: 0, v: 0, held: false, rest: 0 };
  const joints = LAYERS.map(() => ({ x: 0, v: 0 }));   // 0 shut, 1 open, one spring per gap
  const wave = { y: 0, v: 0, on: false };
  let opened = false, dirty = true, last = 0, raf = 0, awake = true;
  let quality = 2, slow = 0;   // pixel ratio ceiling, and how far slow frames outnumber quick ones

  /* ---------- camera ---------- */

  // What the camera looks at: height ty, radius r, from azimuth az and elevation el.
  // Where that lands in the window is up to the page.
  function shot(i, open) {
    const ends = i <= 0 || i >= 7, k = i <= 0 ? open : 0, { x, y, w } = view.places[clamp(i, 0, 7)];
    return {
      ty: ends ? lerp(-2.5, -4.7, k) : -GAP * (i - 1) + [0.4, 0.8, 0.2, 1.5, 0.1, 0.1][i - 1],
      r: ends ? lerp(7.9, 10.2, k) : [6.9, 7.3, 7.2, 7.3, 6.9, 7][i - 1],
      az: ends ? 45 : [45, 45, 45, 38, 40, 40][i - 1],
      el: ends ? 27 : [32, 36, 42, 27, 47, 46][i - 1],
      x,
      y: y + (view.wide ? 0 : 26 * k),   // below text, the opened stack needs a little more room
      w,
    };
  }

  function aim(p, open) {
    const i = Math.min(6, Math.floor(p)), a = shot(i, open), b = shot(i + 1, open), t = smooth(p - i);
    const at = (k) => lerp(a[k], b[k], t);
    const y = at('ty'), az = deg(at('az') + now.tx * 7), el = deg(at('el') - now.ty * 4);
    const dist = at('r') * FAR;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((view.h * AIR) / (at('w') * FAR)));
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, y + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    camera.near = Math.max(1, dist - 40);
    camera.far = dist + 60;
    camera.lookAt(0, y, 0);
    camera.setViewOffset(view.w, view.h, view.w / 2 - at('x'), view.h / 2 - at('y'), view.w, view.h);
    sun.position.set(-12.6, y + 30.6, 11.7);   // higher than any slab that is on its way out
    sun.target.position.set(0, y, 0);
  }

  const up = new THREE.Vector3();
  // How far layer i has played in: rises as the camera arrives, falls as the stack closes.
  const enter = (p, i) => smooth((p - i + 0.66) / 0.6) * (1 - smooth((p - 6.05) * 3));

  function pose() {
    const p = now.p, closing = smooth((p - 6.25) / 0.75);
    // A slab the camera has passed rises, faster and faster, until it is out of the window and its shadow is off the stack.
    const lift = Math.max(25, 8 + 16 * view.h / view.places[1].w);
    let y = 0;
    slabs.forEach((slab, i) => {
      if (i) y -= lerp(SHUT, GAP, joints[i].x * (1 - closing));
      const gone = i < 5 ? clamp((p - 1 - i) * 1.35) ** 2 * (1 - closing) : 0;
      slab.position.y = y + gone * lift;
      slab.visible = gone < 1;
      if (!i) return;
      const t = enter(p, i + 1), { group } = layers[i];
      group.visible = t > 0.01;
      group.scale.y = Math.max(0.01, smooth(t * 1.6));
      if (group.visible) layers[i].enter(t);
    });
    floor.position.y = y - THICK - 0.02;
    aim(p, joints[1].x);
    button.press(cap.x);

    // The wire hangs from under the button and lands where each layer starts.
    const i = Math.min(4, Math.floor(Math.max(0, p - 1))), t = smooth(p - 1 - i);
    const a = landings[i], b = landings[Math.min(5, i + 1)];
    wire.visible = p > 1 && p < 6.4;
    // It follows the camera's own up, so it is upright on screen wherever it lands.
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    wire.quaternion.setFromUnitVectors(wire.up, up);
    wire.position.set(lerp(a.x, b.x, t), -GAP * clamp(p - 1, 0, 5) + 0.3, lerp(a.z, b.z, t));
    wire.scale.y = Math.max(0.01, (slabs[0].position.y - THICK / 2 - wire.position.y) * up.y);
    wire.position.addScaledVector(up, wire.scale.y / 2);
    signal.opacity = 1 - smooth((p - 6.05) * 4);
    hoop.position.y = wave.y;
  }

  /* ---------- loop: draws only while something moves ---------- */

  function spring(s, target, k, c, dt) {
    s.v += ((target - s.x) * k - s.v * c) * dt;
    s.x += s.v * dt;
    if (Math.abs(target - s.x) < 0.0008 && Math.abs(s.v) < 0.008) { s.x = target; s.v = 0; return false; }
    return true;
  }

  function tick(t) {
    raf = 0;
    const gap = last ? t - last : 16;
    const dt = clamp(gap / 1000, 0, 0.04);
    last = t;
    // A graphics chip that cannot keep up gets fewer pixels, not fewer frames.
    // (Phones in low power mode run at 30 fps by design, so only slower than that counts.)
    slow = Math.max(0, slow + (gap > 40 ? 1 : -1));
    if (slow > 6 && view.ratio > 1) { quality = Math.max(1, view.ratio - 0.5); slow = 0; api.resize(); }
    let moving = false, tilting = false;
    const follow = (k, rate) => {
      const d = goal[k] - now[k], far = Math.abs(d) > 0.0004;
      now[k] = far ? now[k] + d * (reduced ? 1 : 1 - Math.exp(-dt * rate)) : goal[k];
      return far;
    };
    moving = follow('p', 7.5);
    tilting = [follow('tx', 4), follow('ty', 4)].includes(true);
    if (reduced) {
      cap.x = cap.held ? 0.7 : 0;
      joints.forEach((j) => { j.x = opened || now.p > 0.04 ? 1 : 0; });
    } else {
      // Two half steps keep the stiff button spring stable at 30 fps.
      for (let n = 0; n < 2; n++) moving = spring(cap, cap.held ? 0.7 : cap.rest, 900, 40, dt / 2) || moving;
      if (wave.on) {
        wave.v += 34 * dt; wave.y -= wave.v * dt; moving = true;
        const end = -5 * GAP - THICK;
        hoop.visible = true;
        hoop.material.opacity = clamp((wave.y - end) / 2);
        if (wave.y < end) { wave.on = hoop.visible = false; }
      }
      joints.forEach((j, i) => {
        const struck = !wave.on || wave.y < -i * SHUT + 0.4;
        const want = now.p > 0.04 || (opened && struck) ? 1 : opened && j.x > 0.5 ? 1 : 0;
        moving = spring(j, want, 120, 15, dt) || moving;
      });
    }
    layers.forEach((l, i) => { if (l?.step) moving = l.step(dt, enter(now.p, i + 1)) || moving; });
    if (moving || tilting || dirty) {
      // The light does not follow the tilt, so tilting alone leaves the shadows as they are.
      if (moving || dirty) renderer.shadowMap.needsUpdate = true;
      dirty = false;
      pose();
      renderer.render(scene, camera);
      api.onframe?.();
    }
    if (moving || tilting) request(); else last = 0;
  }
  function request() { if (!raf && awake) { raf = requestAnimationFrame(tick); } }
  const touch = () => { dirty = true; request(); };

  const corner = new THREE.Vector3();
  const onScreen = (x, y, z) => { corner.set(x, y, z).project(camera); return [(corner.x * 0.5 + 0.5) * view.w, (-corner.y * 0.5 + 0.5) * view.h]; };
  const rim = Array.from({ length: 24 }, (_, i) => [Math.cos((i / 12) * Math.PI), Math.sin((i / 12) * Math.PI)]);
  // The half of a slab's outline that faces the camera, round its left, front and right corners.
  const C = SIZE / 2 - ROUND;
  const front = [[-C, C, 135, 90], [C, C, 90, 0], [C, -C, 0, -45]].flatMap(([x, z, from, to]) => Array.from({ length: 7 }, (_, i) => {
    const a = deg(lerp(from, to, i / 6));
    return [x + ROUND * Math.cos(a), z + ROUND * Math.sin(a)];
  }));

  const api = {
    onframe: null,
    get position() { return now.p; },
    get wide() { return view.wide; },
    resize() {
      // At most 8 million pixels, which only very large windows on sharp screens would exceed.
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, quality, Math.sqrt(8e6 / (w * h)));
      if (!w || !h || (w === view.w && h === view.h && ratio === view.ratio)) return;
      Object.assign(view, { w, h, ratio });
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      touch();
    },
    go(p, snap) {
      if (p === goal.p && (!snap || p === now.p)) return;
      goal.p = p;
      if (snap) { now.p = p; joints.forEach((j) => { j.x = opened || p > 0.04 ? 1 : 0; j.v = 0; }); }
      touch();
    },
    tilt(x, y) { if (reduced) return; goal.tx = x; goal.ty = y; request(); },
    fit(places, wide) {
      if (wide === view.wide && JSON.stringify(places) === JSON.stringify(view.places)) return;
      Object.assign(view, { places, wide });
      touch();
    },
    hold(on) { cap.held = on; touch(); },
    hover(on) { cap.rest = on && !reduced ? -0.09 : 0; touch(); },
    nudge() { if (!reduced && !opened) { cap.v += 15; touch(); } },
    fire() {
      opened = true;
      if (!reduced && awake) { Object.assign(wave, { y: 0.1, v: 0, on: true }); joints.forEach((j) => { if (j.x > 0.5) j.v -= 2.4; }); }
      touch();
    },
    trace() { if (!reduced) { platform.replay(); touch(); } },
    showModel(key) { models.show(key, reduced || !models.group.visible); touch(); },
    showKernel(input, tile, us) { kernels.show(input, tile, us, reduced); touch(); },
    showChip(mode) { silicon.show(mode, reduced || !silicon.group.visible); touch(); },
    sleep(on) { if (awake !== on) return; awake = !on; if (awake) touch(); },
    // Where the cap is on screen, so the real <button> can sit exactly on top of it.
    buttonBox() {
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const [r, y] of button.outline) {
        for (const [cx, cz] of rim) {
          const [px, py] = onScreen(cx * r, slabs[0].position.y + y - cap.x, cz * r);
          left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py);
        }
      }
      return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
    },
    // Outline of the sides each slab shows, so that links can lie on them.
    sides: () => slabs.map(({ position: { y } }) => [
      ...front.map(([x, z]) => onScreen(x, y, z)),
      ...front.toReversed().map(([x, z]) => onScreen(x, y - THICK, z)),
    ]),
  };

  // Shaders take a while to compile the first time. This does most of it without holding up the page.
  // Those of the shadow map follow when they are first drawn.
  await renderer.compileAsync(scene, camera);
  return api;
}
