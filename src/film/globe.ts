import * as THREE from 'three';
import { asset } from '@/data/content';
import { arcFrag, arcVert, airFrag, earthFrag, earthVert } from './shaders';
import { hump, lerp, ramp, track } from './timeline';

const R = 10;
const ALAMEIN = [30.83, 28.95] as const;
const LOUISVILLE = [38.25, -85.76] as const;
const BLACKSBURG = [37.23, -80.41] as const;
const HARRISONBURG = [38.45, -78.87] as const;

const point = ([lat, lon]: readonly [number, number], r = R) => {
  const [a, o] = [THREE.MathUtils.degToRad(lat), THREE.MathUtils.degToRad(lon)];
  return new THREE.Vector3(Math.sin(o) * Math.cos(a), Math.sin(a), Math.cos(o) * Math.cos(a)).multiplyScalar(r);
};

/** Flights between the places. `remote` ones are a beam: nobody travelled. */
const trips = [
  { from: ALAMEIN, to: LOUISVILLE, a: 28.35, b: 28.95, out: 29.05, remote: false },
  { from: ALAMEIN, to: BLACKSBURG, a: 31.35, b: 31.85, out: 32.3, remote: true },
  { from: ALAMEIN, to: HARRISONBURG, a: 34.95, b: 35.55, out: 35.65, remote: false },
  { from: HARRISONBURG, to: ALAMEIN, a: 38.1, b: 38.7, out: 38.8, remote: false },
  // SkyVision was built on both ends
  { from: ALAMEIN, to: HARRISONBURG, a: 38.85, b: 39.4, out: 39.85, remote: true },
];

/** Where the camera is over the Earth: [film clock, latitude, longitude, distance from the ground, tilt].
 *  At a stop the place itself sits low in the frame, so what was made there can stand on it. */
const path = [
  [26, 4, -28, 34, 0],
  [26.8, 12, 2, 25, 0.05],
  [27.55, 39.6, 25, 8.2, 0.72],
  [28.35, 40.6, 26.6, 7.8, 0.74],
  [28.65, 44, -30, 17, 0.35],
  [29, 47, -89.6, 8.2, 0.72],
  [31.3, 47.8, -87.6, 7.6, 0.74],
  [31.85, 46.2, -84.2, 8.1, 0.72],
  [35, 47, -82.6, 7.6, 0.74],
  [35.55, 47.2, -82.8, 8.1, 0.72],
  [38.1, 48, -80.8, 7.6, 0.74],
  [38.4, 44, -30, 17, 0.35],
  [38.75, 39.6, 25, 8.2, 0.72],
  [43.1, 41, 27.4, 7.6, 0.74],
  [43.7, 30.8, 29, 1.6, 0.3],
] as const;

