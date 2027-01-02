// Player und Rechner: die Form aus tools/regal/geraet.py, darauf ein durchgerechnetes Bild. Es wird von dort auf die Form
// geworfen, wo die Kamera beim Rechnen stand; wenn die Scheibe hineinwandert, steht sie hier fast genauso.
import * as T from "three";

type Three = [number, number, number];
/** Wohin ein Punkt des Geräts im Bild fällt, und wo die Kamera dabei stand. */
export interface View {
  eye: Three;
  seen: number[];
}
interface Head extends View {
  parts: [number, number][];
  size: Three;
  slide: number;
}
export interface Photo {
  size: Three;
  slide: number;
  body: T.Mesh;
  drawer: T.Mesh;
  dispose: () => void;
}

const VERTEX = `
  uniform mat4 seen;
  #ifdef OPEN
  uniform mat4 seenOpen;
  varying vec4 atOpen;
  #endif
  varying vec4 at;
  varying vec3 here;
  void main() {
    #ifdef OPEN
    atOpen = seenOpen * vec4(position, 1.0);
    #endif
    here = position;
    at = seen * vec4(position, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FRAGMENT = `
  uniform sampler2D map;
  uniform vec3 eye;
  uniform float lit;
  #ifdef OPEN
  uniform sampler2D mapOpen;
  uniform vec3 eyeOpen;
  uniform float wide;
  varying vec4 atOpen;
  #endif
  varying vec4 at;
  varying vec3 here;
  void main() {
    vec3 color = texture2D(map, at.xy / at.w).rgb;
    // Was die Kamera beim Rechnen nur streifte, bleibt dunkel.
    vec3 n = normalize(cross(dFdx(here), dFdy(here)));
    float facing = smoothstep(0.0, 0.07, dot(n, normalize(eye - here)));
    #ifdef OPEN
    // Die Innenseite einer Klappe sieht man erst, wenn sie offen ist.
    float turned = smoothstep(0.0, 0.07, dot(n, normalize(eyeOpen - here)));
    vec3 inner = mix(vec3(0.006), texture2D(mapOpen, atOpen.xy / atOpen.w).rgb, turned);
    // Der Rand ist in beiden Bildern zu sehen, zu liegt er aber im Schatten der Fuge.
    color = mix(inner, color, facing * (1.0 - turned * wide));
    #else
    color = mix(vec3(0.006), color, facing);
    #endif
    gl_FragColor = vec4(color * lit, 1.0);
    #include <colorspace_fragment>
  }`;

async function picture(view: Window & typeof globalThis, url: string) {
  const i = new view.Image();
  i.crossOrigin = "anonymous";
  i.src = url;
  await i.decode();
  const map = new T.Texture(i);
  map.needsUpdate = true;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
/** `scale`: Maß der Eckpunkte, `out`: so weit war das Teil beim Rechnen vorgezogen. */
function projector(map: T.Texture, { seen, eye }: View, lit: { value: number }, scale = 1, out = 0) {
  const to = new T.Matrix4()
    .fromArray(seen)
    .multiply(new T.Matrix4().makeTranslation(0, 0, out))
    .scale(new T.Vector3(scale, scale, scale));
  const from = new T.Vector3(eye[0], eye[1], eye[2] - out).divideScalar(scale);
  return new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { map: { value: map }, seen: { value: to }, eye: { value: from }, lit }, toneMapped: false });
}

export interface Shot {
  still: T.ShaderMaterial;
  flap?: T.ShaderMaterial;
  /** Wie weit die Klappe offen ist. */
  open: (k: number) => void;
  dispose: () => void;
}
/** Das Foto einer Konsole aus tools/regal/konsolenfoto.py für ihr Modell aus der Vitrine. */
export async function loadShot(view: Window & typeof globalThis, base: string, name: string, lit: { value: number }, scale: number, hatch?: { pivot: Three; turn: number; slide: number }): Promise<Shot> {
  const url = `${base}/foto-${name}`;
  const [at, map, open, shut] = await Promise.all([
    view.fetch(`${url}.json`).then((r) => r.json() as Promise<View>),
    picture(view, `${url}.webp`),
    hatch && picture(view, `${url}-offen.webp`),
    hatch?.turn ? picture(view, `${url}-zu.webp`) : undefined,
  ]);
  const still = projector(map, at, lit, scale);
  let flap: T.ShaderMaterial | undefined;
  const wide = { value: 0 };
  if (hatch && open) {
    const [x, y, z] = hatch.pivot;
    // Vom geschlossenen Zustand, in dem das Modell steht, in den offenen
    const swing = new T.Matrix4()
      .makeTranslation(x, y, z + hatch.slide)
      .multiply(new T.Matrix4().makeRotationX(hatch.turn))
      .multiply(new T.Matrix4().makeTranslation(-x, -y, -z));
    const seenOpen = new T.Matrix4()
      .fromArray(at.seen)
      .multiply(swing)
      .scale(new T.Vector3(scale, scale, scale));
    const eyeOpen = new T.Vector3(...at.eye).applyMatrix4(swing.clone().invert()).divideScalar(scale);
    flap = shut ? projector(shut, at, lit, scale) : projector(open, at, lit, scale);
    if (shut) {
      flap.defines = { OPEN: "" };
      Object.assign(flap.uniforms, { mapOpen: { value: open }, seenOpen: { value: seenOpen }, eyeOpen: { value: eyeOpen }, wide });
    } else {
      flap.uniforms.seen.value = seenOpen;
      flap.uniforms.eye.value = eyeOpen;
    }
  }
  return {
    still,
    flap,
    open: (k) => void (wide.value = Math.min(1, k * 4)),
    dispose() {
      still.dispose();
      flap?.dispose();
      for (const m of [map, open, shut]) m?.dispose();
    },
  };
}

export async function loadPhoto(view: Window & typeof globalThis, base: string, name: string, lit: { value: number }): Promise<Photo> {
  const form = async () => {
    const r = await view.fetch(`${base}/geraet-${name}.bin`);
    if (!r.ok || !r.body) throw new Error(`geraet-${name}: ${r.status}`);
    return new view.Response(r.body.pipeThrough(new view.DecompressionStream("gzip"))).arrayBuffer();
  };
  const [raw, ...maps] = await Promise.all([form(), picture(view, `${base}/geraet-${name}.webp`), picture(view, `${base}/geraet-${name}-lade.webp`)]);
  const long = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, long))) as Head;
  let from = 4 + long;
  const [body, drawer] = head.parts.map(([points, faces], i) => {
    const shape = new T.BufferGeometry();
    shape.setAttribute("position", new T.BufferAttribute(new Float32Array(raw, from, points * 3), 3));
    from += points * 12;
    shape.setIndex(new T.BufferAttribute(new Uint32Array(raw, from, faces * 3), 1));
    from += faces * 12;
    // Die Schublade ist herausgefahren gerechnet, liegt hier aber noch drin.
    const mesh = new T.Mesh(shape, projector(maps[i], head, lit, 1, i ? head.slide : 0));
    mesh.renderOrder = 9;
    return mesh;
  });
  return {
    size: head.size,
    slide: head.slide,
    body,
    drawer,
    dispose() {
      for (const m of [body, drawer]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      maps.forEach((m) => m.dispose());
    },
  };
}
