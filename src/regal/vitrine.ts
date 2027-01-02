// Die Vitrine: Konsolen in 3D auf Holzbrettern. Die gewählte kommt heraus und dreht sich langsam; was noch kein Modell hat, steht als Schild da.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Light } from "./light";
import { type Model, drawing, loadModel } from "./modelle";
import { type Ctx, type Picture, PLATE_FONT, plate } from "./print";
import { CLEAR, FRONT, PEEK, PITCH, SLOPE, clamp, smooth, smoother } from "./shape";
import type { Exhibit } from "./types";

/** Höhe des Ausschnitts, und wo darin die Mitte liegt. */
export const CABINET_VIEW = 6.2;
/** Knapp unter der Mitte des Bretts, damit auch die Schilder am unteren Brett ganz zu sehen sind. */
const MIDDLE = -0.01;
const HIGH = 1.5;
/** Auf dem Brett kleiner als in echt, damit genug nebeneinander passt; vorn wieder größer. */
const SCALE = 0.66;
const HOLD = 0.96;
/** Breiter wird vorn keine, sonst stößt sie links an den Rand. */
const REACH = 1.52;
const GAP = 0.26;
/** Abstand zum Controller auf dem Brett; vorn schwebt er unter der Beschreibung, hier ist dann seine Oberkante. */
const PAD_GAP = 0.08;
const PAD_TOP = 0.46;
/** Mitte der Standfläche. */
const DEEP = -0.45;
/** Kantenlänge eines Schilds und wie weit es sich zurücklehnt. */
const CARD = 1.9;
const LEAN = 0.13;
/** So weit kommt die gewählte nach vorn. */
const NEAR = 2.9;
const LIFT = 1.2;
const TILT = 0.36;
/** So lange dreht sie sich, danach steht alles still. */
const TURN_S = 60;
const DECAL_PX = 1300;
/** Die Fahrt bis dicht vor eine Konsole; zurück beginnt sie erst ein Stück davor. */
const DRIVE_S = 0.75;
const BACK_FROM = 0.72;

type Spring = <K extends string, V extends string>(o: Record<K | V, number>, at: K, speed: V, to: number, time: number, dt: number) => void;
export interface Tools {
  view: Window & typeof globalThis;
  base: string;
  light: Light;
  /** Wirft die Schatten und fährt mit der Kamera mit. */
  sun: T.DirectionalLight;
  plane: T.PlaneGeometry;
  spring: Spring;
  context: (w: number, h: number) => Ctx;
  picture: (urls: string[]) => Promise<Picture | undefined>;
  wake: () => void;
}
export interface Cabinet {
  step: (selected: number, dt: number) => boolean;
  aim: () => void;
  /** Holt die gewählte nach vorn oder stellt sie zurück. */
  present: (front: boolean) => void;
  /** Fährt dicht vor die gewählte oder zurück; `from`: beginnt dort. */
  drive: (near: boolean, from?: boolean) => void;
  beside: (i: number, dir: number) => number | undefined;
  hit: (ray: T.Raycaster) => number | undefined;
  /** Wo rechts neben der gewählten Platz ist, in Einheiten des Bildes von -1 bis 1; ohne Angabe ist sie noch unterwegs. */
  free: () => number | undefined;
  dispose: () => void;
}
type Shade = T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
interface Seat {
  group: T.Group;
  /** Bleibt auf dem Brett und versinkt darin, sobald das Gerät nach vorn kommt. */
  holder?: T.Mesh;
  shade: Shade;
  /** Der Controller daneben; `x` ist sein Platz auf dem Brett. */
  pad?: { group: T.Group; holder?: T.Mesh; shade: Shade; size: Model["size"]; x: number };
  glow: T.IUniform<number>;
  size: [number, number, number];
  /** Wie weit sie sich vorn zu einem neigt. */
  tilt: number;
  row: number;
  x: number;
  p: number;
  vp: number;
  q: number;
  vq: number;
  bright: number;
  vbright: number;
  /** Wie sehr der Strahler auf sie zeigt. */
  lit: number;
  vlit: number;
  /** Seit wann sie vorn steht. */
  rest: number;
  yaw: number;
}

