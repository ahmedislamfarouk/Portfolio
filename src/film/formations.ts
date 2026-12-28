import * as THREE from 'three';
import { lerp, TO_CLOUDS, TO_SEA, TO_SPACE } from './timeline';

/** The shapes the lights fly between. Each is a list of positions and colours. */

type Rgb = readonly [number, number, number];
const COOL: Rgb = [0.78, 0.88, 1];
const WARM: Rgb = [1, 0.9, 0.74];
const GOLD: Rgb = [1, 0.66, 0.24];
const RED: Rgb = [1, 0.13, 0.16];
const BLUE: Rgb = [0.25, 0.5, 1];

export const TALL = 0.9;
export const NAME_Z = -60;

export interface Formation {
  pos: THREE.BufferAttribute;
  tint: THREE.BufferAttribute;
  /** Point size, drift, brightness, pointer push. */
  k: THREE.Vector4;
  at: THREE.Vector3;
  turn?: (time: number, u: number) => [number, number, number];
  scale?: (u: number) => number;
  /** Placed in front of the camera instead of in the world. */
  held?: boolean;
  /** Stands at one of the stops on the globe, when the film clock is about here. */
  stop?: number;
}

export type FormationId =
  | 'sea' | 'name' | 'scatter' | 'swarm' | 'medal' | 'motes' | 'code' | 'glide' | 'work' | 'nightMotes'
  | 'kidney' | 'eye' | 'pages' | 'cloud' | 'voice' | 'orbit' | 'experience' | 'dust' | 'talk';

/** [starts, ends, formation, how far the lights stray on the way]. Entries that start and end together are cuts. */
export const flights: readonly (readonly [number, number, FormationId, number])[] = [
  [0, 0, 'name', 1.5],
  [0.3, 1.5, 'scatter', 7],
  [4.55, 5.5, 'swarm', 9],
  [6.15, 7, 'medal', 3],
  [TO_CLOUDS, TO_CLOUDS, 'motes', 0],
  [10.35, 11.05, 'code', 6],
  [11.45, 12.3, 'motes', 6],
  [15.75, 16.6, 'glide', 5],
  [17.5, 18.2, 'work', 6],
  [18.65, 19.3, 'nightMotes', 7],
  [TO_SPACE, TO_SPACE, 'orbit', 0],
  [26.15, 26.65, 'experience', 5],
  [27, 27.6, 'cloud', 5],
  [28.3, 28.6, 'dust', 4],
  [28.75, 29.25, 'kidney', 3],
  [29.9, 30.4, 'dust', 4],
  [31.45, 31.95, 'pages', 3],
  [32.45, 32.85, 'dust', 3],
  [36.95, 37.45, 'eye', 3],
  [38.1, 38.35, 'dust', 4],
  [38.45, 38.95, 'voice', 3],
  [39.8, 40.2, 'dust', 3],
  [43.1, 43.5, 'dust', 6],
  [TO_SEA, TO_SEA, 'sea', 0],
  [43.85, 44.75, 'talk', 5],
];

/** Evenly scattered points inside drawn words, centred on 0,0 and `width` wide. */
export function wordPoints(lines: string[], width: number, count: number, family: string) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const size = 200;
  const font = `800 ${size}px ${family}`;
  g.font = font;
  const gap = size * 0.98;
  c.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 20;
  c.height = Math.ceil(gap * lines.length + size * 0.2);
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, gap * i + size * 0.92));
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < c.width && y < c.height && data[((y | 0) * c.width + (x | 0)) * 4 + 3] > 128;
  let area = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) area++;
  const step = Math.sqrt(area / count);
  const pts: [number, number][] = [];
  for (let y = 0, row = 0; y < c.height; y += step * 0.87, row++) {
    for (let x = (row % 2) * step * 0.5; x < c.width; x += step) if (inside(x, y)) pts.push([x, y]);
  }
  for (let i = pts.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  const k = width / (c.width - 20);
  return Array.from({ length: count }, (_, i) => {
    const [x, y] = pts[i % pts.length];
    const extra = i >= pts.length ? step * 0.5 : 0;
    return [(x + (Math.random() - 0.5) * extra - c.width / 2) * k, (c.height / 2 - y + (Math.random() - 0.5) * extra) * k] as const;
  });
}

