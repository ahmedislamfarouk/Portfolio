import * as THREE from 'three';

/** Every word a tower can spell. */
export const WORDS = ['PYTHON', 'TS', 'JS', 'JAVA', 'C++', 'SQL', 'R', 'PYTORCH', 'OPENCV', 'REACT', 'NEXT', 'FASTAPI', 'DOCKER', 'ROS2', 'AWS', 'KAFKA', 'LINUX'] as const;

/** Words and a game of Snake, written in the lit windows of a tower. One texture holds them all: each sign is a strip
 *  COLS windows wide, top floor first. */

export const COLS = 9;
const ROWS = 64;

/** Five by seven letters. */
const FONT: Record<string, string> = {
  A: '01110 10001 10001 11111 10001 10001 10001',
  C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
  F: '11111 10000 10000 11110 10000 10000 10000',
  H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111',
  N: '10001 11001 10101 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 01010 01010 01010 00100',
  W: '10001 10001 10001 10101 10101 11011 10001',
  X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100',
  '2': '01110 10001 00001 00110 01000 10000 11111',
  '+': '00000 00100 00100 11111 00100 00100 00000',
};
const TOP = 2;
/** Floors a word needs, with a little room above and below. */
export const floors = (word: string) => word.length * 8 - 1 + TOP * 2;

const SNAKE_ROWS = 30;

export function createSigns(words: readonly string[]) {
  const strips = words.length + 1;
  const width = strips * COLS;
  const data = new Uint8Array(width * ROWS);
  const put = (strip: number, x: number, y: number, v: number) => (data[y * width + strip * COLS + x] = v);
  words.forEach((word, s) =>
    [...word].forEach((ch, i) =>
      FONT[ch].split(' ').forEach((row, y) => [...row].forEach((bit, x) => bit === '1' && put(s, x + 2, TOP + i * 8 + y, 255))),
    ),
  );
  const map = new THREE.DataTexture(data, width, ROWS, THREE.RedFormat);
  map.needsUpdate = true;

  // The game. The snake heads for the food and turns away from itself and the walls
  const last = words.length;
  let body: [number, number][] = [];
  let food: [number, number] = [6, 18];
  let ticks = 0;
  let seed = 5;
  const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const begin = () => (body = [[4, 5], [4, 4], [4, 3], [4, 2]]);
  const taken = (x: number, y: number) => x < 0 || y < 0 || x >= COLS || y >= SNAKE_ROWS || body.some((b) => b[0] === x && b[1] === y);
  begin();
  function step() {
    const [hx, hy] = body[0];
    const moves = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => [hx + dx, hy + dy] as [number, number]).filter(([x, y]) => !taken(x, y));
    if (!moves.length || body.length > 40) return begin();
    const far = ([x, y]: [number, number]) => Math.abs(x - food[0]) + Math.abs(y - food[1]);
    const head = moves.reduce((a, b) => (far(b) < far(a) ? b : a));
    body.unshift(head);
    if (head[0] === food[0] && head[1] === food[1]) do food = [rnd(COLS), rnd(SNAKE_ROWS)]; while (taken(...food));
    else body.pop();
  }
  // It has been playing for a while when the page opens
  for (let i = 0; i < 220; i++) step();
  function play(time: number) {
    const now = Math.floor(time * 7);
    if (now === ticks) return;
    for (let i = Math.min(4, Math.max(1, now - ticks)); i > 0; i--) step();
    ticks = now;
    for (let y = 0; y < SNAKE_ROWS; y++) for (let x = 0; x < COLS; x++) put(last, x, y, 0);
    body.forEach(([x, y], i) => put(last, x, y, i ? 200 : 255));
    put(last, food[0], food[1], 120);
    map.needsUpdate = true;
  }

  return {
    map,
    size: new THREE.Vector2(width, ROWS),
    /** x: first column, y: floors. */
    strip: (name: string) => (name === 'SNAKE' ? [last * COLS, SNAKE_ROWS] : [words.indexOf(name) * COLS, floors(name)]) as [number, number],
    play,
  };
}
export type Signs = ReturnType<typeof createSigns>;
