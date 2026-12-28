import * as THREE from 'three';
import { asset } from '@/data/content';
import { ramp } from './timeline';

/** The project's footage and poster, on big screens carried by pairs of drones. */

interface Spec {
  id: string;
  file: string;
  w: number;
  h: number;
  at: [number, number, number];
  turn: number;
  /** When it plays. */
  on: [number, number];
}

const wide: Spec[] = [
  { id: 'view', file: 'swarm-view.mp4', w: 7.4, h: 4.16, at: [-0.5, 4.9, -104.6], turn: 0.1, on: [18.8, 21.1] },
  { id: 'depth', file: 'swarm-depth.mp4', w: 2.9, h: 1.63, at: [2.7, 1.75, -102.8], turn: -0.1, on: [19, 21.1] },
  { id: 'poster', file: 'poster-skyvision.webp', w: 9, h: 4.43, at: [30, 6.6, -128], turn: 0.05, on: [23.4, 25.3] },
];
const tall: Spec[] = [
  { id: 'view', file: 'swarm-view.mp4', w: 7.8, h: 4.39, at: [0, 6.3, -104], turn: 0.05, on: [18.8, 21.1] },
  { id: 'depth', file: 'swarm-depth.mp4', w: 4.4, h: 2.48, at: [1.2, 2.3, -103.4], turn: -0.08, on: [19, 21.1] },
  { id: 'poster', file: 'poster-skyvision.webp', w: 9.4, h: 4.63, at: [30, 6.6, -128], turn: 0.03, on: [23.4, 25.3] },
];

const screenFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uCells, uCrop;
uniform float uOn, uGain;
varying vec2 vUv;
void main() {
  vec2 uv = (vUv - .5) * uCrop + .5;
  vec3 c = pow(texture2D(uMap, uv).rgb, vec3(2.2));
  // The panel's own pixels, once you are close enough to see them
  vec2 g = vUv * uCells, f = abs(fract(g) - .5) * 2.;
  float fine = 1. - clamp(max(fwidth(g.x), fwidth(g.y)) * 1.6, 0., 1.);
  c *= mix(1., 1.35 * (1. - pow(max(f.x, f.y), 5.) * .75), fine);
  float power = smoothstep(0., .5, uOn);
  float open = step(abs(vUv.y - .5) * 2., smoothstep(.1, .8, uOn) + .004);
  gl_FragColor = vec4((c * uGain + .004) * power * open + vec3(.5, .8, 1.4) * (1. - smoothstep(.5, 1., uOn)) * open * power * .5, 1.);
}`;

export function createScreens(aspect: number) {
  const specs = aspect < 0.9 ? tall : wide;
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.35, metalness: 0.7 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.6, metalness: 0.6 });
  const blank = new THREE.DataTexture(new Uint8Array([8, 10, 14, 255]), 1, 1);
  blank.needsUpdate = true;

  const screens = specs.map((s) => {
    const g = new THREE.Group();
    g.position.set(...s.at);
    g.rotation.y = s.turn;
    const uniforms = {
      uMap: { value: blank as THREE.Texture },
      uCells: { value: new THREE.Vector2(s.w * 60, s.h * 60) },
      uCrop: { value: new THREE.Vector2(1, 1) },
      uOn: { value: 0 },
      uGain: { value: 0.72 },
    };
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(s.w, s.h),
      new THREE.ShaderMaterial({ uniforms, fragmentShader: screenFrag, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }' }),
    );
    panel.position.z = 0.07;
    const back = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.14, s.h + 0.14, 0.12), frameMat);
    g.add(panel, back);
    const lift = 1.15;
    const hooks: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      const x = side * s.w * 0.36;
      const top = new THREE.Vector3(x, s.h / 2 + lift, 0);
      for (const dx of [-0.3, 0.3]) {
        const foot = new THREE.Vector3(x + dx, s.h / 2 + 0.06, 0);
        const len = top.distanceTo(foot);
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, len, 5), cableMat);
        c.position.copy(top).add(foot).multiplyScalar(0.5);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
        g.add(c);
      }
      hooks.push(top);
    }
    group.add(g);
    const video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' });
    const still = s.file.endsWith('.webp');
    return { ...s, still, asked: false, g, uniforms, hooks, video, home: g.position.clone(), texture: null as THREE.Texture | null };
  });

  /** Where the carriers are, in world space. */
  const carriers = screens.flatMap((s) => s.hooks.map((h) => ({ screen: s, hook: h })));
  const glowAt = new THREE.Vector3();
  let glow = 0;

  function update(u: number, time: number, playing: boolean) {
    glow = 0;
    for (const s of screens) {
      const near = u > s.on[0] - 3 && u < s.on[1] + 1;
      if (near && !s.asked && s.still) {
        s.asked = true;
        new THREE.TextureLoader().loadAsync(asset(`/media/${s.file}`)).then((t) => {
          t.colorSpace = THREE.NoColorSpace;
          t.anisotropy = 8;
          s.uniforms.uMap.value = s.texture = t;
          // White paper would glare as bright as the footage
          s.uniforms.uGain.value = 0.62;
        }).catch(() => {});
      } else if (near && !s.asked) {
        s.asked = true;
        s.video.src = asset(`/media/${s.file}`);
        s.texture = new THREE.VideoTexture(s.video);
        s.texture.colorSpace = THREE.NoColorSpace;
        s.video.addEventListener('loadeddata', () => {
          s.uniforms.uMap.value = s.texture!;
          const [va, pa] = [s.video.videoWidth / s.video.videoHeight, s.w / s.h];
          s.uniforms.uCrop.value.set(Math.min(1, pa / va), Math.min(1, va / pa));
        }, { once: true });
      }
      const on = ramp(u, s.on[0], s.on[0] + 0.55) * (1 - ramp(u, s.on[1] - 0.35, s.on[1]));
      s.uniforms.uOn.value = on;
      s.g.visible = u > s.on[0] - 0.4 && u < s.on[1] + 0.3;
      s.g.position.copy(s.home);
      s.g.position.y += Math.sin(time * 0.8 + s.home.x) * 0.07 + (1 - ramp(u, s.on[0] - 0.4, s.on[0] + 0.4)) * 7 + ramp(u, s.on[1] - 0.2, s.on[1] + 0.3) * 9;
      s.g.rotation.z = Math.sin(time * 0.6 + s.home.x) * 0.008;
      if (on > glow) {
        glow = on;
        glowAt.copy(s.g.position).setY(s.g.position.y - s.h / 2 - 0.5);
      }
      const play = playing && on > 0.05 && !s.still;
      if (play && s.video.paused) s.video.play().catch(() => {});
      if (!play && !s.video.paused) s.video.pause();
    }
  }

  function dispose() {
    for (const s of screens) {
      s.video.pause();
      s.video.removeAttribute('src');
      s.video.load();
      s.texture?.dispose();
    }
  }

  return { group, screens, carriers, update, dispose, glowAt, glow: () => glow };
}