const tints: Record<string, Rgb> = { red: [1, 0.12, 0.18], pearl: [1, 1, 1], carbon: [0.3, 0.52, 1], graphite: [0.55, 0.72, 1], glass: [0.4, 0.8, 1], steel: [1, 1, 1], gunmetal: [0.8, 0.9, 1] };

/** Points spread over the drone, coloured by material, plus the circles its propellers draw. */
function dronePoints(root: THREE.Object3D, count: number, scale: number) {
  const tris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; tint: Rgb }[] = [];
  const area: number[] = [];
  let total = 0;
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    const part = [o.name, o.parent?.name ?? ''].join(' ');
    if (!tints[name] || /board|prop|battery/.test(part)) return;
    const pos = o.geometry.getAttribute('position');
    const index = o.geometry.index!;
    const weight = /camera/.test(part) ? 1.6 : name === 'red' ? 3 : 1;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(o.matrixWorld));
      total += b.clone().sub(a).cross(c.clone().sub(a)).length() * weight;
      area.push(total);
      tris.push({ a, b, c, tint: tints[name] });
    }
  });
  return Array.from({ length: count }, (_, i): [number, number, number, Rgb] => {
    if (i % 5 < 2) {
      const [sx, sz] = [[1, 1], [-1, 1], [1, -1], [-1, -1]][(i / 5 | 0) % 4];
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() < 0.7 ? 0.57 : 0.1 + Math.random() * 0.45;
      return [(sx * 0.85 + Math.cos(a) * r) * scale, 0.16 * scale, (sz * 0.62 + Math.sin(a) * r) * scale, sz > 0 ? RED : [1, 1, 1]];
    }
    const r = Math.random() * total;
    let lo = 0;
    let hi = area.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (area[m] < r) lo = m + 1;
      else hi = m;
    }
    const f = tris[lo];
    let [u, v] = [Math.random(), Math.random()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const p = f.a.clone().addScaledVector(f.b.clone().sub(f.a), u).addScaledVector(f.c.clone().sub(f.a), v).multiplyScalar(scale);
    return [p.x, p.y, p.z, f.tint];
  });
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: readonly T[]) => list[(Math.random() * list.length) | 0];

function kidney(i: number): [number, number, number, Rgb] {
  if (i % 9 === 0) {
    // Artery, vein and ureter leaving the notch
    const t = Math.random();
    const kind = (i / 9) % 3 | 0;
    const a = Math.random() * Math.PI * 2;
    const y = kind === 2 ? -0.5 - t * 5.2 : (kind ? 0.55 : -0.05) + Math.sin(t * 2) * 0.35;
    const x = kind === 2 ? 1.4 + Math.sin(t * 3) * 0.7 : 1.1 + t * 3.6;
    return [x + Math.cos(a) * 0.18, y + Math.sin(a) * 0.18, Math.sin(a * 2) * 0.18, [RED, BLUE, GOLD][kind]];
  }
  const th = rand(-Math.PI, Math.PI);
  const ph = Math.asin(rand(-1, 1));
  const notch = 1 - 0.52 * Math.exp(-((th / 0.62) ** 2));
  const inner = i % 4 === 0 ? rand(0.45, 0.6) : 1;
  const r = 3.6 * notch * inner;
  return [r * Math.cos(th) * Math.cos(ph) * 0.74, r * Math.sin(th) * Math.cos(ph) * 1.02, 1.7 * inner * Math.sin(ph), inner < 1 ? GOLD : Math.random() < 0.75 ? [1, 0.3, 0.3] : [1, 0.62, 0.5]];
}

function eye(i: number): [number, number, number, Rgb] {
  const lid = (x: number, up: number) => up * 2.35 * Math.pow(Math.max(0, 1 - (x / 5) ** 2), 0.85) + 0.25 * (x / 5);
  const w = i % 10;
  if (w < 3) {
    const x = rand(-5, 5);
    const up = Math.random() < 0.62 ? 1 : -1;
    const lash = up > 0 && Math.random() < 0.35 ? rand(0, 0.9) : rand(0, 0.12);
    return [x * (1 + lash * 0.09), lid(x, up) + lash * up, 0, COOL];
  }
  const a = Math.random() * Math.PI * 2;
  if (w < 4) return [Math.cos(a) * 2.05, Math.sin(a) * 2.05, 0.2, BLUE];
  if (w < 5) return [Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.35, GOLD];
  if (w === 5 && i % 3 === 0) return [-0.35 + rand(-0.16, 0.16), 0.42 + rand(-0.16, 0.16), 0.6, [1, 1, 1]];
  const fibre = Math.round(a * 13) / 13 + rand(-0.02, 0.02);
  const r = rand(0.9, 2);
  return [Math.cos(fibre) * r, Math.sin(fibre) * r, 0.3, r < 1.25 ? GOLD : r < 1.6 ? [0.35, 0.85, 1] : BLUE];
}

