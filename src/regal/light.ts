// Holz, Licht und Kunststoff. Das Licht eines Fachs ist einmal ausgerechnet (tools/regal/licht.py) und gilt für alle gleich.
import * as T from "three";

import { BOARD, FRAME, FRONT, GAP, LIT_DEPTH, LIT_HEIGHT, LIT_REACH, PITCH, WALL } from "./shape";

/** Wie rund die Kanten der Hüllen sind. */
const ROUND = "0.028";

const COMMON = /* glsl */ `
uniform float focus, dim, seek, rowsN, HW, hall, cut, glow;
uniform vec4 beam;
uniform sampler2D ends, hd, hn, hr, fo;
varying vec3 W; varying vec3 N; varying vec2 V;
#define P ${PITCH.toFixed(3)}
#define H ${(PITCH - BOARD).toFixed(3)}
#define ZF ${FRONT.toFixed(3)}
#define ZD ${(FRONT - WALL).toFixed(3)}
#define CH ${LIT_HEIGHT.toFixed(3)}
#define CD ${LIT_DEPTH.toFixed(3)}
#define EX 3.6
#define BO ${BOARD.toFixed(3)}
#define FR ${FRAME.toFixed(3)}
#define GA ${GAP.toFixed(3)}
#define WB vec3(.97, 1., 1.06)
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/* Das gewählte Fach ist hell, die anderen treten zurück, am meisten das obere: Davor steht die Leiste. */
/* Die vorstehende Hülle bekommt etwas mehr Licht. Die anderen bleiben, wie sie sind: Sonst wird das Regal hell, sobald man eine herausholt. */
float spot(float z) { return 1. + .12 * seek * smoothstep(.05, .1, z); }
/* Geht das Licht an, dann zuerst im gewählten Fach und von dort nach oben und unten. */
float lamp() { return smoothstep(0., 1., glow * 1.6 - .6 * min(abs(W.y - focus) / (1.5 * P), 1.)); }
/* Der Strahler in der Vitrine: x die Mitte, y halb so breit wie das Gerät, z der Boden des Fachs, w wie hell. Nach unten wird der Kegel breiter. */
float spotlight() {
  float h = clamp((W.y - beam.z) / H, 0., 1.), d = abs(W.x - beam.x) / (beam.y * mix(1.25, .45, h) + .12);
  float in_row = smoothstep(-BO - .02, -BO + .02, W.y - beam.z) * smoothstep(H + .05, H - .02, W.y - beam.z);
  return mix(1., .50 + 1.05 * in_row * exp(-d * d * d) * beam.w, hall);
}
vec3 eye() { return spotlight() * mix(vec3(.095, .105, .135), vec3(1.), lamp()) * mix(W.y > focus ? .34 : mix(.58, .86, hall), 1., 1. - smoothstep(1.2, 2.7, abs(W.y - focus))) * (1. - .12 * dim); }
/* Was an dieser Stelle im Fach steht: x die Höhe, y wie dicht, z die Höhe der Hülle genau hier, w die Höhe ringsum. */
vec4 around(float y, float x) {
  float r = -floor(y / P);
  return r < 0. || r >= rowsN ? vec4(CH, 0., 0., CH) : texture2D(ends, vec2(x / (2. * HW) + .5, (r + .5) / rowsN));
}
/* Hinter Hüllen ist es dunkel, durch Lücken fällt Licht. */
vec2 stock(float y, float x) { return around(y, x).xy; }
/* Bis zur Rückwand verläuft der Schatten weich, und etwas Licht kommt immer hin. */
vec2 behind(float y, float x) { vec4 s = around(y, x); return vec2(s.w, s.y * .94); }
/* Gerechnet ist das Licht für hohe Hüllen; bei niedrigen wird es passend gestaucht. */
float lit(float h, float t) { return clamp((h < t ? h * CH / t : CH + (h - t) * (H - CH) / (H - t)) / H, 0., 1.); }
float lu() { return clamp((HW - abs(W.x)) / ${LIT_REACH.toFixed(1)}, .002, .998); }
vec3 lh(sampler2D a, sampler2D b, float x, float h, vec2 s) { return mix(texture2D(a, vec2(x, clamp(h / H, 0., 1.))).rgb, texture2D(b, vec2(x, lit(h, s.x))).rgb, s.y) * WB; }
vec3 lm(sampler2D a, sampler2D b, vec2 q, float m) { return mix(texture2D(a, q).rgb, texture2D(b, q).rgb, m) * WB; }
float vn(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3. - 2. * f);
  return mix(mix(hs(i), hs(i + vec2(1., 0.)), f.x), mix(hs(i + vec2(0., 1.)), hs(i + 1.), f.x), f.y);
}
/* Ein Ast je Stück, aber nicht in jedem: xy von der Mitte aus, z wie groß (0: keiner). */
vec3 knot(vec2 p, float seed, vec2 span, float big) {
  const float LONG = 4.6;
  float i = floor(p.x / LONG);
  vec2 k = vec2(i, seed * 1.37);
  float size = big * mix(.6, 1.15, hs(k + 5.1)) * step(hs(k + 9.7), .42);
  return vec3(p - vec2((i + mix(.3, .7, hs(k + 2.3))) * LONG, mix(span.x, span.y, mix(.25, .75, hs(k + 4.9)))), size);
}
/* Kleine Druckstelle: xy die Neigung am Rand, z wie tief. */
vec3 dent(vec2 p, float seed, vec2 span) {
  const float LONG = 3.7;
  float i = floor(p.x / LONG);
  vec2 k = vec2(i, seed * 2.11 + 40.);
  vec2 d = (p - vec2((i + mix(.2, .8, hs(k))) * LONG, mix(span.x, span.y, hs(k + 3.)))) / vec2(mix(.03, .075, hs(k + 6.)), .017);
  float g = exp(-dot(d, d)) * step(hs(k + 8.), .6);
  return vec3(d * g, g);
}
/* Punktast: kaum größer als ein Fingernagel, dafür öfter. */
float pin(vec2 p, float seed, vec2 span) {
  const float LONG = 1.7;
  float i = floor(p.x / LONG);
  vec2 k = vec2(i, seed * 1.73 + 11.);
  vec2 d = (p - vec2((i + mix(.15, .85, hs(k))) * LONG, mix(span.x, span.y, mix(.15, .85, hs(k + 3.))))) * vec2(.55, 1.) / mix(.014, .032, hs(k + 6.));
  return smoothstep(1.5, .5, length(d) + (vn(d * 2. + k) - .5) * .7) * step(hs(k + 8.), .30);
}
/* Feiner Trockenriss längs der Faser, zu den Enden hin immer dünner. */
float crack(vec2 p, float seed, vec2 span) {
  const float LONG = 4.3;
  float i = floor(p.x / LONG);
  vec2 k = vec2(i, seed * 1.91 + 23.);
  vec2 d = p - vec2((i + mix(.2, .8, hs(k))) * LONG, mix(span.x, span.y, mix(.12, .88, hs(k + 3.))));
  float x = d.x / mix(.16, .55, hs(k + 6.)), w = .0042 * max(1. - x * x, 0.);
  d.y += (vn(vec2(p.x * 7., seed)) - .5) * .022 + (vn(vec2(p.x * 31., seed)) - .5) * .005;
  return smoothstep(w + .0035, w * .4, abs(d.y)) * step(abs(x), 1.) * step(hs(k + 8.), .40);
}
/* Kerbe in der vorderen Kante eines Bretts: wie tief sie an dieser Stelle hineinreicht. */
float chip(float x, float seed) {
  const float LONG = 2.9;
  float i = floor(x / LONG);
  vec2 k = vec2(i, seed * 2.37 + 71.);
  float d = (x - (i + mix(.15, .85, hs(k))) * LONG) / mix(.022, .075, hs(k + 3.));
  return step(hs(k + 8.), .42) * mix(.012, .034, hs(k + 6.)) * max(1. - pow(abs(d), 1.6), 0.) * (.75 + .5 * vn(vec2(x * 90., seed)));
}
/*
 * Nussbaum aus dem Scan, dunkel geölt. p.x läuft mit der Faser; seed: jede Fläche bekommt ein anderes Stück,
 * plank: alle Flächen eines Bretts haben denselben Ton; span: von wo bis wo die Fläche quer zur Faser reicht.
 */
vec3 wood(vec2 p, float seed, float plank, vec2 span, float big, out float ro, out vec2 nn) {
  seed += cut;
  float dot1 = pin(p, seed, span), split = crack(p, seed, span);
  vec3 k = knot(p, seed, span, big), d = dent(p, seed, span);
  /* Die Faser schwingt leicht und fließt um den Ast herum wie Wasser um einen Stein. */
  vec2 e = k.xy * vec2(.55, 1.);
  float rr = dot(e, e), s2 = k.z * k.z, r = sqrt(rr) / max(k.z, 1e-4);
  vec2 b = e / max(k.z, 1e-4);
  /* Kein Ast ist rund. */
  r += k.z > 0. ? (vn(b * 1.3 + seed * 7.) - .5) * .55 * min(r, 1.) + (vn(b * 4. + seed) - .5) * .10 : 0.;
  float ast = k.z > 0. ? smoothstep(1.12, .74, r) : 0.;
  float flow = k.z > 0. ? s2 / max(rr, s2) * smoothstep(1.3, .5, abs(k.x)) : 0.;
  p.y += (vn(vec2(p.x * .38, seed * 3.1)) - .5) * .30 + (vn(vec2(p.x * 1.1, p.y * 1.3 + seed)) - .5) * .09 - k.y * flow;
  vec2 q = p / 7.5 + vec2(hs(vec2(seed, 3.)), hs(vec2(seed, 7.)));
  vec3 c = texture2D(hd, q).rgb;
  float l = dot(c, vec3(.3, .59, .11)) / .286;
  c *= pow(max(l, .05), 1.7) * (.86 + .67 * texture2D(hd, q * .31 + .37).g);
  /* Breite dunklere Jahresringe, die der Scan nicht hat */
  c *= mix(1.10, .74, smoothstep(.45, .85, vn(vec2(p.x * .10 + seed, p.y * 6.5))));
  ro = clamp(texture2D(hr, q).r * .75 + (vn(p * vec2(.9, 2.6) + seed) - .5) * .30, .22, .85);
  nn = (texture2D(hn, q).xy * 2. - 1.) * .9;
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .82);
  /* Um den Ast wird das Holz dunkler, innen liegen Ringe um einen fast schwarzen Kern. */
  c *= 1. - .42 * (k.z > 0. ? exp(-max(r - 1., 0.) * 1.5) : 0.) * (1. - ast);
  float ring = mix(.5, .5 + .5 * sin(r * 27. + 5. * vn(b * 2.2 + 9.)), .25 + .6 * vn(b * 3. + 21.)) + (vn(b * vec2(9., 14.)) - .5) * .5;
  c = mix(c, c * vec3(.62, .50, .42) * (.74 + .36 * ring) * mix(.38, 1., smoothstep(.0, .55, r + (vn(b * 5. + 3.) - .5) * .3)) * (1. - .38 * smoothstep(.30, .0, abs(r - .90)) * vn(b * 1.7 + 13.) * 1.5), ast);
  ro = mix(ro, .34, ast * .7);
  /* Kein Brett hat genau den Ton des anderen. */
  float t = hs(vec2(plank, 17.)), u = hs(vec2(plank, 29.));
  c *= mix(.84, 1.18, t) * mix(vec3(1.06, .97, .90), vec3(.97, 1.01, 1.06), u);
  c *= mix(vec3(1.), vec3(.40, .31, .26), dot1);
  c *= 1. - .78 * split;
  ro = mix(ro, .8, split);
  nn += d.xy * 1.5;
  c *= 1. - .38 * d.z;
  return c * vec3(.47, .385, .345);
}
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.1416 * d * d); }
/* Glanz der langen Leuchtleiste: der Punkt der Leiste, der am ehesten gespiegelt wird. */
vec3 strip(vec3 n, float ro, float base) {
  vec3 v = normalize(cameraPosition - W), r = reflect(-v, n);
  vec2 l = vec2(base + H - .03, ZF - .25) - W.yz;
  float t = dot(l, l) / max(dot(l, r.yz), .02);
  vec3 L = vec3(clamp(W.x + r.x * t, -HW + .1, HW - .1) - W.x, l);
  float d = length(L);
  L /= d;
  vec3 h = normalize(L + v);
  float f = .04 + .96 * pow(1. - max(dot(h, v), 0.), 5.);
  return vec3(1., .82, .62) * ggx(max(dot(n, h), 0.), ro * ro) * f * max(dot(n, L), 0.) / (1. + d * 1.4) * .30;
}
/* Das Zimmer, das sich im Kunststoff spiegelt: ein großes weiches Fenster links, etwas Decke. */
vec3 room(vec3 r, float ro) {
  float s = .10 + ro * .6;
  float x = smoothstep(-.62 - s, -.62 + s, r.x) * (1. - smoothstep(-.20 - s, -.20 + s, r.x));
  float y = smoothstep(-.35 - s, -.35 + s, r.y) * (1. - smoothstep(.55 - s, .55 + s, r.y));
  return vec3(.80, .90, 1.) * x * y * 1.5 * step(0., r.z) + vec3(.05, .045, .04) * (1. + r.y);
}
void show(vec3 c) {
  gl_FragColor = vec4(max(c, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hs(gl_FragCoord.xy) - .5) / 255.;
}
`;

