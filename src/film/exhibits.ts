import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asset } from '@/data/content';
import { createAdWall } from './adwall';
import { beamFrag, beamVert } from './shaders';
import { hump, lerp, ramp } from './timeline';

/** What was made at each stop on the globe: posters, results, footage and a cart, standing on the place itself.
 *  Everything in a stop is laid out in a box about 3.9 wide and 2.6 tall, centred on 0,0. */

const panelVert = 'varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z -= p.x * p.x * .035; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }';
const panelFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uOn, uGain;
uniform vec2 uCrop;
varying vec2 vUv;
void main() {
  // Drawn from the bottom up by a line of light
  float line = uOn * 1.15 - vUv.y;
  if (line < 0.) discard;
  vec3 c = pow(texture2D(uMap, (vUv - .5) * uCrop + .5).rgb, vec3(2.2)) * uGain;
  c = mix(vec3(.25, .7, 1.5), c, smoothstep(0., .14, line));
  c += vec3(.4, 1., 2.) * exp(-line * 60.) * step(uOn, .999);
  gl_FragColor = vec4(c, smoothstep(0., .02, line));
}`;

const holoVert = /* glsl */ `
varying vec3 vN2, vV2, vP;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vN2 = normalMatrix * normal;
  vV2 = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const holoFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOn, uTime;
