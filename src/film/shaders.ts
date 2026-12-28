/** Everything here works in linear light and may go far above 1. The final pass turns it into a picture. */

const noiseGLSL = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 7.1; a *= .5; } return s; }
`;

/** The photographed sunset covers 200 degrees around the sun, from the horizon up to 66 degrees. */
export const skyGLSL = /* glsl */ `
uniform sampler2D uPhoto;
uniform vec3 uTint, uZenith, uHorizon, uSunCol, uSunDir;
uniform float uPhotoAmt, uStars, uTime;
${noiseGLSL}
vec3 photo(vec3 d, float lod) {
  float az = degrees(atan(d.x, -d.z)), el = degrees(asin(clamp(d.y, -1., 1.)));
  vec2 uv = vec2(clamp(az / 200. + .5, .002, .998), clamp((el + .6) / 66.6, .012, .995));
  return pow(textureLod(uPhoto, uv, lod).rgb, vec3(2.2)) * 2.4;
}
vec3 sky(vec3 d, float lod) {
  float h = clamp(d.y, 0., 1.);
  vec3 c = photo(d, lod) * uTint * uPhotoAmt;
  c *= mix(1., .6, smoothstep(.2, .9, h));
  return c + mix(uHorizon, uZenith, smoothstep(0., .5, h)) * (1. - uPhotoAmt * .8);
}
vec3 starfield(vec3 d) {
  vec3 c = vec3(0.);
  vec2 p = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1., 1.)));
  for (int i = 0; i < 3; i++) {
    float k = 70. + float(i) * 75.;
    vec2 g = p * vec2(cos(p.y), 1.) * k + float(i) * 17.3;
    vec2 id = floor(g);
    float r = hash(id + float(i) * 3.1);
    if (r < .82) continue;
    vec2 o = vec2(hash(id + 1.7), hash(id + 9.2)) * .7 + .15;
    float m = pow((r - .82) / .18, 5.);
    float tw = .75 + .25 * sin(uTime * (1. + r * 3.) + r * 90.);
    c += mix(vec3(1., .78, .58), vec3(.62, .78, 1.), hash(id + 4.4)) * exp(-dot(fract(g) - o, fract(g) - o) * 150.) * (.18 + m * 5.) * tw;
  }
  // The Milky Way
  float b = dot(d, normalize(vec3(.62, .5, .42)));
  float w = exp(-b * b * 16.);
  vec2 q = p * 3.;
  float dust = fbm(q * 2.6 + 3.), glow = fbm(q * 1.3 + 11.);
  c += w * (mix(vec3(.05, .07, .16), vec3(.2, .13, .13), glow) * smoothstep(.2, .85, glow) * .55 * (1. - .85 * smoothstep(.42, .66, dust) * exp(-b * b * 60.)));
  return c;
}
`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
  gl_Position.z = gl_Position.w * .9999;
}`;

export const skyFrag = /* glsl */ `
${skyGLSL}
uniform sampler2D uClouds;
uniform vec2 uRes;
uniform float uCloudy;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = sky(d, 0.) + starfield(d) * uStars * smoothstep(-.02, .22, d.y + (1. - uCloudy) * .0 + (uPhotoAmt < .001 ? 1. : 0.));
  if (uCloudy > 0.) {
    vec2 uv = gl_FragCoord.xy / uRes, e = 1. / vec2(textureSize(uClouds, 0));
    vec4 k = texture2D(uClouds, uv) * .4;
    k += (texture2D(uClouds, uv + e * vec2(.9, .4)) + texture2D(uClouds, uv + e * vec2(-.4, .9)) + texture2D(uClouds, uv - e * vec2(.9, .4)) + texture2D(uClouds, uv - e * vec2(-.4, .9))) * .15;
    c = c * k.a + k.rgb;
  }
  gl_FragColor = vec4(c, 1.);
}`;

