import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hump, lerp, ramp } from './timeline';

/** Boats on the bay: two feluccas, sailing yachts and a motor yacht with a drone over its deck.
 *  Built in code. Bows point along x, the waterline is y = 0. The drone's detector puts a box on each. */

const paint = (g: THREE.BufferGeometry, color: string) => {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return out;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

/** A surface over u and v from 0 to 1, smooth-shaded. */
function sheet(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], color: (u: number, v: number) => string) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) + 0.5, p.getY(i) + 0.5];
    col.set(color(u, v)).toArray(c, i * 3);
    p.setXYZ(i, ...at(u, v));
  }
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.toNonIndexed();
}

function spar(a: [number, number, number], b: [number, number, number], r0: number, r1: number, color: string) {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const g = new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
  return paint(g.translate(...p.add(q).multiplyScalar(0.5).toArray()), color);
}

interface Hull {
  long: number;
  beam: number;
  free: number;
  bow: number;
  stern: number;
  transom: number;
  rake: number;
  colors: { hull: string; stripe: string; deck: string };
}

/** Lofted from stern to bow, so it has a real sheer line and a sharp stem. */
function hull({ long, beam, free, bow, stern, transom, rake, colors }: Hull) {
  const half = (t: number) => (beam / 2) * (t < 0.45 ? lerp(transom, 1, Math.sin((t / 0.45) * (Math.PI / 2))) : Math.pow(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2.1), 0.85));
  const sheer = (t: number) => free + bow * Math.max(0, (t - 0.35) / 0.65) ** 2 + stern * Math.max(0, (0.35 - t) / 0.35) ** 2;
  const at = (t: number, v: number, s: number): [number, number, number] => {
    const y = lerp(-0.08, sheer(t), v);
    return [(t - 0.5) * long + rake * v * v * ramp(t, 0.55, 1) - 0.25 * rake * v * (1 - ramp(t, 0, 0.3)), y, s * half(t) * lerp(lerp(0.78, 0.5, t), 1, Math.sin((v * Math.PI) / 2))];
  };
  const skin = (_: number, v: number) => (v > 0.9 ? colors.deck : v > 0.74 && v < 0.88 ? colors.stripe : colors.hull);
  return [
    sheet(36, 14, (u, v) => at(u, v, 1), skin),
    sheet(36, 14, (u, v) => at(1 - u, v, -1), skin),
    sheet(36, 2, (u, v) => { const p = at(u, 1, 1); return [p[0], p[1] - 0.12, p[2] * (1 - v * 2)]; }, () => colors.deck),
    sheet(2, 10, (u, v) => { const p = at(0, v, 1); return [p[0], p[1], p[2] * (u * 2 - 1)]; }, (_, v) => skin(0, v)),
  ];
}

type P2 = [number, number];
/** A three-cornered sail filled by the wind. a is the corner the seams fan out from. */
const sail = (a: P2, b: P2, c: P2, belly: number, cloth: string, seam: string) =>
  sheet(14, 24, (u, v) => {
    const [x, y] = [0, 1].map((i) => a[i] * (1 - u) + lerp(b[i], c[i], v) * u);
    return [x, y, belly * Math.sin(Math.PI * Math.pow(u, 0.8)) * Math.sin(Math.PI * lerp(0.12, 0.88, v))];
  }, (_, v) => (Math.round(v * 24) % 6 === 0 ? seam : cloth));

/** Rounded in front, square behind. Extruded upwards. */
const deck = (x0: number, x1: number, w: number, y: number, h: number, color: string) => {
  const s = new THREE.Shape();
  s.moveTo(x0, -w / 2);
  s.lineTo(x1 - w * 0.9, -w / 2);
  s.quadraticCurveTo(x1, -w / 2, x1, 0);
  s.quadraticCurveTo(x1, w / 2, x1 - w * 0.9, w / 2);
  s.lineTo(x0, w / 2);
  return paint(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, y, 0), color);
};

interface Boat {
  body: THREE.BufferGeometry;
  cloth?: THREE.BufferGeometry;
  /** Things that shine by themselves. */
  shine: THREE.BufferGeometry;
  size: [w: number, h: number];
  length: number;
}