function pages(i: number): [number, number, number, Rgb] {
  const n = 9;
  const s = i % n;
  const hit = s === 4;
  const [w, h] = [2.5, 3.4];
  const col = (s - 4) * 0.34;
  const z = -Math.abs(s - 4) * 1.5 + (hit ? 1.8 : 0);
  let [x, y] = [rand(-0.5, 0.5) * w, rand(-0.5, 0.5) * h];
  if (Math.random() < 0.42) {
    if (Math.random() < w / (w + h)) y = pick([-0.5, 0.5]) * h;
    else x = pick([-0.5, 0.5]) * w;
  } else {
    const line = (Math.random() * 9) | 0;
    y = h * (0.36 - line * 0.09);
    x = (-0.4 + Math.random() * (line === 0 ? 0.45 : line % 4 === 3 ? 0.55 : 0.8)) * w;
  }
  const spread = hit ? 0 : Math.sign(s - 4) * 1.1;
  return [x * (hit ? 1.25 : 1) + spread + col * 2.6, y * (hit ? 1.25 : 1), z, hit ? GOLD : COOL];
}

function cloud(i: number): [number, number, number, Rgb] {
  const puffs = [[-2.3, 0.5, 1.35], [-0.7, 1.55, 1.9], [1.3, 1.15, 1.6], [2.7, 0.35, 1.15], [0.2, 0.3, 1.5]] as const;
  if (i % 4 === 0) {
    // Services hanging off it, each on its own line
    const s = (i / 4 | 0) % 4;
    const x = -2.7 + s * 1.8;
    const y = -3.1;
    if (Math.random() < 0.32) return [x, rand(y + 0.5, -0.5), 0, s === 1 ? GOLD : BLUE];
    const f = (Math.random() * 3) | 0;
    const q = [rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5)];
    q[f] = pick([-0.5, 0.5]);
    return [x + q[0], y + q[1], q[2], s === 1 ? GOLD : [0.4, 0.7, 1]];
  }
  for (;;) {
    const p = pick(puffs);
    const a = Math.random() * Math.PI * 2;
    const c = rand(-1, 1);
    const s = Math.sqrt(1 - c * c);
    const x = p[0] + p[2] * s * Math.cos(a);
    const y = Math.max(-0.55, p[1] + p[2] * s * Math.sin(a));
    const z = p[2] * c * 0.8;
    if (puffs.some((q) => q !== p && Math.hypot(x - q[0], y - q[1], z / 0.8) < q[2] * 0.96)) continue;
    return [x, y, z, y > 1.6 ? [1, 1, 1] : COOL];
  }
}

/** Speech as ridges of sound, English in blue at the back, Arabic in gold at the front. */
function voice(i: number): [number, number, number, Rgb] {
  const rows = 15;
  const r = i % rows;
  const k = r / (rows - 1);
  const x = ((((i / rows) | 0) * 0.618034) % 1) * 11 - 5.5;
  const word = (at: number, wide: number) => Math.exp(-(((x - at - Math.sin(r * 1.3) * 0.25) / wide) ** 2));
  const says = word(-3, 0.8) + 0.75 * word(-0.7, 0.55) + word(1.5, 0.75) + 0.6 * word(3.7, 0.5);
  const h = says * (0.55 + 0.45 * Math.sin(x * 5.5 + r * 0.8)) * (0.7 + 0.5 * Math.sin(r * 2.1 + x)) * 2.6;
  const c = BLUE.map((v, j) => lerp(v, GOLD[j], k)) as [number, number, number];
  return [x, Math.max(0, h) - 1.5, (k - 0.5) * 7, h > 1.5 ? [1, 0.95, 0.85] : c];
}