/** A sea of clouds, marched at low resolution and laid over the sky. Alpha is how much of the sky shows through. */
export const cloudVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const cloudFrag = /* glsl */ `
${skyGLSL}
precision highp sampler3D;
uniform sampler3D uNoise;
uniform mat4 uProjInv, uCam;
uniform vec3 uEye, uSkyCol, uShade, uGlowAt, uGlow, uDrift;
varying vec2 vUv;
const float TOP = 1.1, BASE = -7.;
float body(vec3 p) {
  vec3 q = p + uDrift;
  float big = texture(uNoise, q * vec3(.0115, .012, .0115)).r;
  float mid = texture(uNoise, q * vec3(.034, .05, .034) + .37).r;
  float height = mix(-6.4, TOP, smoothstep(.22, .86, big * .72 + mid * .36));
  return (height - p.y) * .5;
}
float density(vec3 p) {
  float b = body(p);
  if (b < -.45) return 0.;
  float d = texture(uNoise, (p + uDrift * 1.25) * .125).r * .62 + texture(uNoise, (p + uDrift * 1.5) * .33).r * .38;
  return clamp(b + (d - .62) * 1.5, 0., 1.);
}
void main() {
  vec4 v = uProjInv * vec4(vUv * 2. - 1., 1., 1.);
  vec3 d = normalize((uCam * vec4(v.xyz / v.w, 0.)).xyz);
  gl_FragColor = vec4(0., 0., 0., 1.);
  float t0 = uEye.y > TOP ? (d.y < 0. ? (TOP - uEye.y) / d.y : 1e9) : 0.;
  if (t0 > 420.) { return; }
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float t = t0, trans = 1.;
  vec3 sum = vec3(0.);
  float sunward = max(dot(d, uSunDir), 0.);
  float phase = .4 + .55 * pow(sunward, 5.) + 1.1 * pow(sunward, 40.);
  vec3 hz = sky(normalize(vec3(d.x, .015, d.z)), 3.);
  float dt = .32 + t0 * .012;
  t += dt * jitter;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = uEye + d * t;
    if (p.y < BASE || (d.y > 0. && p.y > TOP) || t > 420. || trans < .02) break;
    float k = density(p);
    if (k > .01) {
      float s = 0.;
      vec3 l = normalize(uSunDir + vec3(0., .22, 0.));
      s += density(p + l * .7) * .9;
      s += clamp(body(p + l * 2.2), 0., 1.) * 1.9;
      s += clamp(body(p + l * 5.5), 0., 1.) * 2.6;
      float lit = exp(-s * 1.25) + .16 * exp(-s * .3);
      float up = smoothstep(-5.5, TOP, p.y);
      vec3 c = uSunCol * lit * phase * (.35 + .65 * (1. - exp(-k * 5.))) + mix(uShade, uSkyCol, up * up);
      vec3 g = p - uGlowAt;
      c += uGlow / (1. + dot(g, g) * .035);
      float far = 1. - exp(-t * .0085);
      c = mix(c, hz, far * far);
      float a = 1. - exp(-k * dt * 1.5);
      sum += c * a * trans;
      trans *= 1. - a;
    }
    dt *= 1.045;
    t += k > .01 ? dt * .8 : dt * 1.15;
  }
  // Whatever the march did not reach is haze
  if (d.y < 0.) {
    float rest = trans * smoothstep(0., -.03, d.y);
    sum += mix(hz, uShade, smoothstep(0., -.35, d.y)) * rest;
    trans -= rest;
  }
  gl_FragColor = vec4(sum, trans);
}`;

