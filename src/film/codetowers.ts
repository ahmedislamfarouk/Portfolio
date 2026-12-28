import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLS, floors, type Signs } from './signs';
import { clamp, ramp } from './timeline';

/** The Code chapter: one tower for each language, its name in the lit windows. Python is the tallest. Then the tools
 *  rise behind them. Each line of the list beside them lights the towers it is made with. */

const CELL = 0.106;
const DEPTH = 0.95;
type Top = 'step' | 'mast' | 'slab' | 'fin';
const plan: { name: string; x: number; z: number; w: number; more: number; top: Top }[] = [
  { name: 'R', x: -4.8, z: -0.6, w: 1.05, more: 9, top: 'slab' },
  { name: 'JAVA', x: -3.45, z: 0.35, w: 1.1, more: 6, top: 'step' },
  { name: 'TS', x: -2.0, z: -0.35, w: 1.15, more: 13, top: 'fin' },
  { name: 'PYTHON', x: -0.45, z: -0.6, w: 1.3, more: 37, top: 'mast' },
  { name: 'SQL', x: 1.05, z: 0.7, w: 1.1, more: 8, top: 'slab' },
  { name: 'C++', x: 2.45, z: -0.7, w: 1.15, more: 17, top: 'step' },
  { name: 'JS', x: 3.85, z: 0.3, w: 1.05, more: 11, top: 'fin' },
];
/** The second row, seen over the first. top: how high it reaches. */
const tools: { name: string; x: number; high: number; top: Top }[] = [
  { name: 'PYTORCH', x: -8.5, high: 9.3, top: 'step' },
  { name: 'OPENCV', x: -7.2, high: 8.3, top: 'slab' },
  { name: 'ROS2', x: -5.9, high: 9.4, top: 'fin' },
  { name: 'FASTAPI', x: -4.6, high: 10.3, top: 'step' },
  { name: 'LINUX', x: -3.3, high: 8.9, top: 'slab' },
  { name: 'REACT', x: 1.75, high: 9.8, top: 'step' },
  { name: 'NEXT', x: 2.95, high: 8.6, top: 'slab' },
  { name: 'DOCKER', x: 4.1, high: 10.2, top: 'step' },
  { name: 'AWS', x: 5.2, high: 8.1, top: 'slab' },
  { name: 'KAFKA', x: 6.3, high: 9.0, top: 'fin' },
];
const all = [
  ...plan.map((p, i) => ({ ...p, h: (floors(p.name) + p.more) * CELL, rises: 11.55 + Math.abs(i - 3) * 0.05 })),
  ...tools.map((t, i) => ({ ...t, z: -4.2 - (i % 2) * 0.5, w: 1.08, h: t.high, rises: 13.0 + Math.abs(i - 4.5) * 0.06 })),
];

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** Edges, floors at the top and what stands on the roof. */
function frame(w: number, h: number, d: number, top: Top) {
  const parts: THREE.BufferGeometry[] = [-1, 1].flatMap((x) => [-1, 1].map((z) => box(0.05, h + 0.06, 0.05, (x * w) / 2, 0, (z * d) / 2)));
  parts.push(box(w + 0.05, 0.06, d + 0.05, 0, h, 0));
  if (top === 'step') parts.push(box(w * 0.72, 0.24, d * 0.72, 0, h, 0), box(w * 0.42, 0.42, d * 0.42, 0, h, 0));
  if (top === 'slab') parts.push(box(w * 0.5, 0.2, d * 0.5, -w * 0.14, h, 0), box(w * 0.14, 0.32, d * 0.3, w * 0.28, h, 0));
  if (top === 'mast') parts.push(box(w * 0.66, 0.34, d * 0.66, 0, h, 0), box(w * 0.36, 0.7, d * 0.36, 0, h, 0), new THREE.CylinderGeometry(0.012, 0.035, 1.5, 8).translate(0, h + 1.4, 0));
  if (top === 'fin') parts.push(box(0.05, 0.6, d, -w / 2 + 0.03, h, 0), box(w * 0.5, 0.16, d * 0.6, 0.1, h, 0));
  return mergeGeometries(parts)!;
}

