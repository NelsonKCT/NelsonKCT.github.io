// The red button. A real <button> lies over the 3D cap, so mouse, touch and
// keyboard all work. Each press is timed with the browser's own clock and the
// numbers are shown on the page. Nothing is stored or sent.

const button = document.getElementById('press');
const status = document.getElementById('press-status');
const note = document.querySelector('[data-press-note]');
const trace = document.getElementById('trace');
const again = document.getElementById('trace-press');
const links = [...document.querySelectorAll('#layers a')];
const copy = document.getElementById('copy');
const email = copy.previousElementSibling;   // the address, as printed on the page

// The cap in the still pictures: how far from the centre and how large, as a share of the width.
const CAP = { y: -0.146, w: 0.277, h: 0.155 };

const ms = (v) => (v < 0.05 ? 'under\u00a00.1\u00a0ms' : `${v < 10 ? v.toFixed(1) : Math.round(v)}\u00a0ms`);

// The browser keeps its own record of a press, up to the moment the screen changes.
// It rounds to 8 ms and leaves out anything under 16 ms, which comes back as 0 here.
// Where there is no such record, the answer is null.
function onScreen(event) {
  if (!event.isTrusted || !globalThis.PerformanceObserver?.supportedEntryTypes?.includes('event')) return null;
  return new Promise((done) => {
    const records = new PerformanceObserver((list) => {
      const own = list.getEntries().find((e) => e.name === event.type && Math.abs(e.startTime - event.timeStamp) < 1);
      if (own) finish(own.duration);
    });
    const finish = (duration) => { records.disconnect(); done(duration); };
    records.observe({ type: 'event', durationThreshold: 16 });
    // Chrome holds the record back until the finger or the key is up again.
    const release = { pointerdown: 'pointerup', keydown: 'keyup' }[event.type];
    const wait = () => setTimeout(finish, 300, 0);
    if (release) addEventListener(release, wait, { once: true }); else wait();
  });
}

