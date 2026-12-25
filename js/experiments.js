// The three hands-on parts: the gate, the tile and the chip.
// Each reads measured numbers from data.js and tells the stage what to show.
import { CHIP, COUNTRIES, F1, KERNEL, threads } from './data.js';

const $ = (id) => document.getElementById(id);
const chosen = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
// Text that stays the same is left alone, so that screen readers do not read it out.
const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const PLACES = ['Fastest', 'Second fastest', 'Third fastest', 'Slowest'];
const IMAGES = { '64x64': '64×64', '63x65': '65×63' };   // data.js is height by width, the page is width by height

export function initExperiments() {
  let stage = null;

  /* the gate */
  const scores = {
    merged: 'Average F1-macro of our baseline, the gray columns. All five kinds of behavior are poured into one graph.',
    split: 'Average F1-macro, 0.686 against 0.775 for our baseline. The kinds of behavior an account takes no part in add noise.',
    gated: 'Average F1-macro, 0.952 against 0.775 for our baseline, and higher in all six countries. In the chart, gray is the baseline and red is the gain.',
  };
  function model() {
    // The gaps are what can be trusted, so the large number is the gap to the baseline.
    const key = chosen('model'), gap = F1[key].avg - F1.merged.avg;
    write($('model-score'), gap ? `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(3)}` : F1.merged.avg.toFixed(3));
    write($('model-note'), scores[key]);
    const each = COUNTRIES.map((name, i) => `${name} ${F1.merged.by[i].toFixed(3)}${key === 'merged' ? '' : ` to ${F1[key].by[i].toFixed(3)}`}`).join(', ');
    $('model-chart').setAttribute('aria-label', `The Models layer. One column per country, ${key === 'merged' ? 'our baseline' : 'from our baseline to this version'}: ${each}.`);
    stage?.showModel(key);
  }

  /* the tile */
  const place = (input, tile) => Object.values(KERNEL[input]).sort((a, b) => a - b).indexOf(KERNEL[input][tile]);
  function why(input, tile) {
    const other = input === '64x64' ? '63x65' : '64x64';
    const here = PLACES[place(input, tile)], there = PLACES[place(other, tile)];
    const rank = here === there ? `${here} of four on both images.` : `${here} of four at ${IMAGES[input]}, ${there.toLowerCase()} at ${IMAGES[other]}.`;
    const { idle, tw } = threads(input, tile);
    if (idle) return `${rank} The 65th column needs tiles of its own, so one thread in ${{ 8: 'nine', 16: 'five', 32: 'three' }[tw]} has no output to write.`;
    if (tile === '32x8') return 'Fastest of four at 64×64 by only 0.2 µs, slowest at 65×63. Two tiles cover the 64 columns exactly, so every thread has output to write.';
    if (tile === '8x8') return `${rank} Every thread has output to write, so wasted threads are not the whole story. That is why I measure.`;
    return `${rank} Every thread has output to write.`;
  }
  function kernel() {
    const input = chosen('input'), tile = chosen('tile'), times = KERNEL[input];
    for (const label of $('tile-choice').querySelectorAll('label')) {
      const us = times[label.querySelector('input').value];
      label.style.setProperty('--v', us / 90);
      label.querySelector('b').textContent = `${us.toFixed(1)} µs`;
    }
    write($('kernel-note'), why(input, tile));
    stage?.showKernel(input, tile, times[tile]);
  }

  /* the chip */
  function chip() {
    const mode = chosen('chip'), c = CHIP[mode];
    const text = { bits: `${c.bits} bits`, correct: `${c.correct} of 10`, cycles: `${Math.round(c.cycles / 1e6)} million`, share: `${c.share}%` };
    $('chip-gain').hidden = mode === 'small';
    for (const dd of $('chip-spec').querySelectorAll('dd')) write(dd, text[dd.dataset.k]);
    stage?.showChip(mode);
  }

  $('model-choice').addEventListener('change', model);
  $('input-choice').addEventListener('change', kernel);
  $('tile-choice').addEventListener('change', kernel);
  $('chip-choice').addEventListener('change', chip);

  return {
    // Without the stage each picture shows one fixed choice, so the page offers no other.
    connect(next) {
      stage = next;
      for (const id of ['model-choice', 'input-choice', 'chip-choice']) $(id).hidden = !stage;
      $('tile-choice').disabled = !stage;
      if (!stage) for (const input of document.querySelectorAll('.choice input')) input.checked = input.defaultChecked;
      model(); kernel(); chip();
    },
  };
}
