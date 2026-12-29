import { BufferAttribute, BufferGeometry, Color } from 'three';

/** Every plant is grown here from leaves and stems, so the app carries no heavy model files. */
type V = [number, number, number];
export type Rand = () => number;
export const seeded = (s: number): Rand => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const cache = new Map<string, Color>();
const col = (h: string) => { let c = cache.get(h); if (!c) cache.set(h, (c = new Color(h))); return c; };
const norm = ([x, y, z]: V): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

class Builder {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = [];
  vert(p: V, n: V, a: string, b = a, mix = 0, light = 1) {
    const x = col(a), y = col(b);
    this.p.push(...p); this.n.push(...norm(n));
    this.c.push((x.r + (y.r - x.r) * mix) * light, (x.g + (y.g - x.g) * mix) * light, (x.b + (y.b - x.b) * mix) * light);
    return this.p.length / 3 - 1;
  }
  tri(...v: number[]) { this.i.push(...v); }
  done() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(this.i);
    return g;
  }

  stem(from: V, to: V, r0: number, r1: number, a: string, b = a, sides = 6) {
    const rows = [from, to].map((q, k) => Array.from({ length: sides }, (_, s) => {
      const t = (s / sides) * Math.PI * 2, r = k ? r1 : r0;
      return this.vert([q[0] + Math.cos(t) * r, q[1], q[2] + Math.sin(t) * r], [Math.cos(t), 0.15, Math.sin(t)], a, b, k, k ? 1 : 0.6);
    }));
    for (let s = 0; s < sides; s++) { const e = (s + 1) % sides; this.tri(rows[0][s], rows[1][s], rows[0][e], rows[0][e], rows[1][s], rows[1][e]); }
  }

  /** One long leaf: leaves the stem at `rise`, bends over by `droop`, folds along its rib by `fold`. */
  leaf(at: V, turn: number, o: { len: number; wide: number; rise: number; droop: number; segs?: number; a: string; b: string; rib?: string; fold?: number; tear?: number; blunt?: number; dark?: number }, r: Rand) {
    const segs = o.segs ?? 5, cx = Math.cos(turn), cz = Math.sin(turn), rib = o.rib ?? o.b;
    let [x, y, z] = at, pitch = o.rise;
    const step = o.len / segs, rows: number[][] = [];
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, up: V = [-Math.sin(pitch) * cx, Math.cos(pitch), -Math.sin(pitch) * cz];
      const shape = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), o.blunt ?? 0.7);
      const w = [0, 1].map(() => (o.wide / 2) * (k === segs ? 0.12 : shape) * (o.tear && k % 2 ? 1 - r() * o.tear : 1));
      const lift = -(o.fold ?? 0.25), light = (o.dark ?? 0.55) + (1 - (o.dark ?? 0.55)) * Math.min(1, t * 2.2);
      const side = (s: number, ww: number): V => [x - cz * s * ww + up[0] * ww * lift, y + up[1] * ww * lift, z + cx * s * ww + up[2] * ww * lift];
      const n = (s: number): V => [up[0] - cz * s * 0.45, up[1] + 0.25, up[2] + cx * s * 0.45];
      rows.push([this.vert(side(-1, w[0]), n(-1), o.a, o.b, t, light * 0.92), this.vert([x, y, z], up, rib, o.b, t * 0.6, light), this.vert(side(1, w[1]), n(1), o.a, o.b, t, light * 1.04)]);
      x += Math.cos(pitch) * cx * step; y += Math.sin(pitch) * step; z += Math.cos(pitch) * cz * step;
      pitch -= (o.droop / segs) * (0.5 + t);
    }
    for (let k = 0; k < segs; k++) for (let s = 0; s < 2; s++) { const [a, b] = [rows[k], rows[k + 1]]; this.tri(a[s], b[s], a[s + 1], a[s + 1], b[s], b[s + 1]); }
  }

  /** A leafy mass: single leaves over a rounded shape, dark inside and bright where the sky reaches. */
  canopy(at: V, size: V, count: number, leaf: number, a: string, b: string, r: Rand) {
    for (let k = 0; k < count; k++) {
      const u = r() * 1.75 - 0.75, th = r() * Math.PI * 2, s = Math.sqrt(Math.max(0, 1 - u * u)), depth = 0.62 + r() * 0.42;
      const d: V = [s * Math.cos(th), u, s * Math.sin(th)];
      const c: V = [at[0] + d[0] * size[0] * depth, at[1] + d[1] * size[1] * depth, at[2] + d[2] * size[2] * depth];
      const n = norm([d[0], d[1] + 0.45, d[2]]), light = (0.34 + 0.66 * (depth - 0.62) / 0.42) * (0.62 + 0.38 * (u + 0.75) / 1.75);
      const yaw = r() * Math.PI * 2, tilt = norm([d[0] * 0.8 + Math.cos(yaw) * 0.5, d[1] + 0.35, d[2] * 0.8 + Math.sin(yaw) * 0.5]);
      const e = norm([Math.cos(yaw) - tilt[0] * 0.5, -0.25, Math.sin(yaw) - tilt[2] * 0.5]);
      const f = norm([tilt[1] * e[2] - tilt[2] * e[1], tilt[2] * e[0] - tilt[0] * e[2], tilt[0] * e[1] - tilt[1] * e[0]]);
      const L = leaf * (0.7 + r() * 0.6), mix = r(), q = (i: number, j: number): V => [c[0] + e[0] * L * i + f[0] * L * j, c[1] + e[1] * L * i + f[1] * L * j, c[2] + e[2] * L * i + f[2] * L * j];
      const v = [q(-0.6, 0), q(0, 0.34), q(0.7, 0), q(0, -0.34)].map((x, i) => this.vert(x, n, a, b, mix, light * (i === 2 ? 1.12 : 1)));
      this.tri(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
  }
  ball(at: V, size: number, a: string, light = 1) {
    const d: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const v = d.map((q) => this.vert([at[0] + q[0] * size, at[1] + q[1] * size, at[2] + q[2] * size], q, a, a, 0, light * (0.8 + q[1] * 0.25)));
    for (const [x, y, z] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) this.tri(v[x], v[z], v[y]);
  }
}

const TAU = Math.PI * 2;

function banana(r: Rand, ripe: boolean) {
  const b = new Builder(), h = 2.5 + r() * 0.6;
  b.stem([0, 0, 0], [0.08, h, 0], 0.3, 0.17, '#6d6a35', '#9aa552', 7);
  const n = 9, off = r() * TAU;
  for (let k = 0; k < n; k++) {
    const age = k / n;
    b.leaf([0.08, h - age * 0.25, 0], off + k * 2.4, { len: 3 + r() * 0.8, wide: 0.95 + r() * 0.2, rise: 1.25 - age * 0.75, droop: 1.35 + age * 0.75, segs: 7, a: '#336a1a', b: age > 0.7 ? '#7f9430' : '#5c9a2a', rib: '#a9c05c', fold: 0.3, tear: 0.35, blunt: 0.42, dark: 0.7 }, r);
  }
  for (let k = 0; k < 2; k++) b.leaf([0, h * 0.8, 0], r() * TAU, { len: 2, wide: 0.5, rise: -0.5, droop: 1.6, segs: 4, a: '#7b5c33', b: '#9a7a48', rib: '#a98d5c', tear: 0.3 }, r);
  b.leaf([0.5, 0, 0.35], 0.6, { len: 1.6, wide: 0.45, rise: 1.3, droop: 0.9, segs: 4, a: '#5a9630', b: '#86ba45', rib: '#c6d374' }, r);
  if (ripe) {
    const t = off + 0.7, x = Math.cos(t) * 0.55, z = Math.sin(t) * 0.55;
    b.stem([x * 0.4, h, z * 0.4], [x, h - 0.45, z], 0.07, 0.07, '#7f9440');
    for (let q = 0; q < 5; q++) for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + q; b.leaf([x, h - 0.5 - q * 0.22, z], a, { len: 0.42, wide: 0.2, rise: 0.1, droop: -1.3, segs: 2, a: '#6f9a34', b: '#9dbb4c', fold: -0.5, dark: 0.7 }, r); }
  }
  return b.done();
}
function bush(r: Rand, o: { r: number; h: number; trunk: number; a: string; b: string; leaves: number; leaf: number; fruit?: string }, ripe: boolean) {
  const b = new Builder();
  b.stem([0, 0, 0], [0, o.trunk + o.h * 0.6, 0], 0.09 * o.r + 0.04, 0.05, '#5b4632', '#7a6045');
  if (o.trunk > 0.8) for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + r(), d = o.r * 0.42;
    b.canopy([Math.cos(a) * d, o.trunk + o.h * (0.7 + r() * 0.35), Math.sin(a) * d], [o.r * 0.68, o.h * 0.6, o.r * 0.68], o.leaves / 4, o.leaf, o.a, o.b, r);
  } else b.canopy([0, o.trunk + o.h * 0.55, 0], [o.r, o.h * 0.62, o.r], o.leaves, o.leaf, o.a, o.b, r);
  if (ripe && o.fruit) for (let k = 0; k < 22; k++) { const a = r() * TAU, u = r() * 0.9 - 0.2, s = Math.sqrt(1 - u * u); b.ball([Math.cos(a) * s * o.r * 0.95, o.trunk + o.h * (0.55 + u * 0.55), Math.sin(a) * s * o.r * 0.95], o.r * 0.06, o.fruit); }
  return b.done();
}
function stalk(r: Rand, o: { h: number; leaves: number; len: number; wide: number; a: string; b: string; head?: string; dry?: string; stems?: number }, ripe: boolean) {
  const b = new Builder(), A = ripe && o.dry ? o.dry : o.a, B = ripe && o.dry ? '#e2cc7a' : o.b;
  for (let s = 0; s < (o.stems ?? 1); s++) {
    const x = s ? (r() - 0.5) * 0.35 : 0, z = s ? (r() - 0.5) * 0.35 : 0, off = r() * TAU, lean = (r() - 0.5) * 0.25;
    b.stem([x, 0, z], [x + lean, o.h, z], 0.05, 0.025, A, B, 4);
    for (let k = 0; k < o.leaves; k++) b.leaf([x + lean * (k / o.leaves), o.h * (0.15 + 0.75 * (k / o.leaves)), z], off + k * 2.7 + r() * 0.4, { len: o.len * (0.8 + r() * 0.4) * (1 - 0.35 * (k / o.leaves)), wide: o.wide, rise: 0.95, droop: 1.9, segs: 4, a: A, b: B, rib: B, dark: 0.6 }, r);
    if (o.head && ripe !== undefined) for (let k = 0; k < 5; k++) b.leaf([x + lean, o.h * 0.97, z], k * 1.26 + off, { len: o.h * 0.22, wide: 0.07, rise: 1.3 - r() * 0.4, droop: 0.4, segs: 2, a: o.head, b: o.head, dark: 1 }, r);
    if (ripe && o.leaves > 5) b.leaf([x + lean * 0.5, o.h * 0.45, z], off, { len: 0.5, wide: 0.22, rise: 1.1, droop: 0, segs: 2, a: '#b9b45a', b: '#e6d284', fold: -0.4, dark: 1 }, r);
  }
  return b.done();
}
function tuft(r: Rand, o: { blades: number; h: number; wide: number; spread: number; a: string; b: string; droop?: number }) {
  const b = new Builder();
  for (let k = 0; k < o.blades; k++) {
    const t = r() * TAU, d = r() * o.spread;
    b.leaf([Math.cos(t) * d, 0, Math.sin(t) * d], t + (r() - 0.5), { len: o.h * (0.6 + r() * 0.6), wide: o.wide, rise: 1.45 - r() * 0.5, droop: o.droop ?? 1.1, segs: 3, a: o.a, b: o.b, dark: 0.45 }, r);
  }
  return b.done();
}
function rosette(r: Rand, a: string, c: string, heart?: string) {
  const b = new Builder();
  for (let k = 0; k < 11; k++) b.leaf([0, 0.05, 0], k * 2.4, { len: 0.62 - (k / 11) * 0.2, wide: 0.52, rise: 0.25 + (k / 11) * 0.9, droop: 0.3, segs: 3, a, b: c, rib: '#dfeccb', blunt: 0.4, fold: -0.35, dark: 0.6 }, r);
  if (heart) b.ball([0, 0.26, 0], 0.24, heart);
  return b.done();
}