export function initPress() {
  let stage = null;
  let fired = false;
  let closing = false;
  const line = { top: status.textContent, end: '' };   // what stands above the button at either end

  function speak() {
    // On phones the line belongs to the first screen and stays there.
    const words = closing && stage.wide ? line.end : line.top;
    if (status.textContent !== words) status.textContent = words;
  }

  // At the end of the page the same button writes an email.
  function turn(end) {
    closing = end;
    line.end = '';   // what was said at the last visit no longer holds
    button.setAttribute('aria-label', closing ? 'Email Nelson' : 'Press the button');
    if (closing) button.removeAttribute('aria-describedby'); else button.setAttribute('aria-describedby', status.id);
    speak();
  }

  // Answers one contact, and times the answer.
  function down(event) {
    // timeStamp is when the system registered the press, before any script ran.
    const heard = performance.now(), pressed = event.timeStamp > 0 && event.timeStamp <= heard ? event.timeStamp : heard;
    stage?.hold(true);
    const handled = performance.now();
    const frame = new Promise((done) => {
      requestAnimationFrame((start) => {
        // A message posted here arrives once the browser has handed the frame over.
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => done({ drawing: Math.max(handled, start), handed: performance.now() });
        port2.postMessage(0);
      });
    });
    return Promise.all([frame, onScreen(event)]).then(([{ drawing, handed }, shown]) => ({ pressed, handled, drawing, handed, shown }));
  }

  function up() {
    stage?.hold(false);
  }

  function write() {
    // Not everyone has a mail app set up, so the address is copied as well.
    copyAddress().then((copied) => { line.end = `${copied ? 'Address copied.\n' : ''}Opening your mail app.`; speak(); });
    location.href = email.href;
  }

  function report({ pressed, handled, drawing, handed, shown }) {
    // No record means under 16 ms, unless the hand-over alone took longer than that.
    const known = shown > 0 || (shown === 0 && handed - pressed < 16);
    const end = Math.max(handed, pressed + (shown ?? 0)), total = end - pressed;
    const time = shown ? `about\u00a0${shown}\u00a0ms` : known ? 'under\u00a016\u00a0ms' : ms(total);
    const result = `${known ? 'on screen' : 'ready'} in ${time}`;
    line.top = `That ${known ? 'took' : 'was ready in'} ${time}.\nScroll to follow it.`;
    speak();
    const verdict = total <= 100 ? `Yours was ${result}.` : `Yours took ${time}, which is slower than I would like.`;
    note.textContent = `A press should land before you lift your finger. ${verdict} Here are three apps I built, two of them with a team.`;
    const rows = trace.querySelectorAll('li');
    [[pressed, handled], [handled, drawing], [drawing, handed], [handed, end]].forEach(([from, to], i) => {
      const bar = rows[i].querySelector('i'), took = rows[i].querySelector('b');
      if (i < 3 || shown) {
        bar.style.setProperty('--at', (from - pressed) / total);
        bar.style.setProperty('--len', (to - from) / total);
        took.textContent = ms(to - from);
      } else {
        bar.removeAttribute('style');
        took.textContent = known ? `under ${Math.ceil(16 - total)} ms` : 'not recorded';
      }
    });
    trace.querySelector('small').textContent = known
      ? 'Timed by your browser, which rounds the total to the nearest 8 ms. Nothing was sent anywhere.'
      : 'Timed by your browser until it hands the frame over. Your screen adds a frame or two. Nothing was sent anywhere.';
    trace.querySelector('h3').textContent = `Your press, ${result}`;
    again.textContent = 'Press again';
  }

  // Pointer and keyboard are timed from the moment of contact, and count once the click
  // follows, so a swipe that starts on the button does not. Screen readers and voice
  // control send a click with no contact before it, which is timed by itself.
  function listen(el, clicked) {
    let press = null;
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) press = down(e); });
    el.addEventListener('pointercancel', () => { press = null; });
    el.addEventListener('keydown', (e) => {
      if (e.repeat && e.key === 'Enter') e.preventDefault();   // held down is still one press
      else if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) press = down(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) el.addEventListener(type, up);
    el.addEventListener('click', (e) => {
      if (!press) { press = down(e); setTimeout(up, 120); }
      clicked(press);
      press = null;
    });
  }
  listen(button, (press) => {
    if (closing) { write(); return; }
    press.then(report);
    fired = true;
    stage?.fire();
  });
  // The trace panel has its own way in, for anyone who scrolled past the button.
  listen(again, (press) => { press.then(report); stage?.trace(); });
  button.addEventListener('pointerenter', () => stage?.hover(true));
  button.addEventListener('pointerleave', () => stage?.hover(false));
  // It is fixed to the window, so the browser cannot bring it into view by itself.
  button.addEventListener('focus', () => {
    const { bottom } = button.getBoundingClientRect();
    if (button.matches(':focus-visible') && bottom > innerHeight) scrollBy({ top: bottom - innerHeight + 24 });
  });

  function cover({ x, y, w, h }) {
    Object.assign(button.style, { visibility: 'visible', width: `${w}px`, height: `${h}px`, transform: `translate(${x - w / 2}px, ${y - h / 2}px)` });
    status.style.visibility = 'visible';
    status.style.setProperty('--x', `${x}px`);
    status.style.setProperty('--y', `${y - h / 2}px`);
  }

  // Without the 3D stage the button lies on the still picture instead.
  function placeOnPicture() {
    const { left, top, width } = document.querySelector('.hero .window').getBoundingClientRect();
    status.style.opacity = 1;
    for (const a of links) a.style.visibility = 'hidden';
    cover({ x: left + width / 2, y: top + scrollY + (0.5 + CAP.y) * width, w: CAP.w * width, h: CAP.h * width });
  }

  function placeOnStage() {
    const { position: p, wide } = stage, end = p > 6.8;
    if (end !== closing) turn(end);
    if (p < 1.35 || end) cover(stage.buttonBox()); else button.style.visibility = 'hidden';
    status.style.opacity = closing || p < (wide ? 0.3 : 0.02) ? 1 : 0;   // on phones the block moves up into it
    // The block doubles as a menu while all of it is in view.
    const menu = wide && (p < 0.3 || p > 6.95);
    if (menu) stage.sides().forEach((side, i) => { links[i].style.clipPath = `polygon(${side.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`)})`; });
    for (const a of links) a.style.visibility = menu ? 'visible' : 'hidden';
  }

  return {
    place: placeOnPicture,
    connect(next) {
      if (stage) stage.onframe = null;
      stage = next;
      if (!stage) { turn(false); placeOnPicture(); return; }
      stage.onframe = placeOnStage;
      placeOnStage();
      if (fired) { stage.fire(); return; }
      // One small dip shows that the button is live.
      setTimeout(() => { if (scrollY < 40) stage?.nudge(); }, 1600);
    },
  };
}

async function copyAddress() {
  const copied = await navigator.clipboard.writeText(email.textContent).then(() => true, () => false);
  if (!copied) getSelection().selectAllChildren(email);
  copy.textContent = copied ? 'Copied' : 'Selected';
  setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
  return copied;
}
copy.addEventListener('click', copyAddress);