function felucca(): Boat {
  const wood = '#6b3f22';
  return {
    length: 12,
    size: [15, 14.4],
    body: mergeGeometries([
      ...hull({ long: 12, beam: 3.4, free: 0.95, bow: 1.15, stern: 0.35, transom: 0.55, rake: 1.3, colors: { hull: '#e9e2d2', stripe: '#1f5fa8', deck: wood } }),
      spar([1.6, 0.4, 0], [2.3, 6.6, 0], 0.13, 0.09, wood),
      // The long yard that makes a felucca
      spar([5.4, 2.2, 0.1], [-3.4, 14, 0.1], 0.1, 0.05, wood),
      spar([-5.6, 1.7, 0.1], [1.7, 1.9, 0.1], 0.07, 0.06, wood),
      box(1.4, 0.12, 2.6, -2.6, 1.15, 0, wood), box(1.2, 0.12, 2.8, -0.4, 1.15, 0, wood),
      box(0.34, 0.95, 0.42, -4.1, 1.75, 0.2, '#243b5e'), paint(new THREE.SphereGeometry(0.2, 8, 6).translate(-4.1, 2.42, 0.2), '#5b3a28'),
    ])!,
    cloth: sail([-5.5, 1.9], [5.2, 2.4], [-3.3, 13.8], 1.15, '#f6ead6', '#c9b697'),
    shine: paint(new THREE.SphereGeometry(0.15, 8, 6).translate(-5.4, 2.5, 0), '#ffb45a'),
  };
}

function sloop(): Boat {
  return {
    length: 13,
    size: [14.5, 18.4],
    body: mergeGeometries([
      ...hull({ long: 13, beam: 3.7, free: 1.15, bow: 0.4, stern: 0.05, transom: 0.72, rake: 0.7, colors: { hull: '#f2f4f8', stripe: '#c4122c', deck: '#b98d62' } }),
      deck(-1.7, 3.2, 2.1, 1.05, 0.62, '#eef1f6'),
      spar([1.1, 1, 0], [1.1, 18, 0], 0.11, 0.06, '#dfe3ea'),
      spar([1.0, 2.35, 0], [-5.2, 2.3, 0], 0.09, 0.07, '#dfe3ea'),
      spar([1.1, 17.6, 0], [6.7, 1.7, 0], 0.02, 0.02, '#aab'), spar([1.1, 17.9, 0], [-6.3, 1.3, 0], 0.02, 0.02, '#aab'),
      spar([1.1, 8.5, -1.1], [1.1, 8.5, 1.1], 0.04, 0.04, '#dfe3ea'),
      box(0.36, 0.95, 0.45, -4.6, 1.85, 0.3, '#22314e'), paint(new THREE.SphereGeometry(0.2, 8, 6).translate(-4.6, 2.52, 0.3), '#c99a76'),
    ])!,
    cloth: mergeGeometries([sail([0.9, 17.5], [-5, 2.5], [0.9, 2.6], 0.85, '#fbf6ec', '#c9c2b4'), sail([1.35, 15.8], [0.4, 2.2], [6.3, 2.0], 0.95, '#fbf6ec', '#c9c2b4')])!,
    shine: mergeGeometries([deck(-1.3, 2.7, 2.16, 1.28, 0.2, '#ffc27a'), paint(new THREE.SphereGeometry(0.13, 8, 6).translate(1.1, 18.2, 0), '#ffffff')])!,
  };
}

function motorYacht(): Boat {
  const [white, glass] = ['#eef1f6', '#10141f'];
  return {
    length: 38,
    size: [42, 15],
    body: mergeGeometries([
      ...hull({ long: 38, beam: 7.6, free: 2.7, bow: 1.7, stern: -0.5, transom: 0.86, rake: 3.4, colors: { hull: '#f4f6fa', stripe: '#141b2e', deck: '#c29a70' } }),
      deck(-12, 10, 6.4, 2.6, 2.1, white), deck(-12.3, 11, 6.9, 4.7, 0.28, white),
      deck(-6.5, 6.2, 5.6, 4.9, 1.9, glass), deck(-8.6, 7.4, 6.2, 6.8, 0.26, white),
      deck(-3.4, 2.6, 4.4, 7, 1.5, glass), deck(-5.2, 3.8, 5, 8.5, 0.22, white),
      spar([-2.4, 8.6, 0], [-3.4, 12.6, 0], 0.32, 0.12, white), box(0.5, 0.16, 3.4, -3, 10.9, 0, white),
      paint(new THREE.SphereGeometry(0.62, 12, 8).translate(-1.3, 9.4, 1.2), white),
      // Landing deck
      paint(new THREE.CylinderGeometry(2.7, 2.7, 0.16, 32).translate(-14.9, 3.1, 0), '#2b3348'),
      paint(new THREE.TorusGeometry(2.2, 0.09, 4, 32).rotateX(Math.PI / 2).translate(-14.9, 3.22, 0), white),
    ])!,
    shine: mergeGeometries([
      deck(-11.4, 8.8, 6.46, 3.2, 0.8, '#ffcd8c'),
      ...Array.from({ length: 7 }, (_, i) => box(1.05, 0.7, 5.66, -5.4 + i * 1.45, 5.75, 0, i % 3 === 1 ? '#6d4a28' : '#ffcf92')),
      box(3.2, 0.42, 4.46, -1.4, 7.75, 0, '#bfe0ff'),
      ...Array.from({ length: 14 }, (_, i) => box(0.5, 0.28, 0.1, -15 + i * 2, 1.55, i < 9 ? 3.62 : 3.55 - (i - 8) * 0.28, '#ffc680')),
      paint(new THREE.SphereGeometry(0.16, 8, 6).translate(-3.4, 12.8, 0), '#ffffff'),
    ])!,
  };
}

