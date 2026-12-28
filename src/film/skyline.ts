import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityFrag, cityVert } from './shaders';
import type { Signs } from './signs';
import { clamp, ramp, track } from './timeline';

/** New Alamein across the water, and the same towers later standing out of the clouds.
 *  On a few of the nearest the lit windows spell a language, and one plays Snake. Everything is drawn in code. */

interface Tower {
  shape: number;
  x: number;
  z: number;
  w: number;
  h: number;
  turn: number;
  /** What its front windows spell, how high up the top of it is, and how tall a floor is there. */
  sign?: [string, top: number, floor: number];
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed();
const drum = (r0: number, r1: number, h: number, y: number, n: number, x = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z).toNonIndexed();

/** Tower silhouettes, one unit wide and one unit tall. Shapes 0, 1 and 8 have a flat front for a sign. */
function shapes() {
  const slanted = box(1, 1, 0.7);
  const p = slanted.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, 0.9 + p.getX(i) * 0.2);
  slanted.computeVertexNormals();
  const twist = Array.from({ length: 26 }, (_, i) => box(0.78 - i * 0.006, 1 / 27, 0.78 - i * 0.006).rotateY(i * 0.055).translate(0, i / 26 - 0.001, 0));
  const sail = new THREE.Shape();
  sail.moveTo(-0.5, 0);
  sail.lineTo(-0.36, 0.94);
  sail.quadraticCurveTo(0.42, 0.62, 0.5, 0);
  // Three wings that step back in a spiral
  const wings = [0, 1, 2].flatMap((k) =>
    [0, 1, 2, 3].map((s) => {
      const [a, r] = [(k * Math.PI * 2) / 3 + 0.5, 0.31 - s * 0.075];
      return drum(0.17, 0.16, 0.3 + s * 0.17 + k * 0.05, 0, 10, Math.cos(a) * r, Math.sin(a) * r);
    }),
  );
  return [
    [box(1, 0.96, 0.8), box(0.5, 0.04, 0.4, 0.1, 0.96)],
    [box(1, 0.7, 0.9), box(0.76, 0.18, 0.7, 0, 0.7), box(0.46, 0.08, 0.46, 0, 0.88), box(0.03, 0.16, 0.03, 0, 0.96)],
    [drum(0.5, 0.46, 0.8, 0, 18), drum(0.46, 0.2, 0.14, 0.8, 18), drum(0.02, 0.004, 0.16, 0.94, 5)],
    [box(0.42, 1, 0.7, -0.29), box(0.42, 0.9, 0.7, 0.29), box(0.2, 0.05, 0.4, 0, 0.55), box(0.2, 0.04, 0.4, 0, 0.8)],
    [drum(0.56, 0.3, 0.92, 0, 4), box(0.05, 0.16, 0.05, 0, 0.92)],
    twist,
    [new THREE.ExtrudeGeometry(sail, { depth: 0.4, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.2), box(0.03, 0.2, 0.03, -0.37, 0.88)],
    [...wings, drum(0.12, 0.1, 0.9, 0, 10), drum(0.07, 0.05, 0.14, 0.9, 8), drum(0.025, 0.002, 0.22, 1.02, 5)],
    [slanted],
  ].map((g) => mergeGeometries(g)!);
}

/** The first row, placed by hand so it frames the drone and the name. */
const front: Tower[] = [
  { shape: 7, x: -172, z: -262, w: 27, h: 104, turn: 0.2 },
  { shape: 0, x: -150, z: -224, w: 23, h: 58, turn: 0.42, sign: ['JAVA', 54, 1.3] },
  { shape: 5, x: -133, z: -268, w: 21, h: 80, turn: 0.2 },
  { shape: 1, x: -112, z: -228, w: 24, h: 66, turn: 0.36, sign: ['REACT', 45, 1.1] },
  { shape: 2, x: -100, z: -290, w: 18, h: 74, turn: 0 },
  { shape: 8, x: -86, z: -246, w: 17, h: 45, turn: 0.3 },
  { shape: 0, x: -69, z: -232, w: 19, h: 52, turn: 0.26, sign: ['C++', 47.5, 1.3] },
  { shape: 4, x: -62, z: -300, w: 17, h: 55, turn: 0.1 },
  { shape: 8, x: -49, z: -272, w: 16, h: 39, turn: 0.2, sign: ['SQL', 34, 1.05] },
  { shape: 8, x: 52, z: -280, w: 16, h: 36, turn: -0.2, sign: ['TS', 31, 1.2] },
  { shape: 6, x: 68, z: -246, w: 21, h: 54, turn: -0.2 },
  { shape: 0, x: 90, z: -230, w: 20, h: 50, turn: -0.3, sign: ['PYTHON', 47.5, 0.8] },
  { shape: 5, x: 88, z: -290, w: 18, h: 76, turn: 0 },
  { shape: 7, x: 112, z: -284, w: 29, h: 112, turn: 0 },
  { shape: 1, x: 118, z: -226, w: 24, h: 60, turn: -0.36, sign: ['SNAKE', 40, 1.05] },
  { shape: 2, x: 142, z: -262, w: 19, h: 72, turn: 0 },
  { shape: 0, x: 156, z: -224, w: 22, h: 52, turn: -0.44, sign: ['DOCKER', 50, 1] },
  { shape: 4, x: 178, z: -262, w: 22, h: 90, turn: -0.2 },
];

/** Tops that stand out of the clouds, around the middle of the later scenes. */
const island: Tower[] = [
  { shape: 7, x: -178, z: -330, w: 32, h: 92, turn: 0 },
  { shape: 0, x: -140, z: -290, w: 22, h: 46, turn: 0.4, sign: ['AWS', 43, 1.2] },
  { shape: 5, x: -112, z: -330, w: 22, h: 62, turn: 0 },
  { shape: 1, x: -84, z: -300, w: 22, h: 60, turn: 0.25, sign: ['ROS2', 41, 0.9] },
  { shape: 3, x: -58, z: -350, w: 20, h: 44, turn: 0.1 },
  { shape: 2, x: 62, z: -340, w: 18, h: 46, turn: 0 },
  { shape: 0, x: 88, z: -300, w: 21, h: 50, turn: -0.25, sign: ['REACT', 48, 0.95] },
  { shape: 6, x: 116, z: -330, w: 26, h: 62, turn: -0.1 },
  { shape: 7, x: 152, z: -340, w: 32, h: 98, turn: 0 },
  { shape: 1, x: 178, z: -300, w: 24, h: 62, turn: -0.3, sign: ['NEXT', 42, 0.95] },
  { shape: 5, x: 214, z: -330, w: 23, h: 70, turn: 0 },
];

const UP = new THREE.Vector3(0, 1, 0);
const matrix = (t: Tower) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion().setFromAxisAngle(UP, t.turn), new THREE.Vector3(t.w, t.h, t.w));

