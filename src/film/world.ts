import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { asset, medals } from '@/data/content';
import { flights, makeFormations, NAME_Z, TALL, wordPoints, type Formation, type FormationId } from './formations';
import { createCityMap } from './citymap';
import { createCodeTowers } from './codetowers';
import { createExhibits } from './exhibits';
import { createGlobe } from './globe';
import { createMarina } from './marina';
import { createScreens } from './screens';
import { createSigns, WORDS } from './signs';
import { createSkyline } from './skyline';
import * as glsl from './shaders';
import { airAt, clamp, END, hump, lerp, ramp, shotAt, TO_CLOUDS, TO_SEA, TO_SPACE, track, veilAt } from './timeline';

export interface Frame {
  /** Film position. */
  u: number;
  /** Seconds. Held still when motion is paused. */
  time: number;
  /** 0 to 1, the lights lifting off the sea when the page opens. */
  rise: number;
  /** Whether the project videos may run. */
  playing: boolean;
  pointer: { x: number; y: number; on: number };
  /** The languages picked out in the Code chapter, or null for all. */
  lit?: readonly string[] | null;
}

export interface Anchor {
  x: number;
  y: number;
}

export interface World {
  render(f: Frame): void;
  /** Screen positions in CSS pixels, valid after render. */
  anchors: Record<'eye' | 'brain' | 'team' | 'lens', Anchor>;
  lensRadius: number;
  resize(w: number, h: number): void;
  setDpr(dpr: number): void;
  dispose(): void;
}

const HERO = new THREE.Vector3(0, 1.75, 0);
const MEDAL_AT = new THREE.Vector3(0, 2.75, 0);

/** Where each part of the drone goes when it opens up. y is up, z is the nose. */
const spread: Record<string, [number, number, number]> = {
  shell_top: [0, 1.0, 0],
  board: [0, 0.56, 0],
  battery: [0, 0.2, 0],
  shell_bottom: [0, -0.42, 0],
  camera: [0, -0.1, 0.62],
  lens_glass: [0, -0.1, 0.92],
};
for (const [k, x, z] of [['fl', 1, 1], ['fr', -1, 1], ['bl', 1, -1], ['br', -1, -1]] as const) {
  spread[`arm_${k}`] = [x * 0.36, 0, z * 0.24];
  spread[`motor_${k}`] = [x * 0.36, 0.26, z * 0.24];
  spread[`prop_${k}`] = [x * 0.36, 0.5, z * 0.24];
}

/** Woven carbon, drawn in the material so it stays sharp up close. */
function weave(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarbonP, vCarbonN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarbonP = position * length(modelMatrix[0].xyz); vCarbonN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCarbonP, vCarbonN;
        float twill() {
          vec3 n = abs(vCarbonN);
          vec2 q = (n.y > n.x && n.y > n.z ? vCarbonP.xz : n.x > n.z ? vCarbonP.zy : vCarbonP.xy) * 74.;
          vec2 c = floor(q), f = fract(q) - .5;
          float over = step(mod(c.x + c.y, 4.), 1.5);
          float round = 1. - 2.6 * dot(f, f) * mix(.7, 1., over);
          float seen = 1. - smoothstep(.25, .8, max(fwidth(q.x), fwidth(q.y)));
          return mix(1., mix(.45, 1.75, over) * round, seen);
        }`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat tw = twill(); diffuseColor.rgb *= tw;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.25, .8, clamp(tw - .4, 0., 1.));');
  };
}

/** Sinks the foot of a model into the clouds. */
function mist(m: THREE.Material, from: number, to: number) {
  m.transparent = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMist;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMist = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMist;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float wob = sin(vMist.x * 1.9) * .22 + sin(vMist.x * 4.3 + 1.7) * .12 + sin(vMist.x * 9.1) * .05;
        gl_FragColor.a *= smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, vMist.y + wob);`,
      );
  };
}

