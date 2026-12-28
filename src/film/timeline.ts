/** The film's clock is scroll. One unit is a bit less than one screen of scrolling. Everything is a pure function
 *  of it, so scrolling back, jumping and reloading halfway all land on the same frame. */

export const END = 45.2;

/** The film has three sets. Clouds hide each cut. */
export const TO_CLOUDS = 10.3;
export const TO_SPACE = 26;
export const TO_SEA = 43.7;

/** When each caption is on screen. */
export const captions = {
  open: [-1, 0.55],
  lens: [3.75, 4.8],
  swarm: [5.15, 6.15],
  medal: [7.05, 8.15],
  more: [8.75, 9.5],
  langs: [12.05, 13.35],
  stack: [13.8, 15.5],
  skyvision: [19.1, 20.7],
  scan: [21.6, 23.2],
  partners: [23.85, 24.85],
  bsc: [27.55, 28.3],
  kidney: [29, 29.85],
  poster: [30.35, 31.25],
  search: [31.85, 33.45],
  repo: [33.85, 34.8],
  cart: [35.6, 36.9],
  gaze: [37.3, 38.1],
  speech: [38.75, 39.75],
  soup: [40.25, 41.65],
  now: [42.15, 43.05],
  contact: [44.45, 99],
} as const satisfies Record<string, readonly [number, number]>;

export type CaptionId = keyof typeof captions;

/** Where the menu lands. */
export const chapters = { medals: 7.6, code: 11.2, work: 18.35, experience: 26.8, contact: END } as const;