/** Boxes and names keep the same thickness in pixels, whatever the distance. */
const tagVert = /* glsl */ `
uniform vec3 uAt;
uniform vec2 uHalf, uView;
uniform float uOn;
varying vec2 vPx;
varying vec2 vHalf;
void main() {
  vec4 c = projectionMatrix * viewMatrix * vec4(uAt, 1.);
  vHalf = (uHalf * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / c.w * uView * .5 + 5.) * (1. + 1.1 * pow(1. - uOn, 2.));
  vPx = position.xy * 2. * (vHalf + vec2(60., 30.));
  gl_Position = vec4(c.xy / c.w + vPx / uView * 2., 0., 1.);
}`;
const tagFrag = /* glsl */ `
uniform sampler2D uName;
uniform float uOn;
varying vec2 vPx, vHalf;
void main() {
  vec2 a = abs(vPx) - vHalf;
  float d = abs(max(a.x, a.y));
  float arm = min(16., min(vHalf.x, vHalf.y) * .6);
  float line = smoothstep(1.7, .7, d) * step(-arm, a.x) * step(-arm, a.y);
  vec2 n = (vPx - vec2(-vHalf.x - 1.5, vHalf.y + 4.)) / vec2(64., 20.);
  float name = n.x > 0. && n.x < 1. && n.y > 0. && n.y < 1. ? texture2D(uName, n).a : 0.;
  float k = max(line, name) * uOn;
  if (k < .01) discard;
  gl_FragColor = vec4(vec3(1.15), k);
}`;

function nameplate(text: string, family: string) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 80];
  const g = c.getContext('2d')!;
  g.font = `600 56px ${family}`;
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, 0, 42);
  return new THREE.CanvasTexture(c);
}