varying vec3 vN2, vV2, vP;
void main() {
  float up = vP.y / 1.9;
  if (up > uOn * 1.1) discard;
  float rim = pow(1. - abs(dot(normalize(vN2), normalize(vV2))), 1.8);
  float scan = .8 + .2 * sin(vP.y * 90. - uTime * 5.);
  float edge = exp(-(uOn * 1.1 - up) * 30.) * step(uOn, .999);
  gl_FragColor = vec4(uColor * (.1 + rim * 1.1) * scan + edge * vec3(.4, 1., 2.), 1.);
}`;

type Box = [x: number, y: number, w: number, h: number];

/** A real run of the diagram search, with the diagrams redrawn as sketches. */
function searchResult(family: string, text: string) {
  const c = document.createElement('canvas');
  c.width = 1950;
  c.height = 1300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0a1338';
  g.fillRect(0, 0, c.width, c.height);
  const label = (s: string, x: number, y: number, size: number, color = '#fff', font = text, weight = 600) => {
    g.font = `${weight} ${size}px ${font}`;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  const classes = (boxes: Box[], links: [number, number][], x: number, y: number, w: number, h: number, line: string, fills: string[], bent: boolean) => {
    const at = (b: Box) => [x + (b[0] + b[2] / 2) * w, y + (b[1] + b[3] / 2) * h] as const;
    g.strokeStyle = line;
    g.lineWidth = Math.max(3, w * 0.007);
    for (const [a, b] of links) {
      const [p, q] = [at(boxes[a]), at(boxes[b])];
      g.beginPath();
      g.moveTo(...p);
      if (bent) g.lineTo(q[0], p[1]);
      g.lineTo(...q);
      g.stroke();
    }
    boxes.forEach((b, i) => {
      const r = [x + b[0] * w, y + b[1] * h, b[2] * w, b[3] * h] as const;
      g.fillStyle = fills[i % fills.length];
      g.fillRect(...r);
      g.strokeRect(...r);
      g.beginPath();
      g.moveTo(r[0], r[1] + r[3] * 0.32);
      g.lineTo(r[0] + r[2], r[1] + r[3] * 0.32);
      for (const k of [0.5, 0.66, 0.82]) {
        g.moveTo(r[0] + r[2] * 0.14, r[1] + r[3] * k);
        g.lineTo(r[0] + r[2] * (k === 0.66 ? 0.78 : 0.62), r[1] + r[3] * k);
      }
      g.stroke();
    });
  };
  const useCase = (x: number, y: number, w: number, h: number, n: number) => {
    g.strokeStyle = '#8fa4d8';
    g.lineWidth = 3;
    const [mx, my] = [x + w * 0.14, y + h * 0.5];
    g.beginPath();
    g.arc(mx, my - h * 0.2, h * 0.08, 0, 7);
    g.moveTo(mx, my - h * 0.12);
    g.lineTo(mx, my + h * 0.1);
    g.moveTo(mx - w * 0.07, my - h * 0.04);
    g.lineTo(mx + w * 0.07, my - h * 0.04);
    g.moveTo(mx - w * 0.06, my + h * 0.27);
    g.lineTo(mx, my + h * 0.1);
    g.lineTo(mx + w * 0.06, my + h * 0.27);
    g.stroke();
    for (let i = 0; i < n; i++) {
      const ey = y + (h * (i + 0.5)) / n;
      g.beginPath();
      g.moveTo(mx + w * 0.1, my);
      g.lineTo(x + w * 0.46, ey);
      g.stroke();
      g.beginPath();
      g.ellipse(x + w * 0.72, ey, w * 0.26, (h / n) * 0.36, 0, 0, 7);
      g.stroke();
    }
  };
  const links: [number, number][] = [[0, 2], [1, 2], [1, 6], [1, 3], [2, 4], [2, 5], [2, 6], [6, 7], [6, 8]];
  label('Looking for this', 80, 120, 62, '#fff', family, 800);
  classes(
    [[0.12, 0.02, 0.21, 0.2], [0.58, 0.02, 0.21, 0.22], [0.12, 0.34, 0.21, 0.2], [0.79, 0.5, 0.2, 0.22], [0, 0.65, 0.18, 0.16], [0.24, 0.65, 0.18, 0.16], [0.5, 0.55, 0.19, 0.18], [0.4, 0.83, 0.18, 0.16], [0.63, 0.83, 0.18, 0.16]],
    links, 80, 190, 780, 900, '#dfe7fa', ['#142055'], false,
  );
  label('Its closest matches', 1010, 120, 62, '#fff', family, 800);
  g.fillStyle = '#f4b942';
  g.fillRect(1010, 180, 860, 14);
  g.fillStyle = '#13215c';
  g.fillRect(1010, 194, 860, 500);
  classes(
    [[0.1, 0.02, 0.2, 0.2], [0.76, 0.05, 0.22, 0.24], [0.1, 0.33, 0.2, 0.19], [0.78, 0.56, 0.18, 0.22], [0.0, 0.64, 0.17, 0.16], [0.23, 0.64, 0.17, 0.16], [0.47, 0.5, 0.2, 0.19], [0.36, 0.83, 0.18, 0.16], [0.6, 0.83, 0.18, 0.16]],
    links, 1040, 220, 440, 450, '#ffe3a3', ['#2c55c4', '#2c55c4', '#b0477f'], true,
  );
  label('0.905', 1530, 350, 108, '#f4b942', family, 800);
  label('The same library,', 1532, 440, 40);
  label('drawn differently', 1532, 492, 40);
  [['0.547', 'Online banking', 5], ['0.497', 'Restaurant orders', 4]].forEach(([score, name, n], i) => {
    const y = 730 + i * 262;
    g.fillStyle = '#101b4a';
    g.fillRect(1010, y, 860, 236);
    useCase(1050, y + 22, 330, 192, n as number);
    label(score as string, 1530, y + 118, 72, '#c9d6f7', family, 800);
    label(name as string, 1532, y + 180, 38, '#c9d6f7');
  });
  return new THREE.CanvasTexture(c);
}

export function createExhibits(cartModel: THREE.Object3D, small: boolean, anisotropy: number, fonts: [string, string]) {
  const group = new THREE.Group();
  const time = { value: 0 };
  const loader = new THREE.TextureLoader();
  const blank = new THREE.DataTexture(new Uint8Array([20, 40, 90, 255]), 1, 1);
  blank.needsUpdate = true;
  const sharp = (t: THREE.Texture) => {
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = Math.min(8, anisotropy);
    return t;
  };

  /** One stop: its things hang off a group that is placed by the caller. */
  const stops = [
    { mid: 27.95, on: [27.4, 27.7, 28.25, 28.45], pin: 0 },
    { mid: 29.45, on: [29, 29.3, 29.9, 30.1], pin: 1 },
    { mid: 30.75, on: [29.9, 30.2, 31.2, 31.4], pin: 1 },
    { mid: 32.15, on: [31.7, 32, 32.4, 32.6], pin: 2 },
    { mid: 33, on: [32.4, 32.7, 33.35, 33.55], pin: 2 },
    { mid: 36.3, on: [35.45, 35.8, 37.95, 38.15], pin: 3 },
    { mid: 39.25, on: [38.7, 39, 39.75, 39.95], pin: 0 },
    { mid: 34.3, on: [33.35, 33.65, 34.7, 34.9], pin: 2 },
    { mid: 40.95, on: [39.75, 40.05, 41.65, 41.85], pin: 0 },
    { mid: 42.6, on: [41.7, 42, 43, 43.2], pin: 0 },
  ].map((s) => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const uniforms = { uColor: { value: new THREE.Color(0.35, 0.75, 1.5) }, uAmt: { value: 0 } };
    // Light from the place up to what stands on it
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.02, 1, 48, 1, true).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({ uniforms, vertexShader: beamVert, fragmentShader: beamFrag.replace('(1. - vT) * (1. - vT)', 'vT * vT'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    cone.frustumCulled = false;
    group.add(g, cone);
    return { ...s, g, cone, uniforms };
  });
  const stopAt = (mid: number) => stops.reduce((a, b) => (Math.abs(b.mid - mid) < Math.abs(a.mid - mid) ? b : a));

  const panel = (stop: number, w: number, h: number, at: [number, number, number], turn: number, on: [number, number], more: { image?: string; video?: string; gain?: number }) => {
    const uniforms = { uMap: { value: blank as THREE.Texture }, uOn: { value: 0 }, uGain: { value: more.gain ?? 0.8 }, uCrop: { value: new THREE.Vector2(1, 1) } };
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h, 24, 1), new THREE.ShaderMaterial({ uniforms, vertexShader: panelVert, fragmentShader: panelFrag, transparent: true, side: THREE.DoubleSide })));
    g.visible = false;
    stops[stop].g.add(g);
    let clip: HTMLVideoElement | null = null;
    if (more.video) {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
      v.addEventListener('loadeddata', () => {
        uniforms.uMap.value = sharp(new THREE.VideoTexture(v));
        const [va, pa] = [v.videoWidth / v.videoHeight, w / h];
        uniforms.uCrop.value.set(Math.min(1, pa / va), Math.min(1, va / pa));
      }, { once: true });
      clip = v;
    }
    return { g, at, turn, on, uniforms, ...more, clip, asked: false, shown: 0 };
  };
  const panels = [
    panel(2, 3.9, 2.507, [0, 0.05, 0], -0.1, [29.95, 31.45], { image: small ? 'poster-kidney-small.webp' : 'poster-kidney.webp' }),
    panel(4, 3.75, 2.5, [0, 0.05, 0], -0.12, [32.45, 33.6], { gain: 1.15 }),
    panel(5, 3.8, 1.19, [0, 0.72, -0.35], -0.06, [35.4, 37.15], { video: 'zed-wide', gain: 1.1 }),
    panel(5, 1.72, 0.97, [1.05, -0.5, 0.1], -0.16, [35.65, 37.1], { video: 'cart', gain: 1.05 }),
    panel(7, 3.47, 2.6, [0, 0.02, 0], -0.1, [33.45, 34.95], { image: small ? 'poster-vt-small.webp' : 'poster-vt.webp', gain: 0.72 }),
    panel(9, 1.84, 2.55, [0, 0.02, 0], -0.1, [41.9, 43.25], { image: 'ahmed.webp', gain: 0.95 }),
  ];
  const result = panels[1];
  const wall = createAdWall();
  stops[8].g.add(wall.mesh);

  // The cart, with the people it has found in boxes
  const holo = (r: number, gr: number, b: number) => ({ uColor: { value: new THREE.Color(r, gr, b) }, uOn: { value: 0 }, uTime: time });
  const blue = holo(0.35, 0.8, 1.7);
  const warm = holo(1.7, 0.75, 0.3);
  const holoMat = (uniforms: ReturnType<typeof holo>) => new THREE.ShaderMaterial({ uniforms, vertexShader: holoVert, fragmentShader: holoFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const lot = new THREE.Group();
  // The file stores packed positions; the hologram draws by real height, so unpack them
  cartModel.updateWorldMatrix(true, true);
  cartModel.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const [from, normal] = [o.geometry.getAttribute('position'), o.geometry.getAttribute('normal')];
    const geo = new THREE.BufferGeometry().setIndex(o.geometry.index);
    const v = new THREE.Vector3();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: from.count }, (_, i) => v.fromBufferAttribute(from, i).applyMatrix4(o.matrixWorld).toArray()).flat(), 3));
    geo.setAttribute('normal', normal);
    lot.add(new THREE.Mesh(geo, holoMat(blue)));
  });
  const person = mergeGeometries([
    new THREE.SphereGeometry(0.13, 20, 14).translate(0, 1.6, 0),
    new THREE.CapsuleGeometry(0.19, 0.42, 6, 18).translate(0, 1.13, 0),
    ...[-1, 1].flatMap((s) => [new THREE.CapsuleGeometry(0.075, 0.66, 4, 12).translate(s * 0.1, 0.42, 0), new THREE.CapsuleGeometry(0.05, 0.5, 4, 10).translate(s * 0.27, 1.08, 0)]),
  ])!;
  const crate = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.85, 1.9, 0.7).translate(0, 0.93, 0));
  const crateMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.8, 1.2, 0.4), transparent: true });
  const people = [[-0.9, 2.2], [0.8, 3.5]].map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(new THREE.Mesh(person, holoMat(warm)), new THREE.LineSegments(crate, crateMat));
    lot.add(g);
    return g;
  });
  // What the cart's camera covers
  const sweep = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40, Math.PI / 2 - 0.55, 1.1).rotateX(Math.PI / 2).translate(0, 0.02, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.35, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  lot.add(sweep);
  lot.scale.setScalar(0.43);
  stops[5].g.add(lot);

  /** Works out where every stop stands, for this shape of screen. */
  function place(aspect: number, pose: (u: number) => THREE.Matrix4, pinAt: (pin: number) => THREE.Vector3) {
    const tall = aspect < 0.9;
    const back = aspect < 1 ? 1.35 : 1;
    const high = 2 * 6.7 * back * Math.tan(THREE.MathUtils.degToRad(17));
    const k = tall ? Math.min((aspect * high * 0.92) / 3.9, (high * 0.4) / 2.6) : Math.min(1.12, (aspect * high * 0.55) / 3.9);
    const local = new THREE.Matrix4().compose(new THREE.Vector3(tall ? 0 : aspect * high * 0.062, high * (tall ? 0.115 : 0.03), -6.7 * back), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
    for (const s of stops) {
      s.g.matrix.copy(pose(s.mid)).multiply(local);
      s.g.matrixWorldNeedsUpdate = true;
      const from = pinAt(s.pin);
      const to = new THREE.Vector3(0, -0.35, 0).applyMatrix4(s.g.matrix);
      const dir = to.clone().sub(from);
      s.cone.position.copy(from);
      s.cone.scale.set(1.5 * k, dir.length(), 1.5 * k);
      s.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
  }

  async function open(p: (typeof panels)[number]) {
    p.asked = true;
    if (p === result) p.uniforms.uMap.value = sharp(searchResult(...fonts));
    else if (p.image) p.uniforms.uMap.value = sharp(await loader.loadAsync(asset(`/media/${p.image}`)));
    else if (p.clip) p.clip.src = asset(`/media/${p.video}.mp4`);
  }
  let before = 0;
  function update(u: number, now: number, playing: boolean) {
    const passed = now - before;
    before = now;
    time.value = now;
    for (const s of stops) {
      const on = hump(u, ...(s.on as [number, number, number, number]));
      s.g.visible = s.cone.visible = on > 0;
      s.uniforms.uAmt.value = on * (0.3 + 0.05 * Math.sin(now * 2.1));
    }
    for (const p of panels) {
      const [a, b] = p.on;
      if (!p.asked && u > a - 5 && u < b + 1) open(p).catch(() => {});
      const on = ramp(u, a, a + 0.45);
      const out = ramp(u, b - 0.3, b);
      p.g.visible = on > 0 && out < 1;
      // Nothing is drawn until its picture has arrived. Time stands still when motion is off, so then it just appears
      const here = p.uniforms.uMap.value !== blank;
      p.shown = here ? (passed > 0 ? Math.min(1, p.shown + passed / 0.6) : 1) : 0;
      p.uniforms.uOn.value = Math.min(on, 1 - out, p.shown);
      p.g.visible &&= here;
      p.g.position.set(p.at[0], p.at[1] + Math.sin(now * 0.7 + p.at[0]) * 0.02 - (1 - on) * 0.5 + out * 0.5, p.at[2]);
      p.g.rotation.set(0, p.turn * 1.4 + lerp(0, -p.turn * 0.9, ramp(u, a + 0.2, b - 0.3)) + Math.sin(now * 0.5) * 0.015, 0);
      const v = p.clip;
      if (v) {
        const play = playing && p.g.visible;
        if (play && v.paused && v.src) v.play().catch(() => {});
        if (!play && !v.paused) v.pause();
      }
    }
    wall.update(ramp(u, 39.85, 40.65) * (1 - ramp(u, 41.55, 41.9)), now);
    wall.mesh.rotation.set(0, lerp(-0.34, 0.1, ramp(u, 39.9, 41.8)) + Math.sin(now * 0.5) * 0.015, 0);
    const on = ramp(u, 35.55, 36.1) * (1 - ramp(u, 36.85, 37.15));
    lot.visible = on > 0;
    blue.uOn.value = on;
    const found = ramp(u, 35.95, 36.3) * (1 - ramp(u, 36.8, 37.05));
    warm.uOn.value = found;
    crateMat.opacity = found;
    (sweep.material as THREE.MeshBasicMaterial).opacity = on * (0.3 + 0.12 * Math.sin(now * 3));
    lot.position.set(-0.36, -1.2, 0.1);
    lot.rotation.set(0.2, -1.0 + Math.sin(now * 0.35) * 0.16, 0);
    people.forEach((g, i) => (g.position.x = [-0.9, 0.8][i] + Math.sin(now * 0.5 + i * 2) * 0.22));
  }

  function dispose() {
    wall.dispose();
    for (const p of panels) {
      p.clip?.pause();
      p.clip?.removeAttribute('src');
      p.clip?.load();
      p.uniforms.uMap.value.dispose();
    }
  }

  return { group, place, update, dispose, base: (mid: number) => stopAt(mid).g.matrix };
}