export function createGlobe(small: boolean, maxAnisotropy: number) {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const day = new THREE.Vector3();
  const u = {
    uNight: { value: null as THREE.Texture | null },
    uEgypt: { value: null as THREE.Texture | null },
    uUsa: { value: null as THREE.Texture | null },
    uHasDetail: { value: 0 },
    /** City lights step back while something stands on them. */
    uDim: { value: 1 },
    uDay: { value: day },
  };
  const ball = new THREE.SphereGeometry(R, 128, 96);
  const earth = new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: u, vertexShader: earthVert, fragmentShader: earthFrag }));
  const air = new THREE.Mesh(
    ball,
    new THREE.ShaderMaterial({ uniforms: u, vertexShader: earthVert, fragmentShader: airFrag, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
  );
  air.scale.setScalar(1.075);
  group.add(earth, air);

  const arcs = trips.map((t) => {
    const [a, b] = [point(t.from).normalize(), point(t.to).normalize()];
    const angle = a.angleTo(b);
    const pts = Array.from({ length: 65 }, (_, i) => {
      const k = i / 64;
      const s = Math.sin(angle);
      return a.clone().multiplyScalar(Math.sin((1 - k) * angle) / s).addScaledVector(b, Math.sin(k * angle) / s).multiplyScalar(R + Math.sin(k * Math.PI) * angle * 1.5 + 0.02);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const uniforms = { uGo: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uDash: { value: t.remote ? 1 : 0 }, uColor: { value: new THREE.Color(...(t.remote ? [0.4, 1.1, 2.2] : [2.6, 1.1, 0.4]) as [number, number, number]) } };
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 160, t.remote ? 0.012 : 0.018, 6),
      new THREE.ShaderMaterial({ uniforms, vertexShader: arcVert, fragmentShader: arcFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    group.add(mesh);
    return { ...t, curve, mesh, uniforms };
  });

  const pinGeo = new THREE.RingGeometry(0.93, 1, 64);
  const pins = [ALAMEIN, LOUISVILLE, BLACKSBURG, HARRISONBURG].map((p) => {
    const m = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.7), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(point(p, R + 0.02));
    m.lookAt(m.position.clone().multiplyScalar(2));
    group.add(m);
    return m;
  });
  const pinOn = [
    [27.2, 27.5, 99, 100],
    [28.9, 29.1, 31.2, 31.4],
    [31.7, 31.9, 34.9, 35.1],
    [35.4, 35.6, 38, 38.2],
  ];

  let asked = false;
  /** Fetches the pictures of the Earth once; `ready` gets each one before it is needed. */
  const load = async (ready: (t: THREE.Texture) => void) => {
    if (asked) return;
    asked = true;
    const get = async (name: string) => {
      const t = await loader.loadAsync(asset(`/media/${name}.jpg`));
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = Math.min(8, maxAnisotropy);
      ready(t);
      return t;
    };
    u.uNight.value = await get('earth-night');
    if (small) return;
    [u.uEgypt.value, u.uUsa.value] = await Promise.all([get('earth-egypt'), get('earth-usa')]);
    u.uHasDetail.value = 1;
  };

  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const up = new THREE.Vector3();
  const north = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const keys = (i: 1 | 2 | 3 | 4) => path.map((p) => [p[0], p[i]] as const);
  const [lats, lons, dists, tilts] = [keys(1), keys(2), keys(3), keys(4)];

  /** Puts the camera over the Earth. */
  function fly(camera: THREE.PerspectiveCamera, at: number, aspect: number, sway: { x: number; y: number }) {
    const [lat, lon] = [track(at, lats), track(at, lons) + sway.x * 1.4];
    const back = aspect < 1 ? 1.35 : 1;
    const close = 1 - ramp(at, 43.1, 43.5);
    const d = track(at, dists) * back;
    const tilt = track(at, tilts) + sway.y * 0.03;
    look.copy(point([lat - (aspect < 1 ? 5 * close : 0), lon]));
    up.copy(look).normalize();
    north.set(0, 1, 0).addScaledVector(up, -up.y).normalize();
    eye.copy(look).addScaledVector(up, Math.cos(tilt) * d).addScaledVector(north, -Math.sin(tilt) * d);
    camera.position.copy(eye);
    camera.up.copy(north).addScaledVector(up, 0.4).normalize();
    // Look at the middle of the Earth from far out, at the ground when close
    camera.lookAt(look.multiplyScalar(lerp(1, 0.05, ramp(d, 14, 26))));
    camera.up.set(0, 1, 0);
    // The sun sits just behind the edge of the Earth, up and to the right
    day.copy(north).multiplyScalar(0.8).addScaledVector(up, -0.42).addScaledVector(ahead.crossVectors(north, up), 0.55).normalize();
  }

  /** Where the camera will be at a given moment, whatever it is doing now. */
  const stand = new THREE.PerspectiveCamera();
  const pose = (at: number, aspect: number) => {
    fly(stand, at, aspect, { x: 0, y: 0 });
    stand.updateMatrixWorld();
    return stand.matrixWorld;
  };
  const pinAt = (i: number) => pins[i].position;

  function update(at: number, time: number, drone: THREE.Object3D) {
    drone.visible = false;
    u.uDim.value = 1 - 0.68 * Math.max(hump(at, 27.2, 27.6, 28.2, 28.5), hump(at, 28.9, 29.2, 31.1, 31.4), hump(at, 31.7, 32, 37.9, 38.2), hump(at, 38.6, 38.9, 43, 43.3));
    arcs.forEach((t) => {
      const go = ramp(at, t.a, t.b);
      t.uniforms.uGo.value = go;
      t.uniforms.uTime.value = time;
      t.uniforms.uFade.value = 1 - ramp(at, t.out, t.out + 0.3);
      t.mesh.visible = go > 0 && t.uniforms.uFade.value > 0;
      if (!t.remote && go > 0 && go < 1) {
        t.curve.getPointAt(go, drone.position);
        t.curve.getPointAt(Math.min(1, go + 0.01), ahead);
        if (go > 0.985) ahead.copy(drone.position).add(t.curve.getTangentAt(1, eye));
        drone.up.copy(drone.position).normalize();
        drone.position.addScaledVector(drone.up, 0.12);
        ahead.addScaledVector(drone.up, 0.12);
        drone.lookAt(ahead);
        drone.up.set(0, 1, 0);
        drone.scale.setScalar(0.62 * ramp(go, 0, 0.12) * (1 - ramp(go, 0.9, 1)));
        drone.visible = true;
      }
    });
    pins.forEach((p, i) => {
      const [a, b, c, d] = pinOn[i];
      const on = ramp(at, a, b) * (1 - ramp(at, c, d));
      const pulse = (time * 0.45 + i * 0.3) % 1;
      p.visible = on > 0;
      p.scale.setScalar(0.06 + pulse * 0.34);
      (p.material as THREE.MeshBasicMaterial).opacity = on * (1 - pulse);
    });
  }

  return { group, load, fly, update, pose, pinAt };
}
