/**
 * Draws the seamless aerial picture of each crop used by the simple map (public/farm/tiles).
 * Every plant near an edge is drawn again on the opposite side, so the tiles repeat without a seam.
 */
import { AgXToneMapping, Color, DirectionalLight, DoubleSide, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer, type BufferGeometry } from 'three';
import { alive, cloud, unpack } from '../lib/scene/world';
import { hash, pasture, PLANTS, seeded } from '../lib/scene/plants';

const SIDE = 24;
/** Shown green: these only turn gold in the last days before harvest. */
const DRIES = ['Maize', 'Millet', 'Rice'];
cloud.value = 0;
export async function drawTile(name: string, young: boolean, px = 384): Promise<string> {
  const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new Scene(), cam = new OrthographicCamera(-SIDE / 2, SIDE / 2, SIDE / 2, -SIDE / 2, 1, 100), rand = seeded(hash(name));
  r.setSize(px, px, false); r.toneMapping = AgXToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true;
  cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  const sun = new DirectionalLight('#fff3dc', 4.4), c = sun.shadow.camera as OrthographicCamera; sun.position.set(-24, 44, -16); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048);
  Object.assign(c, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
  scene.add(sun, new HemisphereLight('#cfe2f5', '#6a6a40', 1.5));
  const spec = PLANTS[name], bed = name === 'grass' ? 'grass' : name === 'road' ? 'road' : spec?.bed ?? 'soil';
  const map = await new TextureLoader().loadAsync(`/farm/${bed}.webp`); map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; map.repeat.setScalar(2 * (SIDE * 3) / SIDE);
  const rows = spec ? Math.round(SIDE / spec.row) : 16, across = spec ? Math.round(SIDE / spec.gap) : 0, every = SIDE / rows, ridge = spec ? spec.ridge ?? 0 : name === 'bare' ? 0.2 : 0;
  const land = new PlaneGeometry(SIDE * 3, SIDE * 3, 1, rows * 30).rotateX(-Math.PI / 2), p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.cos(((p.getZ(i) + SIDE * 1.5) / every) * Math.PI * 2) * -ridge);
  land.computeVertexNormals();
  const ground = new Mesh(land, alive(new MeshStandardMaterial({ map, roughness: 1 }))); ground.receiveShadow = true; scene.add(ground);
  const put = (g: BufferGeometry, at: [number, number, number, number][]) => {
    const all = at.flatMap((a) => [-SIDE, 0, SIDE].flatMap((x) => [-SIDE, 0, SIDE].map((z) => [a[0] + x, a[1] + z, a[2], a[3]]))).filter(([x, z]) => Math.abs(x) < SIDE && Math.abs(z) < SIDE);
    const m = new InstancedMesh(g, alive(new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: DoubleSide }), 0.00001), all.length);
    all.forEach(([x, z, t, s], i) => { m.setMatrixAt(i, new Matrix4().compose(new Vector3(x, ridge * 0.6, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t), new Vector3(s, s, s))); m.setColorAt(i, new Color().setScalar(0.9 + ((t * 7919) % 1) * 0.2)); });
    m.castShadow = m.receiveShadow = true; scene.add(m);
  };
  if (spec) {
    const sets: [number, number, number, number][][] = [[], []], s = young ? 0.55 : 1;
    for (let a = 0; a < rows; a++) for (let k = 0; k < across; k++) sets[rand() < 0.5 ? 0 : 1].push([((k + 0.5 + (spec.gap > 2 && a % 2 ? 0.25 : 0)) / across - 0.5) * SIDE + (rand() - 0.5) * spec.gap * 0.3, ((a + 0.5) / rows - 0.5) * SIDE + (rand() - 0.5) * spec.row * 0.15, rand() * 6.3, s * (0.84 + rand() * 0.32)]);
    sets.forEach((x, i) => put(spec.make(seeded(hash(name) + i * 31), !young && !DRIES.includes(name)), x));
  } else if (name === 'grass') put(pasture(seeded(5)), Array.from({ length: 330 }, () => [(rand() - 0.5) * SIDE, (rand() - 0.5) * SIDE, rand() * 6.3, 0.5 + rand() * 0.8]));
  r.render(scene, cam);
  const out = document.createElement('canvas'), g = out.getContext('2d')!; out.width = out.height = px;
  g.filter = 'saturate(1.12) contrast(1.04)'; g.drawImage(r.domElement, 0, 0);
  const url = out.toDataURL('image/webp', 0.72);
  r.dispose(); r.forceContextLoss();
  return url;
}
/** Each animal seen from straight above, facing right, on a clear background. */
export async function drawAnimal(name: string, px = 96): Promise<string> {
  const g = unpack((await (await fetch('/farm/animals.json')).json())[name]); g.computeBoundingBox();
  const b = g.boundingBox!, half = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 + 0.02, mid = (b.min.x + b.max.x) / 2;
  const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new Scene(), cam = new OrthographicCamera(-half, half, half, -half, 0.1, 50), sun = new DirectionalLight('#fff3dc', 3.6);
  r.setSize(px, px, false); r.toneMapping = AgXToneMapping; sun.position.set(-3, 6, -3);
  cam.position.set(mid, 20, 0); cam.up.set(0, 0, -1); cam.lookAt(mid, 0, 0);
  scene.add(sun, new HemisphereLight('#cfe2f5', '#6a6a40', 1.8), new Mesh(g, alive(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))));
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/webp', 0.85);
  r.dispose(); r.forceContextLoss();
  return url;
}
/** Each animal from the front quarter on a clear background, for lists and cards. */
export async function drawPortrait(name: string, px = 320): Promise<string> {
  const g = unpack((await (await fetch(`/farm/close-${name}.json`)).json())[name]); g.computeBoundingSphere();
  const s = g.boundingSphere!, r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new Scene(), cam = new OrthographicCamera(-s.radius, s.radius, s.radius, -s.radius, 0.1, 50), sun = new DirectionalLight('#fff3dc', 4);
  r.setSize(px, px, false); r.toneMapping = AgXToneMapping; r.toneMappingExposure = 1.15;
  const to = s.center; cam.position.set(to.x + 5, to.y + 2.2, to.z + 8); cam.lookAt(to);
  sun.position.set(to.x + 3, to.y + 7, to.z + 7); sun.target.position.copy(to);
  scene.add(sun, sun.target, new HemisphereLight('#dfeaf5', '#8a8a60', 1.9), new Mesh(g, alive(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))));
  r.render(scene, cam);
  // Trim to the animal, then centre it.
  const w = document.createElement('canvas'), c = w.getContext('2d', { willReadFrequently: true })!; w.width = w.height = px; c.drawImage(r.domElement, 0, 0);
  const a = c.getImageData(0, 0, px, px).data; let x0 = px, x1 = 0, y0 = px, y1 = 0;
  for (let i = 0; i < px * px; i++) if (a[i * 4 + 3] > 20) { const x = i % px, y = Math.floor(i / px); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = (px * 0.94) / Math.max(x1 - x0, y1 - y0), out = document.createElement('canvas'), o = out.getContext('2d')!; out.width = out.height = px;
  o.filter = 'saturate(1.2) contrast(1.06)'; o.imageSmoothingQuality = 'high'; o.drawImage(w, x0, y0, x1 - x0, y1 - y0, (px - (x1 - x0) * k) / 2, (px - (y1 - y0) * k) / 2, (x1 - x0) * k, (y1 - y0) * k);
  const url = out.toDataURL('image/webp', 0.86);
  r.dispose(); r.forceContextLoss();
  return url;
}
export const ANIMALS = ['cattle', 'ankole', 'goat', 'sheep', 'pig', 'chicken', 'rabbit'];
export const TILES = [...Object.keys(PLANTS), 'grass', 'bare', 'road'];