export const seaVert = /* glsl */ `
varying vec3 vPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const seaFrag = /* glsl */ `
${skyGLSL}
uniform vec3 uDeep, uDrone;
varying vec3 vPos;
/** Sharp-crested waves pulled along by the bigger ones under them. Returns height and slope. */
vec3 waves(vec2 p, float px) {
  float f = .34, w = 1., speed = 1.05, sum = 0., total = 0., a = 0.;
  vec2 slope = vec2(0.);
  for (int i = 0; i < WAVES; i++) {
    vec2 dir = vec2(sin(a), cos(a));
    float x = dot(dir, p) * f + uTime * speed + a;
    float h = exp(sin(x) - 1.), dx = h * cos(x);
    float keep = w * (1. - smoothstep(.5, 2.4, f * px));
    p -= dir * dx * w * .36;
    slope += dir * dx * f * keep;
    sum += h * keep;
    total += w;
    w *= .83; f *= 1.21; speed *= 1.075; a += 2.399;
  }
  return vec3(sum / total, slope / total);
}
void main() {
  vec3 v = vPos - cameraPosition;
  float dist = length(v);
  v /= dist;
  float px = dist * .0011 / max(-v.y, .02);
  px = min(px, dist * .02);
  vec3 w = waves(vPos.xz, px);
  float calm = 1. / (1. + dist * .012);
  vec3 n = normalize(vec3(-w.y * 1.35 * calm, 1., -w.z * 1.35 * calm));
  vec3 r = reflect(v, n);
  r.y = abs(r.y) + .004;
  r = normalize(r);
  float rough = clamp(log2(1. + px * 3.), 0., 4.);
  float fres = .02 + .98 * pow(1. - max(dot(-v, n), 0.), 5.);
  vec3 col = uDeep * (1. + 2.2 * w.x);
  // Light coming through the crests
  col += uSunCol * vec3(.004, .016, .02) * smoothstep(.34, .72, w.x) * (.4 + pow(max(dot(v, uSunDir), 0.), 3.) * 2.);
  col = mix(col, sky(r, 1.2 + rough), fres);
  float g = pow(max(dot(r, uSunDir), 0.), 520.) * 1.5 + pow(max(dot(r, uSunDir), 0.), 90.) * .05;
  col += uSunCol * g * uPhotoAmt * uPhotoAmt * .35;
  // The drone's own shadow and lights on the water
  vec2 q = vPos.xz - uDrone.xz;
  float near = exp(-dot(q, q) / (1.2 + uDrone.y)) / (1. + uDrone.y * .7);
  col *= 1. - near * .55;
  vec3 far = sky(normalize(vec3(v.x, .006, v.z)), 2.);
  col = mix(col, far * .92, smoothstep(90., 560., dist));
  gl_FragColor = vec4(col, 1.);
}`;

/** Lights fly from one formation to the next. The two in play are swapped in as attributes. */
export const lightsVert = /* glsl */ `
attribute vec3 aFrom, aTo, aFromTint, aToTint;
attribute vec4 aRand;
uniform float uTime, uMove, uReach, uPx, uAlpha, uMirror;
uniform mat4 uFromM, uToM;
/** x: point size, y: how much each light drifts, z: brightness, w: how much the pointer pushes */
uniform vec4 uFromK, uToK;
uniform vec3 uPointer;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = aRand.x * .55;
  float m = smoothstep(d, d + .45, uMove);
  vec4 k = mix(uFromK, uToK, m);
  vec3 drift = vec3(sin(uTime * .7 + aRand.x * 40.), cos(uTime * .6 + aRand.y * 40.), sin(uTime * .5 + aRand.z * 40.));
  vec3 a = (uFromM * vec4(aFrom, 1.)).xyz, b = (uToM * vec4(aTo, 1.)).xyz;
  vec3 p = mix(a, b, m) + drift * k.y;
  float lift = m * (1. - m) * 4.;
  vec3 q = p * .11 + aRand.xyz * 5.;
  p += lift * uReach * vec3(sin(q.y + uTime * .5), cos(q.z + uTime * .4) + .5, sin(q.x + uTime * .6)) * (.4 + aRand.w);

  vec2 away = p.xy - uPointer.xy;
  float near = uPointer.z * k.w * exp(-dot(away, away) * .035);
  p.xy += normalize(away + .001) * near * 3.2;
  p.z += near * 6.;

  if (uMirror > 0.) {
    p.y = -p.y;
    p.x += sin(p.y * 1.4 + uTime * 1.6 + aRand.x * 6.) * .22 * (1. + abs(p.y) * .05);
  }
  vec4 mv = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float tw = .72 + .28 * sin(uTime * (1.2 + aRand.w * 2.4) + aRand.y * 50.);
  float px = uPx * k.x * (.65 + aRand.w * .7) / max(-mv.z, .1);
  gl_PointSize = clamp(px, 1.6, uPx * .03);
  vColor = mix(aFromTint, aToTint, m);
  vAlpha = uAlpha * k.z * tw * min(1., px / 1.6) * smoothstep(.2, 1.5, -mv.z);
  if (uMirror > 0.) vAlpha *= .3 * exp(-abs(p.y) * .02);
}`;

export const lightsFrag = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  if (r > 1.) discard;
  float core = smoothstep(.42, .1, r), glow = pow(1. - r, 2.4) * .4;
  gl_FragColor = vec4(mix(vColor, vec3(1.), core * .5) * (core * 1.5 + glow) * vAlpha, 1.);
}`;

