// What stands on each slab. Models, Kernels and Silicon are drawn from the numbers in data.js.
// Red marks the part Nelson built. Everything else is gray.
import * as THREE from 'three';
import { COUNTRIES, F1, CHIP, threads } from '../data.js';
import { RED, box, clamp, easeOut, gloss, lerp, lettering, matte, smooth, solid, turned } from './parts.js';

const redMatte = matte(RED, 0.5);
const redGloss = gloss(RED);

/* 1 Interface: the button. */
const CAP = [[0, 1.86], [1.0, 1.82], [1.8, 1.69], [2.36, 1.47], [2.66, 1.18], [2.76, 0.84], [2.78, 0.4], [2.78, -0.3]];   // radius, height
export function buildButton() {
  const group = new THREE.Group();
  const ring = solid(
    turned([[0, 0.3], [2.92, 0.3], [2.98, 0.5], [3.42, 0.5], [3.52, 0.38], [3.52, 0]]),
    new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.35 }),
  );
  const cap = solid(turned(CAP, { dome: true }), redGloss);
  group.add(ring, cap);
  return { group, outline: CAP.slice(1, -1), press(depth) { cap.position.y = -depth; } };
}

/* 2 Services: three monoliths split in two; the rules engine rises between them. */
export function buildServices() {
  const group = new THREE.Group();
  const pairs = [[-2.95, -2.95], [2.95, -2.95], [-2.95, 2.95]].map(([x, z]) => {
    const back = solid(box(1.5, 2.6, 2.7, 0.12), matte('#dcdcd9'));
    const front = solid(box(0.95, 2.6, 2.7, 0.12), matte('#f4f4f1'));
    back.position.y = front.position.y = 1.3;
    const pair = new THREE.Group();
    pair.position.set(x, 0, z);
    pair.add(back, front);
    group.add(pair);
    return { back, front };
  });
  const engine = solid(box(2.6, 2, 2.6, 0.18), redGloss);
  group.add(engine);
  return {
    group,
    enter(t) {
      pairs.forEach(({ back, front }, i) => {
        const k = smooth(t * 1.6 - i * 0.22);
        back.position.x = -0.5 - k * 0.3;
        front.position.x = 0.74 + k * 0.46;
      });
      engine.position.y = lerp(-1.1, 1, easeOut(t * 1.4 - 0.4));
    },
  };
}

/* 3 Platform: nine services, one trace through all of them. */
export function buildPlatform() {
  const group = new THREE.Group();
  const order = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const PITCH = 2.95, H = 0.95, Y = H + 0.16;
  const at = ([x, z], y) => new THREE.Vector3(x * PITCH, y, z * PITCH);
  const blocks = order.map((c) => {
    const m = solid(box(1.8, H, 1.8, 0.14), matte('#e6e6e3'));
    m.position.copy(at(c, H / 2));
    group.add(m);
    return m;
  });
  const path = new THREE.CurvePath();
  order.slice(1).forEach((c, i) => path.add(new THREE.LineCurve3(at(order[i], Y), at(c, Y))));
  const line = solid(new THREE.TubeGeometry(path, 320, 0.11, 10), redMatte);
  const dots = order.map((c) => {
    const m = solid(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 40), redMatte);
    m.position.copy(at(c, H + 0.1));
    group.add(m);
    return m;
  });
  group.add(line);
  const count = line.geometry.index.count;
  let run = 1;   // a press on this layer sends the trace through once more
  return {
    group,
    replay() { run = 0; },
    step(dt) { if (run >= 1) return false; run = Math.min(1, run + dt * 0.9); return true; },
    enter(t) {
      const k = Math.min(run, clamp(t * 1.25 - 0.2));
      line.geometry.setDrawRange(0, Math.floor((count * k) / 60) * 60);
      dots.forEach((d, i) => { d.scale.setScalar(Math.max(0.001, easeOut((k * 8 - i + 0.6) * 1.4))); });
      blocks.forEach((b, i) => { b.position.y = H / 2 - 0.05 * Math.max(0, 1 - Math.abs(k * 8 - i)); });
    },
  };
}

/* 4 Models: F1 on each unseen country. Gray is the merged-graph baseline, red is what the gate adds. */
export function buildModels({ renderer, font }) {
  const group = new THREE.Group();
  const H = 4.3, W = 1.06;
  const unit = box(W, 1, W, 0.05);
  const state = { from: F1.gated.by, to: F1.gated.by, t: 1 };
  const cols = COUNTRIES.map((name, i) => {
    const x = (i - 2.5) * 1.5;
    const base = solid(unit, matte('#d2d2cf'));
    const gain = solid(unit, redMatte);
    base.position.set(x, 0, -0.2);
    gain.position.set(x, 0, -0.2);
    const tag = lettering(name, { height: 0.46, color: '#ffffff', font, renderer });
    tag.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    tag.position.set(x, 0.014, 0.75 + tag.userData.w / 2);
    group.add(base, gain, tag);
    return { base, gain, floor: F1.merged.by[i] };
  });
  const value = (i) => lerp(state.from[i], state.to[i], smooth(state.t * 1.6 - i * 0.1));
  const height = (m, y, h) => { m.visible = h > 0.012; m.scale.y = Math.max(0.012, h); m.position.y = y + h / 2; };
  function draw(enter) {
    cols.forEach(({ base, gain, floor }, i) => {
      const grow = easeOut(enter * 1.8 - i * 0.1);
      const v = value(i), low = Math.min(floor, v) * H * grow;
      height(base, 0, low);
      height(gain, low, Math.max(0, v - floor) * H * grow);
    });
  }
  return {
    group,
    start: { x: cols[0].base.position.x, z: cols[0].base.position.z },
    enter: draw,
    show(key, instant) { state.from = cols.map((_, i) => value(i)); state.to = F1[key].by; state.t = instant ? 1 : 0; },
    step(dt, enter) { if (state.t >= 1) return false; state.t = Math.min(1, state.t + dt * 1.3); draw(enter); return true; },
  };
}

