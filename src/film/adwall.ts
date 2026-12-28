import * as THREE from 'three';

/** The archive built at SOUP Growth, as a wall of made-up ads. A line of light checks every ad once a "day".
 *  When one has changed, the new version comes to the front and the old one stays behind it. */

const [COLS, ROWS, DEPTH] = [5, 3, 4];
const [W, H, GAP] = [0.68, 0.78, 0.085];
const [KINDS, VERSIONS] = [8, 3];
/** Seconds for one check of the whole wall. The pattern repeats after 12. */
const DAY = 3.4;
const DAYS = 12;

const HUES = ['#e4572e', '#2e86ab', '#f2a541', '#5b8e7d', '#8e5ea2', '#d1495b', '#3c6e71', '#3d5a98'];
const LIGHT = ['#ffe1d6', '#d8eef7', '#fff0d3', '#ddf0e8', '#efe0f5', '#fbdfe3', '#d9ecec', '#dde6f7'];

/** Drawn, not copied: no real company's ad is on the site. */
function sheet() {
  const [w, h] = [256, 292];
  const c = document.createElement('canvas');
  c.width = w * KINDS;
  c.height = h * VERSIONS;
  const g = c.getContext('2d')!;
  const things: ((x: number, y: number) => void)[] = [
    (x, y) => { g.roundRect(x - 22, y - 40, 44, 88, 10); g.rect(x - 9, y - 62, 18, 22); },
    (x, y) => { g.roundRect(x - 46, y - 30, 72, 70, 12); g.moveTo(x + 52, y + 2); g.arc(x + 30, y + 2, 22, 0, 7); },
    (x, y) => { g.moveTo(x - 62, y + 34); g.lineTo(x - 58, y - 18); g.quadraticCurveTo(x - 30, y - 14, x - 14, y - 30); g.quadraticCurveTo(x + 14, y + 6, x + 62, y + 12); g.lineTo(x + 62, y + 34); },
    (x, y) => { g.ellipse(x - 14, y, 20, 52, 0.6, 0, 7); g.ellipse(x + 20, y - 6, 18, 46, -0.6, 0, 7); },
    (x, y) => { g.roundRect(x - 32, y - 56, 64, 112, 12); },
    (x, y) => { g.moveTo(x - 56, y + 44); g.lineTo(x - 56, y - 6); g.lineTo(x, y - 52); g.lineTo(x + 56, y - 6); g.lineTo(x + 56, y + 44); },
    (x, y) => { g.arc(x - 34, y + 20, 26, 0, 7); g.moveTo(x + 64, y + 20); g.arc(x + 38, y + 20, 26, 0, 7); g.rect(x - 34, y - 32, 72, 10); },
    (x, y) => { for (let i = 0; i < 4; i++) g.rect(x - 52 + i * 28, y + 44 - (28 + i * 20), 20, 28 + i * 20); },
  ];
  for (let k = 0; k < KINDS; k++)
    for (let n = 0; n < VERSIONS; n++) {
      const [x, y] = [k * w, n * h];
      const [ink, paper] = n % 2 ? [LIGHT[k], HUES[k]] : [HUES[k], LIGHT[k]];
      g.fillStyle = '#f7f9ff';
      g.fillRect(x, y, w, h);
      g.fillStyle = HUES[(k + 3) % KINDS];
      g.beginPath();
      g.arc(x + 26, y + 26, 12, 0, 7);
      g.fill();
      g.fillStyle = '#aab6d3';
      g.fillRect(x + 48, y + 16, 92, 8);
      g.fillRect(x + 48, y + 30, 54, 6);
      g.fillStyle = paper;
      g.fillRect(x, y + 50, w, 156);
      g.fillStyle = ink;
      g.beginPath();
      things[k](x + [128, 84, 172][n], y + 128);
      g.fill();
      g.fillStyle = '#27345f';
      g.fillRect(x + 16, y + 222, [180, 140, 206][n], 13);
      g.fillStyle = '#aab6d3';
      g.fillRect(x + 16, y + 246, [110, 128, 90][n], 9);
      g.fillStyle = HUES[k];
      g.beginPath();
      g.roundRect(x + w - 88, y + 244, 72, 30, 6);
      g.fill();
    }
  return new THREE.CanvasTexture(c);
}