/** Frames worth stopping on, used when motion is reduced. */
export const STILLS = [
  0, 1.95, 4.3, 5.95, 7.6, 9.2, 11.2, 12.8, 14.6, 18.35, 20, 23, 24.5, 26.8, 28, 29.5, 31, 32.2, 33.2, 34.4, 36.5, 37.8, 39.5, 41.2, 42.8,
  END,
];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (u: number, a: number, b: number) => {
  const t = clamp((u - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Up between a and b, back down between c and d. */
export const hump = (u: number, a: number, b: number, c: number, d: number) => ramp(u, a, b) * (1 - ramp(u, c, d));

type Key<T> = readonly [number, T];

function segment<T>(keys: readonly Key<T>[], u: number): [T, T, number] {
  if (u <= keys[0][0]) return [keys[0][1], keys[0][1], 0];
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) return [keys[i - 1][1], keys[i][1], ramp(u, keys[i - 1][0], keys[i][0])];
  }
  const last = keys[keys.length - 1][1];
  return [last, last, 0];
}

export function track(u: number, keys: readonly Key<number>[]) {
  const [a, b, t] = segment(keys, u);
  return lerp(a, b, t);
}

export interface Shot {
  /** Camera position. */
  at: [number, number, number];
  /** Point it looks at. */
  to: [number, number, number];
  fov: number;
  /** World width that must stay in frame at the target. Tall screens back off until it fits. */
  wide: number;
  /** The same for tall screens, when they lay the subject out differently. */
  tallWide?: number;
  /** Moves the subject right (x) and up (y), as a share of the screen. Tall screens use tallY only. */
  x?: number;
  y?: number;
  tallY?: number;
}

export const shots: readonly Key<Shot>[] = [
  // Over the sea
  [0, { at: [0, 1.5, 9.6], to: [0, 3.15, 0], fov: 36, wide: 3.5 }],
  [0.35, { at: [0, 1.5, 9.2], to: [0, 3.05, 0], fov: 36, wide: 3.5 }],
  [1.35, { at: [4.4, 3.3, 5.6], to: [0, 1.95, 0], fov: 32, wide: 4.6, y: 0.05, tallY: 0.12 }],
  [2.35, { at: [-4.5, 2.7, 5.3], to: [0, 2.0, 0], fov: 32, wide: 4.6, y: 0.05, tallY: 0.12 }],
  [3.05, { at: [0, 1.72, 4.2], to: [0, 1.66, 0.8], fov: 32, wide: 1.2 }],
  [3.75, { at: [0, 1.66, 1.12], to: [0, 1.66, 0.6], fov: 32, wide: 0.01 }],
  // The footage covers the screen here, so the camera can cut
  [4.2, { at: [0, 1.66, 1.12], to: [0, 1.66, 0.6], fov: 32, wide: 0.01 }],
  [4.201, { at: [-7, 3.2, 27], to: [0, 14, -46], fov: 40, wide: 54 }],
  [6.2, { at: [6, 5.5, 20], to: [0, 14, -46], fov: 40, wide: 54 }],
  [7.15, { at: [0, 2.5, 8.2], to: [0, 2.75, 0], fov: 34, wide: 3.3, x: 0.25, tallY: 0.17 }],
  [8.2, { at: [0.5, 2.3, 7.6], to: [0, 2.75, 0], fov: 34, wide: 3.3, x: 0.25, tallY: 0.17 }],
  [8.9, { at: [0, 2.2, 13], to: [0, 3.5, 0], fov: 36, wide: 9.6, y: 0.05, tallY: 0.1 }],
  [9.55, { at: [0, 2.2, 13], to: [0, 3.7, 0], fov: 36, wide: 9.6, y: 0.05, tallY: 0.1 }],
  [TO_CLOUDS, { at: [0, 11, 15], to: [0, 24, -6], fov: 44, wide: 9.6 }],
  // Above the clouds, sunset
  [TO_CLOUDS + 0.001, { at: [0, -2.5, 34], to: [0, 6, -20], fov: 44, wide: 9 }],
  [11.0, { at: [0, 3.4, 22], to: [0, 7.4, -30], fov: 38, wide: 9 }],
  [11.5, { at: [0, 3.2, 19], to: [0, 6.8, -30], fov: 38, wide: 9 }],
  // One tower for each language
  [12.3, { at: [-3.4, 4.6, 14.6], to: [-0.3, 4.1, 0], fov: 33, wide: 17.5, tallWide: 9.6, x: 0.2, tallY: 0.2 }],
  [13.2, { at: [-1.2, 4.7, 14.4], to: [-0.3, 4.1, 0], fov: 33, wide: 17.5, tallWide: 9.6, x: 0.2, tallY: 0.2 }],
  [14.0, { at: [-0.4, 6, 14.2], to: [-0.3, 4.5, 0], fov: 33, wide: 21.8, tallWide: 15.4, x: 0.2, tallY: 0.2 }],
  [15.5, { at: [0.8, 6.2, 14], to: [-0.4, 4.5, 0], fov: 33, wide: 21.8, tallWide: 15.4, x: 0.2, tallY: 0.2 }],
  [16.3, { at: [0, 3.4, 13], to: [0, 7.4, -30], fov: 38, wide: 9 }],
  [18.1, { at: [0, 4.2, -84], to: [0, 7.8, -136], fov: 38, wide: 6 }],
  [18.7, { at: [0, 4.0, -87], to: [0, 7.6, -136], fov: 38, wide: 6 }],
  // Night: screens carried by drones
  [19.4, { at: [-1.8, 3.4, -87.2], to: [0, 4.4, -104], fov: 36, wide: 9.2, x: 0.18, tallY: 0.2 }],
  [20.7, { at: [1.2, 3.8, -88.4], to: [0, 4.4, -104], fov: 36, wide: 9.2, x: 0.18, tallY: 0.2 }],
  // The neighbourhood the swarm maps, then who it was built with
  [21.6, { at: [18, 10.5, -112], to: [30, 1.2, -140], fov: 38, wide: 27, tallWide: 22, x: 0.2, tallY: 0.22 }],
  [23.2, { at: [37, 8.5, -113], to: [30, 1.2, -140], fov: 38, wide: 27, tallWide: 22, x: 0.2, tallY: 0.22 }],
  [23.9, { at: [30.6, 6.6, -110], to: [30, 6.6, -128], fov: 36, wide: 9.8, x: 0.2, tallY: 0.22 }],
  [24.85, { at: [29.2, 6.9, -110.6], to: [30, 6.6, -128], fov: 36, wide: 9.8, x: 0.2, tallY: 0.22 }],
  [TO_SPACE, { at: [29.6, 34, -108], to: [30, 56, -128], fov: 46, wide: 9 }],
  // Space is shot by the globe camera. These only carry the lens.
  [TO_SPACE + 0.001, { at: [0, 0, 60], to: [0, 0, 0], fov: 34, wide: 20 }],
  [TO_SEA, { at: [0, 0, 60], to: [0, 0, 0], fov: 34, wide: 20 }],
  // Back over the water
  [TO_SEA + 0.001, { at: [0, 9, 16], to: [0, 12, 0], fov: 42, wide: 3.5 }],
  [44.55, { at: [0, 1.6, 10.5], to: [0, 3.9, 0], fov: 36, wide: 3.5 }],
];

export function shotAt(u: number): Required<Shot> {
  const [a, b, t] = segment(shots, u);
  const mix3 = (p: number[], q: number[]) => p.map((v, i) => lerp(v, q[i], t)) as [number, number, number];
  return {
    at: mix3(a.at, b.at),
    to: mix3(a.to, b.to),
    fov: lerp(a.fov, b.fov, t),
    wide: lerp(a.wide, b.wide, t),
    tallWide: lerp(a.tallWide ?? a.wide, b.tallWide ?? b.wide, t),
    x: lerp(a.x ?? 0, b.x ?? 0, t),
    y: lerp(a.y ?? 0, b.y ?? 0, t),
    tallY: lerp(a.tallY ?? 0, b.tallY ?? 0, t),
  };
}

/** Light. Colours are linear and may go above 1. */
export interface Air {
  /** How much of the photographed sunset is left, and how bright it is. */
  photo: number;
  tint: [number, number, number];
  /** The night sky that takes over. */
  zenith: [number, number, number];
  horizon: [number, number, number];
  stars: number;
  /** Clouds: light from the sun (or moon), and from the sky. */
  sun: [number, number, number];
  sky: [number, number, number];
  shade: [number, number, number];
  sunY: number;
  deep: [number, number, number];
  /** Strength of reflections and key lights on models. */
  env: number;
  key: number;
}

const dusk: Air = {
  photo: 1, tint: [1, 1, 1], zenith: [0.012, 0.028, 0.11], horizon: [0.1, 0.07, 0.12], stars: 0.3,
  sun: [2.6, 1.15, 0.5], sky: [0.2, 0.17, 0.32], shade: [0.05, 0.045, 0.11], sunY: 0.09, deep: [0.006, 0.02, 0.05], env: 1, key: 1,
};
const late: Air = { ...dusk, photo: 0.8, tint: [0.5, 0.52, 0.68], stars: 0.7, env: 0.75, key: 0.7 };
const honour: Air = { ...dusk, tint: [1, 0.88, 0.75], env: 1.05, key: 1.1 };
const above: Air = { ...dusk, tint: [0.96, 0.86, 0.84], stars: 0, sun: [1.75, 0.72, 0.34], sky: [0.15, 0.115, 0.24], shade: [0.035, 0.028, 0.085], sunY: 0.13 };
const ember: Air = { ...above, tint: [0.85, 0.6, 0.72], sun: [1.5, 0.42, 0.27], sky: [0.09, 0.068, 0.18], shade: [0.018, 0.017, 0.06], stars: 0.35, sunY: 0.07, env: 0.75, key: 0.7 };
const night: Air = {
  photo: 0.11, tint: [1, 0.95, 1.3], zenith: [0.003, 0.007, 0.03], horizon: [0.028, 0.05, 0.13], stars: 1,
  sun: [0.34, 0.5, 0.95], sky: [0.03, 0.055, 0.15], shade: [0.008, 0.015, 0.045], sunY: 0.5, deep: [0.002, 0.006, 0.02], env: 0.42, key: 0.5,
};
const space: Air = { ...night, photo: 0, zenith: [0.0006, 0.001, 0.0035], horizon: [0.0008, 0.0015, 0.005], env: 0.5, key: 1.2 };

export const airs: readonly Key<Air>[] = [
  [0, dusk],
  [2.4, dusk],
  [4.3, late],
  [6.3, late],
  [7.2, honour],
  [9.6, honour],
  [TO_CLOUDS, above],
  [16.3, above],
  [17.2, ember],
  [18.1, night],
  [TO_SPACE, night],
  [TO_SPACE + 0.001, space],
  [TO_SEA, space],
  [TO_SEA + 0.001, dusk],
];

export function airAt(u: number): Air {
  const [a, b, t] = segment(airs, u);
  if (!t || a === b) return a;
  const out = {} as Record<keyof Air, number | number[]>;
  for (const k of Object.keys(a) as (keyof Air)[]) {
    const [p, q] = [a[k], b[k]];
    out[k] = typeof p === 'number' ? lerp(p, q as number, t) : p.map((v, i) => lerp(v, (q as number[])[i], t));
  }
  return out as unknown as Air;
}

/** 0 to 1: how much cloud is in front of the lens. */
export const veilAt = (u: number) =>
  Math.max(hump(u, 9.75, 10.22, 10.38, 11.0), hump(u, 25.65, 25.93, 26.07, 26.5), hump(u, 43.3, 43.63, 43.77, 44.25));