const VERTEX = /* glsl */ `
varying vec3 W; varying vec3 N; varying vec2 V; varying vec2 A; varying vec2 S; varying float O; varying float K;
attribute vec2 across;
/* Wie weit sie als gewählte vorsteht, 0 bis 1. An der Lage allein sieht man es nicht, denn ein paar stehen immer etwas vor. */
attribute float chosen;
attribute vec2 size;
#ifdef USE_INSTANCING_COLOR
varying vec3 C;
#endif
void main() {
  vec4 p = vec4(position, 1.);
  A = across;
  S = size;
  K = chosen;
  #if defined(ROUND) && defined(USE_INSTANCING)
  /* Die Kanten bleiben gleich rund, egal wie dick die Hülle ist. */
  vec3 k = sign(position);
  p.xyz = k * .5 + ROUND * (normal - k) / vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
  #endif
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  O = (modelMatrix * instanceMatrix * vec4(0., .5, .5, 1.)).z;
  #endif
  #ifdef USE_INSTANCING_COLOR
  C = instanceColor;
  #endif
  p = modelMatrix * p;
  W = p.xyz;
  N = normalize(mat3(modelMatrix) * normal);
  V = uv;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

/* Dunkler Putz, damit die Hüllen davor leuchten; die hintere Leiste streift ihn von oben und holt das Relief heraus. */
const WALL_SHADER = /* glsl */ `
uniform sampler2D leer_wall, voll_wall, pd, pn;
void main() {
  float h = mod(W.y, P);
  vec2 q = W.xy * .17 + .31;
  float spots = dot(texture2D(pd, q).rgb, vec3(.333)) / .376;
  vec3 n = texture2D(pn, q).xyz * 2. - 1.;
  vec3 c = vec3(.070, .067, .066) * mix(1., spots, .8) * (1. + .9 * hall);
  vec3 L = lh(leer_wall, voll_wall, lu(), h, behind(W.y, W.x)) * vec3(.86, 1., 1.24);
  L = L / (1. + .12 * L) * max(1. + n.y * (1.1 + 1.9 * smoothstep(1.4, .1, H - h)) + n.x * .25, .25);
  show(c * L * EX * eye());
}`;

const SIDE_SHADER = /* glsl */ `
uniform sampler2D leer_side, voll_side, leer_post;
void main() {
  float h = mod(W.y, P), ro;
  vec2 nn;
  float s = sign(W.x);
  bool face = N.z > .5;
  vec3 w = wood(vec2(W.y, face ? W.x : W.z), s * 2. + (face ? 5. : 9.), s + 60., face ? vec2(s * HW, s * (HW + FR)) : vec2(ZF - ZD, ZF), face ? .062 : .12, ro, nn);
  float x = clamp((abs(W.x) - HW) / FR, 0., 1.);
  vec3 L = texture2D(leer_post, vec2(1. - x, fract((W.y + BO) / P))).rgb * WB * (1. + nn.x * .5);
  if (abs(N.z) < .5) {
    L *= .8;
    if (W.z < ZF) {
      L = lh(leer_side, voll_side, clamp((ZF - W.z) / ZD, .003, .997), h, stock(W.y, W.x * .98)) * (1. + nn.y * .5);
      if (h > H) L *= .3;
      /* Dicht an der Leuchte nicht überstrahlen */
      L /= 1. + .32 * L;
    }
  } else {
    /* Die gerundeten Kanten fangen das Licht der Lampe und das aus dem Fach. */
    L *= 1. + .9 * smoothstep(.12, .03, x) + .5 * smoothstep(.90, .97, x);
    L *= 1. - .6 * smoothstep(.97, 1., x);
  }
  show(w * L * EX * eye());
}`;

const BOARD_SHADER = /* glsl */ `
uniform sampler2D leer_top, voll_top, leer_under, voll_under, leer_edge;
void main() {
  float ro, m = stock(W.y + .1, W.x).y, z = clamp((ZF - W.z) / ZD, .003, .997), seed = floor(W.y / P + .5);
  vec2 nn;
  vec3 c;
  if (N.y > .5) {
    vec3 w = wood(W.xz, seed + 20., seed, vec2(ZF - .9, ZF), .10, ro, nn);
    vec3 L = lm(leer_top, voll_top, vec2(lu(), z), m) * (1. + nn.y * .4);
    float gap = smoothstep(.0, .006, chip(W.x, seed + cut) - (ZF - W.z));
    w *= 1. - .55 * gap;
    c = w * L * EX + (1. - gap) * strip(normalize(vec3(nn.x * .6, 1., -nn.y * .6)), ro * .72, W.y) * (1. - m * smoothstep(.06, -.04, W.z));
  } else if (N.y < -.5) {
    vec3 w = wood(W.xz, seed + 30., seed, vec2(ZF - ZD, ZF), .11, ro, nn);
    c = w * min(lm(leer_under, voll_under, vec2(lu(), 1. - z), m), vec3(1.6)) * EX;
    /* Die beiden Leuchtbänder in der Unterseite */
    float front = smoothstep(ZF - .32, ZF - .30, W.z) * smoothstep(ZF - .18, ZF - .20, W.z), rear = smoothstep(ZF - ZD + .11, ZF - ZD + .13, W.z) * smoothstep(ZF - ZD + .21, ZF - ZD + .19, W.z);
    c = mix(c, vec3(1., .86, .68) * 3.2 * lamp(), max(front, rear) * smoothstep(.02, .06, HW - abs(W.x)));
  } else {
    vec3 w = wood(vec2(W.x, V.y * BO), seed + 40., seed, vec2(0., BO), .066, ro, nn);
    /* Die Kante ist von Hand gebrochen und vom Anfassen etwas ungleich. */
    float y = V.y + (vn(vec2(W.x * 1.7, seed)) - .5) * .05 + (vn(vec2(W.x * 9., seed + 4.)) - .5) * .022;
    float e = smoothstep(.86, .95, y), u = smoothstep(.12, .03, y);
    vec3 L = texture2D(leer_edge, vec2(lu(), V.y)).rgb * WB * (1. + nn.y * .5);
    /* Oben ist die Kante gerundet und fängt Licht aus dem Fach darüber, unten läuft sie ins Dunkle. */
    L = mix(L, lm(leer_top, voll_top, vec2(lu(), .01), m) * .55 + L * .9, e) * (1. - .45 * u) * (1. - .35 * smoothstep(.975, 1., V.y));
    /* In einer Kerbe liegt das Holz roh und im Schatten, ihr unterer Rand fängt Licht. */
    float deep = chip(W.x, seed + cut) - (1. - V.y) * BO, gap = smoothstep(0., .005, deep);
    w *= mix(1., .48, gap) * (1. + .55 * smoothstep(-.008, -.002, deep) * (1. - gap) * step(.0001, chip(W.x, seed + cut)));
    vec3 v = normalize(cameraPosition - W);
    c = w * L * EX + (1. - gap) * room(reflect(-v, normalize(vec3(nn * .5 + vec2(0., e * .6 - u * .6), 1.))), ro) * .05;
    /* Liegt das Brett über dem Blick, sieht man unten einen Streifen der Leuchte. */
    c += vec3(1., .86, .68) * 1.6 * lamp() * smoothstep(.06, .03, V.y) * smoothstep(.75, .35, cameraPosition.y - W.y) * smoothstep(.02, .06, HW - abs(W.x));
  }
  show(c * eye());
}`;

/* Die verputzte Wand des Zimmers. Eine Lampe streift sie von oben, ihr Licht wandert mit dem Blick. */
const ROOM_SHADER = /* glsl */ `
uniform sampler2D pd, pn;
void main() {
  vec2 q = vec2(abs(W.x), W.y) * .075;
  vec3 c = pow(texture2D(pd, q).rgb, vec3(1.25)) * vec3(.335, .325, .33);
  vec3 n = normalize((texture2D(pn, q).xyz * 2. - 1.) * vec3(W.x < 0. ? -.7 : .7, .7, 1.));
  vec3 l = vec3(sign(W.x) * (HW + 2.6), focus + 5.2, ZF + 1.5) - W;
  float d = length(l), edge = abs(W.x) - HW - FR - GA;
  vec3 L = vec3(1., .80, .62) * max(dot(n, l / d), 0.) / (1. + d * d * .13) * 2.6;
  L += vec3(1., .90, .80) * max(dot(n, normalize(vec3(-.1, .55, 1.))), 0.) * .24 + vec3(.6, .72, 1.) * .04;
  /* Der Rahmen steht vor und wirft einen weichen Schatten. */
  L *= 1. - .55 * exp(-edge * 7.) - .25 * exp(-edge * 1.6);
  show(c * L * 3. * mix(.38, 1., lamp()));
}`;

const BODY_SHADER = /* glsl */ `
uniform sampler2D voll_lid, leer_wall, voll_wall;
varying vec3 C;
varying float O;
/* Die beleuchtete Rückwand, flach im Kunststoff gespiegelt: Davon leben schwarze Hüllen, die sonst nur ein Loch wären. */
vec3 back(vec3 n, float base) {
  vec3 v = normalize(cameraPosition - W), r = reflect(-v, n);
  float h = W.y - base + r.y * (W.z + ZD - ZF) / max(-r.z, .05);
  float f = .05 + .95 * pow(1. - max(dot(n, v), 0.), 5.);
  return vec3(.080, .074, .070) * lh(leer_wall, voll_wall, lu(), min(h, H * .9), behind(W.y, W.x)) * EX * f * step(r.z, 0.);
}
void main() {
  vec2 q = vec2(lu(), clamp(-W.z / CD, .01, .99));
  float base = floor(W.y / P) * P;
  vec3 c = C * texture2D(voll_lid, vec2(q.x, .2)).rgb * WB * EX * mix(.10, .5, smoothstep(.3, .9, N.z));
  /* Ragt sie über die Nachbarin hinaus, liegt auch die Seite im Licht. */
  float over = smoothstep(-.45, .25, W.y - base - around(W.y, W.x + sign(N.x) * .1).z) * abs(N.x);
  c += (C + .022) * texture2D(voll_lid, q).rgb * WB * EX * .26 * over;
  float up = smoothstep(.15, .8, N.y);
  if (up > 0.) {
    float s = texture2D(fo, W.xz * .55).g;
    vec3 t = (C + .022) * texture2D(voll_lid, q).rgb * WB * EX * .33 + strip(normalize(vec3((s - .1) * .2, 1., .04)), .30 + .3 * s, base) * mix(1.5, .5, smoothstep(.05, .1, O)) * smoothstep(-1.2, 0., W.z) + mix(1., .3, smoothstep(.05, .1, O)) * back(normalize(vec3((s - .1) * .1, 1., 0.)), base) * (1. - .5 * s);
    c = mix(c, t, up);
  }
  show(c * eye() * spot(O));
}`;

/* Das Cover einer Hülle, die im Regal steht: Licht bekommt es, wo daneben keine steht. */
const COVER_SHADER = /* glsl */ `
uniform sampler2D voll_lid, map;
uniform float proud;
void main() {
  float base = floor(W.y / P) * P;
  float over = smoothstep(-.45, .25, W.y - base - around(W.y, W.x + .1).z);
  vec3 L = texture2D(voll_lid, vec2(lu(), clamp(-W.z / CD, .01, .99))).rgb * WB * EX;
  vec3 c = texture2D(map, V).rgb * L * (.05 + .42 * over) + room(reflect(normalize(W - cameraPosition), N), .3) * .05 * over;
  show(c * eye() * spot(proud * .1));
}`;

const SPINE_SHADER = /* glsl */ `
uniform sampler2D voll_spine, voll_lid, map, old;
uniform float mirror, ground, blend;
varying vec2 A;
varying vec2 S;
varying float K;
void main() {
  float mine = seek * smoothstep(.5, 1., K);
  /* Runde Ecken */
  vec2 e = abs(A - .5) * S - S * .5 + ROUND;
  float o = length(max(e, 0.)) - ROUND, soft = clamp(.5 - o / max(fwidth(o), 1e-4), 0., 1.);
  if (soft <= 0.) discard;
  /* Die Umrechnung steht hier statt in der Grafikkarte: So lässt sich ein neues Brett schneller hochladen. */
  vec3 t = texture2D(map, V, mirror * 2.9 - .7).rgb;
  /* Nachgeladene Cover blenden ein, von links nach rechts durch das Brett. */
  if (blend < 1.) t = mix(texture2D(old, V, mirror * 2.9 - .7).rgb, t, smoothstep(0., 1., blend * 1.6 - V.x * .6));
  t = pow(t, vec3(2.2));
  float h = clamp(mirror > .5 ? ground - W.y : W.y - ground, 0., CH);
  vec3 L = texture2D(voll_spine, vec2(lu(), clamp(h / stock(ground + .1, W.x).x, 0., 1.))).rgb * WB + .020;
  if (mirror > .5) {
    vec3 q = mix(cameraPosition, W, (ground - cameraPosition.y) / (W.y - cameraPosition.y));
    if (q.z > ZF) discard;
    show(t * L * EX * .26 * exp(-h * 3.2) * (1.3 - texture2D(hr, q.xz / 6.3).r) * eye());
    return;
  }
  /* Leicht gewölbt, darüber Folie mit feinen Kratzern und Abdrücken */
  float a = A.x * 2. - 1.;
  vec3 s = texture2D(fo, W.xy * .42).rgb, v = normalize(cameraPosition - W);
  vec3 n = normalize(vec3(sign(a) * pow(abs(a), 5.) * .95 + a * .10, 0., 1.));
  float f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
  vec3 c = t * L * EX * (1. - .55 * pow(abs(a), 9.));
  c += room(reflect(-v, n), .16 + .30 * s.r + .12 * s.b) * f * 1.35 + strip(n, .42, ground) * .9 + s.g * .02 * L * EX;
  /* Langer weicher Glanz auf der Wölbung */
  c += (.022 + .10 * t) * L * exp(-pow((a + .52) * 4.2, 2.)) * (.7 + .3 * s.r);
  /* Die runde Oberkante fängt die Leuchtleiste. */
  float top = smoothstep(.965, .99, A.y) * (1. - .5 * smoothstep(.992, 1., A.y));
  c += (t * texture2D(voll_lid, vec2(lu(), .02)).rgb * WB * EX * 1.2 + strip(normalize(vec3(a * .12, .75, .66)), .24, ground) * 2. + .035) * top;
  /* Der Rand in der Farbe, die überall die Auswahl zeigt */
  c = mix(c * eye() * (1. + .12 * mine), vec3(1., .15, .014) * 1.3, mine * smoothstep(-.024, -.018, o));
  show(c);
  gl_FragColor.a = soft;
}`;

export type Uniforms = Record<string, T.IUniform>;
export interface Light {
  uniforms: Uniforms;
  wall: T.ShaderMaterial;
  side: T.ShaderMaterial;
  board: T.ShaderMaterial;
  /** Die Zimmerwand neben dem Regal. */
  room: T.ShaderMaterial;
  body: T.ShaderMaterial;
  spine: (map: T.Texture, ground: number, mirror: boolean) => T.ShaderMaterial;
  /** Das Cover einer stehenden Hülle; `proud`: wie weit sie vorsteht. */
  cover: (map: T.Texture) => T.ShaderMaterial;
  /** Fingerspuren und Kratzer auf der Folie der gehaltenen Hülle. */
  film: T.Texture;
  /** Was sich in ihr spiegelt. */
  studio: T.Texture;
  dispose: () => void;
}

function studio(renderer: T.WebGLRenderer): T.WebGLRenderTarget {
  const scene = new T.Scene();
  scene.background = new T.Color("#0a0a0c");
  const lamp = (color: string, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // Das erste ist das Fenster, dessen Rand über das Cover wandert.
  lamp("#e8f0ff", 1.25, 4.72, -0.3, 4.1, 1.5, 5.2);
  lamp("#fff2e0", 7, -3.2, 4.6, 3.2, 1.1, 5);
  lamp("#ffe2bd", 3.2, 5.5, 1.2, 3, 0.7, 6);
  lamp("#9db7ff", 1.1, -6, 0, -1, 2, 5);
  lamp("#ffd7a8", 2.2, 0, 6, -2, 7, 0.8);
  lamp("#302620", 1, 0, -5, 0, 9, 9);
  const maker = new T.PMREMGenerator(renderer);
  const target = maker.fromScene(scene, 0.02);
  maker.dispose();
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.geometry.dispose();
    o.material.dispose();
  });
  return target;
}

export async function loadLight(view: Window & typeof globalThis, renderer: T.WebGLRenderer, base: string): Promise<Light> {
  const owned: { dispose: () => void }[] = [];
  const keep = <X extends { dispose: () => void }>(x: X) => (owned.push(x), x);
  const image = (name: string) =>
    new Promise<HTMLImageElement>((done, fail) => {
      const i = new view.Image();
      i.crossOrigin = "anonymous";
      i.onload = () => done(i);
      i.onerror = () => fail(new Error(`${name} fehlt`));
      i.src = `${base}/${name}`;
    });
  const tiled = (i: TexImageSource, color = false) => {
    const t = keep(new T.Texture(i as HTMLImageElement));
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 16;
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const [wood, relief, gloss, marks, plaster, bumps, index, packed] = await Promise.all([
    image("holz.webp"),
    image("holz-relief.webp"),
    image("holz-glanz.webp"),
    image("folie.webp"),
    image("putz.webp"),
    image("putz-relief.webp"),
    view.fetch(`${base}/licht.json`).then((r) => r.json() as Promise<Record<string, [number, number, number]>>),
    view.fetch(`${base}/licht.bin`).then((r) => r.arrayBuffer()),
  ]);
  const uniforms: Uniforms = {
    focus: { value: 0 },
    dim: { value: 0 },
    seek: { value: 0 },
    rowsN: { value: 0 },
    HW: { value: 6 },
    hall: { value: 0 },
    cut: { value: 0 },
    glow: { value: 1 },
    beam: { value: new T.Vector4(0, 1, 0, 0) },
    ends: { value: null },
    hd: { value: tiled(wood, true) },
    hn: { value: tiled(relief) },
    hr: { value: tiled(gloss) },
    fo: { value: tiled(marks) },
    pd: { value: tiled(plaster, true) },
    pn: { value: tiled(bumps) },
  };
  const half = new Uint16Array(packed);
  const one = T.DataUtils.toHalfFloat(1);
  for (const [name, [from, w, h]] of Object.entries(index)) {
    const data = new Uint16Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = half[from + i * 3 + k];
      data[i * 4 + 3] = one;
    }
    const t = keep(new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType));
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    uniforms[name.replace("-", "_")] = { value: t };
  }

  const canvas = view.document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.drawImage(marks, 0, 0, 512, 512);
  const pixels = g.getImageData(0, 0, 512, 512);
  const d = pixels.data;
  for (let k = 0; k < d.length; k += 4) d[k] = d[k + 1] = d[k + 2] = 14 + Math.min(120, d[k] * 0.42 + d[k + 1] * 0.35 + d[k + 2] * 0.14);
  g.putImageData(pixels, 0, 0);

  const material = (fragmentShader: string, more: Uniforms = {}, options: T.ShaderMaterialParameters = {}) =>
    new T.ShaderMaterial({ uniforms: { ...uniforms, ...more }, vertexShader: VERTEX, fragmentShader: COMMON + fragmentShader, ...options });
  const env = keep(studio(renderer));
  return {
    uniforms,
    wall: keep(material(WALL_SHADER)),
    side: keep(material(SIDE_SHADER)),
    board: keep(material(BOARD_SHADER)),
    room: keep(material(ROOM_SHADER)),
    body: keep(material(BODY_SHADER, {}, { defines: { ROUND } })),
    spine: (map, ground, mirror) =>
      material(
        SPINE_SHADER,
        { map: { value: map }, old: { value: map }, blend: { value: 1 }, ground: { value: ground }, mirror: { value: mirror ? 1 : 0 } },
        mirror ? { side: T.DoubleSide, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, defines: { ROUND } } : { alphaToCoverage: true, defines: { ROUND } },
      ),
    cover: (map) => material(COVER_SHADER, { map: { value: map }, proud: { value: 0 } }),
    film: tiled(canvas),
    studio: env.texture,
    dispose: () => owned.forEach((x) => x.dispose()),
  };
}
