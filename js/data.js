// Every number the page and the 3D stage share, as measured.

export const LAYERS = [
  { name: 'Interface', where: 'NCU App, UnHinge' },
  { name: 'Services', where: 'Garmin' },
  { name: 'Platform', where: 'Garmin' },
  { name: 'Models', where: 'NCU, beBit TECH' },
  { name: 'Kernels', where: 'Columbia' },
  { name: 'Silicon', where: 'Columbia' },
];

// Zero-shot F1-macro on the country the model never saw in training.
export const COUNTRIES = ['China', 'Iran', 'UAE', 'Cuba', 'Russia', 'Venezuela'];
export const F1 = {
  merged: { avg: 0.775, by: [0.603, 0.706, 0.880, 0.856, 0.836, 0.768] },
  split: { avg: 0.686, by: [0.510, 0.671, 0.817, 0.619, 0.767, 0.733] },
  gated: { avg: 0.952, by: [0.837, 0.998, 0.993, 0.888, 1.000, 0.998] },
};

// Median time of the shared-memory kernel on a Tesla V100, in microseconds.
// Tiles are width by height. Inputs are height by width.
export const KERNEL = {
  '64x64': { '8x8': 68.978, '16x8': 64.450, '16x16': 67.060, '32x8': 64.273 },
  '63x65': { '8x8': 74.058, '16x8': 76.288, '16x16': 78.219, '32x8': 88.598 },
};
const pair = (s) => s.split('x').map(Number);

// CUDA launches whole tiles, so a tile that hangs over the edge still costs threads.
// 64 by 64 is 4,096 pixels and 63 by 65 is 4,095.
export function threads(input, tile) {
  const [h, w] = pair(input), [tw, th] = pair(tile);
  const cols = Math.ceil(w / tw) * tw, rows = Math.ceil(h / th) * th;
  return { h, w, tw, th, cols, rows, idle: cols * rows - h * w };
}

// Tile maps as [name, column, row].
export const CHIP = {
  small: {
    tiles: [['MEM', 0, 0], ['CPU', 1, 0], ['FFN', 0, 1], ['I/O', 1, 1]],
    correct: 8, cycles: 728397232, share: 24.6, bits: 6,
  },
  fast: {
    tiles: [['MEM', 0, 0], ['CPU', 1, 0], ['I/O', 2, 0], ['FFN', 0, 1], ['ATTN', 1, 1], ['ELT', 2, 1]],
    correct: 10, cycles: 244011148, share: 47.6, bits: 9,
  },
};