/** Feine Narbung, wie sie gegossener Kunststoff hat. */
export function grainMap(): T.DataTexture {
  const n = 256;
  const raw = Float32Array.from({ length: n * n }, () => Math.random());
  const at = (x: number, y: number) => raw[((y + n) % n) * n + ((x + n) % n)];
  const soft = raw.map((_, i) => {
    const [x, y] = [i % n, Math.floor(i / n)];
    let sum = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) sum += at(x + a, y + b);
    return sum / 9;
  });
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const h = (a: number, b: number) => soft[((y + b + n) % n) * n + ((x + a + n) % n)];
      data.set([128 + (h(1, 0) - h(-1, 0)) * 250, 128 + (h(0, 1) - h(0, -1)) * 250, 128, 255], (y * n + x) * 4);
    }
  const t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Farbe, Rauheit und Schatten stehen in den Eckpunkten; `bumps`: wie stark die Narbung ist, aus der Nähe weniger. */
export function plastic(light: Light, grain: T.Texture, half: number, glow: T.IUniform<number>, bumps = 1): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ envMap: light.studio, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { grain: { value: grain }, glow, half_: { value: half }, bumps: { value: bumps } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 tint, skin; uniform float half_; varying vec4 vTint; varying vec2 vSkin; varying vec3 vAt, vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTint = tint; vSkin = skin.xy; vAt = position * half_; vFace = normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D grain; uniform float glow, bumps; varying vec4 vTint; varying vec2 vSkin; varying vec3 vAt, vFace;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = pow(vTint.rgb, vec3(2.2));")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSkin.x;")
      .replace(
        "#include <normal_fragment_maps>",
        `
        vec3 side = pow(abs(normalize(vFace)), vec3(4.)); side /= side.x + side.y + side.z;
        vec3 q = vAt / .5;
        vec2 gx = texture2D(grain, q.zy).xy - .5, gy = texture2D(grain, q.xz).xy - .5, gz = texture2D(grain, q.xy).xy - .5;
        vec3 bump = vec3(0., gx.y, gx.x) * side.x + vec3(gy.x, 0., gy.y) * side.y + vec3(gz.x, gz.y, 0.) * side.z;
        normal = normalize(normal + mat3(viewMatrix) * bump * .55 * bumps * vSkin.y);`,
      )
      .replace(
        "#include <aomap_fragment>",
        `
        float shut = vTint.a * vTint.a * (1.6 - .6 * vTint.a);
        reflectedLight.indirectDiffuse *= shut;
        reflectedLight.indirectSpecular *= shut * vTint.a;
        reflectedLight.directDiffuse *= mix(.35, 1., smoothstep(.0, .6, vTint.a));
        reflectedLight.directSpecular *= smoothstep(.1, .8, vTint.a);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        // Die Lichtleisten an den Seiten zeichnen die Umrisse nach, sonst verschwinden schwarze Konsolen vor dem Holz.
        float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += vec3(1., .72, .45) * edge * .24 * vTint.a * (.35 + .65 * abs(normal.x));
        outgoingLight *= glow;
        #include <opaque_fragment>`,
      );
  };
  // Für alle dasselbe Programm: Je Konsole eines zu übersetzen hielte das Bild beim Öffnen an.
  m.customProgramCacheKey = () => "konsole";
  return m;
}

/** Der Blick auf den Schrank, solange noch nichts darin steht. */
export function emptyView(camera: T.PerspectiveCamera) {
  camera.position.set(0, MIDDLE + HIGH, CABINET_VIEW / SLOPE);
  camera.lookAt(0, MIDDLE, 0);
  camera.updateMatrixWorld();
}

