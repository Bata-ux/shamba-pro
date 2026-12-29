import {
  AgXToneMapping, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, FrontSide, Group, HemisphereLight,
  InstancedMesh, MathUtils, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping,
  Scene, ShaderChunk, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer, type Material, type Texture,
} from 'three';
import type { Species } from '../types';
import { asset } from './asset';
import { layout, modelOf } from './layout';
import { far, hash, pasture, PLANTS, seeded, shade } from './plants';

export type ScenePlot = { id: string; acres: number; kind: 'crop' | 'grass' | 'bare'; crop?: string; grown: number; herd: { species: Species; breed?: string }[] };
export type View = 'drone' | 'above';
export type WorldOptions = {
  plots: ScenePlot[]; hour: number; still?: boolean;
  /** farm: the whole farm. plot: one field up close. animal: one animal standing in grass. */
  scope?: 'farm' | 'plot' | 'animal';
  /** Share of the picture's height, from the top, that text covers. */
  headroom?: number;
  onLabels?: (at: Map<string, { x: number; y: number }>) => void;
};

const UP = new Vector3(0, 1, 0);
const clock = { value: 0 };
export const cloud = { value: 1 };

/** Adds wind and drifting cloud shadow to a material. Leaves are lit the same on both sides. */
export function alive<M extends Material>(m: M, sway = 0): M {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock; s.uniforms.uCloud = cloud;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vGround;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 at = vec4(0., 0., 0., 1.);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        ${sway ? `float k = max(position.y, 0.) * ${sway.toFixed(3)};
        transformed.x += k * (sin(uTime * 1.3 + at.x * .17 + at.z * .11) + .4 * sin(uTime * 3.1 + at.x + position.x * 2.));
        transformed.z += k * .6 * cos(uTime * 1.1 + at.z * .19);` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gw = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
        #endif
        vGround = (modelMatrix * gw).xz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uCloud; varying vec2 vGround;')
      .replace('#include <opaque_fragment>', `vec2 q = vGround * .021 + vec2(uTime * .02, uTime * .008);
        float c = sin(q.x + 1.7 * sin(q.y * .9)) * sin(q.y * 1.1 + 1.3 * sin(q.x * .7 + 2.)) + .35 * sin(q.x * 2.7 + q.y * 1.9);
        outgoingLight *= 1. - uCloud * .4 * smoothstep(.25, .85, c);
        outgoingLight = max(vec3(0.), mix(vec3(dot(outgoingLight, vec3(.2126, .7152, .0722))), outgoingLight, 1.32)); outgoingLight = pow(outgoingLight * 1.25, vec3(1.1));
        #include <opaque_fragment>`);
    if (sway) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  m.customProgramCacheKey = () => `alive${sway}`;
  return m;
}

/** The light at each hour. Shadows stay long enough to shape the land, even at noon. */
function lightAt(hour: number) {
  const K: [number, { high: number; turn: number; sun: string; power: number; sky: string; low: string; ground: string; fill: number; cloud: number; expo: number }][] = [
    [0, { high: 48, turn: -40, sun: '#a9c4ff', power: 1.15, sky: '#0a1730', low: '#25405a', ground: '#16241f', fill: 0.75, cloud: 0.4, expo: 1 }],
    [5.4, { high: 40, turn: -60, sun: '#a9c4ff', power: 1.1, sky: '#14264a', low: '#5a5f7c', ground: '#1d2a26', fill: 0.85, cloud: 0.3, expo: 1 }],
    [6.7, { high: 14, turn: -68, sun: '#ffb679', power: 3, sky: '#4a7bab', low: '#f3d3b4', ground: '#4d4a35', fill: 1.4, cloud: 0.4, expo: 1.1 }],
    [9, { high: 36, turn: -52, sun: '#fff0d6', power: 3.7, sky: '#3f86c6', low: '#cfe3ea', ground: '#5d6a40', fill: 1.35, cloud: 0.9, expo: 0.98 }],
    [13, { high: 54, turn: -28, sun: '#fff8ea', power: 3.9, sky: '#357fc4', low: '#c9e0ea', ground: '#66703f', fill: 1.35, cloud: 1, expo: 0.96 }],
    [16, { high: 34, turn: 52, sun: '#ffe7bd', power: 3.8, sky: '#4387bd', low: '#e2e4d6', ground: '#665f3c', fill: 1.3, cloud: 0.9, expo: 0.98 }],
    [18, { high: 15, turn: 64, sun: '#ffb877', power: 3.9, sky: '#5a7fae', low: '#f3cfa6', ground: '#5a4a38', fill: 1.45, cloud: 0.4, expo: 1.12 }],
    [19.1, { high: 22, turn: 60, sun: '#b9b6ff', power: 1.2, sky: '#1c2c57', low: '#9a6d79', ground: '#25272b', fill: 0.95, cloud: 0.2, expo: 1.02 }],
    [20, { high: 44, turn: 40, sun: '#a9c4ff', power: 1.15, sky: '#0a1730', low: '#25405a', ground: '#16241f', fill: 0.75, cloud: 0.4, expo: 1 }],
    [24, { high: 48, turn: -40, sun: '#a9c4ff', power: 1.15, sky: '#0a1730', low: '#25405a', ground: '#16241f', fill: 0.75, cloud: 0.4, expo: 1 }],
  ];
  const i = Math.max(1, K.findIndex(([h]) => h >= hour)), [h0, a] = K[i - 1], [h1, b] = K[i], t = (hour - h0) / (h1 - h0 || 1);
  const n = (k: 'high' | 'turn' | 'power' | 'fill' | 'cloud' | 'expo') => MathUtils.lerp(a[k], b[k], t);
  const c = (k: 'sun' | 'sky' | 'low' | 'ground') => new Color(a[k]).lerp(new Color(b[k]), t);
  return { high: n('high'), turn: n('turn'), power: n('power'), fill: n('fill'), cloud: n('cloud'), expo: n('expo'), sun: c('sun'), sky: c('sky'), low: c('low'), ground: c('ground'), night: hour < 6 || hour > 18.9 };
}

type Packed = { lo: number[]; span: number; p: string; c: string; i: string };
const files = new Map<string, Promise<Record<string, Packed>>>();
function loadHerd(file: string) {
  let f = files.get(file);
  if (!f) files.set(file, (f = fetch(asset(`${file}.json`)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { files.delete(file); throw e; })));
  return f;
}
export function unpack(a: Packed) {
  const raw = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const q = new Uint16Array(raw(a.p).buffer), p = new Float32Array(q.length), rgb = raw(a.c), c = new Float32Array(rgb.length), k = new Color();
  for (let i = 0; i < q.length; i++) p[i] = a.lo[i % 3] + (q[i] / 65535) * a.span;
  for (let i = 0; i < rgb.length; i += 3) { k.setRGB(rgb[i] / 255, rgb[i + 1] / 255, rgb[i + 2] / 255, SRGBColorSpace); k.toArray(c, i); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('color', new BufferAttribute(c, 3));
  g.setIndex(new BufferAttribute(new Uint16Array(raw(a.i).buffer), 1)); g.computeVertexNormals();
  return g;
}
const sizeOf: Partial<Record<Species, number>> = { cattle: 1.55, goat: 1.6, sheep: 1.6, chicken: 1.9, turkey: 1.9, rabbit: 1.9 };

const height = (x: number, z: number, clear: number) => {
  const d = Math.max(0, Math.hypot(x, z * 1.1) - clear), rise = Math.min(1, d / 260);
  return rise * rise * (34 + 24 * Math.sin(x * 0.011 + 1) * Math.cos(z * 0.009) + 12 * Math.sin(x * 0.03 + z * 0.021)) + Math.min(1, d / 60) * 1.6 * Math.sin(x * 0.06) * Math.sin(z * 0.05);
};

/** Neighbours' fields, each its own shade. Returns the tint and how close the hedge is. */
const TINTS = [[0.95, 0.95, 0.9], [0.62, 0.72, 0.6], [1.25, 1.05, 0.85], [0.75, 0.86, 0.6], [1.45, 0.95, 0.85], [0.5, 0.62, 0.52], [1.05, 1.1, 0.8]];
function field(x: number, z: number): [number[], number] {
  const s = 46, gx = Math.floor(x / s), gz = Math.floor(z / s); let a = 1e9, b = 1e9, who = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const h = Math.imul((gx + i) * 73856093 ^ (gz + j) * 19349663, 2654435761) >>> 0, d = Math.hypot((gx + i + (h % 97) / 97) * s - x, (gz + j + ((h >>> 9) % 89) / 89) * s - z);
    if (d < a) { b = a; a = d; who = h >>> 17; } else if (d < b) b = d;
  }
  return [TINTS[who % TINTS.length], b - a];
}

/** Set once this device proves too slow for moving pictures, so later scenes start still. */
let weak = false;

export class World {
  private r: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(34, 1, 2, 1400);
  private farm = new Group();
  private sun = new DirectionalLight();
  private tex: Record<'soil' | 'road' | 'grass' | 'mulch', Texture>;
  private anchors = new Map<string, Vector3>();
  private W = 100; private D = 70; private w = 1; private h = 1;
  private at = { turn: 0, tilt: 1.45, zoom: 1.02 };
  private to = { turn: 0, tilt: 0.5, zoom: 1 };
  private raf = 0; private last = 0; private slow = 0; private stuck = 0; private frames = 0;
  private seen = true; private gone = false; private frozen = false; private dirty = true; private drag: { x: number; turn: number } | null = null;
  private stop: (() => void)[] = [];
  view: View = 'drone';
  ready: Promise<void>;

  constructor(private canvas: HTMLCanvasElement, private o: WorldOptions) {
    const lite = Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency ?? 8) <= 4;
    this.r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.6 : 2));
    this.r.toneMapping = AgXToneMapping;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = PCFShadowMap; this.r.shadowMap.autoUpdate = false;
    const load = new TextureLoader(), waits: Promise<void>[] = [];
    const tex = (name: string) => {
      let t!: Texture;
      waits.push(new Promise((ok, no) => { t = load.load(asset(`${name}.webp`), () => ok(), undefined, no); }));
      t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
      return t;
    };
    this.tex = { soil: tex('soil'), road: tex('road'), grass: tex('grass'), mulch: tex('mulch') };
    this.at.turn = this.to.turn = this.o.scope === 'animal' ? 0.55 : o.scope === 'plot' ? 0.35 : -0.16;
    this.to.tilt = this.tilt();
    if (o.scope === 'animal' || o.still || matchMedia('(prefers-reduced-motion: reduce)').matches) this.at.tilt = this.to.tilt;
    this.frozen = weak || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (weak) { this.at.tilt = this.to.tilt; this.r.setPixelRatio(1); }
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(lite ? 1536 : 2560); this.sun.shadow.radius = 3;
    this.scene.add(this.farm, this.sun, this.sun.target);
    this.resize();
    const first = o.plots.flatMap((p) => p.herd).find((a) => a.species !== 'other');
    const herd = first ? loadHerd(o.scope === 'animal' ? `close-${modelOf(first)}` : 'animals') : Promise.resolve({});
    this.ready = Promise.all([herd, ...waits]).then(([h]) => { if (!this.gone) { this.build(lite ? 0.72 : 1, h); this.loop(0); } });
    this.listen();
  }

  private tilt() { return this.view === 'above' ? 1.5 : this.o.scope === 'animal' ? 0.2 : this.o.scope === 'plot' ? 0.36 : this.w > this.h * 1.2 ? 0.34 : 0.46; }

  private ground(name: 'soil' | 'road' | 'grass' | 'mulch', w: number, d: number, y: number, x = 0, z = 0, scale = 11, tint = '#ffffff', ridge?: { every: number; high: number }) {
    const g = new PlaneGeometry(w, d, 1, ridge ? Math.min(900, Math.ceil(d / ridge.every) * 8) : 1).rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv, tilt = hash(name) % 7;
    for (let i = 0; i < p.count; i++) {
      if (ridge) p.setY(i, Math.cos(((p.getZ(i) + d / 2) / ridge.every) * Math.PI * 2) * -ridge.high);
      uv.setXY(i, (p.getX(i) + x + tilt) / scale, (p.getZ(i) + z) / scale);
    }
    if (ridge) g.computeVertexNormals();
    const m = new Mesh(g, alive(new MeshStandardMaterial({ map: this.tex[name], color: tint, roughness: 1 })));
    m.position.set(x, y, z); m.receiveShadow = true;
    this.farm.add(m);
    return m;
  }

  private many(g: BufferGeometry, mats: Matrix4[], sway: number, r: () => number, vary = 0.16, shadow = true) {
    if (!mats.length) { g.dispose(); return; }
    const m = new InstancedMesh(g, alive(new MeshStandardMaterial({ vertexColors: true, roughness: sway ? 0.86 : 0.9, side: sway ? DoubleSide : FrontSide }), sway), mats.length), c = new Color();
    mats.forEach((x, i) => { m.setMatrixAt(i, x); const l = 1 - vary / 2 + r() * vary; m.setColorAt(i, c.setRGB(l * (1 + (r() - 0.5) * vary * 0.6), l, l * (1 - r() * vary * 0.5))); });
    m.castShadow = shadow; m.receiveShadow = true;
    this.farm.add(m);
  }

  private build(q: number, herd: Record<string, Packed>) {
    const { scope = 'farm' } = this.o, ratio = MathUtils.clamp(this.h / this.w, 0.5, 1.25), area = scope === 'animal' ? 240 : scope === 'plot' ? 900 : 9600;
    this.W = Math.sqrt(area / ratio); this.D = area / this.W;
    const { W, D } = this, gap = scope === 'farm' ? 5.4 : 0, L = lightAt(this.o.hour), clear = Math.max(W, D) * 0.75 + 8;
    const M = (x: number, y: number, z: number, turn: number, s: number, sy = s) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(s, sy, s));

    // The land around the farm, rising into hills.
    const land = new PlaneGeometry(1500, 1500, 210, 210).rotateX(-Math.PI / 2), lp = land.attributes.position, luv = land.attributes.uv, shadeOf = new Float32Array(lp.count * 3);
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i), z = lp.getZ(i); lp.setY(i, height(x, z, clear) - 0.12); luv.setXY(i, x / 17, z / 17);
      const [t, edge] = field(x, z), near = MathUtils.smoothstep(Math.hypot(x, z * 1.1), clear, clear + 40), n = 0.92 + 0.1 * Math.sin(x * 0.21) * Math.sin(z * 0.17);
      for (let k = 0; k < 3; k++) shadeOf[i * 3 + k] = MathUtils.lerp(0.95, t[k] * (edge < 5 ? 0.62 : 1), near) * n;
    }
    land.setAttribute('color', new BufferAttribute(shadeOf, 3)); land.computeVertexNormals();
    const hills = new Mesh(land, alive(new MeshStandardMaterial({ map: this.tex.grass, vertexColors: true, roughness: 1 }))); hills.receiveShadow = true; this.farm.add(hills);

    const r = seeded(77);
    if (scope === 'farm') { this.ground('road', W + 7, D + 7, 0, 0, 0, 13); this.ground('road', 6, 260, -0.03, W * 0.18, D / 2 + 130, 13); }

    const plots = [...this.o.plots].sort((a, b) => b.acres - a.acres || a.id.localeCompare(b.id)), total = plots.reduce((a, p) => a + p.acres, 0) || 1;
    const boxes = layout(plots.map((p) => Math.max(p.acres, total * 0.045, 0.01)), W + gap, D + gap);
    const grass: Matrix4[] = [], posts: Matrix4[] = [], beasts = new Map<string, Matrix4[]>(), trees: Matrix4[] = [];
    plots.forEach((p, i) => {
      const b = boxes[i], w = b.w - gap, d = b.h - gap, x = b.x - (W + gap) / 2 + b.w / 2, z = b.y - (D + gap) / 2 + b.h / 2, pr = seeded(hash(p.id));
      this.anchors.set(p.id, new Vector3(x, p.crop === 'Matooke' || p.crop === 'Avocado' ? 5.4 : 2.6, z));
      if (scope === 'farm') this.ground('grass', w + 2, d + 2, 0.07, x, z, 9);
      if (p.kind === 'grass') {
        if (scope === 'farm') this.ground('grass', w, d, 0.14, x, z, 15, '#dfe8c0');
        const n = (scope === 'farm' ? 0.42 : 4.6) * w * d * q;
        for (let k = 0; k < n; k++) { const grassAt = [x + (pr() - 0.5) * w, z + (pr() - 0.5) * d]; grass.push(M(grassAt[0], 0.1, grassAt[1], pr() * 6, (0.55 + pr() * 0.75) * (scope === 'animal' ? 0.45 + 0.09 * Math.hypot(grassAt[0] - x, grassAt[1] - z) : 1))); }
        if (scope === 'farm') {
          for (let k = 0; k < Math.max(1, (w * d) / 1100); k++) trees.push(M(x + (pr() < 0.5 ? -1 : 1) * (w / 2 - 4), 0, z - d / 2 + 4 + pr() * d * 0.3, pr() * 6, 0.85 + pr() * 0.35));
          const nx = Math.max(2, Math.round(w / 4)), nz = Math.max(2, Math.round(d / 4));
          for (let k = 0; k <= nx; k++) for (const s of [-1, 1]) posts.push(M(x - w / 2 + (w * k) / nx, 0.55, z + (s * d) / 2, 0, 1));
          for (let k = 1; k < nz; k++) for (const s of [-1, 1]) posts.push(M(x + (s * w) / 2, 0.55, z - d / 2 + (d * k) / nz, 0, 1));
          const wire = new MeshStandardMaterial({ color: '#8d8577', roughness: 0.6 });
          for (const y of [0.55, 0.95]) for (const s of [-1, 1]) {
            const a = new Mesh(new BoxGeometry(w, 0.05, 0.05), wire), c = new Mesh(new BoxGeometry(0.05, 0.05, d), wire);
            a.position.set(x, y, z + (s * d) / 2); c.position.set(x + (s * w) / 2, y, z); this.farm.add(a, c);
          }
        }
        const spots: [number, number][] = [];
        p.herd.slice(0, 40).forEach((a) => {
          if (a.species === 'other') return;
          const name = modelOf(a), big = a.species === 'cattle', solo = scope === 'animal';
          let ax = 0, az = 0;
          if (!solo) for (let k = 0; k < 14; k++) { ax = x + (pr() - 0.5) * Math.max(1, w - 9); az = z + (pr() - 0.35) * Math.max(1, d - 9) * 0.85; if (spots.every(([u, v]) => Math.hypot(u - ax, v - az) > (big ? 6 : 2.5))) break; }
          spots.push([ax, az]);
          const key = big && !solo && pr() < 0.6 ? `${name}-graze` : name;
          const list = beasts.get(key) ?? []; beasts.set(key, list);
          list.push(M(ax, 0.1, az, solo ? 0.15 : pr() * 6.3, (sizeOf[a.species] ?? 1.5) * (solo ? (big ? 1 : a.species === 'turkey' ? 2.2 : a.species === 'chicken' || a.species === 'rabbit' ? 3 : 1.7) : big ? 1.25 : 1.6) * (0.94 + pr() * 0.12)));
        });
        return;
      }
      const spec = p.kind === 'crop' ? PLANTS[p.crop!] ?? PLANTS.Other : null;
      const ridge = spec ? (spec.ridge ? { every: spec.row, high: spec.ridge } : undefined) : { every: 1.5, high: 0.2 };
      this.ground(spec?.bed ?? 'soil', w, d, 0.2, x, z, spec?.bed === 'mulch' ? 8 : 10, spec ? '#ffffff' : '#f4e3d6', ridge);
      if (!spec) return;
      const s = 0.3 + 0.7 * Math.min(1, p.grown * 1.15), mats: Matrix4[][] = [[], []], rows = Math.max(1, Math.floor((d - 0.4) / spec.row)), thin = spec.gap > 1.5 ? 1 : q, across = Math.max(1, Math.floor(((w - 0.4) / spec.gap) * thin));
      const wob = spec.gap > 2 ? 0.28 : 0.12;
      for (let a = 0; a < rows; a++) for (let c = 0; c < across; c++) {
        if (pr() < 0.025) continue;
        const px = x - w / 2 + ((c + 0.5 + (spec.gap > 2 && a % 2 ? 0.25 : 0)) * w) / across + (pr() - 0.5) * spec.gap * wob * 2, pz = z - d / 2 + ((a + 0.5) * d) / rows + (pr() - 0.5) * spec.row * wob;
        mats[pr() < 0.5 ? 0 : 1].push(M(px, 0.2 + (spec.ridge ?? 0) * 0.6, pz, pr() * 6.3, s * (0.84 + pr() * 0.32)));
      }
      mats.forEach((m, k) => this.many(spec.make(seeded(hash(p.crop!) + k * 31), p.grown > 0.85), m, spec.gap > 2 ? 0.012 : 0.03, pr));
    });
    this.many(pasture(seeded(5)), grass, 0.09, r, 0.3, scope !== 'farm');
    if (posts.length) this.many(this.painted(new CylinderGeometry(0.11, 0.13, 1.3, 5), '#7a5f45'), posts, 0, r);
    for (const [k, m] of beasts) if (herd[k]) this.many(unpack(herd[k]), m, 0, r, scope === 'animal' ? 0 : 0.14);

    // Homestead, shade trees and the bush beyond.
    if (scope === 'farm') {
      const hx = -W * 0.2, hz = -D / 2 - 15;
      this.home(hx, hz, L.night);
      for (const [a, b] of [[-15, -3], [-12, 5], [13, -5], [17, 2], [4, -10], [-5, -12]]) trees.push(M(hx + a, 0, hz + b, r() * 6, 0.9 + r() * 0.4));
      for (let k = 0; k < 9; k++) { const s = k % 2 ? 1 : -1; trees.push(M(s * (W / 2 + 8 + r() * 14), 0, (r() - 0.6) * D, r() * 6, 0.8 + r() * 0.5)); }
      const bananas: Matrix4[] = []; for (let k = 0; k < 14; k++) bananas.push(M(hx + 24 + (k % 5) * 4 + r(), 0, hz - 5 + Math.floor(k / 5) * 4 + r(), r() * 6, 0.8 + r() * 0.3));
      this.many(PLANTS.Matooke.make(seeded(3), true), bananas, 0.012, r);
    }
    this.many(shade(seeded(8)), trees, 0.006, r, 0.25);
    const bush: Matrix4[] = [];
    for (let k = 0; k < (scope === 'farm' ? 900 : 260) * q; k++) {
      const a = Math.PI + r() * Math.PI, d = clear + (scope === 'farm' ? 24 : 70) + r() ** 0.8 * 360, clump = Math.sin(a * 9) * 14, x = Math.cos(a) * (d + clump), z = Math.sin(a) * (d + clump) * 0.9 + (r() < 0.2 ? 90 : 0);
      if (Math.hypot(x, z) < clear + 14) continue;
      bush.push(M(x, height(x, z, clear) - 0.4, z, r() * 6, 0.7 + r() * 1.1));
    }
    this.many(far(seeded(12), scope === 'farm'), bush, 0, r, 0.35, false);
    this.light(L);
  }

  private painted(g: BufferGeometry, c: string) {
    const n = g.attributes.position.count, k = new Color(c), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) k.toArray(a, i * 3);
    g.setAttribute('color', new BufferAttribute(a, 3));
    return g;
  }

  private home(x: number, z: number, night: boolean) {
    const g = new Group(), add = (geo: BufferGeometry, color: string, px: number, py: number, pz: number, o: { metal?: number; rough?: number; glow?: string } = {}) => {
      const m = new Mesh(geo, alive(new MeshStandardMaterial({ color, roughness: o.rough ?? 0.9, metalness: o.metal ?? 0, side: DoubleSide, ...(o.glow && { emissive: o.glow, emissiveIntensity: night ? 2.4 : 0 }) })));
      m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
    };
    add(new BoxGeometry(11, 3, 6.4), '#d9b48c', 0, 1.5, 0); add(new BoxGeometry(11.1, 0.7, 6.5), '#7b3a24', 0, 0.35, 0);
    // Iron sheets: ridged, and long enough to shade the wall.
    for (const s of [-1, 1]) {
      const roof = new PlaneGeometry(12.6, 4.5, 126, 1).rotateX(-Math.PI / 2), p = roof.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 10) * 0.05);
      roof.computeVertexNormals(); roof.rotateX(s * 0.46);
      add(roof, '#a8482f', 0, 3.75, s * 1.98, { metal: 0.25, rough: 0.5 });
    }
    const gable = new BufferGeometry(); gable.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -3.2, 0, 0, 3.2, 0, 1.6, 0]), 3)); gable.computeVertexNormals();
    add(gable, '#d9b48c', 5.5, 3, 0); add(gable.clone(), '#d9b48c', -5.5, 3, 0);
    add(new BoxGeometry(1.2, 2.2, 0.1), '#3f5d4d', 0, 1.2, 3.25);
    for (const wx of [-3.4, 3.4]) add(new BoxGeometry(1.5, 1.1, 0.1), '#33474c', wx, 1.75, 3.25, { rough: 0.25, glow: '#ffb254' });
    add(new CylinderGeometry(1.25, 1.25, 2.6, 20), '#24282b', 7.6, 2.2, 1.6, { rough: 0.55 }); add(new CylinderGeometry(1.5, 1.6, 0.9, 20), '#8d8272', 7.6, 0.45, 1.6);
    add(new BoxGeometry(6, 2, 4.4), '#8a6a4b', -12, 1, 1); const lean = add(new PlaneGeometry(7.2, 5.6).rotateX(-Math.PI / 2), '#b7bcbc', -12, 2.35, 1, { metal: 0.45, rough: 0.42 }); lean.rotation.x = 0.13;
    g.position.set(x, 0, z); g.rotation.y = 0.12; this.farm.add(g);
    this.ground('road', 34, 13, -0.02, x - 1, z + 4, 13); this.ground('road', 6, 16, -0.015, x, z + 11, 13);
  }

  private light(L: ReturnType<typeof lightAt>) {
    const e = MathUtils.degToRad(L.high), a = MathUtils.degToRad(L.turn * (this.o.scope === 'animal' ? 0.45 : 1)), dir = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e) * (this.o.scope === 'animal' ? 1 : -0.55)).normalize();
    const reach = Math.max(this.W, this.D) * (this.o.scope === 'farm' || !this.o.scope ? 0.72 : 0.9) + 6, c = this.sun.shadow.camera as OrthographicCamera;
    this.sun.position.copy(dir).multiplyScalar(reach * 2.4); this.sun.color = L.sun; this.sun.intensity = L.power;
    Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 5 }); c.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = this.o.scope === 'plot' ? 0.09 : 0.05 * (reach / 70);
    this.scene.add(new HemisphereLight(L.sky.clone().lerp(new Color('#ffffff'), 0.45), L.ground, L.fill));
    const haze = L.low.clone().lerp(L.sky, 0.22);
    this.scene.fog = new Fog(haze, 150, 780); this.scene.background = haze;
    this.r.toneMappingExposure = L.expo; cloud.value = L.cloud * (this.o.scope && this.o.scope !== 'farm' ? 0.4 : 1);
    const sky = new Mesh(new SphereGeometry(1200, 32, 20), new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false, uniforms: { uTime: clock, top: { value: L.sky }, low: { value: haze }, sun: { value: L.sun }, dir: { value: dir }, dim: { value: L.night ? 0.25 : 1 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, dir; uniform float uTime, dim;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(low, top, pow(smoothstep(0., .42, y), .75));
          vec2 p = v.xz / (y + .16) * 1.6 + uTime * .006; float f = n(p)*.5 + n(p*2.1)*.27 + n(p*4.3)*.15 + n(p*8.7)*.08;
          c = mix(c, mix(low, vec3(1.), .55) * (.35 + .65 * dim), smoothstep(.5, .78, f) * smoothstep(.02, .16, y) * .8 * (.25 + .75 * dim));
          c += sun * pow(max(dot(v, dir), 0.), 26.) * .4 * dim;
          gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include'),
    }));
    sky.renderOrder = -1; this.scene.add(sky);
    this.r.shadowMap.needsUpdate = true;
  }

  /** Places the camera so the whole farm just fits below the headroom, from any side. */
  private aim() {
    const { scope = 'farm', headroom = 0 } = this.o, { turn, tilt, zoom } = this.at, flat = MathUtils.smoothstep(tilt, 0.75, 1.4), a = this.w / this.h;
    this.cam.fov = scope === 'farm' ? MathUtils.lerp(a < 1 ? 50 : 42, 28, flat) : 34; this.cam.updateProjectionMatrix();
    const tb = Math.tan(MathUtils.degToRad(this.cam.fov) / 2), tx = tb * a, back = new Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt));
    this.cam.position.set(0, 0, 0); this.cam.up.copy(UP); this.cam.lookAt(back.clone().negate());
    const e = this.cam.matrixWorld.elements; this.cam.updateMatrixWorld();
    const right = new Vector3(e[0], e[1], e[2]), up = new Vector3(e[4], e[5], e[6]), fwd = back.clone().negate();
    if (scope === 'animal') { this.cam.position.copy(back).multiplyScalar((8.6 * Math.max(1, 1.25 / a)) / zoom).add(new Vector3(0, 1.75, 0)); this.cam.updateMatrixWorld(); return; }
    const trim = scope === 'plot' ? 0.72 : MathUtils.lerp(a < 1 ? 0.84 : 0.97, 1.03, flat), hw = (this.W / 2) * trim, hd = (this.D / 2) * MathUtils.lerp(scope === 'plot' ? 0.72 : 0.97, 1.03, flat);
    const tt = tb * (1 - 2 * headroom * (1 - flat)), q = new Vector3();
    let ax = -1e9, bx = 1e9, ay = -1e9, by = 1e9;
    for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) {
      q.set(x, 0, z); const u = q.dot(right), v = q.dot(up), d = q.dot(fwd);
      ax = Math.max(ax, u - tx * d); bx = Math.min(bx, u + tx * d); ay = Math.max(ay, v - tt * d); by = Math.min(by, v + tb * d);
    }
    // Straight down the ground fills the frame; from the side nothing is cut off.
    const fx = (bx - ax) / (2 * tx), fy = (by - ay) / (tt + tb), depth = MathUtils.lerp(Math.min(fx, fy), Math.max(fx, fy), flat);
    const cx = (ax + bx) / 2, spare = by - tb * depth, cy = MathUtils.lerp(spare, (spare + ay + tt * depth) / 2, Math.max(flat, 0.25));
    this.cam.position.set(0, 0, 0).addScaledVector(right, cx).addScaledVector(up, cy).addScaledVector(fwd, depth);
    if (zoom !== 1) { const p = this.cam.position, k = -p.y / fwd.y; p.addScaledVector(fwd, k * (1 - 1 / zoom)); }
    this.cam.updateMatrixWorld();
  }

  private paint() {
    this.aim(); this.r.render(this.scene, this.cam);
    if (this.o.onLabels) {
      const out = new Map<string, { x: number; y: number }>(), v = new Vector3();
      for (const [id, p] of this.anchors) { v.copy(p).project(this.cam); out.set(id, { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h }); }
      this.o.onLabels(out);
    }
  }

  private loop = (now: number) => {
    if (this.gone) return;
    const gap = Math.min(100, now - this.last || 16);
    const moving = Math.abs(this.at.tilt - this.to.tilt) + Math.abs(this.at.turn - this.to.turn) + Math.abs(this.at.zoom - this.to.zoom) > 0.0008;
    if (this.seen && !document.hidden && (this.dirty || moving || (!this.frozen && now - this.last > 30))) {
      if (weak || (this.frozen && matchMedia('(prefers-reduced-motion: reduce)').matches)) Object.assign(this.at, this.to);
      // The first look glides down from straight above.
      const k = 1 - Math.exp(-gap / (this.drag ? 60 : this.frames < 90 ? 520 : 260));
      for (const x of ['turn', 'tilt', 'zoom'] as const) this.at[x] += (this.to[x] - this.at[x]) * k;
      if (!this.frozen) { clock.value += gap / 1000; if (this.o.scope === 'animal' && !this.drag) this.to.turn += gap * 0.00009; }
      const t0 = performance.now();
      this.paint(); this.dirty = false; this.frames++;
      // A phone that struggles gets a sharp still picture instead of a slow film.
      if (this.frames > 4 && !this.frozen) {
        const cost = Math.min(400, Math.max(performance.now() - t0, this.last ? now - this.last - 17 : 0));
        this.slow += cost; this.stuck = cost > 130 ? this.stuck + 1 : 0;
        if (this.stuck === 5) { weak = this.frozen = this.dirty = true; Object.assign(this.at, this.to); }
        if (weak || (this.frames === 40 && this.slow / 36 > 42)) { this.r.setPixelRatio(1); this.r.setSize(this.w, this.h, false); }
        if (this.frames === 80 && this.slow / 76 > 48) this.frozen = true;
      }
      this.last = now;
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private listen() {
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => { c.addEventListener(k, f); this.stop.push(() => c.removeEventListener(k, f)); };
    const io = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.dirty = true; }); io.observe(c); this.stop.push(() => io.disconnect());
    if (this.o.still) return;
    // Sideways turns the farm; up and down still scrolls the page.
    on('pointerdown', (e) => { this.drag = { x: e.clientX, turn: this.to.turn }; c.setPointerCapture(e.pointerId); });
    on('pointermove', (e) => { if (this.drag) { const t = this.drag.turn - ((e.clientX - this.drag.x) / this.w) * 2.4; this.to.turn = this.o.scope === 'animal' ? t : MathUtils.clamp(t, -1.1, 1.1); this.dirty = true; } });
    for (const k of ['pointerup', 'pointercancel'] as const) on(k, () => { this.drag = null; });
  }

  setView(v: View) { this.view = v; this.to.tilt = this.tilt(); this.to.zoom = 1; if (v === 'above') this.to.turn = 0; else this.to.turn = -0.16; this.dirty = true; }
  zoom(by: number) { this.to.zoom = MathUtils.clamp(this.to.zoom * by, 0.8, 2.6); this.dirty = true; }
  turn(by: number) { this.to.turn = MathUtils.clamp(this.to.turn + by, -1.1, 1.1); this.dirty = true; }
  resize() {
    const b = this.canvas.parentElement!.getBoundingClientRect(); if (!b.width || !b.height) return;
    this.w = b.width; this.h = b.height; this.r.setSize(b.width, b.height, false);
    this.cam.aspect = b.width / b.height; this.cam.updateProjectionMatrix(); this.to.tilt = this.tilt(); this.dirty = true;
  }
  dispose() {
    this.gone = true; cancelAnimationFrame(this.raf); this.stop.forEach((f) => f());
    this.scene.traverse((x) => { if (x instanceof Mesh) { x.geometry.dispose(); (x.material as Material).dispose(); if (x instanceof InstancedMesh) x.dispose(); } });
    Object.values(this.tex).forEach((t) => t.dispose()); this.sun.shadow.map?.dispose(); this.r.dispose(); this.r.forceContextLoss();
  }
}