type Spec = { gap: number; row: number; bed?: 'mulch' | 'soil'; ridge?: number; make: (r: Rand, ripe: boolean) => BufferGeometry };
/** `row` is the space between rows and `gap` the space along one, in scene units. */
export const PLANTS: Record<string, Spec> = {
  Matooke: { row: 3.9, gap: 3.5, bed: 'mulch', make: banana },
  Coffee: { row: 2.9, gap: 2.35, bed: 'mulch', make: (r, x) => bush(r, { r: 1.05, h: 1.7, trunk: 0.15, a: '#23501a', b: '#4d842c', leaves: 170, leaf: 0.34, fruit: '#b3261e' }, x) },
  Avocado: { row: 7, gap: 6.5, make: (r, x) => bush(r, { r: 2.3, h: 2.6, trunk: 1.2, a: '#24501f', b: '#5b8f36', leaves: 420, leaf: 0.46, fruit: '#4a5d27' }, x) },
  Cassava: { row: 2.2, gap: 1.9, ridge: 0.2, make: (r) => bush(r, { r: 0.85, h: 0.9, trunk: 0.8, a: '#447a2c', b: '#86b14c', leaves: 90, leaf: 0.36 }, false) },
  Maize: { row: 1.5, gap: 0.75, ridge: 0.14, make: (r, x) => stalk(r, { h: 3, leaves: 9, len: 1.75, wide: 0.26, a: '#4d8a2a', b: '#93bf45', head: '#d9c078', dry: '#b99a4a' }, x) },
  Sorghum: { row: 1.7, gap: 0.95, ridge: 0.12, make: (r, x) => stalk(r, { h: 2.4, leaves: 6, len: 1.1, wide: 0.14, a: '#5b8a30', b: '#9dbb52', head: '#8a3b1f' }, x) },
  Millet: { row: 1.2, gap: 0.8, ridge: 0.1, make: (r, x) => stalk(r, { h: 1.3, leaves: 4, len: 0.8, wide: 0.09, a: '#6b9438', b: '#b0c25c', head: '#b98a3e', dry: '#c2a34e', stems: 2 }, x) },
  Rice: { row: 1, gap: 0.85, make: (r, x) => tuft(r, { blades: 16, h: 1.1, wide: 0.07, spread: 0.16, a: x ? '#a99838' : '#5a9a36', b: x ? '#e3cd72' : '#a8d25a' }) },
  'Napier grass': { row: 1.7, gap: 1.35, make: (r) => tuft(r, { blades: 28, h: 2.9, wide: 0.15, spread: 0.36, a: '#4b8428', b: '#a3cc4f', droop: 1.5 }) },
  Onions: { row: 0.95, gap: 0.62, ridge: 0.1, make: (r) => tuft(r, { blades: 9, h: 0.8, wide: 0.06, spread: 0.07, a: '#5f9660', b: '#9fc79a', droop: 0.5 }) },
  Beans: { row: 1.35, gap: 0.95, ridge: 0.13, make: (r) => bush(r, { r: 0.52, h: 0.6, trunk: 0.02, a: '#3d7a28', b: '#84b944', leaves: 46, leaf: 0.3 }, false) },
  Groundnuts: { row: 1.3, gap: 0.9, ridge: 0.13, make: (r) => bush(r, { r: 0.5, h: 0.42, trunk: 0.02, a: '#4b7f2b', b: '#a2c04f', leaves: 54, leaf: 0.2, fruit: '#efc33a' }, true) },
  'Sweet potato': { row: 1.7, gap: 0.95, ridge: 0.34, make: (r) => bush(r, { r: 0.72, h: 0.36, trunk: 0.06, a: '#2f6b32', b: '#6aa348', leaves: 50, leaf: 0.3 }, false) },
  'Irish potato': { row: 1.6, gap: 1, ridge: 0.3, make: (r) => bush(r, { r: 0.55, h: 0.6, trunk: 0.05, a: '#34702c', b: '#74a844', leaves: 52, leaf: 0.27, fruit: '#efe9f7' }, true) },
  Tomatoes: { row: 1.7, gap: 1.1, ridge: 0.18, make: (r, x) => bush(r, { r: 0.52, h: 1.2, trunk: 0.05, a: '#2f6a28', b: '#6fa040', leaves: 74, leaf: 0.27, fruit: '#d8321f' }, x) },
  Cabbage: { row: 1.35, gap: 1.15, ridge: 0.13, make: (r) => rosette(r, '#5f9a6c', '#a9cfa0', '#c4dfaa') },
  Other: { row: 1.5, gap: 1.05, ridge: 0.14, make: (r) => bush(r, { r: 0.55, h: 0.7, trunk: 0.03, a: '#3d7a2c', b: '#88b84a', leaves: 50, leaf: 0.3 }, false) },
};
export const pasture = (r: Rand) => tuft(r, { blades: 9, h: 0.62, wide: 0.06, spread: 0.3, a: '#4e7d28', b: '#9cc04a', droop: 1.2 });
export const shade = (r: Rand) => bush(r, { r: 2.9, h: 2.9, trunk: 2, a: '#25491c', b: '#618a34', leaves: 460, leaf: 0.52 }, false);
export const far = (r: Rand, small: boolean) => bush(r, { r: 3.6, h: 4, trunk: 1, a: '#1d3f1d', b: '#4a7430', leaves: small ? 72 : 260, leaf: small ? 1.75 : 0.95 }, false);