export async function createCabinet(root: T.Group, list: Exhibit[], width: number, camera: T.PerspectiveCamera, tools: Tools, start: number): Promise<Cabinet> {
  const { view, base, light, sun, plane, spring, context, picture, wake } = tools;
  // Mega Drive, Mega-CD und 32X teilen sich einen Controller.
  const files = new Map<string, Promise<Model>>();
  const load = (name: string) => files.get(name) ?? files.set(name, loadModel(view, `${base}/${name}.bin`)).get(name)!;
  const [models, pads] = await Promise.all([Promise.all(list.map((x) => (x.model ? load(`konsole-${x.model}`) : undefined))), Promise.all(list.map((x) => (x.pad ? load(`controller-${x.pad}`) : undefined)))]);
  const sizes = models.map((m): Model["size"] => m?.size ?? [CARD, CARD, 0.5]);
  const owned: { dispose: () => void }[] = [];
  const keep = <X extends { dispose: () => void }>(x: X) => (owned.push(x), x);
  const grain = keep(grainMap());
  let closed = false;

  /* ---------- Aufstellen: Reihen, in denen der freie Platz gleich verteilt ist ---------- */
  const span = sizes.map((size, i) => size[0] * SCALE + (pads[i] ? pads[i].size[0] * SCALE + PAD_GAP : 0));
  const wide = span.map((w) => w + GAP);
  // So wenige Bretter wie möglich, und darauf der freie Platz gleichmäßig: `best[i]` stellt alles ab der i-ten auf.
  const best: { count: number; waste: number; end: number }[] = [];
  best[list.length] = { count: 0, waste: 0, end: list.length };
  for (let i = list.length - 1; i >= 0; i--) {
    let used = GAP;
    for (let end = i + 1; end <= list.length; end++) {
      used += wide[end - 1];
      if (used > width && end > i + 1) break;
      const count = best[end].count + 1;
      const waste = best[end].waste + (width - used) ** 2;
      if (!best[i] || count < best[i].count || (count === best[i].count && waste < best[i].waste)) best[i] = { count, waste, end };
    }
  }
  const rows: number[][] = [];
  for (let i = 0; i < list.length; i = best[i].end) rows.push(Array.from({ length: best[i].end - i }, (_, k) => i + k));

  /** Macht ein Material mit der Konsole zusammen heller und dunkler. */
  const dimmed = (m: T.MeshStandardMaterial, glow: T.IUniform<number>) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.glow = glow;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float glow;").replace("#include <opaque_fragment>", "outgoingLight *= glow;\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = () => "gedimmt";
    return keep(m);
  };
  const board = keep(new RoundedBoxGeometry(CARD, CARD, 0.07, 4, 0.03));
  /** Ein Aufsteller mit dem Bild aus dem Theme. */
  const card = (x: Exhibit, group: T.Object3D, glow: T.IUniform<number>) => {
    const g = context(1024, 1024);
    const map = keep(new T.CanvasTexture(g.canvas));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 16;
    const paint = (p?: Picture) => {
      if (closed) return;
      const f = g.createRadialGradient(512, 400, 60, 512, 512, 800);
      f.addColorStop(0, x.color ?? "#5a5560");
      f.addColorStop(1, "#0b0b0e");
      g.fillStyle = "#0b0b0e";
      g.fillRect(0, 0, 1024, 1024);
      g.fillStyle = f;
      g.fillRect(0, 0, 1024, 1024);
      if (p) g.drawImage(p, 40, 40, 944, 944);
      if (x.label) {
        g.font = '600 64px "Barlow Condensed", sans-serif';
        g.textAlign = "center";
        g.fillStyle = "#fff";
        g.fillText(x.label, 512, 980, 940);
      }
      map.needsUpdate = true;
      wake();
    };
    paint();
    if (x.picture?.length) void picture(x.picture).then((p) => p && paint(p));
    const leaning = new T.Group();
    leaning.rotation.x = -LEAN;
    const body = new T.Mesh(board, dimmed(new T.MeshStandardMaterial({ color: "#15151a", roughness: 0.5, envMap: light.studio }), glow));
    const face = new T.Mesh(plane, dimmed(new T.MeshStandardMaterial({ map, roughness: 0.55, envMap: light.studio, envMapIntensity: 0.5 }), glow));
    face.scale.set(CARD - 0.07, CARD - 0.07, 1);
    face.position.z = 0.0365;
    body.castShadow = body.receiveShadow = face.receiveShadow = true;
    body.renderOrder = face.renderOrder = 6;
    leaning.add(body, face);
    leaning.position.y = (CARD / 2) * Math.cos(LEAN);
    group.add(leaning);
  };
  const print = (m: Model, x: Pick<Exhibit, "label" | "logo">, model: string, group: T.Object3D, glow: T.IUniform<number>) => {
    for (const p of m.prints) {
      const ink = drawing(model, p, x.label);
      if (!ink) continue;
      const wide = p.name === "logo" ? DECAL_PX : clamp(Math.round(96 * p.ratio), 96, 1024);
      const g = context(wide, Math.round(wide / p.ratio));
      const map = keep(new T.CanvasTexture(g.canvas));
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 16;
      const paper = dimmed(new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.4, envMap: light.studio, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), glow);
      const o = new T.Mesh(keep(p.shape), paper);
      o.receiveShadow = true;
      o.renderOrder = 7;
      group.add(o);
      const paint = (logo?: Picture) => {
        if (closed) return;
        ink.draw(g, g.canvas.width, g.canvas.height, logo);
        map.needsUpdate = true;
        wake();
      };
      if (!ink.needs) paint();
      else if (x.logo) void picture([x.logo]).then(paint);
    }
  };
  /** Weicher Schatten genau in der Größe der Standfläche. */
  const shadow = ([w, , d]: Model["size"]) => {
    const g = context(256, Math.round((256 * (d + 0.8)) / (w + 0.8)));
    const k = 256 / (w + 0.8);
    g.filter = `blur(${0.1 * k}px)`;
    g.fillStyle = "#000d";
    g.fillRect(0.42 * k, 0.42 * k, (w - 0.04) * k, (d - 0.04) * k);
    return keep(new T.CanvasTexture(g.canvas));
  };
  const solid = (m: Model, x: Pick<Exhibit, "label" | "logo">, model: string, group: T.Object3D, glow: T.IUniform<number>) => {
    const body = new T.Mesh(keep(m.body), keep(plastic(light, grain, m.half, glow)));
    body.scale.setScalar(m.half);
    body.castShadow = body.receiveShadow = true;
    body.renderOrder = 6;
    group.add(body);
    print(m, x, model, group, glow);
    if (!m.holder) return undefined;
    const holder = new T.Mesh(keep(m.holder), body.material);
    holder.scale.setScalar(m.half * SCALE);
    holder.castShadow = holder.receiveShadow = true;
    holder.renderOrder = 6;
    return holder;
  };
  const shaded = (size: Model["size"]): Shade => {
    const shade = new T.Mesh(plane, keep(new T.MeshBasicMaterial({ map: shadow(size), transparent: true, depthWrite: false })));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    return shade;
  };
  const seats: Seat[] = [];
  rows.forEach((row, r) => {
    const free = (width - row.reduce((sum, i) => sum + span[i], 0)) / (row.length + 1);
    let x = -width / 2;
    for (const i of row) {
      const m = models[i];
      const size = sizes[i];
      const w = size[0] * SCALE;
      const glow = { value: 1 };
      const group = new T.Group();
      const holder = m && solid(m, list[i], list[i].model!, group, glow);
      if (holder) root.add(holder);
      if (!m) card(list[i], group, glow);
      const shade = shaded(size);
      root.add(group, shade);
      const own = pads[i];
      let pad: Seat["pad"];
      if (own) {
        pad = { group: new T.Group(), shade: shaded(own.size), size: own.size, x: x + free + span[i] - (own.size[0] * SCALE) / 2 };
        pad.holder = solid(own, { logo: list[i].logo }, `controller-${list[i].pad}`, pad.group, glow);
        root.add(pad.group, pad.shade, ...(pad.holder ? [pad.holder] : []));
      }
      const lit = +(i === start);
      seats[i] = { group, holder, shade, pad, glow, size, tilt: m ? TILT : 0.02, row: r, x: x + free + w / 2, p: 0, vp: 0, q: 0, vq: 0, lit, vlit: 0, bright: 0.45 + 0.75 * lit, vbright: 0, rest: 0, yaw: (i % 2 ? -1 : 1) * 0.05 };
      x += free + span[i];
    }
  });

  /* ---------- Messingschilder: unter jedem Gerät sein Name ---------- */
  const signs = list.map((x, i) => {
    if (!x.sign) return undefined;
    const g = context(8, 96);
    g.font = PLATE_FONT;
    // Das Schild zeichnet mit halb so großen Maßen, siehe `plate`.
    g.canvas.width = 2 * Math.ceil(g.measureText(x.sign).width + 44);
    plate(g, x.sign, 2);
    const map = keep(new T.CanvasTexture(g.canvas));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    const sign = new T.Mesh(plane, keep(new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false })));
    const s = seats[i];
    // Zwischen schmalen Geräten darf ein langer Name den nächsten nicht berühren.
    const room = Math.min(...[seats[i - 1], seats[i + 1]].filter((o) => o?.row === s.row).map((o) => Math.abs(o.x - s.x)), width) * 0.94;
    const k = Math.min(1, room / ((0.125 * g.canvas.width) / g.canvas.height));
    sign.scale.set((k * 0.125 * g.canvas.width) / g.canvas.height, k * 0.125, 1);
    sign.position.set(s.x, -s.row * PITCH - 0.066, FRONT + 0.006);
    sign.renderOrder = 5;
    root.add(sign);
    return sign;
  });

  const cam = { y: -seats[start].row * PITCH, vy: 0, x: 0, vx: 0 };
  const floor = (s: Seat) => -s.row * PITCH + 0.004;
  /** Vorn steht sie links, daneben ist Platz für den Text. */
  const place = (s: Seat) => {
    const half = ((CABINET_VIEW / SLOPE - NEAR) * SLOPE * camera.aspect) / 2;
    const wide = Math.hypot(s.size[0], s.size[2] * 0.6) / 2;
    const hold = Math.min(HOLD, REACH / wide);
    const reach = wide * hold;
    return { x: Math.max(-half + reach + 0.2, -half * 0.46), reach, half, hold };
  };
  let ready = false;
  let front = false;
  /** Der Strahler über der gewählten: wo er hinzeigt und wie hell er ist. */
  const beam = { x: seats[start].x, vx: 0, k: 1, vk: 0 };
  /** Mitte und halbe Breite von Gerät und Controller zusammen. */
  const stand = (s: Seat) => {
    const left = s.x - (s.size[0] * SCALE) / 2;
    const right = s.pad ? s.pad.x + (s.pad.size[0] * SCALE) / 2 : s.x + (s.size[0] * SCALE) / 2;
    return { x: (left + right) / 2, half: (right - left) / 2 };
  };
  const wider = { half: stand(seats[start]).half, v: 0 };
  /** Wie nah die Kamera ist, und wohin sie fährt. */
  const near = { k: 0, to: 0 };
  let chosen = seats[start];
  const eye = new T.Vector3();
  const target = new T.Vector3();
  function pose(s: Seat, time: number) {
    const p = clamp(s.p, 0, 1);
    const out = smoother(0.02, 0.72, p);
    const over = smoother(PEEK, 0.98, p);
    const show = smoother(0.25, 1, p);
    const spin = smooth(0, 3, s.rest) * (1 - smooth(TURN_S - 6, TURN_S, s.rest));
    const { group, shade } = s;
    const front = place(s);
    const y = floor(s);
    const lift = (LIFT - (s.size[1] / 2) * front.hold) * out;
    group.position.set(s.x + (front.x - s.x) * over, y + lift + Math.sin(time * 0.9) * 0.015 * spin, DEEP + (NEAR - DEEP) * out);
    group.rotation.set(s.tilt * show, s.yaw * (1 - show) + (-0.42 + 0.72 * Math.sin(s.rest * 0.32) * spin) * show, 0);
    group.scale.setScalar(SCALE + (front.hold - SCALE) * out);
    ground(shade, group, s.size, y, lift);
    rest(s.holder, s.x, y, s.yaw, p);
    if (!s.pad) return;
    const { pad } = s;
    const w = pad.size[0];
    const to = front.x + front.reach + 0.2 + (w * HOLD) / 2;
    // Erst nach oben aus dem Halter, dann vor das Brett und hinunter, sonst ginge er hindurch.
    const up = (PAD_TOP - pad.size[1] * HOLD) * smoother(0.45, 1, p) + 0.14 * smoother(0, 0.16, p) * (1 - smoother(0.4, 0.8, p));
    pad.group.position.set(pad.x + (to - pad.x) * over, y + up + Math.sin(time * 0.9 + 1) * 0.012 * spin, DEEP + (NEAR - DEEP) * smoother(0.1, 0.72, p));
    pad.group.rotation.set(0, -s.yaw * (1 - show) + (-0.12 + 0.2 * Math.sin(s.rest * 0.32 + 1) * spin) * show, 0);
    pad.group.scale.setScalar(SCALE + (HOLD - SCALE) * out);
    rest(pad.holder, pad.x, y, -s.yaw, p);
    ground(pad.shade, pad.group, pad.size, y, Math.max(Math.abs(up), out));
  }
  function rest(holder: T.Mesh | undefined, x: number, y: number, yaw: number, p: number) {
    if (!holder) return;
    const gone = smoother(0.12, 0.5, p);
    holder.position.set(x, y - 0.075 * gone, DEEP);
    holder.rotation.y = yaw;
    holder.visible = gone < 0.999;
  }
  function ground(shade: Shade, group: T.Group, size: Model["size"], y: number, lift: number) {
    shade.position.set(group.position.x, y + 0.001, group.position.z + 0.03);
    shade.scale.set((size[0] + 0.8) * SCALE, (size[2] + 0.8) * SCALE, 1);
    shade.material.opacity = 0.95 * (1 - smooth(0, 0.35, lift));
    shade.visible = shade.material.opacity > 0.01;
  }
  const height = sun.position.y;
  let time = 0;
  function aim() {
    const k = smooth(0, 1, near.k);
    camera.position.set(cam.x, cam.y + MIDDLE + HIGH, CABINET_VIEW / SLOPE).lerp(eye.set(chosen.x * 0.94, cam.y + 1.3, 4.3), k);
    camera.lookAt(target.set(cam.x * 0.6, cam.y + MIDDLE, 0).lerp(eye.set(chosen.x, cam.y + 0.72, DEEP), k));
    camera.updateMatrixWorld();
    sun.position.y = cam.y + height;
    sun.target.position.y = cam.y;
  }
  return {
    aim,
    present: (on) => void (front = on),
    drive(on, from) {
      if (!on) front = false;
      near.to = +on;
      if (from) near.k = BACK_FROM;
    },
    step(selected, dt) {
      time += dt;
      chosen = seats[selected];
      near.k = near.to ? Math.min(1, near.k + dt / DRIVE_S) : Math.max(0, near.k - dt / DRIVE_S);
      const goal = -seats[selected].row * PITCH;
      spring(cam, "y", "vy", goal, 0.45, dt);
      spring(cam, "x", "vx", seats[selected].x * 0.045, 0.6, dt);
      let busy = near.k !== near.to || Math.abs(cam.y - goal) > 0.001 || Math.abs(cam.vx) > 0.001;
      const held = seats[selected].p;
      const day = 0.07 + 0.93 * smooth(0.1, 0.9, light.uniforms.glow.value);
      const under = stand(chosen);
      spring(beam, "x", "vx", under.x, 0.16, dt);
      spring(wider, "half", "v", under.half, 0.16, dt);
      // Steht sie vorn, ist der Platz auf dem Brett leer und der Strahler aus.
      spring(beam, "k", "vk", front && !near.to ? 0.25 : 1, 0.25, dt);
      if (Math.abs(beam.x - under.x) > 0.001 || Math.abs(beam.vk) > 0.002) busy = true;
      (light.uniforms.beam.value as T.Vector4).set(beam.x, Math.max(0.5, wider.half), goal, beam.k);
      seats.forEach((s, i) => {
        const mine = i === selected;
        // Erst macht die vorige Platz.
        const free = !seats.some((o) => o !== s && o.p > CLEAR + 0.1);
        const out = mine && front && !near.to;
        spring(s, "q", "vq", out ? (free ? 1 : PEEK * 0.5) : 0, out ? 0.32 : 0.2, dt);
        spring(s, "p", "vp", s.q, mine ? 0.32 : 0.2, dt);
        s.rest = mine && s.p > 0.9 ? s.rest + dt : mine ? 0 : s.rest;
        spring(s, "lit", "vlit", +mine, 0.16, dt);
        // Im Strahler steht nur die gewählte, die anderen bleiben im Halbdunkel erkennbar.
        const bright = mine ? 1.2 : 0.46 - 0.06 * smooth(0.3, 1, held) - (s.row === seats[selected].row ? 0 : 0.04);
        spring(s, "bright", "vbright", bright, 0.16, dt);
        s.glow.value = s.bright * day;
        signs[i]?.material.color.setScalar((0.42 + 0.58 * s.lit) * day);
        pose(s, time);
        if (Math.abs(s.p - +out) > 0.0008 || Math.abs(s.vp) > 0.002 || Math.abs(s.vbright) > 0.002 || (out && s.rest < TURN_S)) busy = true;
      });
      ready = held > 0.82 && near.k < 0.1;
      light.uniforms.focus.value = cam.y + 1;
      light.uniforms.dim.value = 3.6 * smooth(0.3, 1, held);
      aim();
      return busy;
    },
    beside(i, dir) {
      const row = rows[seats[i].row + dir];
      return row?.reduce((a, b) => (Math.abs(seats[b].x - seats[i].x) < Math.abs(seats[a].x - seats[i].x) ? b : a));
    },
    hit(ray) {
      const found = seats.map((s, i) => ({ i, d: ray.ray.distanceToPoint(s.group.position) })).sort((a, b) => a.d - b.d)[0];
      return found && found.d < 1.2 ? found.i : undefined;
    },
    free() {
      const s = seats.reduce((a, b) => (b.p > a.p ? b : a));
      const { x, reach, half } = place(s);
      return ready ? (x + reach + 0.14) / half : undefined;
    },
    dispose() {
      closed = true;
      owned.forEach((x) => x.dispose());
    },
  };
}