/** Towers are instances. Their mirror images wobble on the water. */
const standGLSL = /* glsl */ `
uniform float uMirror;
vec4 stand(vec4 w) {
  if (uMirror > 0.) { w.y = -w.y; w.x += sin(w.y * .9 + uTime * 1.5) * .7 + sin(w.y * 3.1 - uTime * 2.3) * .35; }
  return projectionMatrix * viewMatrix * w;
}`;

/** Where the clouds let go of a tower. */
const footGLSL = /* glsl */ `
float foot(vec3 p) {
  if (p.y > 20.) return 1.;
  return smoothstep(.5, 13., p.y + (fbm(vec2(p.x * .045 + uTime * .02, p.y * .06)) - .5) * 13.);
}`;

export const cityVert = /* glsl */ `
${skyGLSL}
varying vec3 vWall, vSeed, vN, vAt, vOut, vHaze;
varying float vUp;
#ifdef SIGN
attribute vec4 aSign;
varying vec4 vSign;
#endif
${standGLSL}
void main() {
#ifdef SIGN
  vSign = aSign;
#endif
  vec4 w = instanceMatrix * vec4(position, 1.);
  vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vWall = position * s;
  vUp = position.y;
  vN = normal;
  vOut = normalize(mat3(instanceMatrix) * (normal / (s * s)));
  vSeed = vec3(instanceMatrix[3].z + 1000., s.y, s.x);
  vAt = w.xyz;
  vec3 see = vAt - cameraPosition;
  vHaze = sky(normalize(vec3(see.x, length(see.xz) * .03, see.z)), 4.);
  gl_Position = stand(w);
}`;

