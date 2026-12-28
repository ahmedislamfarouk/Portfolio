import * as THREE from 'three';
import { asset } from '@/data/content';
import { clamp, hump, ramp } from './timeline';

/** The simulated neighbourhood as the swarm's depth cameras measure it: points of light that appear where a drone has just been.
 *  File: four floats (count, half width, half depth, height), then 16-bit positions, then 8-bit colours. */

const LANES = 5;
const LATE = [0, 0.1, 0.03, 0.13, 0.06];
const HALF = 11.4;

const vert = /* glsl */ `
attribute vec3 aColor;
uniform float uScan, uPx, uOut;
varying vec3 vC;
varying float vA;
void main() {
  float lane = clamp(floor((position.x * .5 + .5) * 5.), 0., 4.);
  float late = lane < .5 ? 0. : lane < 1.5 ? .1 : lane < 2.5 ? .03 : lane < 3.5 ? .13 : .06;
  float front = mix(1.12, -1.12, clamp((uScan - late) / .87, 0., 1.));
  float since = position.z - front;
  float seen = smoothstep(0., .02, since);
  vec4 w = modelMatrix * vec4(position, 1.);
  w.y += (1. - smoothstep(0., .16, since)) * .9 + uOut * uOut * (6. + 14. * fract(position.x * 91.7 + position.z * 57.3));
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  float edge = smoothstep(1., .82, max(abs(position.x), abs(position.z)));
  vA = seen * edge * (1. - uOut);
  if (vA < .02) gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = clamp(uPx * .062 / -mv.z, 1., 5.);
  vec3 c = pow(aColor, vec3(2.2));
  c = mix(vec3(dot(c, vec3(.3, .6, .1))), c, .72) * vec3(.8, .95, 1.3) * 1.35 + vec3(.004, .012, .03);
  float flash = exp(-max(since, 0.) * 9.);
  vC = c + vec3(.35, 1.1, 2.2) * flash;
}`;
const frag = /* glsl */ `
varying vec3 vC;
varying float vA;
void main() {
  vec2 p = gl_PointCoord - .5;
  if (dot(p, p) > .25) discard;
  gl_FragColor = vec4(vC, vA);
}`;

export function createCityMap(small: boolean, glow: THREE.Texture) {
  const group = new THREE.Group();
  group.position.set(small ? 30 : 30.8, 0.4, -140);
  const u = { uScan: { value: 0 }, uPx: { value: 1000 }, uOut: { value: 0 } };
  const geo = new THREE.BufferGeometry();
  const cloud = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true }));
  cloud.frustumCulled = false;
  cloud.visible = false;
  group.add(cloud);
  let deep = HALF * 0.75;

  /** Where the fires are: x and z from -1 to 1, y as a share of the tallest thing. */
  const fires = ([[-0.3, 0.22, -0.12], [0.27, 0.29, 0.62], [0.74, 0.36, -0.18]] as const).map(([x, y, z]) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(5, 1.5, 0.35), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.5, 0.3), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    group.add(flame, ring);
    return { at: g.position, flame, ring };
  });

  let asked = false;
  async function load() {
    if (asked) return;
    asked = true;
    const buf = await (await fetch(asset('/media/neighbourhood.bin'))).arrayBuffer();
    const [n, halfX, halfZ, high] = new Float32Array(buf, 0, 4);
    geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf, 16, n * 3), 3, true));
    geo.setAttribute('aColor', new THREE.BufferAttribute(new Uint8Array(buf, 16 + n * 6, n * 3), 3, true));
    // The points are shuffled, so any first part of them is an even sample
    geo.setDrawRange(0, small ? Math.min(n, 45000) : n);
    deep = (HALF * halfZ) / halfX;
    cloud.scale.set(HALF, (HALF * high) / halfX, deep);
    cloud.visible = true;
  }

  const scan = (at: number) => clamp((at - 21.25) / 1.75);
  const front = (at: number, lane: number) => 1.12 - 2.24 * clamp((scan(at) - LATE[lane]) / 0.87);

  /** Where each of the five drones is. */
  function drone(at: number, lane: number, time: number, out: THREE.Vector3) {
    const away = ramp(at, 23.1, 23.8);
    out.set((-1 + (2 * lane + 1) / LANES) * HALF, 5.6 + Math.sin(time * 1.1 + lane * 2) * 0.12 + away * 16, front(at, lane) * deep + (1 - ramp(at, 20.9, 21.5)) * 9);
    return out.add(group.position);
  }

  function update(at: number, time: number, px: number) {
    group.visible = at > 20.9 && at < 25.4;
    if (!group.visible) return;
    u.uScan.value = scan(at);
    u.uPx.value = px;
    u.uOut.value = ramp(at, 24.9, 25.4);
    fires.forEach(({ at: p, flame, ring }, i) => {
      const lane = Math.floor((p.x * 0.5 + 0.5) * LANES);
      const on = clamp((p.z - front(at, lane)) * 8) * hump(at, 21.1, 21.2, 24.7, 25);
      flame.position.set(p.x * HALF, p.y * cloud.scale.y + 0.35, p.z * deep);
      ring.position.copy(flame.position);
      flame.scale.setScalar(on * (1.5 + 0.35 * Math.sin(time * 9 + i) + 0.2 * Math.sin(time * 23 + i * 3)) + 0.0001);
      const pulse = (time * 0.6 + i * 0.33) % 1;
      ring.scale.setScalar(0.3 + pulse * 2.4);
      ring.material.opacity = on * (1 - pulse);
    });
  }

  return { group, load, update, drone };
}