export function createMarina(mini: THREE.Object3D, family: string) {
  const group = new THREE.Group();
  const mirror = new THREE.Group();
  mirror.scale.y = -1;
  group.add(mirror);
  const uTime = { value: 0 };

  const mats = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide, envMapIntensity: 0.9 }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.7, emissive: '#ff8a4a' }),
    shine: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  mats.shine.color.setScalar(1.5);
  type Part = keyof typeof mats;
  /** The same materials for the image in the water: broken up by the waves, fading with height. */
  const wet = Object.fromEntries(
    Object.entries(mats).map(([k, m]) => {
      const c = m.clone();
      Object.assign(c, { transparent: true, opacity: 0.55, depthWrite: false });
      c.onBeforeCompile = (s) => {
        s.uniforms.uTime = uTime;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vHigh;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvHigh = position.y;\nmvPosition.x += (sin(position.y * 2.1 + uTime * 1.7) * .22 + sin(position.y * 5.3 - uTime * 2.6) * .1) * min(1., position.y);\ngl_Position = projectionMatrix * mvPosition;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vHigh;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= exp(-max(vHigh, 0.) * .11) * step(0., vHigh);');
      };
      return [k, c];
    }),
  ) as unknown as Record<Part, THREE.Material>;

  const wakeU = { uTime, uTint: { value: new THREE.Color() } };
  const wakeMat = new THREE.ShaderMaterial({
    uniforms: wakeU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // x runs from the far end of the wake to the bow
    fragmentShader: `uniform float uTime; uniform vec3 uTint; varying vec2 vUv;
      void main(){ float back = 1. - vUv.x, z = abs(vUv.y - .5) * 2.; float arm = .1 + back * .8;
      float w = exp(-pow((z - arm) / (.05 + back * .07), 2.)) + .55 * exp(-pow(z / (.12 + back * .2), 2.)) * smoothstep(.2, .45, back);
      float foam = .55 + .45 * sin(back * 90. + uTime * 4. + sin(z * 17.) * 2.) * sin(z * 40. - back * 30.);
      gl_FragColor = vec4(uTint, w * foam * smoothstep(1., .35, back) * smoothstep(0., .04, back) * .55); }`,
  });

  const kinds = { felucca: felucca(), sloop: sloop(), yacht: motorYacht() };
  /** way: 1 sails to the right. turn: how far the bow comes towards us. */
  const fleet = (
    [
      { kind: 'felucca', x: -30, z: -92, way: 1, turn: 0.5, tag: true },
      { kind: 'sloop', x: 37, z: -112, way: -1, turn: 0.55, tag: true },
      { kind: 'yacht', x: 66, z: -168, way: -1, turn: 0.32, tag: true },
      { kind: 'felucca', x: -64, z: -150, way: 1, turn: 0.3, tag: true },
      { kind: 'sloop', x: -98, z: -186, way: 1, turn: 0.4, tag: false },
      { kind: 'sloop', x: 118, z: -190, way: -1, turn: -0.4, tag: false },
      { kind: 'felucca', x: 41, z: -290, way: 1, turn: 0.2, tag: false },
    ] as const
  ).map((b, i) => {
    const k = kinds[b.kind];
    const [real, image] = [new THREE.Group(), new THREE.Group()];
    for (const part of ['body', 'cloth', 'shine'] as const) {
      const geo = k[part];
      if (!geo) continue;
      real.add(new THREE.Mesh(geo, mats[part]));
      if (b.z < -180) continue;
      const m = new THREE.Mesh(geo, wet[part]);
      m.renderOrder = -5;
      image.add(m);
    }
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(k.length * 2.6, k.length * 0.9).rotateX(-Math.PI / 2).translate(-k.length * 0.78, 0, 0), wakeMat);
    wake.renderOrder = -5;
    group.add(real, wake);
    mirror.add(image);
    return { ...b, k, real, image, wake, i };
  });

  // A drone over the landing deck of the motor yacht
  const deckDrone = mini.clone(true);
  deckDrone.scale.setScalar(2.4);
  fleet[2].real.add(deckDrone);

  const uView = { value: new THREE.Vector2(1, 1) };
  const uName = { value: nameplate('boat', family) };
  const tags = fleet.filter((b) => b.tag).map((boat, order) => {
    const uniforms = { uView, uName, uOn: { value: 0 }, uAt: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector2(...boat.k.size).multiplyScalar(0.5) } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms, vertexShader: tagVert, fragmentShader: tagFrag, transparent: true, depthTest: false, depthWrite: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    group.add(mesh);
    return { boat, order, uniforms, mesh };
  });

  let near = 1;
  /** Narrow screens see a narrow piece of the bay. */
  const squeeze = (k: number) => (near = k);

  function update(u: number, time: number, rise: number, photo: number, w: number, h: number) {
    uTime.value = time;
    uView.value.set(w, h);
    const size = lerp(0.62, 1, ramp(near, 0.36, 0.9));
    mats.cloth.emissiveIntensity = 0.32 * photo;
    (wet.cloth as THREE.MeshStandardMaterial).emissiveIntensity = 0.32 * photo;
    wakeU.uTint.value.setRGB(1, 0.72, 0.62).multiplyScalar(0.25 + 0.55 * photo);
    for (const b of fleet) {
      const x = b.x * near + Math.sin(time * 0.045 + b.i * 1.9) * 5 * near * b.way;
      const heading = b.way > 0 ? -b.turn : Math.PI + b.turn;
      for (const g of [b.real, b.image]) {
        g.position.set(x, Math.sin(time * 0.9 + b.i) * 0.08, b.z);
        // Sailing boats lean away from the wind
        g.rotation.set((b.kind === 'yacht' ? 0 : 0.07) + Math.sin(time * 0.7 + b.i * 2) * (b.kind === 'yacht' ? 0.008 : 0.03), heading, Math.sin(time * 0.8 + b.i) * 0.012, 'YXZ');
        g.scale.setScalar(size);
      }
      b.wake.position.set(x, 0.03, b.z);
      b.wake.rotation.y = heading;
      b.wake.scale.setScalar(size);
    }
    deckDrone.position.set(-14.9, 5.6 + Math.sin(time * 1.1) * 0.35, 0);
    // The drone looks at one boat at a time
    const beat = (time / 2.8) % tags.length;
    const seen = Math.max(ramp(rise, 0.75, 0.9) * (1 - ramp(u, 0.4, 0.75)), ramp(u, 4.6, 4.9) * (1 - ramp(u, 6.1, 6.5)));
    for (const t of tags) {
      const on = Math.floor(beat) === t.order ? seen * hump(beat % 1, 0, 0.1, 0.9, 1) : 0;
      t.uniforms.uOn.value = on;
      t.mesh.visible = on > 0;
      t.uniforms.uAt.value.copy(t.boat.real.position);
      t.uniforms.uAt.value.y += (t.boat.k.size[1] / 2 - 0.2) * size;
      t.uniforms.uHalf.value.set(...t.boat.k.size).multiplyScalar(size / 2);
    }
  }

  return { group, squeeze, update, dispose: () => uName.value.dispose() };
}
