// Player und Rechner: die Form aus tools/regal/geraet.py, darauf ein durchgerechnetes Bild. Es wird von dort auf die Form
// geworfen, wo die Kamera beim Rechnen stand; wenn die Scheibe hineinwandert, steht sie hier fast genauso.
import * as T from "three";

type Three = [number, number, number];
interface Head { parts: [number, number][]; size: Three; slide: number; eye: Three; seen: number[] }
export interface Photo { size: Three; slide: number; body: T.Mesh; drawer: T.Mesh; dispose: () => void }

const VERTEX = `
  uniform mat4 seen;
  varying vec4 at;
  varying vec3 here;
  void main() {
    here = position;
    at = seen * vec4(position, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FRAGMENT = `
  uniform sampler2D map;
  uniform vec3 eye;
  uniform float lit;
  varying vec4 at;
  varying vec3 here;
  void main() {
    vec3 color = texture2D(map, at.xy / at.w).rgb;
    // Was die Kamera beim Rechnen nur streifte, bleibt dunkel.
    vec3 n = normalize(cross(dFdx(here), dFdy(here)));
    color = mix(vec3(0.006), color, smoothstep(0.0, 0.07, dot(n, normalize(eye - here))));
    gl_FragColor = vec4(color * lit, 1.0);
    #include <colorspace_fragment>
  }`;

export async function loadPhoto(view: Window & typeof globalThis, base: string, name: string, lit: { value: number }): Promise<Photo> {
  const picture = async (file: string) => {
    const i = new view.Image();
    i.crossOrigin = "anonymous";
    i.src = `${base}/${file}.webp`;
    await i.decode();
    const map = new T.Texture(i);
    map.needsUpdate = true;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const form = async () => {
    const r = await view.fetch(`${base}/geraet-${name}.bin`);
    if (!r.ok || !r.body) throw new Error(`geraet-${name}: ${r.status}`);
    return new view.Response(r.body.pipeThrough(new view.DecompressionStream("gzip"))).arrayBuffer();
  };
  const [raw, ...maps] = await Promise.all([form(), picture(`geraet-${name}`), picture(`geraet-${name}-lade`)]);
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
    const out = i ? head.slide : 0;
    const seen = new T.Matrix4().fromArray(head.seen).multiply(new T.Matrix4().makeTranslation(0, 0, out));
    const eye = new T.Vector3(...head.eye);
    eye.z -= out;
    const mesh = new T.Mesh(shape, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { map: { value: maps[i] }, seen: { value: seen }, eye: { value: eye }, lit }, toneMapped: false }));
    mesh.renderOrder = 9;
    return mesh;
  });
  return {
    size: head.size, slide: head.slide, body, drawer,
    dispose() {
      for (const m of [body, drawer]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      maps.forEach((m) => m.dispose());
    },
  };
}