/** What metal and lacquer reflect: the photographed dusk, plus a few soft studio panels. */
function environment(renderer: THREE.WebGLRenderer, dusk: THREE.Texture) {
  const s = new THREE.Scene();
  dusk.mapping = THREE.EquirectangularReflectionMapping;
  s.background = dusk;
  s.backgroundIntensity = 0.55;
  const panel = (x: number, y: number, z: number, w: number, h: number, c: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(-8, 9, 9, 9, 2.4, [4.6, 5, 6]);
  panel(11, 5, 5, 2.4, 9, [4.6, 3.5, 2.6]);
  panel(0, 6, 13, 8, 0.8, [1.6, 1.7, 2.1]);
  panel(4, -8, 6, 10, 2, [0.8, 0.6, 0.6]);
  const gen = new THREE.PMREMGenerator(renderer);
  const map = gen.fromScene(s, 0.01).texture;
  gen.dispose();
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  dusk.dispose();
  return map;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.75)');
  r.addColorStop(0.45, 'rgba(255,255,255,.16)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** 64 slices laid out 8 by 8 become a block of noise for the clouds. */
async function noiseBlock() {
  const img = await new THREE.ImageLoader().loadAsync(asset('/media/cloud-noise.png'));
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, 512, 512).data;
  const out = new Uint8Array(64 ** 3);
  for (let z = 0; z < 64; z++)
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) out[z * 4096 + y * 64 + x] = px[((((z >> 3) * 64 + y) * 512 + (z & 7) * 64 + x) * 4) | 0];
  const t = new THREE.Data3DTexture(out, 64, 64, 64);
  t.format = THREE.RedFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export async function createWorld(canvas: HTMLCanvasElement, w: number, h: number, dpr: number): Promise<World> {
  const small = Math.min(w, h) < 560;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const textures = new THREE.TextureLoader();
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';
  const [droneFile, miniFile, medalFile, cartFile, photo, light, noise] = await Promise.all([
    loader.loadAsync(asset('/models/drone.glb')),
    loader.loadAsync(asset('/models/mini.glb')),
    loader.loadAsync(asset('/models/medal.glb')),
    loader.loadAsync(asset('/models/cart.glb')),
    textures.loadAsync(asset(small ? '/media/dusk-small.webp' : '/media/dusk.webp')),
    new HDRLoader().loadAsync(asset('/media/dusk-light.hdr')),
    noiseBlock(),
    // Only the real font: the metric fallback behind it fails to load where Arial is missing
    document.fonts.load(`800 200px ${family.split(',')[0]}`).catch(() => []),
  ]);
  photo.colorSpace = THREE.NoColorSpace;
  photo.minFilter = THREE.LinearMipmapLinearFilter;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, w / h, 0.05, 1200);
  scene.environment = environment(renderer, light);
  const key = new THREE.DirectionalLight();
  const rim = new THREE.DirectionalLight();
  scene.add(key, rim);
  const [seaSet, cloudSet] = [new THREE.Group(), new THREE.Group()];
  scene.add(seaSet, cloudSet);

  // ---- Sky, clouds, sea and city share one set of air
  const air = {
    uPhoto: { value: photo },
    uTint: { value: new THREE.Color() },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 0, -1) },
    uPhotoAmt: { value: 1 },
    uStars: { value: 1 },
    uTime: { value: 0 },
    uDrone: { value: new THREE.Vector3() },
  };
  const cloudTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const skyU = { ...air, uClouds: { value: cloudTarget.texture }, uRes: { value: new THREE.Vector2() }, uCloudy: { value: 0 } };
  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({ depthWrite: false, side: THREE.BackSide, uniforms: skyU, vertexShader: glsl.skyVert, fragmentShader: glsl.skyFrag }),
  );
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const cloudU = {
    ...air,
    uNoise: { value: noise },
    uProjInv: { value: camera.projectionMatrixInverse },
    uCam: { value: camera.matrixWorld },
    uEye: { value: camera.position },
    uSkyCol: { value: new THREE.Color() },
    uShade: { value: new THREE.Color() },
    uGlowAt: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Color() },
    uDrift: { value: new THREE.Vector3() },
  };
  const cloudScene = new THREE.Scene();
  const cloudQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: cloudU, vertexShader: glsl.cloudVert, fragmentShader: glsl.cloudFrag, defines: { STEPS: small ? 40 : 56 }, depthTest: false, depthWrite: false }),
  );
  cloudQuad.frustumCulled = false;
  cloudScene.add(cloudQuad);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.ShaderMaterial({ depthWrite: false, uniforms: air, vertexShader: glsl.seaVert, fragmentShader: glsl.seaFrag, defines: { WAVES: small ? 13 : 20 } }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.renderOrder = -9;
  seaSet.add(sea);

  const glow = glowTexture();
  const signs = createSigns(WORDS);
  const skyline = createSkyline(air, glow, signs);
  const codeTowers = createCodeTowers(signs, mist);
  cloudSet.add(codeTowers.group);
  seaSet.add(skyline.sea);
  cloudSet.add(skyline.clouds);

  // ---- The hero drone
  const drone = new THREE.Group();
  const model = droneFile.scene;
  drone.add(model);
  scene.add(drone);
  const parts: { node: THREE.Object3D; home: THREE.Vector3; to: THREE.Vector3; spin: number }[] = [];
  for (const [name, d] of Object.entries(spread)) {
    const node = model.getObjectByName(name);
    if (!node) throw new Error(`drone.glb has no part called ${name}`);
    const spin = name.startsWith('prop') ? (name.endsWith('fl') || name.endsWith('br') ? 1 : -1) : 0;
    parts.push({ node, home: node.position.clone(), to: new THREE.Vector3(...d), spin });
  }
  const count = small ? 5500 : 12000;
  const formations = makeFormations(model, count, MEDAL_AT);
  const dressed = new Map<string, THREE.Material>();
  const bladeMats: THREE.Material[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    const blade = !!o.parent && /prop/.test(`${o.name} ${o.parent.name}`);
    const id = `${m.name}${blade}`;
    if (!dressed.has(id)) {
      let made: THREE.Material = m.clone();
      if (['pearl', 'red', 'glass'].includes(m.name)) {
        made = new THREE.MeshPhysicalMaterial({ name: m.name, color: m.color, vertexColors: m.vertexColors, roughness: m.name === 'glass' ? 0.05 : 0.42, clearcoat: m.name === 'pearl' ? 0.55 : 1, clearcoatRoughness: 0.12 });
      } else if (m.name === 'coating') {
        made = new THREE.MeshPhysicalMaterial({ name: 'coating', color: '#4a7dff', roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.4, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8 });
      } else if (m.name === 'carbon') weave(made as THREE.MeshStandardMaterial);
      if (blade && m.name !== 'gunmetal' && m.name !== 'steel') {
        made.transparent = true;
        bladeMats.push(made);
      }
      dressed.set(id, made);
    }
    o.material = dressed.get(id)!;
  });
  /** The blur of a spinning propeller. */
  const discGeo = new THREE.RingGeometry(0.05, 0.58, 64, 1).rotateX(-Math.PI / 2);
  const discU = { uAmt: { value: 1 }, uTint: { value: new THREE.Color() } };
  const discMat = new THREE.ShaderMaterial({
    uniforms: discU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; vec4 p = vec4(position,1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: `uniform float uAmt; uniform vec3 uTint; varying vec2 vP; void main(){ float r = length(vP) / .57, a = atan(vP.y, vP.x);
      float s = .6 + .4 * pow(abs(sin(a * 1.5)), 3.); float k = smoothstep(.08, .3, r) * smoothstep(1., .96, r) * (.35 + .65 * r);
      gl_FragColor = vec4(uTint * (1. + 2.5 * smoothstep(.93, .97, r)), k * s * .2 * uAmt); }`,
  });
  for (const p of parts) {
    if (!p.spin) continue;
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = 0.085;
    p.node.add(disc);
  }
  const marina = createMarina(miniFile.scene, getComputedStyle(document.body).fontFamily);
  seaSet.add(marina.group);
  const navLights = (['fl', 'fr', 'bl', 'br'] as const).map((k) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: k[0] === 'f' ? new THREE.Color(3, 0.25, 0.35) : new THREE.Color(2.4, 2.2, 1.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.set(0, -0.05, 0);
    model.getObjectByName(`arm_${k}`)!.add(s);
    return s;
  });
  // ---- The fleet: flies past over the sea, carries the screens at night
  const screens = createScreens(w / h);
  cloudSet.add(screens.group);
  const map = createCityMap(small, glow);
  cloudSet.add(map.group);
  const flockCount = small ? 14 : 32;
  const mappers = 5;
  const fleet = Math.max(flockCount, screens.carriers.length + mappers);
  const minis: THREE.InstancedMesh[] = [];
  miniFile.scene.updateWorldMatrix(true, true);
  miniFile.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = new THREE.InstancedMesh(o.geometry, o.material, fleet);
    m.userData.local = o.matrixWorld.clone();
    minis.push(m);
  });
  const miniDiscs = new THREE.InstancedMesh(discGeo, discMat, fleet * 4);
  const seats4 = [[0.85, 0.62], [-0.85, 0.62], [0.85, -0.62], [-0.85, -0.62]].map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0.17, z));
  const flock = Array.from({ length: flockCount }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (3 + Math.random() * 20),
    y: 2.5 + Math.random() * 15,
    z: Math.random(),
    s: 0.5 + Math.random() * 0.5,
    p: Math.random() * 9,
  }));
  const fleetGlow = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(fleet * 3), 3)),
    new THREE.PointsMaterial({ map: glow, size: 0.7, color: new THREE.Color(2.6, 0.35, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  );
  for (const m of [...minis, miniDiscs, fleetGlow]) {
    m.frustumCulled = false;
    scene.add(m);
  }

  // ---- The President's medal
  const honour = new THREE.Group();
  honour.add(medalFile.scene);
  seaSet.add(honour);
  const goldColor = { gold: '#f3b83f', silver: '#eef0f2', bronze: '#b98052' } as const;
  medalFile.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = o.material as THREE.MeshStandardMaterial;
      if (m.name.startsWith('ribbon')) m.side = THREE.DoubleSide;
      else {
        m.envMapIntensity = 1.15;
        m.roughness = Math.max(m.roughness, 0.33);
      }
    }
  });

  // And the 43 from competition
  const profile = [[0, 0.03], [0.72, 0.03], [0.76, 0.07], [0.95, 0.07], [1, 0.03], [1, -0.03], [0.95, -0.07], [0.76, -0.07], [0.72, -0.03], [0, -0.03]];
  const coinGeo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40).toNonIndexed();
  coinGeo.computeVertexNormals();
  coinGeo.rotateX(Math.PI / 2);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.22 : 0.55;
    if (i) starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.11, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -0.055);
  const seats = (
    [
      { kind: 'gold', n: medals.gold, r: 3.95 },
      { kind: 'bronze', n: medals.bronze, r: 3.2 },
      { kind: 'silver', n: medals.silver, r: 2.45 },
    ] as const
  ).flatMap((row) =>
    Array.from({ length: row.n }, (_, i) => {
      const a = Math.PI * (1.09 - (1.18 * i) / (row.n - 1));
      return { kind: row.kind, x: Math.cos(a) * row.r, y: Math.sin(a) * row.r, i };
    }),
  );
  const coinMat = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.42, envMapIntensity: 1 });
  const coins = [coinGeo, starGeo].map((g) => {
    const m = new THREE.InstancedMesh(g, coinMat, seats.length);
    seats.forEach((s, i) => m.setColorAt(i, new THREE.Color(goldColor[s.kind])));
    m.frustumCulled = false;
    seaSet.add(m);
    return m;
  });

  // ---- Earth
  const globe = createGlobe(small, renderer.capabilities.getMaxAnisotropy());
  scene.add(globe.group);
  const exhibits = createExhibits(cartFile.scene, small, renderer.capabilities.getMaxAnisotropy(), [family, getComputedStyle(document.body).fontFamily]);
  scene.add(exhibits.group);

  // ---- The lights
  const lights = new THREE.BufferGeometry();
  const aRand = new THREE.BufferAttribute(new Float32Array(count * 4).map(Math.random), 4);
  lights.setAttribute('aRand', aRand);
  lights.setAttribute('position', formations.sea.pos);
  const lightU = {
    uTime: air.uTime,
    uMove: { value: 0 },
    uReach: { value: 0 },
    uFromM: { value: new THREE.Matrix4() },
    uToM: { value: new THREE.Matrix4() },
    uFromK: { value: new THREE.Vector4() },
    uToK: { value: new THREE.Vector4() },
    uPx: { value: 1000 },
    uAlpha: { value: 1 },
    uPointer: { value: new THREE.Vector3() },
  };
  const lightMeshes = [1, 0].map((mirror) => {
    const p = new THREE.Points(
      lights,
      new THREE.ShaderMaterial({
        uniforms: { ...lightU, uMirror: { value: mirror } },
        vertexShader: glsl.lightsVert,
        fragmentShader: glsl.lightsFrag,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    p.frustumCulled = false;
    p.renderOrder = mirror ? -6 : 5;
    scene.add(p);
    return p;
  });
  const setPair = (a: Formation, b: Formation) => {
    if (lights.getAttribute('aFrom') === a.pos && lights.getAttribute('aTo') === b.pos) return;
    lights.setAttribute('aFrom', a.pos);
    lights.setAttribute('aTo', b.pos);
    lights.setAttribute('aFromTint', a.tint);
    lights.setAttribute('aToTint', b.tint);
  };

  /** Distance needed to keep the shot's subject in frame. */
  function fit(s: { at: number[]; to: number[]; fov: number; wide: number; tallWide?: number }, aspect: number) {
    const d = Math.hypot(s.at[0] - s.to[0], s.at[1] - s.to[1], s.at[2] - s.to[2]);
    // Tablets show less height than phones, so the camera stands further back
    const wide = aspect < TALL ? (s.tallWide ?? s.wide) * Math.max(1, Math.sqrt(aspect / 0.46)) : s.wide;
    return Math.max(d, wide / (2 * Math.tan(THREE.MathUtils.degToRad(s.fov / 2)) * aspect));
  }

  /** The words have to fit the screen, so they are laid out again when its shape changes. */
  let warming = true;
  let laidOut = 0;
  let before = 0;
  const layWords = () => {
    const aspect = w / h;
    if (Math.abs(aspect - laidOut) < 0.08) return;
    laidOut = aspect;
    const tall = aspect < TALL;
    // A narrow screen sees a narrow piece of the shore, so the towers move closer together
    const squeeze = clamp(aspect / 1.5, 0.36, 1);
    skyline.squeeze(squeeze);
    marina.squeeze(squeeze);
    const put = (id: FormationId, u: number, lines: string[], share: number, up: number, depth?: number) => {
      const s = shotAt(u);
      const f = formations[id];
      const half = Math.tan(THREE.MathUtils.degToRad(s.fov / 2));
      let [dist, y, z] = [depth ?? 0, 0, 0];
      if (!depth) {
        const len = Math.hypot(s.at[0] - s.to[0], s.at[1] - s.to[1], s.at[2] - s.to[2]);
        const back = fit(s, aspect) / len;
        const cam = s.at.map((v, i) => s.to[i] + (v - s.to[i]) * back);
        const pitch = Math.atan2(s.to[1] - cam[1], cam[2] - s.to[2]);
        z = NAME_Z;
        dist = cam[2] - (f.at.z + z);
        y = cam[1] + dist * Math.tan(pitch + Math.atan(up * half));
      } else y = up * half * dist;
      const r = depth ? 0.03 : 1.2;
      wordPoints(lines, 2 * half * dist * aspect * share, count, family).forEach(([x, py], i) => f.pos.setXYZ(i, x, y + py, z + (aRand.getX(i) - 0.5) * r));
      f.pos.needsUpdate = true;
      // Small words pack the same lights tighter, so each one is dimmer
      f.k.z = (id === 'work' || id === 'experience' ? 0.9 : 1.6) * (tall ? 0.5 : 1);
    };
    put('name', 0, tall ? ['AHMED', 'BADR'] : ['AHMED BADR'], tall ? 0.84 : 0.84, tall ? 0.42 : 0.33);
    exhibits.place(aspect, (u) => globe.pose(u, aspect), globe.pinAt);
    put('code', 11.2, ['CODE'], tall ? 0.8 : 0.5, 0.3);
    put('work', 18.35, ['WORK'], tall ? 0.8 : 0.5, 0.26);
    put('experience', 26.8, ['EXPERIENCE'], tall ? 0.92 : 0.8, 0.02, 12);
    put('talk', END, tall ? ["LET'S", 'TALK'] : ["LET'S TALK"], tall ? 0.74 : 0.64, tall ? 0.42 : 0.32);
  };

  // ---- Film look
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.62, 1.05);
  composer.addPass(bloom);
  const finish = new ShaderPass(glsl.finishShader);
  finish.uniforms.uVeilCol.value = new THREE.Color();
  composer.addPass(finish);

  const anchors: World['anchors'] = { eye: { x: 0, y: 0 }, brain: { x: 0, y: 0 }, team: { x: 0, y: 0 }, lens: { x: 0, y: 0 } };
  const world: World = { render, anchors, lensRadius: 0, resize, setDpr, dispose };
  const v = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const look = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const m5 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();

  const project = (node: THREE.Object3D, offset: [number, number, number], out: Anchor) => {
    v.set(...offset);
    node.localToWorld(v).project(camera);
    out.x = (v.x * 0.5 + 0.5) * w;
    out.y = (0.5 - v.y * 0.5) * h;
  };

  const placeFormation = (f: Formation, u: number, time: number, out: THREE.Matrix4) => {
    euler.set(...(f.turn?.(time, u) ?? [0, 0, 0]));
    out.compose(f.at, quat.setFromEuler(euler), v2.setScalar(f.scale?.(u) ?? 1));
    if (f.held) out.premultiply(camera.matrixWorld);
    else if (f.stop) out.premultiply(exhibits.base(f.stop));
  };

  const tall = () => w / h < TALL;
  /** Flies the hero drone. Everything outside the sea and space. */
  function flyAbove(u: number, time: number, bob: number) {
    const cam = camera.position;
    let scale = 1;
    if (u < 12) {
      drone.position.set(track(u, [[10.4, -9], [11.2, 0], [11.7, 0.5], [12, Math.sin(time * 0.16 - 1.9) * (tall() ? 3.2 : 5.6)]]), 2.35 + bob, 9);
      drone.rotation.set(0.05, 0.35, track(u, [[10.5, -0.35], [11.2, 0], [11.6, 0], [12, Math.sin(time * 0.16 - 1.9) * 0.12]]));
      const a = time * 0.16 - 1.9;
      const go = ramp(u, 11.55, 12);
      drone.position.z = lerp(9, Math.cos(a) * 3.4, go);
      drone.position.y = lerp(2.35, 5.2 + Math.sin(a * 2) * 0.7, go) + bob;
      drone.rotation.y = lerp(0.35, a + Math.PI / 2, go);
      scale = lerp(1, 0.62, go);
    } else if (u < 16.3) {
      // Weaves round the language towers, then drops in ahead of the camera
      const a = (u - 12) * 1.7 - 1.9 + time * 0.16;
      const go = ramp(u, 15.55, 16.25);
      drone.position.set(Math.sin(a) * (tall() ? 3.2 : 5.6) * (1 - go), lerp(5.2 + Math.sin(a * 2) * 0.7, 2.35, go) + bob, lerp(Math.cos(a) * 3.4, cam.z - 9, go));
      drone.rotation.set(0.12, lerp(a + Math.PI / 2, Math.PI, go), lerp(Math.sin(a) * 0.12, 0, go));
      scale = lerp(0.62, 1, go);
    } else if (u < 18.85) {
      // Leads the way into the night, and turns round under the next word
      const rush = hump(u, 16.3, 16.9, 17.3, 17.9);
      const there = ramp(u, 17.4, 18.1);
      const off = ramp(u, 18.6, 18.85);
      drone.position.set(Math.sin((u - 16.3) * 5) * (tall() ? 0.4 : 1.6) * rush - off * 3, lerp(2.35, 2.9, there) + bob + off * 3, lerp(cam.z - 9, -97, there));
      drone.rotation.set(lerp(0.12, 0.05, there) + rush * 0.16, lerp(Math.PI, 0.35, there), -Math.cos((u - 16.3) * 5) * 0.4 * rush);
    } else {
      // Films the screens, then climbs away
      const go = ramp(u, 20.6, 21.4);
      drone.position.set(lerp(-5.9, 16, go), 2.1 + bob + go * 9, lerp(-99.5, -116, go));
      drone.rotation.set(0.05, 2.2, Math.sin(go * Math.PI) * -0.45);
      scale = 0.8;
      drone.visible = u < 21.4 && w / h >= TALL;
    }
    drone.scale.setScalar(scale);
  }

  function render(f: Frame) {
    const { u, time } = f;
    const dt = clamp(time - before, 0, 0.1);
    before = time;
    const aspect = w / h;
    const tall = aspect < TALL;
    const inClouds = u > TO_CLOUDS && u <= TO_SPACE;
    const inSpace = u > TO_SPACE && u <= TO_SEA;
    const closing = u > TO_SEA;
    const atSea = !inClouds && !inSpace;

    // Camera
    const s = shotAt(u);
    camera.fov = s.fov;
    camera.aspect = aspect;
    if (u > 14 && !warming) {
      globe.load((t) => renderer.initTexture(t)).catch(() => {});
      map.load().catch(() => {});
    }
    if (inSpace) {
      const off = ramp(u, 27.1, 27.5) * (1 - ramp(u, 43.1, 43.4));
      camera.setViewOffset(w, h, tall ? 0 : -0.13 * w * off, tall ? 0.13 * h * off : 0, w, h);
      globe.fly(camera, u, aspect, f.pointer);
    } else {
      v.set(s.at[0] - s.to[0], s.at[1] - s.to[1], s.at[2] - s.to[2]);
      const dist = v.length();
      v.multiplyScalar(fit(s, aspect) / dist);
      look.set(...s.to);
      camera.position.copy(look).add(v);
      const sway = u > 3 && u < 4.4 ? 0 : 1;
      camera.position.x += f.pointer.x * 0.35 * sway;
      camera.position.y += f.pointer.y * 0.18 * sway;
      if (atSea) camera.position.y = Math.max(0.5, camera.position.y);
      camera.lookAt(look);
      camera.setViewOffset(w, h, tall ? 0 : -s.x * w, (tall ? s.tallY : s.y) * h, w, h);
    }
    camera.updateMatrixWorld();

    // Air
    const a = airAt(u);
    air.uTint.value.setRGB(...a.tint);
    air.uZenith.value.setRGB(...a.zenith);
    air.uHorizon.value.setRGB(...a.horizon);
    air.uSunCol.value.setRGB(...a.sun);
    air.uDeep.value.setRGB(...a.deep);
    air.uPhotoAmt.value = a.photo;
    air.uStars.value = a.stars;
    air.uSunDir.value.set(inClouds ? 0.08 : 0.02, a.sunY, -1).normalize();
    air.uTime.value = time;
    scene.environmentIntensity = a.env * track(u, [[1, 1], [1.6, 1.5], [2.4, 1.5], [3, 1]]);
    const cold = clamp(1 - a.photo * 1.4);
    key.color.setRGB(lerp(1, 0.62, cold), lerp(0.82, 0.78, cold), lerp(0.7, 1, cold));
    key.intensity = 1.5 * a.key;
    // Kept at the same angle from any distance, or flat metal mirrors it straight back
    key.position.copy(camera.position).add(v.set(4, 6, 3).multiplyScalar(inSpace ? 1 : Math.max(1, camera.position.distanceTo(v2.set(...s.to)) / 9))).sub(inSpace ? look.set(0, 0, 0) : v2.set(...s.to));
    const peak = Math.max(...a.sun);
    rim.color.setRGB(a.sun[0] / peak, a.sun[1] / peak, a.sun[2] / peak);
    rim.intensity = 2.6 * a.key;
    rim.position.set(-0.25, 0.3, -1);

    seaSet.visible = atSea;
    cloudSet.visible = inClouds;
    globe.group.visible = exhibits.group.visible = inSpace;
    exhibits.update(inSpace && !warming ? u : 0, time, f.playing && inSpace);
    map.update(warming ? 0 : u, time, (renderer.domElement.height / 2) * camera.projectionMatrix.elements[5]);
    skyU.uCloudy.value = inClouds ? 1 : 0;

    // Hero drone: opens, closes, stares, leads the swarm out, then goes to work
    const open = hump(u, 1.0, 1.65, 2.3, 2.85);
    const bob = Math.sin(time * 1.3) * 0.045 * (1 - hump(u, 2.6, 3, 4.2, 4.3));
    drone.visible = true;
    drone.scale.setScalar(1);
    if (inSpace) globe.update(u, time, drone);
    else if (inClouds) flyAbove(u, time, bob);
    else if (closing) {
      drone.position.set(0, (tall ? 3.1 : 2.55) + bob + (1 - ramp(u, TO_SEA, 44.55)) * 5, 0);
      drone.rotation.set(0.06, 0.5 + Math.sin(time * 0.35) * 0.25, 0);
    } else if (u > 4.2) {
      const go = ramp(u, 6.0, 6.8);
      drone.visible = u < 6.9;
      drone.position.set(track(u, [[4.2, -4], [6.1, 2.4]]), 6.4 + bob * 3 + go * 14, track(u, [[4.2, 15], [6.1, 8]]) - go * 40);
      drone.rotation.set(0.2 + go * 0.3, Math.PI + track(u, [[4.2, -0.25], [6.1, 0.3]]), Math.sin(u * 2.1) * 0.22);
    } else {
      drone.position.copy(HERO);
      drone.position.y += bob + (1 - ramp(f.rise, 0, 0.75)) * -3.2;
      drone.rotation.set(
        track(u, [[0, 0.04], [0.7, 0.24], [1.3, 0.02], [2.6, 0.02], [3, 0]]),
        track(u, [[0, 0.42], [1.2, 0.1], [2.4, -0.12], [2.95, 0]]) + Math.sin(time * 0.4) * 0.05 * (1 - ramp(u, 2, 2.9)),
        track(u, [[0, 0], [0.6, -0.2], [1.2, 0]]) + Math.sin(time * 0.9) * 0.015 * (1 - ramp(u, 2.6, 3)),
      );
    }
    for (const p of parts) {
      p.node.position.copy(p.home).addScaledVector(p.to, open);
      if (p.spin) p.node.rotation.y = time * p.spin * lerp(31, 1.2, open);
    }
    bladeMats.forEach((m) => (m.opacity = lerp(0.42, 1, open)));
    discU.uAmt.value = 1 - open;
    discU.uTint.value.setRGB(0.5, 0.52, 0.62).multiplyScalar(lerp(0.35, 1, a.photo));
    const blink = 0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(time * 3.2)), 8);
    navLights.forEach((n) => n.scale.setScalar((0.16 + blink * 0.26) * (1 - open * 0.6)));
    drone.updateMatrixWorld(true);
    air.uDrone.value.copy(drone.position);
    if (!drone.visible) air.uDrone.value.y = 50;

    skyline.update(u, time);
    if (inClouds) codeTowers.update(u, dt || 1 / 60, f.lit ?? null);
    if (atSea) marina.update(u, time, f.rise, a.photo, w, h);

    // Fleet
    screens.update(inClouds && !warming ? u : 0, time, f.playing && inClouds);
    const passing = u > 4.2 && u < 7;
    const carrying = inClouds && u > 18.3 && u < 25.4;
    const n = passing ? flockCount : carrying ? screens.carriers.length + mappers : 0;
    for (const m of [...minis, miniDiscs, fleetGlow]) m.visible = n > 0;
    if (n) {
      const glowAt = fleetGlow.geometry.getAttribute('position');
      for (let i = 0; i < n; i++) {
        let size = 1;
        if (passing) {
          const d = flock[i];
          size = d.s;
          v.set(d.x + Math.sin(time * 0.6 + d.p) * 0.6, d.y + Math.sin(time * 0.9 + d.p * 2) * 0.4, 30 - ((d.z * 90 + (u - 4.2) * 26 + time * 1.6) % 90));
          euler.set(0.2, Math.PI, Math.sin(time * 0.6 + d.p) * 0.2);
        } else if (i >= screens.carriers.length) {
          const lane = i - screens.carriers.length;
          size = u > 20.9 && u < 23.9 ? 0.85 : 0.0001;
          map.drone(u, lane, time, v);
          euler.set(0.16, Math.PI, Math.sin(time * 0.8 + lane) * 0.05);
        } else {
          const { screen, hook } = screens.carriers[i];
          size = screen.g.visible ? 0.72 : 0.0001;
          screen.g.updateMatrixWorld();
          v.copy(hook).applyMatrix4(screen.g.matrixWorld);
          v.y += 0.1;
          euler.set(0.03, screen.turn + 0.25 * Math.sign(hook.x), Math.sin(time + i) * 0.03);
        }
        m4.compose(v, quat.setFromEuler(euler), v2.setScalar(size));
        for (const m of minis) m.setMatrixAt(i, m5.multiplyMatrices(m4, m.userData.local as THREE.Matrix4));
        seats4.forEach((seat, k) => miniDiscs.setMatrixAt(i * 4 + k, m5.multiplyMatrices(m4, seat)));
        glowAt.setXYZ(i, v.x, v.y - 0.12 * size, v.z);
      }
      for (const m of minis) {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
      }
      miniDiscs.count = n * 4;
      miniDiscs.instanceMatrix.needsUpdate = true;
      fleetGlow.geometry.setDrawRange(0, n);
      glowAt.needsUpdate = true;
    }

    // Medal: drops in on its ribbon, turning, and settles face on
    const gone = ramp(u, 9.55, 10.2);
    honour.visible = u > 6.3 && u < 10.3;
    if (honour.visible) {
      const drop = ramp(u, 6.4, 7.15);
      honour.position.copy(MEDAL_AT);
      honour.position.y += (1 - drop) * 7 + gone * 9;
      honour.rotation.set(
        Math.sin(time * 0.8) * 0.02,
        track(u, [[6.4, -7.2], [7.3, -0.35], [8.2, 0.42], [8.8, Math.PI * 2], [9.6, Math.PI * 2]]) + Math.sin(time * 0.6) * 0.07 + f.pointer.x * 0.25,
        Math.sin(time * 0.9) * 0.015,
      );
      honour.scale.setScalar(track(u, [[7, 1.42], [8.2, 1.42], [8.9, 1.55]]));
    }
    const fan = u > 8.2 && u < 10.4;
    coins.forEach((c) => (c.visible = fan));
    if (fan) {
      seats.forEach((seat, i) => {
        const wait = 0.35 * (seat.i / 17);
        const k = ramp(u, 8.25 + wait, 8.75 + wait);
        const off = ramp(u, 9.5 + wait * 0.6, 10.05 + wait * 0.6);
        euler.set(0, (1 - k) * 9 + Math.sin(time * 0.9 + seat.x) * 0.22 + off * 4, 0);
        m4.compose(
          v.set(MEDAL_AT.x + seat.x * k, MEDAL_AT.y - 0.35 + seat.y * k + off * 11, -1.2 * (1 - k) - 0.3),
          quat.setFromEuler(euler),
          v2.setScalar(Math.max(0.31 * k, 0.0001)),
        );
        coins.forEach((c) => c.setMatrixAt(i, m4));
      });
      coins.forEach((c) => (c.instanceMatrix.needsUpdate = true));
    }

    // Lights
    let i = flights.length - 1;
    while (i > 0 && flights[i][0] > u) i--;
    const [start, stop, id, reach] = flights[i];
    const to = formations[id];
    const from = i === 0 ? formations.sea : start === stop ? to : formations[flights[i - 1][2]];
    setPair(from, to);
    lightU.uMove.value = i === 0 ? f.rise : start === stop ? 1 : clamp((u - start) / (stop - start));
    lightU.uReach.value = reach;
    placeFormation(from, u, time, lightU.uFromM.value);
    placeFormation(to, u, time, lightU.uToM.value);
    lightU.uFromK.value.copy(from.k);
    lightU.uToK.value.copy(to.k);
    lightU.uAlpha.value = (i === 0 ? 0.35 + 0.65 * ramp(f.rise, 0, 0.4) : 1) * track(u, [[8.2, 1], [8.9, 0.7], [9.7, 0.6], [10.2, 0], [10.29, 0], [10.31, 1]]);
    lightU.uPx.value = (renderer.domElement.height / 2) * camera.projectionMatrix.elements[5];
    lightMeshes[0].visible = atSea;
    // Where the pointer meets the plane the words stand on
    v.set(f.pointer.x, f.pointer.y, 0.5).unproject(camera).sub(camera.position);
    const far = (NAME_Z + to.at.z - camera.position.z) / v.z;
    lightU.uPointer.value.set(camera.position.x + v.x * far, camera.position.y + v.y * far, f.pointer.on);

    // Clouds first, at low resolution
    if (inClouds) {
      cloudU.uSkyCol.value.setRGB(...a.sky);
      cloudU.uShade.value.setRGB(...a.shade);
      cloudU.uDrift.value.set(time * 0.22, -time * 0.03, time * -0.35);
      cloudU.uGlowAt.value.copy(screens.glowAt);
      cloudU.uGlow.value.setRGB(0.5, 0.75, 1.1).multiplyScalar(screens.glow() * 1.5);
      if (u > 21.2) {
        cloudU.uGlowAt.value.set(30, -1.5, -138);
        cloudU.uGlow.value.setRGB(0.3, 0.6, 1.15).multiplyScalar(hump(u, 21.2, 22.7, 24.7, 25) * 1.3);
      }
      renderer.setRenderTarget(cloudTarget);
      renderer.render(cloudScene, camera);
      renderer.setRenderTarget(null);
    }

    finish.uniforms.uVeil.value = veilAt(u);
    const cool = u > 20;
    finish.uniforms.uVeilCol.value.setRGB(...(cool ? (u > 40.6 ? [0.3, 0.27, 0.42] : [0.05, 0.08, 0.17]) : [0.6, 0.34, 0.33]) as [number, number, number]);
    finish.uniforms.uTime.value = time;
    finish.uniforms.uAspect.value = aspect;
    bloom.strength = inSpace ? 0.3 : 0.34;
    composer.render();

    if (u > 0.8 && u < 4.3) {
      project(model.getObjectByName('lens_glass')!, [0, -0.09, 0.9], anchors.lens);
      project(model.getObjectByName('camera')!, [-0.06, -0.12, 0.88], anchors.eye);
      project(model.getObjectByName('board')!, [0.14, 0.03, 0.1], anchors.brain);
      project(model.getObjectByName('arm_fl')!, [0, -0.06, 0.07], anchors.team);
      const d = v.set(0, -0.09, 0.9).applyMatrix4(drone.matrixWorld).distanceTo(camera.position);
      world.lensRadius = ((0.07 / d) * camera.projectionMatrix.elements[5] * h) / 2;
    }
  }

  function size() {
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    renderer.getDrawingBufferSize(skyU.uRes.value);
    const k = Math.min(1, (small ? 330 : 660) / Math.max(w, 1)) * Math.min(1, dpr);
    cloudTarget.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
  }
  function resize(nw: number, nh: number) {
    w = nw;
    h = nh;
    size();
    layWords();
  }
  function setDpr(d: number) {
    dpr = d;
    size();
  }
  function dispose() {
    screens.dispose();
    exhibits.dispose();
    marina.dispose();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
        if (!(o instanceof THREE.Sprite)) o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    cloudQuad.material.dispose();
    cloudQuad.geometry.dispose();
    for (const t of [scene.environment, glow, photo, noise, signs.map]) t?.dispose();
    cloudTarget.dispose();
    composer.dispose();
    renderer.dispose();
  }

  size();
  layWords();
  await Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(cloudScene, camera)]);
  // One frame of every set goes to the graphics card now, so nothing stutters when it first comes on screen
  for (const u of [5.8, 8.9, 12.6, 22.5, 29.5, 41, 0]) render({ u, time: 0, rise: 0, playing: false, pointer: { x: 0, y: 0, on: 0 } });
  warming = false;
  return world;
}