export function createAdWall() {
  const n = COLS * ROWS * DEPTH;
  const geo = new THREE.PlaneGeometry(W, H);
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  const look = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  geo.setAttribute('aCell', cell);
  geo.setAttribute('aLook', look);
  const uniforms = { uMap: { value: null as THREE.Texture | null }, uLine: { value: -9 } };
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      vertexShader: `attribute vec2 aCell; attribute vec3 aLook; varying vec2 vUv, vCell; varying vec3 vLook; varying float vX;
        void main(){ vUv = uv; vCell = aCell; vLook = aLook; vec4 p = instanceMatrix * vec4(position, 1.); vX = p.x; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      // aLook: how solid, how new, how far back in the archive
      fragmentShader: `uniform sampler2D uMap; uniform float uLine; varying vec2 vUv, vCell; varying vec3 vLook; varying float vX;
        void main(){ if (vLook.x < .01) discard;
        vec3 c = pow(texture2D(uMap, (vCell + vUv) / vec2(${KINDS}., ${VERSIONS}.)).rgb, vec3(2.2)) * .62;
        c = mix(c, vec3(.03, .08, .26) + c * .16, clamp(vLook.z, 0., 1.));
        vec2 e = min(vUv, 1. - vUv) * vec2(${W}, ${H}); float edge = 1. - smoothstep(.008, .02, min(e.x, e.y));
        c = mix(c, vec3(.12, .3, .7), edge * step(.01, vLook.z)) + vec3(2.6, 1.5, .4) * edge * vLook.y;
        float d = uLine - vX; c += vec3(.3, .8, 1.7) * (exp(-abs(d) * 45.) + .22 * exp(-max(d, 0.) * 5.) * step(0., d)) * (1. - clamp(vLook.z, 0., .8));
        gl_FragColor = vec4(c, vLook.x); }`,
    }),
    n,
  );
  mesh.frustumCulled = false;
  mesh.visible = false;

  const cards = Array.from({ length: COLS * ROWS }, (_, i) => {
    const [col, row] = [i % COLS, Math.floor(i / COLS)];
    // Three changes in every 12 days, on different days from card to card
    const changes = [0, 4, 8].map((d, j) => d + ((i * 5 + j * 3 + row) % 4));
    return { col, x: (col - (COLS - 1) / 2) * (W + GAP), y: ((ROWS - 1) / 2 - row) * (H + GAP), kind: (col * 3 + row * 5) % KINDS, changes };
  });
  const span = COLS * (W + GAP);
  const m = new THREE.Matrix4();
  const mod = (a: number, b: number) => ((a % b) + b) % b;

  /** `on` runs from 0 to 1 as the wall is put up, and back when it is taken down. */
  function update(on: number, time: number) {
    mesh.visible = on > 0;
    if (!mesh.visible) return;
    uniforms.uMap.value ??= sheet();
    const t = time / DAY;
    uniforms.uLine.value = on > 0.98 ? -span / 2 + mod(t, 1) * span * 1.25 : -9;
    let k = 0;
    // Back to front, so the nearer cards cover the older ones
    for (let d = DEPTH - 1; d >= 0; d--)
      for (const c of cards) {
        const local = t - (c.x + span / 2) / (span * 1.25);
        const day = mod(Math.floor(local), DAYS);
        const done = c.changes.filter((x) => x <= day).length;
        const since = day - (done ? c.changes[done - 1] : c.changes[2] - DAYS) + mod(local, 1);
        const come = Math.min(1, (since * DAY) / 0.8);
        const ease = come * come * (3 - 2 * come);
        const back = d ? d - 1 + ease : 0;
        const up = Math.min(1, Math.max(0, on * 1.9 - (c.col * 0.16 + d * 0.06)));
        const rise = up * up * (3 - 2 * up);
        cell.setXY(k, c.kind, VERSIONS - 1 - mod(done - d, VERSIONS));
        look.setXYZ(k, rise * (d ? Math.max(0, 1 - back / 3) : ease), d ? 0 : Math.exp(-since * DAY * 0.9), back);
        m.makeTranslation(c.x + back * 0.035, c.y + back * 0.04 + (1 - rise) * 0.3, (d ? -back * 0.16 : (1 - ease) * 0.5) + (1 - rise) * 1.4);
        mesh.setMatrixAt(k++, m);
      }
    cell.needsUpdate = look.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update, dispose: () => uniforms.uMap.value?.dispose() };
}