/** One palm, six units tall. */
function palm() {
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.1, 0.17, 5, 5).translate(0, 2.5, 0).toNonIndexed()];
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.PlaneGeometry(2.7, 1.05, 5, 1).translate(1.35, 0, 0).rotateX(-0.9);
    const q = leaf.getAttribute('position');
    for (let k = 0; k < q.count; k++) {
      const x = q.getX(k) / 2.7;
      q.setXYZ(k, q.getX(k), q.getY(k) * (1 - x * 0.8) + 5 + Math.sin(x * 2.5) * 0.95 - x * x * 1.25, q.getZ(k) * (1 - x * 0.8));
    }
    parts.push(leaf.rotateY((i * Math.PI * 2) / 9 + 0.3).toNonIndexed());
  }
  return mergeGeometries(parts)!;
}

export function createSkyline(air: Record<string, THREE.IUniform>, glow: THREE.Texture, signs: Signs) {
  const [sea, clouds] = [new THREE.Group(), new THREE.Group()];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const kinds = shapes();
  const shared = { uScan: { value: -1 }, uBoard: { value: 1 }, uSigns: { value: signs.map }, uSignSize: { value: signs.size } };
  const material = (mirror: number, defines: Record<string, number> = {}) =>
    new THREE.ShaderMaterial({
      uniforms: { ...air, ...shared, uMirror: { value: mirror } },
      vertexShader: cityVert,
      fragmentShader: cityFrag,
      defines,
      transparent: !!(mirror || defines.FOOT),
      side: mirror ? THREE.BackSide : THREE.FrontSide,
      depthWrite: !mirror,
    });
  const wall = { up: material(0), down: material(1), foot: material(0, { FOOT: 1 }), sign: material(0, { SIGN: 1 }), signDown: material(1, { SIGN: 1 }), signFoot: material(0, { FOOT: 1, SIGN: 1 }) };

  /** Meshes on the shore, which move closer together on narrow screens. */
  const shore: { mesh: THREE.InstancedMesh; spots: THREE.Matrix4[] }[] = [];
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, spots: THREE.Matrix4[], order: number, group: THREE.Group) => {
    const mesh = new THREE.InstancedMesh(geo, m, spots.length);
    spots.forEach((s, i) => mesh.setMatrixAt(i, s));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    if (group === sea) shore.push({ mesh, spots });
    return mesh;
  };

  // ---- Towers: the hand-placed row, then three rows of the city, each further into the haze
  const beacons = [...front, { shape: 7, x: 236, z: -545, w: 40, h: 150, turn: 0 }].filter((t) => t.h > 70).map((t) => new THREE.Vector3(t.x, t.h * (t.shape === 7 ? 1.24 : 1.07), t.z));
  const bump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
  const rows = [
    { z: -390, deep: 90, half: 420, n: 13, low: 6, high: 62 },
    { z: -540, deep: 100, half: 560, n: 24, low: 6, high: 92 },
    { z: -720, deep: 110, half: 740, n: 32, low: 8, high: 118 },
    { z: -900, deep: 120, half: 920, n: 34, low: 10, high: 140 },
  ];
  /** The same tower, told what its windows spell. */
  const spelled = (geo: THREE.BufferGeometry, towers: Tower[]) => {
    const strips = towers.flatMap((t) => (t.sign ? [...signs.strip(t.sign[0]), t.sign[1], t.sign[2]] : [0, 0, 0, 1]));
    return geo.clone().setAttribute('aSign', new THREE.InstancedBufferAttribute(new Float32Array(strips), 4));
  };
  /** Nearest first, so walls that are hidden are never drawn. */
  const byDepth = (a: THREE.Matrix4, b: THREE.Matrix4) => b.elements[14] - a.elements[14];
  kinds.forEach((geo, kind) => {
    const placed = front.filter((t) => t.shape === kind);
    const close = placed.map(matrix);
    const signed = placed.some((t) => t.sign);
    const closeGeo = signed ? spelled(geo, placed) : geo;
    const spots: THREE.Matrix4[] = [];
    rows.forEach((row, r) => {
      for (let i = 0; i < row.n; i++) {
        const k = rnd() * 2 - 1;
        // Clusters left and right of the sun, low blocks between and beyond them
        const tall = bump(k, -0.42, 0.15) + bump(k, 0.38, 0.14) + 0.75 * bump(k, 0.66, 0.12) + 0.65 * bump(k, -0.74, 0.12);
        const clear = r < 2 ? 1 - bump(k, 0, 0.17 - r * 0.03) : 1;
        const height = (row.low * (0.5 + rnd()) + tall * Math.pow(rnd(), 1.5) * row.high) * Math.max(0.1, clear);
        const width = Math.min((9 + rnd() * 10) * (1 + r * 0.22), height * (0.3 + rnd() * 0.4) + 5);
        if (height > 62 && r < 3) beacons.push(new THREE.Vector3(k * row.half, height * 1.1, row.z));
        spots.push(matrix({ shape: kind, x: k * row.half, z: row.z - (height > 62 ? 0 : rnd() * row.deep), w: width, h: height, turn: (rnd() - 0.5) * 0.9 }));
      }
    });
    if (kind === 7) spots.push(matrix({ shape: 7, x: 236, z: -545, w: 40, h: 150, turn: 0 }));
    add(closeGeo, signed ? wall.sign : wall.up, close, -8.5, sea);
    add(geo, wall.up, spots.sort(byDepth), -8, sea);
    // Further back, the water shows haze and no towers
    add(closeGeo, signed ? wall.signDown : wall.down, close, -7, sea);
    add(geo, wall.down, spots.filter((m) => m.elements[14] > -480 && m.elements[5] > 20), -7, sea);

    // The cloud city: the placed ones, and a far ring of tops
    const tops: THREE.Matrix4[] = [];
    for (let i = 0; i < 20; i++) {
      const k = rnd() * 2 - 1;
      tops.push(matrix({ shape: kind, x: 18 + k * 640, z: -430 - rnd() * 330, w: 13 + rnd() * 15, h: 7 + Math.pow(rnd(), 1.7) * 74 * (1 - 0.8 * bump(k, 0, 0.1)), turn: (rnd() - 0.5) * 0.9 }));
    }
    const near = island.filter((t) => t.shape === kind);
    const spells = near.some((t) => t.sign);
    if (near.length) add(spells ? spelled(geo, near) : geo, spells ? wall.signFoot : wall.foot, near.map(matrix), -5.5, clouds);
    add(geo, wall.foot, tops.sort(byDepth), -5, clouds);
  });

  // ---- The waterfront: a quay with lamps and palms on both sides, open in the middle for the sun
  const quays = [-1, 1].map((s) => new THREE.Matrix4().compose(new THREE.Vector3(s * 192, -0.6, -240), new THREE.Quaternion(), new THREE.Vector3(300, 2.2, 74)));
  add(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#150d22' }), quays, -8, sea).userData.flat = true;
  const palms = Array.from({ length: 74 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return new THREE.Matrix4().compose(new THREE.Vector3(s * (45 + Math.floor(i / 2) * 4.6 + rnd() * 2.6), 0.4, -205 - rnd() * 4), new THREE.Quaternion().setFromAxisAngle(UP, rnd() * 6), new THREE.Vector3().setScalar(0.8 + rnd() * 0.5));
  });
  add(palm(), new THREE.MeshBasicMaterial({ color: '#180e22', side: THREE.DoubleSide }), palms, -4, sea);

  const points = (at: THREE.Vector3[], size: number, color: THREE.Color) => {
    const p = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(at),
      new THREE.PointsMaterial({ map: glow, size, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    p.frustumCulled = false;
    p.userData.home = at;
    return p;
  };
  const lampAt = Array.from({ length: 76 }, (_, i) => new THREE.Vector3((i % 2 ? 1 : -1) * (43 + Math.floor(i / 2) * 5.2), 2.6, -203));
  const lamps = points([...lampAt, ...lampAt.map((v) => v.clone().setY(-1.4))], 2.6, new THREE.Color(1.5, 0.95, 0.5));
  const masts = points(beacons, 8, new THREE.Color(2.6, 0.2, 0.16));
  const cloudMasts = points(island.filter((t) => t.h > 60).map((t) => new THREE.Vector3(t.x, t.h * (t.shape === 7 ? 1.24 : 1.03), t.z)), 6, new THREE.Color(2.6, 0.2, 0.16));
  sea.add(lamps, masts);
  clouds.add(cloudMasts);

  // ---- Small drones at work between the towers
  const lanes = Array.from({ length: 46 }, () => {
    const s = rnd() < 0.5 ? -1 : 1;
    return { x: s * (50 + rnd() * 60), to: s * (90 + rnd() * 110), y: 14 + rnd() * 46, z: -212 - rnd() * 120, v: 0.012 + rnd() * 0.02, p: rnd() };
  });
  const traffic = points(lanes.map((l) => new THREE.Vector3(l.x, l.y, l.z)), 1.9, new THREE.Color(1.9, 2.2, 2.8));
  sea.add(traffic);

  let near = 1;
  /** A narrow screen sees a narrow piece of the shore, so the city moves closer together. */
  function squeeze(k: number) {
    near = k;
    const m = new THREE.Matrix4();
    const slim = new THREE.Matrix4().makeScale(Math.sqrt(k), 1, Math.sqrt(k));
    for (const { mesh, spots } of shore) {
      spots.forEach((t, i) => {
        m.copy(t);
        if (mesh.userData.flat) m.elements[0] *= k;
        else m.multiply(slim);
        m.elements[12] = t.elements[12] * k;
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const p of [lamps, masts]) {
      const at = p.geometry.getAttribute('position');
      (p.userData.home as THREE.Vector3[]).forEach((b, i) => at.setX(i, b.x * k));
      at.needsUpdate = true;
    }
  }

  function update(u: number, time: number) {
    const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 1.6), 3);
    masts.material.opacity = cloudMasts.material.opacity = blink;
    // Behind the medals the signs go quiet
    shared.uBoard.value = track(u, [[6.2, 1], [7, 0], [10.2, 0], [10.4, 0.8], [11.6, 0.8], [12.2, 0], [16, 0], [16.6, 0.25], [17.5, 0.25], [18.2, 0.8], [18.9, 0.3], [43, 0.3], [43.6, 1]]);
    if (sea.visible && sea.parent?.visible) signs.play(time);
    // While the swarm flies in, it maps the city: a ring of light runs over it
    shared.uScan.value = u > 4.2 && u < 6.8 ? 190 + ((time * 95) % 900) : -1;
    if (!sea.visible || !sea.parent?.visible) return;
    const at = traffic.geometry.getAttribute('position');
    lanes.forEach((l, i) => {
      const t = (l.p + time * l.v) % 1;
      const there = ramp(t, 0.05, 0.45) - ramp(t, 0.55, 0.95);
      at.setXYZ(i, (l.x + (l.to - l.x) * there) * near, l.y + Math.sin(time * 0.7 + l.p * 40) * 0.6, l.z);
    });
    at.needsUpdate = true;
    traffic.material.opacity = clamp(0.55 + 0.25 * Math.sin(time * 2.2));
  }

  return { sea, clouds, squeeze, update };
}
