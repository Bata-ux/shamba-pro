import type { Species } from '../types';

export type Box = { x: number; y: number; w: number; h: number };

/** Squarified treemap: every plot gets ground in proportion to its real size. */
export function layout(sizes: number[], w: number, h: number): Box[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  const areas = sizes.map((s) => (s / total) * w * h);
  const out: Box[] = [];
  let box: Box = { x: 0, y: 0, w, h };
  let i = 0;
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0);
    return Math.max((side ** 2 * Math.max(...row)) / s ** 2, s ** 2 / (side ** 2 * Math.min(...row)));
  };
  while (i < areas.length) {
    const side = Math.min(box.w, box.h);
    const row = [areas[i++]];
    while (i < areas.length && worst([...row, areas[i]], side) <= worst(row, side)) row.push(areas[i++]);
    const depth = row.reduce((a, b) => a + b, 0) / side;
    let at = 0;
    for (const a of row) {
      const len = a / depth;
      out.push(box.w >= box.h ? { x: box.x, y: box.y + at, w: depth, h: len } : { x: box.x + at, y: box.y, w: len, h: depth });
      at += len;
    }
    box = box.w >= box.h ? { x: box.x + depth, y: box.y, w: box.w - depth, h: box.h } : { x: box.x, y: box.y + depth, w: box.w, h: box.h - depth };
  }
  return out;
}

/** Which model and photograph stand for this one. */
export const modelOf = (a: { species: Species; breed?: string }) =>
  a.species === 'cattle' && /ankole|nkole|longhorn|sanga/i.test(a.breed ?? '') ? 'ankole' : a.species === 'goat' && /boer/i.test(a.breed ?? '') ? 'boer' : a.species;
