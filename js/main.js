// Page behaviour: which layer is in view, and the stage behind it.
// The page is complete with still pictures. The 3D stage takes over once it is ready.
import { initPress } from './press.js';
import { initExperiments } from './experiments.js';

const root = document.documentElement;
const canvas = document.getElementById('stage');
const bar = document.querySelector('.bar');
const sections = [...document.querySelectorAll('main > section')];
const stops = sections.filter((el) => el.dataset.stop);
const windows = [...document.querySelectorAll('.window')];   // where the picture of each stop shows
const sheet = document.getElementById('experience');
const LAST = stops.length - 1;
const wide = matchMedia('(min-width: 860px)');   // the same line as in css/style.css
const calm = matchMedia('(prefers-reduced-motion: reduce)'), reduced = calm.matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const press = initPress();
const experiments = initExperiments();
let stage = null;
let anchors = [];    // wide: scroll position at which each layer is squarely in view
let pictures = [];   // centre and size of each window, measured from the top of the page
let reading = null;  // the section at the top of the window, where it lies, and how much of it has gone by

function measure() {
  const max = root.scrollHeight - innerHeight;
  anchors = stops.map((el) => clamp(el.offsetTop + (el.offsetHeight - innerHeight) / 2, 0, max));
  pictures = windows.map((el, i) => {
    const { left, top, width: w, height: h } = el.getBoundingClientRect(), s = stops[i].getBoundingClientRect();
    return { x: left + w / 2, y: top + scrollY + h / 2, w, h, off: top + h / 2 - s.top - s.height / 2 };
  });
  update();
  if (!stage) press.place();
}

// Position along the stack, from 0 at the top to 7 at the end.
function position() {
  if (!wide.matches) {
    // Each layer arrives while its window rolls in. The stack closes behind the white sheet.
    const arrived = ({ y }) => clamp((1.15 * innerHeight - (y - scrollY)) / (0.5 * innerHeight));
    return pictures.slice(1, LAST).reduce((p, picture) => p + arrived(picture), 0) + clamp(1 - (sheet.offsetTop - scrollY) / (0.5 * innerHeight));
  }
  // Each layer holds still while it is being read, and the camera travels in between.
  let i = 0;
  while (i < LAST - 1 && scrollY >= anchors[i + 1]) i++;
  const gap = Math.max(1, anchors[i + 1] - anchors[i]), hold = i ? gap * 0.24 : 0;
  return i + clamp((scrollY - anchors[i] - hold) / (gap - hold - gap * 0.2));
}

// How far down the window the centre of picture i belongs right now.
function level(i) {
  const { y, h, off } = pictures[i], now = y - scrollY;
  if (i === LAST) return Math.min(now, 2 * innerHeight);   // comes in with its section
  if (wide.matches) return i ? innerHeight / 2 + off : y;   // stays put while its layer is read
  return i ? Math.max(bar.offsetHeight + h / 2, now) : now;   // moves with the text, a layer stops under the bar
}

function update() {
  const p = position(), el = sections.findLast((s) => s.offsetTop <= scrollY + 1) ?? sections[0];
  reading = { el, top: el.offsetTop, height: el.offsetHeight, at: (scrollY - el.offsetTop) / el.offsetHeight };
  const r = sheet.getBoundingClientRect(), under = bar.offsetHeight;
  // Narrow: the tone turns with the text. Wide: with the camera.
  document.body.dataset.stop = !wide.matches && p < LAST - 0.5 ? stops.findLastIndex((s) => s.offsetTop <= scrollY + 0.55 * innerHeight) : Math.round(p);
  document.body.classList.toggle('on-sheet', r.top < under && r.bottom > under);
  if (!stage) return;
  stage.fit(pictures.map(({ x, w }, i) => ({ x, y: level(i), w })), wide.matches);
  // Nothing is drawn while only text or the white sheet is in view.
  stage.sleep(wide.matches ? r.top <= 0 && r.bottom >= innerHeight : ![stops[0], ...windows.slice(1, LAST), stops[LAST]].some((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    return top < innerHeight && bottom > under;
  }));
  stage.go(reduced ? Math.round(p) : p, reduced);
}

// Puts the reader back where they were, if the layout has changed around them.
function returnTo({ el, top, height, at }) {
  if (scrollY > 0 && (el.offsetTop !== top || el.offsetHeight !== height)) scrollTo({ top: el.offsetTop + at * el.offsetHeight, behavior: 'instant' });
}

addEventListener('scroll', update, { passive: true });
addEventListener('resize', () => {
  returnTo(reading);
  stage?.resize();
  measure();
});
// A window that moves to a sharper screen keeps its size, so only the pixel ratio tells.
(function follow() {
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { stage?.resize(); follow(); }, { once: true });
})();
calm.addEventListener('change', () => location.reload());
new ResizeObserver(measure).observe(document.querySelector('main'));
measure();   // the observer keeps quiet while the page is in a background tab

// The lettering on the slabs needs its font. If that is slow or blocked, the stage starts with the fallback.
const FONT = '"Special Gothic Expanded One"';
const fonts = document.getElementById('fonts');
const lettering = Promise.race([
  new Promise((done) => { if (fonts.sheet) done(); else fonts.addEventListener('load', done); })
    .then(() => document.fonts.load(`40px ${FONT}`, 'Interface')).catch(() => {}),
  new Promise((done) => { setTimeout(done, 2500); }),
]);

// Hands the page over to the stage, or back to the still pictures.
function use(next) {
  const place = reading;
  stage = next;
  root.classList.toggle('stage-on', !!stage);
  if (!stage) root.classList.remove('live');
  experiments.connect(stage);
  returnTo(place);
  measure();
  press.connect(stage);
}

async function start() {
  const [{ createStage }] = await Promise.all([import('./stage/index.js'), lettering]);
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; if (stage) { stage.sleep(true); use(null); } });
  const made = await createStage(canvas, { font: `${FONT}, "Arial Black", sans-serif`, reduced });
  if (lost) return;
  made.resize();
  made.go(Math.round(position()), true);
  use(made);
  // The stage has drawn by the time this runs, so the still picture can hand over to it.
  await new Promise(requestAnimationFrame);
  root.classList.toggle('live', !!stage);

  if (!reduced && matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => stage?.tilt(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });
  }
  if (new URLSearchParams(location.search).has('debug')) window.stage = made;
}
// Without WebGL, or where it would crawl in software, the still pictures stay.
start()
  .catch((error) => { console.warn('3D stage unavailable, keeping the still pictures.', error); if (stage) use(null); })
  .then(() => document.fonts.ready).then(() => { root.classList.add('settled'); });