export function makeFormations(model: THREE.Object3D, count: number, medalAt: THREE.Vector3) {
  const make = (
    fn: (i: number) => readonly [number, number, number, Rgb?],
    k: [number, number, number, number],
    at: [number, number, number] = [0, 0, 0],
    more: Partial<Formation> = {},
  ): Formation => {
    const pos = new Float32Array(count * 3);
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const [x, y, z, c] = fn(i);
      pos.set([x, y, z], i * 3);
      const t = Math.random();
      tint.set(c ?? COOL.map((v, j) => v * t + WARM[j] * (1 - t)), i * 3);
    }
    return { pos: new THREE.BufferAttribute(pos, 3), tint: new THREE.BufferAttribute(tint, 3), k: new THREE.Vector4(...k), at: new THREE.Vector3(...at), ...more };
  };
  const swarm = dronePoints(model, count, 15);
  const word: [number, number, number, number] = [0.27, 0.08, 0.95, 1];
  const bright: [number, number, number, number] = [0.3, 0.08, 1.7, 1];
  const none = () => [0, 0, 0] as const;
  const list: Record<FormationId, Formation> = {
    sea: make(() => [rand(-75, 75), 0.1, rand(-120, -20)], [0.3, 0.05, 1, 0]),
    name: make(none, bright),
    scatter: make(() => [rand(-95, 95), 1 + Math.pow(Math.random(), 1.6) * 62, rand(-144, -14)], [0.36, 1.2, 0.7, 0]),
    swarm: make((i) => swarm[i], [0.36, 0.08, 1.35, 0], [0, 18.5, -46], {
      scale: () => 0.86,
      turn: (time, u) => [1.05, (u - 4.2) * 0.72 + 2.5 + time * 0.03, 0],
    }),
    medal: make((i) => {
      const a = ((i % 60) / 60) * Math.PI * 2;
      const r = 1.75 + Math.pow(Math.random(), 1.25) * [7.5, 3.2, 5, 3.2][i % 4];
      return [Math.cos(a) * r, Math.sin(a) * r, -1.6 - Math.random() * 0.15, Math.random() < 0.5 ? GOLD : [1, 0.85, 0.55]];
    }, [0.045, 0, 0.7, 0], medalAt.toArray(), { turn: (time) => [0, 0, time * 0.05], scale: (u) => 1 + Math.max(0, u - 8.2) * 0.85 }),
    motes: make(() => [rand(-34, 34), Math.pow(Math.random(), 1.5) * 16 - 0.5, rand(-60, 14)], [0.055, 0.5, 0.9, 0]),
    code: make(none, bright),
    glide: make(() => [rand(-30, 30), Math.pow(Math.random(), 1.4) * 15 - 0.5, rand(-125, 0)], [0.055, 0.6, 0.9, 0]),
    work: make(none, word, [0, 0, -76]),
    nightMotes: make(() => [rand(-30, 60), Math.pow(Math.random(), 1.6) * 16 - 0.5, rand(-150, -92)], [0.05, 0.5, 0.8, 0]),
    kidney: make(kidney, [0.026, 0.006, 1.0, 0], [0, 0.12, 0], { stop: 29.45, scale: () => 0.3, turn: (time) => [0.1, Math.sin(time * 0.4) * 0.5, 0.2] }),
    eye: make(eye, [0.024, 0.005, 1.0, 0], [0, 0, 0], { stop: 37.7, scale: () => 0.36 }),
    pages: make(pages, [0.024, 0.005, 1.0, 0], [0, 0, 0], { stop: 32.2, scale: () => 0.34, turn: (time) => [0.02, 0.5 + Math.sin(time * 0.35) * 0.18, 0] }),
    cloud: make(cloud, [0.025, 0.006, 0.95, 0], [0, 0.1, 0], { stop: 27.95, scale: () => 0.34, turn: (time) => [0.05, Math.sin(time * 0.4) * 0.35, 0] }),
    voice: make(voice, [0.02, 0.004, 0.95, 0], [0, -0.1, 0], { stop: 39.25, scale: () => 0.36, turn: (time) => [0.62, -0.3 + Math.sin(time * 0.3) * 0.2, 0] }),
    orbit: make(() => [rand(-14, 14), rand(-9, 9), rand(-26, -4)], [0.03, 0.12, 0.5, 0], [0, 0, 0], { held: true }),
    experience: make(none, [0.05, 0.015, 0.8, 0], [0, 0, -12], { held: true }),
    dust: make(() => [rand(-16, 16), rand(-10, 10), rand(-30, -4)], [0.018, 0.15, 0.22, 0], [0, 0, 0], { held: true }),
    talk: make(none, bright),
  };
  return list;
}