export function createCodeTowers(signs: Signs, sink: (m: THREE.Material, from: number, to: number) => void) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#241c33', metalness: 0.85, roughness: 0.38, envMapIntensity: 0.9 });
  sink(metal, -0.7, 0.7);

  const towers = all.map((p, i) => {
    const [from, rows] = signs.strip(p.name);
    const { h } = p;
    const own = {
      uSigns: { value: signs.map },
      uSignSize: { value: signs.size },
      uStrip: { value: new THREE.Vector3(from, rows, i * 7.3) },
      uSize: { value: new THREE.Vector3(p.w, h, DEPTH) },
      uLit: { value: 0.7 },
      uOpen: { value: 0 },
    };
    const m = new THREE.MeshStandardMaterial({ color: '#0b0f24', metalness: 0.9, roughness: 0.16, envMapIntensity: 0.75, transparent: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP, vNo, vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal; vW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vP, vNo, vW;
          uniform sampler2D uSigns; uniform vec2 uSignSize; uniform vec3 uStrip, uSize; uniform float uLit, uOpen;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          /** x: how much of this spot is window, y: light, z: warmth. */
          vec3 rooms() {
            bool front = vNo.z > .5;
            float side = abs(vNo.z) > .5 ? vP.x / uSize.x : vP.z / uSize.z;
            vec2 g = vec2((side + .5) * ${COLS}., (uSize.y - vP.y) / ${CELL.toFixed(2)});
            vec2 w = fwidth(g), id = floor(g), f = fract(g);
            vec2 a = smoothstep(vec2(.1, .16) - w, vec2(.1, .16) + w, f) * (1. - smoothstep(vec2(.9, .84) - w, vec2(.9, .84) + w, f));
            float pane = a.x * a.y * step(abs(vNo.y), .5);
            float r = h21(id + uStrip.z), lit = 0.;
            if (front && id.y < uStrip.y) {
              float on = texture2D(uSigns, (vec2(uStrip.x + id.x, id.y) + .5) / uSignSize).r;
              lit = on * uLit * (.85 + .3 * r) * step(r * .85, uOpen) + (1. - on) * step(.95, r) * .1;
            } else lit = step(front ? .8 : .72, r) * (.12 + .3 * h21(id + 3.7)) * step(h21(id + 9.), uOpen);
            return vec3(pane, lit, h21(id + 5.1));
          }`,
        )
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 rm = rooms(); diffuseColor.rgb = mix(vec3(.05, .032, .055), diffuseColor.rgb, rm.x);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.62, roughnessFactor, rm.x);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rm.x * rm.y * mix(vec3(2.3, 1.45, .72), vec3(2.1, 1.75, 1.3), rm.z);')
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          gl_FragColor.a *= smoothstep(-.7, .7, vW.y + sin(vW.x * 2.3) * .16 + sin(vW.x * 5.9 + 1.7) * .08);`,
        );
    };
    const tower = new THREE.Group();
    tower.add(new THREE.Mesh(new THREE.BoxGeometry(p.w, h, DEPTH).translate(0, h / 2, 0), m), new THREE.Mesh(frame(p.w, h, DEPTH, p.top), metal));
    tower.position.set(p.x, 0, p.z);
    tower.rotation.y = -p.x * 0.035;
    group.add(tower);
    return { ...p, tower, own, glow: 0.7 };
  });

  /** lit: the languages to pick out, or null for all of them. */
  function update(u: number, dt: number, lit: readonly string[] | null) {
    group.visible = u > 11.45 && u < 16.4;
    if (!group.visible) return;
    towers.forEach((t) => {
      const up = ramp(u, t.rises, t.rises + 0.6) * (1 - ramp(u, 15.6, 16.15));
      t.tower.visible = up > 0;
      t.tower.position.y = -0.8 - (1 - up) * (t.h + 1.2);
      t.own.uOpen.value = clamp((u - t.rises - 0.3) / 0.45);
      const want = !lit ? 0.75 : lit.includes(t.name) ? 1.15 : 0.24;
      t.glow += (want - t.glow) * (1 - Math.exp(-7 * dt));
      t.own.uLit.value = t.glow;
    });
  }

  return { group, update };
}