export const cityFrag = /* glsl */ `
${skyGLSL}
varying vec3 vWall, vSeed, vN, vAt, vOut, vHaze;
varying float vUp;
uniform float uMirror, uScan;
#ifdef SIGN
/** x: first column of the sign, y: floors, z: height of its top, w: height of a floor. */
varying vec4 vSign;
uniform sampler2D uSigns;
uniform vec2 uSignSize;
uniform float uBoard;
#endif
${footGLSL}
void main() {
  float alpha = 1.;
#ifdef FOOT
  alpha = foot(vAt);
  if (alpha < .01) discard;
#endif
  vec3 see = vAt - cameraPosition;
  float dist = length(see.xz);
  vec3 haze = vHaze;
  float away = 1. - exp(-pow(dist / 680., 3.));
  vec3 n = normalize(vOut), v = normalize(see);
  float wall = smoothstep(.75, .5, abs(vN.y));
  vec2 along = normalize(vec2(-vN.z, vN.x) + 1e-5);
  float side = dot(vWall.xz, along);
  float kind = hash(floor(vSeed.xy * 2.)), busy = hash(floor(vSeed.xy * 5. + 3.));

  // Some towers have ribbon windows, some have single rooms
  vec2 g = vec2(side * mix(.7, 1.25, kind), vWall.y * 1.02);
  float written = 0.;
#ifdef SIGN
  // The floors that spell something have wider rooms, one for each dot of the letters
  vec2 q = vec2((vWall.x / vSeed.z + .5) * 9., (vSign.z - vWall.y) / vSign.w);
  written = step(.5, vN.z) * step(0., q.y) * step(q.y, vSign.y);
  vec2 fw = mix(fwidth(g), fwidth(q), written);
  g = mix(g, q, written);
#else
  vec2 fw = fwidth(g);
#endif
  vec2 id = floor(g) + floor(vSeed.xy * 3.) * (1. - written), f = fract(g);
  float px = max(fw.x, fw.y), fine = 1. - smoothstep(.35, .95, px);
  vec2 e = min(fw, .45) * .6;
  float slab = smoothstep(.2 - e.y, .2 + e.y, f.y) * (1. - smoothstep(.8 - e.y, .8 + e.y, f.y));
  float post = smoothstep(.1 - e.x, .1 + e.x, f.x) * (1. - smoothstep(.9 - e.x, .9 + e.x, f.x));
  float glass = mix(.55, slab * (kind > .55 ? max(post, 1. - written) : post), fine) * wall;

  // Glass mirrors the sky behind the camera, so fronts are cool and edges catch the sun
  vec3 r = reflect(v, n);
  float graze = pow(1. - abs(dot(v, n)), 4.);
  vec3 mirror = sky(normalize(vec3(r.x, abs(r.y) + .42 + .22 * vUp + .12 * hash(id + 1.), r.z)), 3.);
  mirror = mix(mirror, dot(mirror, vec3(.3, .5, .2)) * vec3(.42, .68, 1.4), .72);
  vec3 c = haze * .012 + mirror * mix(.12, .42 + .6 * graze, glass);
  c += haze * pow(max(-n.z, 0.), 2.) * .2 + haze * smoothstep(.35, 1., abs(n.x)) * step(n.x * vAt.x, 0.) * .55 * (.5 + .5 * glass);

  // Rooms with the light on
  // People leave floor by floor, so light comes in runs with dark between
  float run = hash(vec2(floor(id.x / 3.), id.y)), room = hash(id);
  float on = step(.7 - .3 * busy, run) * step(.35, room) * (.2 + .8 * room * room) + .5 * step(.965, room);
  on = mix(.14 + .16 * busy, on, fine);
  vec3 lamp = mix(vec3(1., .55, .24), vec3(1., .86, .68), step(.7, hash(id + 3.)));
#ifdef SIGN
  if (written > .5) {
    float dot = texture2D(uSigns, (vec2(vSign.x + id.x, id.y) + .5) / uSignSize).r;
    on = mix(on * .12, (1.5 + .5 * room) * dot, step(.1, dot) * uBoard);
    lamp = vec3(1., .76, .46);
  }
#endif
  c += glass * on * lamp * (1.05 - uPhotoAmt * .4);

  // Lit crowns and corners on a few of them
  float crown = step(.62, hash(floor(vSeed.xy * 7.))) * smoothstep(.925, .935, vUp) * wall;
  c += crown * mix(vec3(1.5, .8, .35), vec3(.5, .85, 1.6), step(.5, busy)) * (.2 + .3 * slab);

  // The swarm's scan going over the city
  if (uScan > 0.) {
    float d = uScan - dist;
    float grid = max(1. - post * slab, .12);
    c += vec3(.25, .85, 1.7) * (exp(-abs(d) * .22) * .9 + step(0., d) * exp(-d * .018) * grid * fine * .55);
  }
  c = mix(c, haze * .84, .92 * away + .13 * (1. - away) * exp(-max(vAt.y, 0.) * .1));
  gl_FragColor = vec4(c, uMirror > 0. ? .42 * exp(-vAt.y * .03) * (1. - away * .7) : alpha);
}`;

/** NASA's night-time Earth, with sharper pictures laid over Egypt and the eastern United States. */
export const earthVert = /* glsl */ `
varying vec3 vN, vPos;
void main() {
  vN = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const earthFrag = /* glsl */ `