/* 5 Kernels: one cell per CUDA thread. Threads with no output to write lie flat and gray. */
export function buildKernels() {
  const group = new THREE.Group();
  const CELL = 0.0925, SEAM = 0.06, MAX = 96 * 64;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), MAX);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  const color = { wait: new THREE.Color('#77777c'), hot: new THREE.Color(RED), done: new THREE.Color('#ecece9') };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const run = { grid: threads('64x64', '32x8'), t: 1, speed: 1, replay: false };
  const start = { x: 0, z: 0 };   // centre of the first tile, where the signal lands

  function draw() {
    const { h, w, tw, th, cols, rows } = run.grid;
    const nx = cols / tw, ny = rows / th;
    // The image stays put and full size; surplus tiles hang over its right and lower edge.
    const x0 = -(64 * CELL + (64 / tw - 1) * SEAM) / 2 - (cols > 64 ? 1.3 : 0);
    const z0 = -(rows * CELL + (ny - 1) * SEAM) / 2;
    start.x = x0 + (tw * CELL) / 2;
    start.z = z0 + (th * CELL) / 2;
    let n = 0;
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const tx = Math.floor(k / tw), ty = Math.floor(r / th);
        const works = r < h && k < w;
        // Tiles are launched in order, and most of them run side by side.
        const heat = clamp((run.t - ((ty * nx + tx) / (nx * ny)) * 0.55) / 0.45);
        const pulse = heat > 0 && heat < 1 ? Math.sin(heat * Math.PI) : 0;
        const tall = works ? 0.42 + pulse * 0.9 : 0.09;
        p.set(x0 + (k + 0.5) * CELL + tx * SEAM, tall / 2, z0 + (r + 0.5) * CELL + ty * SEAM);
        s.set(CELL * 0.86, tall, CELL * 0.86);
        mesh.setMatrixAt(n, m4.compose(p, q, s));
        if (!works) c.copy(color.wait);
        else if (heat < 0.5) c.copy(color.wait).lerp(color.hot, heat * 2);
        else c.copy(color.hot).lerp(color.done, heat * 2 - 1);
        mesh.setColorAt(n++, c);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  draw();
  return {
    group,
    start,
    enter() {},
    // Playback time is proportional to the measured time, slowed down 24,000 times.
    show(input, tile, us, instant) { Object.assign(run, { grid: threads(input, tile), t: instant ? 1 : 0, speed: 1e6 / (us * 24000), replay: !instant }); draw(); },
    // Starts when the layer has arrived, and is wound back once it is out of sight.
    step(dt, seen) {
      if (seen === 0 && run.replay && run.t > 0) { run.t = 0; draw(); }
      if (seen < 0.9 || run.t >= 1) return false;
      run.t = Math.min(1, run.t + dt * run.speed);
      draw();
      return true;
    },
  };
}

/* 6 Silicon: the tile map of the chip. Only FFN is Nelson's. */
export function buildSilicon({ renderer, font }) {
  const group = new THREE.Group();
  const TILE = 2.74, STEP = 2.98;
  const place = (mode, name) => {
    const list = CHIP[mode].tiles, hit = list.find((t) => t[0] === name);
    const cols = Math.max(...list.map((t) => t[1])) + 1;
    return hit && { x: (hit[1] - (cols - 1) / 2) * STEP, z: (hit[2] - 0.5) * STEP };
  };
  const tiles = CHIP.fast.tiles.map(([name]) => {
    const g = new THREE.Group();
    const body = solid(box(TILE, 0.55, TILE, 0.09), name === 'FFN' ? redGloss : matte('#46464b', 0.45));
    body.position.y = 0.275;
    const tag = lettering(name, { height: 0.62, color: '#ffffff', font, renderer });
    tag.rotation.x = -Math.PI / 2;
    tag.position.set(-TILE / 2 + 0.26 + tag.userData.w / 2, 0.562, TILE / 2 - 0.5);
    g.add(body, tag);
    group.add(g);
    return { name, g, small: place('small', name), fast: place('fast', name) };
  });
  const state = { mix: 1, goal: 1 };
  function draw() {
    const m = state.mix;
    tiles.forEach(({ g, small, fast }) => {
      if (small) {
        const moves = small.x !== fast.x || small.z !== fast.z;
        g.position.set(lerp(small.x, fast.x, smooth(m)), moves ? Math.sin(m * Math.PI) * 0.8 : 0, lerp(small.z, fast.z, smooth(m)));
      } else {
        g.visible = m > 0.02;
        g.position.set(fast.x, (1 - easeOut(m)) * 6, fast.z);
      }
    });
  }
  draw();
  const ffn = tiles.find((t) => t.name === 'FFN').g;
  return {
    group,
    target: ffn.position,
    enter() {},
    show(mode, instant) { state.goal = mode === 'fast' ? 1 : 0; if (instant) { state.mix = state.goal; draw(); } },
    step(dt) {
      const d = state.goal - state.mix;
      if (Math.abs(d) < 0.001) return false;
      state.mix += Math.sign(d) * Math.min(Math.abs(d), dt * 1.7);
      draw();
      return true;
    },
  };
}