uniform sampler2D uNight, uEgypt, uUsa;
uniform vec3 uDay;
uniform float uHasDetail, uDim;
varying vec3 vN, vPos;
vec4 patchAt(sampler2D t, vec2 ll, vec4 box) {
  vec2 uv = vec2((ll.x - box.x) / (box.y - box.x), (ll.y - box.z) / (box.w - box.z));
  vec2 e = min(uv, 1. - uv);
  return vec4(texture2D(t, uv).rgb, smoothstep(0., .12, min(e.x, e.y)));
}
void main() {
  vec3 n = normalize(vN);
  vec2 ll = degrees(vec2(atan(n.x, n.z), asin(n.y)));
  vec3 e = textureGrad(uNight, vec2(ll.x / 360. + .5, ll.y / 180. + .5), dFdx(vec2(n.x, n.y)) * .16, dFdy(vec2(n.x, n.y)) * .16).rgb;
  vec4 a = patchAt(uEgypt, ll, vec4(4., 58., 10., 50.)), b = patchAt(uUsa, ll, vec4(-108., -60., 20., 52.));
  e = mix(mix(e, a.rgb, a.a * uHasDetail), b.rgb, b.a * uHasDetail);
  vec3 v = normalize(cameraPosition - vPos);
  float l = max(e.r, max(e.g, e.b));
  float city = smoothstep(.3, .95, l);
  vec3 c = pow(e, vec3(2.2)) * vec3(.55, .75, 1.5) * 1.6 + vec3(.0012, .003, .009);
  c += (city * city * vec3(1., .5, .17) * 1.9 + pow(city, 6.) * vec3(1.1, .8, .5)) * uDim;
  float day = dot(n, uDay);
  c += vec3(.03, .07, .17) * smoothstep(-.25, .7, day) * (.35 + 1.5 * l);
  float rim = pow(1. - max(dot(n, v), 0.), 3.2);
  c = mix(c, vec3(.05, .17, .5) * (.35 + 2.6 * smoothstep(-.5, .8, day)), rim * .85);
  // The Mediterranean catches a little moonlight
  vec3 h = normalize(v + normalize(uDay + vec3(0., .4, 0.)));
  float sea = 1. - smoothstep(.02, .06, l);
  c += sea * vec3(.16, .28, .5) * pow(max(dot(n, h), 0.), 26.) * .5;
  gl_FragColor = vec4(c, 1.);
}`;

export const airFrag = /* glsl */ `
uniform vec3 uDay;
varying vec3 vN, vPos;
void main() {
  vec3 v = normalize(cameraPosition - vPos), n = normalize(vN);
  float f = max(dot(-v, n), 0.);
  float g = pow(smoothstep(0., .42, f), 2.6);
  float day = smoothstep(-.55, .85, dot(n, uDay));
  vec3 c = mix(vec3(.05, .14, .5), vec3(.28, .6, 1.3), day) * (.35 + 2.4 * day * day);
  gl_FragColor = vec4(c * g, 1.);
}`;

/** A great circle being flown. */
export const arcVert = /* glsl */ `
varying float vT;
void main() { vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const arcFrag = /* glsl */ `
uniform float uGo, uTime, uFade, uDash;
uniform vec3 uColor;
varying float vT;
void main() {
  if (vT > uGo) discard;
  float head = exp(-(uGo - vT) * 26.);
  float dash = mix(1., step(.5, fract(vT * 34. - uTime * .5)), uDash);
  gl_FragColor = vec4(uColor * (.6 + head * 5. * step(uGo, .999)) * dash * uFade, 1.);
}`;

/** A light beam that fades along its length. uv.y runs from the source outwards. */
export const beamFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uAmt;
varying vec3 vN2, vV2;
varying float vT;
void main() {
  float edge = pow(abs(dot(normalize(vN2), normalize(vV2))), 1.6);
  gl_FragColor = vec4(uColor * edge * (1. - vT) * (1. - vT) * uAmt, 1.);
}`;
export const beamVert = /* glsl */ `
varying vec3 vN2, vV2;
varying float vT;
void main() {
  vT = 1. - uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vN2 = normalMatrix * normal;
  vV2 = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

/** Film look: exposure, tone curve, veil of cloud, vignette and grain. */
export const finishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVeil: { value: 0 },
    uVeilCol: { value: null },
    uTime: { value: 0 },
    uAspect: { value: 1.6 },
    uExposure: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uVeil, uTime, uAspect, uExposure;
uniform vec3 uVeilCol;
varying vec2 vUv;
${noiseGLSL}
vec3 film(vec3 x) {
  const mat3 a = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
  const mat3 b = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
  x = a * x;
  x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
  return clamp(b * x, 0., 1.);
}
void main() {
  vec2 q = vUv - .5;
  float edge = dot(q, q);
  vec3 c = vec3(texture2D(tDiffuse, vUv + q * edge * .006).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - q * edge * .006).b);
  if (uVeil > 0.) {
    vec2 p = q * vec2(uAspect, 1.) * 2.2;
    float n = fbm(p + vec2(0., uVeil * 2.6 + uTime * .05)) * .65 + fbm(p * 2.7 - vec2(uTime * .04, uVeil * 4.)) * .35;
    c = mix(c, uVeilCol * (.34 + 1.9 * smoothstep(.2, .8, n + q.y * .35) + .25 * n), smoothstep(n * .75, n * .75 + .3, uVeil * 1.12));
  }
  c *= uExposure * (1. - edge * .62);
  c = film(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (hash(vUv * 917. + fract(uTime) * 13.) - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}`,
};
