// Das Regal: ein Schrank in 3D, durch den nur die Kamera fährt. Wird erst beim Öffnen geladen (rollup.config.js).
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { createMemory } from "./farben";
import { createShelves, nameOf } from "./merken";
import { type Light, loadLight } from "./light";
import { type Colors, type Ctx, type Look, type Picture, PLAIN, colorsOf, front, loadFonts, needsLarge, paper, plate, spine, sticker, word, glare, grain, rear } from "./print";
import { createDock, type Device } from "./dock";
import { loadPhoto, loadShot } from "./geraet";
import { BOARD, CLEAR, COLUMNS, FOV, FRAME, FRONT, GAP, LIT_HEIGHT, PEEK, PITCH, PROUD, PROUDER, SLOPE, TIP, WALL, clamp, emerge, hash, smooth, smoother, swing, playerOf } from "./shape";
import { NEAR, STAGE_MIDDLE, STAGE_VIEW, type Box, type Stage, createStage, poster } from "./stage";
import { type Model, drawing, loadModel } from "./modelle";
import { type Cartridge, type Inside, type Kind, insideOf, unfold } from "./unfold";
import type { Exhibit, Item, Options, Page, Regal, Setup } from "./types";
import { besideOf, unpack, unpacked } from "./unpack";
import { CABINET_VIEW, type Cabinet, createCabinet, emptyView, grainMap, plastic as plastic3d } from "./vitrine";

/** Wo die Kamera steht: `view` ist die Höhe des Ausschnitts, `high` ihre Höhe über der Blickmitte, `middle` die Mitte des Fachs, `lift` die der gehaltenen Hülle. */
/** Die Geräte aus tools/regal/geraet.py. */
const PHOTOS = new Set(["dvd", "bluray", "uhd", "pc"]);
/** Konsolen, von denen es ein Foto aus tools/regal/konsolenfoto.py gibt. */
const SHOTS = new Set("n64 snes genesis mastersystem sega32x gb gbc gba gamegear dos nes psx saturn dreamcast gc segacd ps2 3do wii wiiu ps3 psp switch switch2 nds n3ds".split(" "));
/** So weit reicht die Zimmerwand neben dem Regal. */
const ROOM = 9;
const framing = (view: number, rest: { high: number; middle: number; lift: number; follow: number; rim: number; spinePx: number }) => ({ ...rest, view, distance: view / SLOPE });
/** Vor dem ganzen Schrank oder nah vor einem einzelnen Brett. */
const FAR = framing(6.1, { high: 1.75, middle: 1.06, lift: 1.66, follow: 0.1, rim: 1.15, spinePx: 300 });
const CLOSE = framing(3.3, { high: 0.75, middle: 1.17, lift: 1.2, follow: 0.05, rim: 0.35, spinePx: 440 });
/** So weit kommt eine Hülle nach vorn und so weit dreht sie sich. */
const PULL = 5.1;
const TURN = -1.27;
/** Bildpunkte je Einheit auf der gehaltenen Hülle. */
const HELD_PX = 400;
const COVER_PX = 900;
/** So nah vor der Kamera bekommt ein Modul weniger Licht als eine Konsole in der Vitrine. */
const CLOSE_UP = 0.66;
/** Breite des Aufklebers auf einem Modul. */
const LABEL_PX = 1024;
/** Nah davor sieht man nur ein einziges Brett; dafür ist das Stück Holz mit den schönsten Ästen ausgesucht. */
const CUT = 12;
/** Platz neben der aufgeklappten Hülle. */
const SIDE = 2.0;
/** So viel bleibt daneben und am Rand mindestens frei; der Trailer soll auch neben breiten CD-Hüllen groß sein. */
const LEAST = 1.6;
/** So lange fliegt eine Hülle zwischen Regal und Fach. */
const FLIGHT_S = 0.62;
/** So viel Platz braucht die Beschreibung neben einer kurzen Reihe. */
const BOX = 2.2;
const MURAL_PX = 2048;
/** So lange verweilt man, bis das Szenenbild wechselt. */
const TELL_MS = 380;
/** Auf der Bühne stehen alle Cover gleichzeitig. */
const STAGE_COVER_PX = 700;
/** Für die Rücken reicht ein kleines Cover, auch auf einem breiten Schuber. */
const SMALL_PX = 300;
/** So oft erscheinen neue Bilder auf den Rücken, wenn sie einzeln eintreffen. */
const ARRIVE_MS = 400;
/** So lange nach dem letzten Cover wird ein Brett gespeichert. */
const KEEP_MS = 1200;
/** So viele Hüllen links und rechts der gewählten haben ihr Cover schon an der Seite, bevor man dort ist. */
const FLANKS_AHEAD = 4;
/** So weit weg bleibt es noch hängen. */
const FLANKS_KEPT = 12;
/** Ab diesem Unterschied sieht man über der Nachbarin die Seite der höheren Hülle. */
const OVER = 0.04;
/** So lange bleibt es im Regal höchstens dunkel, bis alle Cover da sind; dann geht das Licht in dieser Zeit an. */
const DARK_MS = 2500;
const DAWN_S = 0.9;
/** Ist alles so schnell da, war es für niemanden dunkel: Dann steht es gleich hell da. */
const BLINK_MS = 300;
const BLINK_S = 0.12;
/** Danach kippt die gewählte Hülle an. */
const TIP_S = 0.45;
/** So lange wartet ein Brett außer Sicht auf seine Cover. */
const PATIENCE_MS = 700;
/** So lange blenden nachgeladene Cover ein. */
const BLEND_S = 0.5;
/** Pause zwischen zwei Covern, deren Farben im Voraus gelernt werden. */
const STUDY_MS = 40;
/** So viele Rücken zeichnet ein Bild höchstens, damit auch eine schnelle Fahrt weich bleibt. */
const SPINES_PER_FRAME = 12;
/** So viel kleiner ist das Bild eines Bretts, das im Voraus entsteht, und für so viele Bretter gibt es eines. */
const SKETCH = 1 / 3;
const MOST_SKETCHES = 120;
/** So viele Bretter liegen über und unter dem gewählten bereit. */
const ROWS_AHEAD = 3;
/** Oberhalb dieser Geschwindigkeit warten die Bilder auf den Rücken. */
const FAST = 5;
/** So lange muss die Auswahl auf einem Brett stehen, bevor es scharf gezeichnet wird. */
const REST_MS = 420;
/** So viele Cover eines Bretts laden zugleich; alle auf einmal brächten die Fahrt ins Stocken. */
const COVERS_AT_ONCE = 6;
/** So lange wartet das nächste Brett höchstens auf die Cover des vorigen. */
const ROW_WAIT_MS = 1500;
/** Kommen die Schritte schneller, fährt man am Regal entlang: Dann rücken nur einfache Hüllen vor, und die echte kommt, sobald man steht. */
const STRIDE_MS = 230;
const MAX_PICTURES = 500;
/** So lange wiegt sich die Hülle in der Hand; danach steht alles still und kostet nichts mehr. */
const SWAY_S = 14;

interface Case3d extends Item {
  /** Bestimmt den Druck; die Staffeln einer Serie sehen darum alle gleich aus. */
  n: number;
  /** Bestimmt, wie sie im Regal steht. */
  j: number;
  row: number;
  /** Etwas kleiner als das Maß der Hülle, wie bei echten. */
  tall: number;
  left: number;
  depthOffset: number;
  lean: number;
  yaw: number;
  /** Mitte des Rückens. */
  x: number;
  base: T.Matrix4;
}
interface Row { from: number; to: number; y: number }
interface Sheet { g: Ctx; texture: T.CanvasTexture }
/** Das kleine Bild eines Bretts; `done` Rücken sind schon gezeichnet. */
interface Sketch extends Sheet { list: Case3d[]; at: number[]; done: number }
/** Ein Brett, das gerade steht. `sheet`: sein scharfes Bild, `work`: das nächste, noch in Arbeit, `back`: das vorige, solange es verblasst. */
interface Slot { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; glass: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; row: number; list: Case3d[]; detailed: boolean; sheet?: Sheet; work?: Sheet; back?: Sheet; blend: number; loading?: number; full?: boolean; flush?: () => void }
interface Flank { mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>; map?: T.Texture; ready?: boolean }
interface Held {
  i: number;
  group: T.Group;
  shell: T.Mesh;
  shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  body: T.MeshPhysicalMaterial;
  prints: T.MeshPhysicalMaterial[];
  label: T.MeshBasicMaterial;
  textures: T.Texture[];
  start: T.Vector3;
  /** Wie weit sie nur vorsteht, `near` ist das Ziel. */
  n: number;
  vn: number;
  near: number;
  /** Der Rand um den Rücken, solange sie nur vorsteht. */
  rim: T.Mesh<T.ShapeGeometry, T.MeshBasicMaterial>;
  /** Das Cover im Licht des Regals, solange sie noch nicht draußen ist. */
  flank: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  /** So weit ist sie aus dem Licht des Regals heraus. */
  free: number;
  /** Für welchen Stand das Licht im Fach zuletzt gerechnet wurde. */
  lit: number;
  p: number;
  v: number;
  q: number;
  vq: number;
  goal: number;
  wait: number;
  rest: number;
  sway: number;
  x: number;
}

export async function createRegal({ view, base, onHeld }: Setup): Promise<Regal> {
  const doc = view.document;
  const canvas = doc.createElement("canvas");
  const context = (w: number, h: number): Ctx => {
    const c = doc.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d")!;
  };
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  // Verliert die Grafikkarte alles, wirft jeder weitere Aufruf einen Fehler, oft noch bevor der Browser es meldet. Dann wird
  // nicht mehr gezeichnet, und die Meldung kommt von hier; die Seite baut daraufhin neu auf.
  const gl = renderer.getContext();
  let dead = false;
  const gone = () => {
    if (!dead && gl.isContextLost()) {
      dead = true;
      view.setTimeout(() => canvas.dispatchEvent(new view.Event("webglcontextlost")));
    }
    return dead;
  };
  canvas.addEventListener("webglcontextlost", () => void (dead = true));
  for (const name of ["render", "compile"] as const) {
    const real = renderer[name].bind(renderer) as (...a: unknown[]) => unknown;
    (renderer as unknown as Record<string, unknown>)[name] = (...a: unknown[]) => (gone() ? new Set() : real(...a));
  }
  let light: Light;
  try {
    [light] = await Promise.all([loadLight(view, renderer, base), loadFonts(view, `${base}/schriften`)]);
  } catch (e) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
  const { uniforms } = light;
  const camera = new T.PerspectiveCamera(FOV, 1, 0.5, 60);
  const scene = new T.Scene();
  scene.background = new T.Color("#060608");
  const sun = new T.DirectionalLight("#fff0de", 1.9);
  sun.position.set(-2.2, 3.6, 7);
  const ambient = new T.AmbientLight("#ffffff", 1.75);
  /** Die Leuchtleiste der Vitrine: streift die Kanten von hinten oben. */
  const rim = new T.DirectionalLight("#ffd9b0", 0.9);
  rim.position.set(1.5, 5, -2.2);
  rim.visible = false;
  scene.add(sun, sun.target, ambient, rim);

  const plane = new T.PlaneGeometry(1, 1);
  const box = new T.BoxGeometry(1, 1, 1);
  const rounded = new RoundedBoxGeometry(1, 1, 1, 2, 0.1);
  const scratch = context(20, 30);
  const blank = new T.Texture();
  const colored = (g: Ctx) => {
    const t = new T.CanvasTexture(g.canvas);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };

  let items: Case3d[] = [];
  let rows: Row[] = [];
  let selected = 0;
  let list: Item[] = [];
  /** Die Staffeln einer Serie statt des Schranks. */
  let stage: Stage | undefined;
  /** Die Konsolen statt des Schranks. */
  let cabinet: Cabinet | undefined;
  let exhibits: Exhibit[] = [];
  let backdrop: (i: number) => string[] = () => [];
  /** Nah vor einem einzelnen Brett, mit dem Szenenbild an der Rückwand. */
  let board = false;
  /** Stehen nur wenige Titel auf dem Brett, ist links daneben Platz für die gewählte Hülle: dort steht sie. */
  let apart: number | undefined;
  const frame = () => (board ? CLOSE : FAR);
  const pullOf = (it: Item) => (board ? swing(it.case) : PULL);
  let telling = 0;
  let seasons: Item[] = [];
  /** Die Rückwand; das neue Bild blendet über das alte. */
  let murals: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  /** Das Szenenbild, auch für den Kopf des Hefts. */
  let still: Picture | undefined;
  let width = 12;
  let shelf = new T.Group();
  let bodies = new T.InstancedMesh(rounded, light.body, 0);
  let slots: Slot[] = [];
  let free: Slot[] = [];
  let held: Held[] = [];
  /** Hüllen, die nur ein Stück vorstehen: je Nummer, wie weit und wie schnell. */
  let peeks = new Map<number, { p: number; v: number }>();
  /** Cover von Hüllen, neben denen rechts keine steht. */
  let flanks = new Map<number, Flank>();
  /** Es wird geblättert: Alle stecken im Regal, die gewählte steht nur ein Stück vor. */
  let passing = false;
  let strode = 0;
  /** Wandert der Auswahl weich hinterher; die Hülle an dieser Stelle steht vor. */
  const finger = { at: 0, v: 0 };
  /** Bilder für Bretter, die gerade keines brauchen. */
  let spare: Sheet[] = [];
  let sketches = new Map<number, Sketch>();
  let jobs: (() => void)[] = [];
  let settle = 0;
  let closed = false;
  const cam = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, wx: 0, wy: 0 };

  /* ---------- Bilder ---------- */
  const pictures = new Map<string, Promise<Picture | undefined>>();
  /** Nach Cover, denn die Nummern beginnen in jedem Regal von vorn. */
  const colors = new Map<string, Colors>();
  const coverOf = (it: Item) => it.small[0] ?? it.name;
  const memory = createMemory();
  const shelves = createShelves(view);
  const colorsFor = (it: Item) => colors.get(coverOf(it)) ?? memory.get(coverOf(it)) ?? PLAIN;
  function study(it: Item, p: Picture) {
    const cover = coverOf(it);
    if (colors.has(cover)) return;
    const found = colorsOf(scratch, p);
    colors.set(cover, found);
    memory.set(cover, found);
  }
  /** Die Stores liefern riesige Cover. Aus der Datei entpackt und verkleinert sie der Browser nebenher, ohne dass die Fahrt stockt. */
  const shrink = async (i: HTMLImageElement, resizeWidth: number): Promise<Picture> => {
    try {
      const file = await (await view.fetch(i.src, { cache: "force-cache" })).blob();
      return await view.createImageBitmap(file, { resizeWidth, resizeQuality: "high" });
    } catch {
      return i;
    }
  };
  /** Was noch lädt; wer weit weiterspringt, wartet nicht auf die Cover dazwischen. */
  interface Ticket { stop: boolean; image?: HTMLImageElement }
  const pending = new Map<string, Ticket>();
  const load = (url: string, most: number, ticket?: Ticket) =>
    new Promise<Picture | undefined>((done) => {
      const i = new view.Image();
      i.crossOrigin = "anonymous";
      i.decoding = "async";
      // Das Cover zum Ansehen überholt die vielen kleinen.
      i.fetchPriority = most === SMALL_PX ? "auto" : "high";
      i.onload = () => done(i.width > 1.3 * most ? shrink(i, most) : i);
      i.onerror = () => done(undefined);
      i.src = url;
      if (ticket) ticket.image = i;
    });
  const keyOf = (urls: string[], most: number) => `${most} ${urls.join("|")}`;
  function cancel(it: Item) {
    const key = keyOf(it.small, SMALL_PX);
    const ticket = pending.get(key);
    if (!ticket) return;
    ticket.stop = true;
    pending.delete(key);
    pictures.delete(key);
    if (ticket.image) ticket.image.src = "";
  }
  function picture(urls: string[], most = Infinity): Promise<Picture | undefined> {
    const key = keyOf(urls, most);
    const known = pictures.get(key);
    if (known) {
      // Zuletzt gebrauchte nach hinten, die ältesten fallen heraus.
      pictures.delete(key);
      pictures.set(key, known);
      return known;
    }
    const ticket: Ticket = { stop: false };
    pending.set(key, ticket);
    const found = (async () => {
      let i: Picture | undefined;
      for (const url of urls) if (!i && !ticket.stop) i = await load(url, most, ticket);
      if (pending.get(key) === ticket) pending.delete(key);
      return i;
    })();
    pictures.set(key, found);
    // Beim nächsten Mal antwortet der Server vielleicht.
    void found.then((p) => !p && pictures.get(key) === found && pictures.delete(key));
    if (pictures.size > MAX_PICTURES) pictures.delete(pictures.keys().next().value!);
    return found;
  }
  async function small(it: Case3d) {
    const p = (needsLarge(it.n) && (await picture(it.large, COVER_PX))) || (await picture(it.small, SMALL_PX));
    if (p) {
      try {
        study(it, p);
      } catch {
        // Ein Bild ohne Freigabe dürfte auch nicht auf die Hülle.
        return undefined;
      }
    }
    return p;
  }
  const look = (it: Case3d, p?: Picture): Look => ({ item: it, n: it.n, colors: colorsFor(it), picture: p });

  /* ---------- Aufstellen ---------- */
  function stand(it: Case3d) {
    it.base = new T.Matrix4().makeTranslation(it.left, 0, it.depthOffset).multiply(new T.Matrix4().makeRotationZ(it.lean)).multiply(new T.Matrix4().makeRotationY(it.yaw));
    it.x = new T.Vector3(it.case.width / 2, it.tall / 2, 0).applyMatrix4(it.base).x;
  }
  /** Am Ende eines Bretts ist etwas Luft: Die letzten kippen dagegen. */
  function tip(row: Row, x: number) {
    if (row.to - row.from < 3) return;
    const last = items[row.to];
    const many = 1 + (last.j % 3);
    const a = Math.min(0.15, 0.07 + ((last.j >>> 4) % 4) * 0.02);
    if (width - x < last.tall * Math.sin(a) + 0.08) return;
    let left = items[row.to - many + 1].left + last.tall * Math.sin(a);
    for (let k = 0; k < many; k++) {
      const it = items[row.to - many + 1 + k];
      it.lean = a - k * 0.004;
      it.left = left;
      it.yaw = 0;
      left += it.case.width / Math.cos(a) + 0.006;
    }
  }
  function arrange(list: Item[]) {
    passing = false;
    const spare = 0.42;
    items = list.map((x) => {
      const n = hash(x.name);
      return { ...x, n, j: hash(x.name + (x.label ?? "")), row: 0, tall: x.case.height * [1, 1, 1, 1, 0.99, 0.985, 0.972][n % 7], left: 0, depthOffset: 0, lean: 0, yaw: 0, x: 0, base: new T.Matrix4() };
    });
    rows = [];
    let lead = 0.09;
    apart = undefined;
    if (board && items.length) {
      const cover = Math.max(...items.map((it) => it.case.depth)) * 1.25 + 0.15;
      const spare = width - cover - items.reduce((sum, it) => sum + it.case.width + 0.012, 0) - BOX;
      if (spare > 0.6) {
        lead = spare / 2 + cover;
        apart = -width / 2 + spare / 2 + cover / 2;
      }
    }
    let x = Infinity;
    let row: Row | undefined;
    let since = 0;
    items.forEach((it, i) => {
      const w = it.case.width;
      let lean = 0;
      if (!row || x + w > width - spare) {
        if (row) tip(row, x);
        row = { from: i, to: i, y: -rows.length * PITCH };
        rows.push(row);
        x = lead;
        since = 0;
      } else if (since > 13 && it.j % 9 === 0 && x + w + 0.3 < width - spare) {
        // Ab und zu lehnt mitten in der Reihe eine an der vorigen.
        lean = 0.045 + ((it.j >>> 6) % 5) * 0.012;
        x += it.tall * Math.sin(lean);
        since = 0;
      }
      since++;
      it.row = rows.length - 1;
      it.lean = lean || (((it.j >>> 2) % 7) - 3) * 0.0011;
      it.depthOffset = -((it.j >>> 5) % 9) * 0.0065 + ((it.j >>> 9) % 23 === 0 ? 0.035 : 0);
      it.yaw = (((it.j >>> 7) % 11) - 5) * 0.0022;
      it.left = -width / 2 + x;
      x += w * Math.cos(it.lean) + 0.0075 + ((it.j >>> 4) % 6 === 0 ? 0.008 : 0);
      row.to = i;
    });
    if (row) tip(row, x);
    items.forEach(stand);
  }

  const place4 = new T.Matrix4();
  const corners = (it: Case3d) => ([[0, it.tall], [it.case.width, it.tall], [0, 0], [it.case.width, 0]] as const).map(([x, y]) => new T.Vector3(x, y, 0.001).applyMatrix4(it.base));
  const moved = new T.Object3D();
  const size4 = new T.Matrix4();
  /** Stellt eine Hülle ins Regal, auf Wunsch ein Stück vorgezogen oder genau dahin, wo `like` ist, oder nimmt sie heraus. */
  function put(i: number, there: boolean, n = 0, like?: T.Object3D) {
    const it = items[i];
    const { width: w, depth: d } = it.case;
    if (n || like) {
      if (like) moved.position.copy(like.position), moved.quaternion.copy(like.quaternion);
      else path(moved, it, 0, 0, 0, 0, n);
      moved.updateMatrix();
      place4.copy(moved.matrix).multiply(size4.makeScale(w, it.tall, d));
    } else if (there) {
      place4.makeScale(w, it.tall, d).setPosition(w / 2, it.tall / 2, -d / 2 - 0.004).premultiply(it.base);
      place4.elements[13] += rows[it.row].y;
    } else place4.makeScale(0, 0, 0);
    bodies.setMatrixAt(i, place4);
    bodies.instanceMatrix.needsUpdate = true;
    const slot = slots.find((s) => s.row === it.row);
    if (!slot) return;
    const position = slot.mesh.geometry.attributes.position;
    const at = (i - rows[it.row].from) * 4;
    const places = n || like
      ? [0, 1, 2, 3].map((k) => {
          const v = new T.Vector3(k % 2 ? w / 2 : -w / 2, k < 2 ? it.tall / 2 : -it.tall / 2, d / 2 + (like ? 0.0006 : 0.003)).applyMatrix4(moved.matrix);
          v.y -= rows[it.row].y;
          return v;
        })
      : corners(it);
    places.forEach((v, k) => (there ? position.setXYZ(at + k, v.x, v.y, v.z) : position.setXYZ(at + k, 0, 0, 0)));
    position.needsUpdate = true;
    const chosen = slot.mesh.geometry.attributes.chosen;
    const mark = held.find((h) => h.i === i)?.n ?? n;
    for (let k = 0; k < 4; k++) chosen.setX(at + k, mark);
    chosen.needsUpdate = true;
  }

  /** Sagt dem Licht, wo in diesem Fach etwas steht und wie hoch. Was herausgezogen ist, lässt Licht in seine Lücke. */
  function stock(r: number) {
    const map = uniforms.ends.value as T.DataTexture | null;
    if (!map || !rows[r]) return;
    const { from, to } = rows[r];
    const there = new Float32Array(COLUMNS);
    const high = new Float32Array(COLUMNS);
    const column = (x: number) => clamp(Math.round((x / width + 0.5) * COLUMNS), 0, COLUMNS);
    for (let i = from; i <= to; i++) {
      const it = items[i];
      const out = held.find((h) => h.i === i)?.p ?? 0;
      // Das bisschen Luft zur Wand und zur nächsten Hülle zählt nicht als Lücke.
      const left = i === from && it.left + width / 2 < 0.2 ? -width / 2 : it.left;
      const next = i < to ? items[i + 1].left : width / 2;
      const right = it.left + it.case.width;
      there.fill(1 - smooth(0.1, 0.6, out), column(left), column(next - right < 0.2 ? next : right));
      high.fill(it.case.height < 1.7 ? it.case.height : LIT_HEIGHT, column(left), column(next - right < 0.2 ? next : right));
    }
    // Licht hat hier keine harten Kanten.
    const soft = (c: number, size: number) => {
      const reach = Math.max(1, Math.round((size / width) * COLUMNS));
      let [many, sum, tall] = [0, 0, 0];
      for (let k = -reach; k <= reach; k++) {
        const at = clamp(c + k, 0, COLUMNS - 1);
        const weight = reach + 1 - Math.abs(k);
        many += weight;
        sum += weight * there[at];
        tall += weight * there[at] * high[at];
      }
      return { dense: sum / many, tall: sum > 0.01 ? tall / sum : LIT_HEIGHT };
    };
    const data = map.image.data as Uint16Array;
    for (let c = 0; c < COLUMNS; c++) {
      const near = soft(c, 0.3);
      [near.tall, near.dense, there[c] * high[c], soft(c, 1.2).tall].forEach((x, k) => (data[(r * COLUMNS + c) * 4 + k] = T.DataUtils.toHalfFloat(x)));
    }
    map.needsUpdate = true;
  }

  /** `floors`: So viele Bretter stehen mindestens da, auch leer. */
  function build(list: Item[], floors = 0) {
    clear();
    arrange(list);
    shelf = new T.Group();
    scene.add(shelf);
    const map = new T.DataTexture(new Uint16Array(Math.max(1, rows.length) * COLUMNS * 4), COLUMNS, Math.max(1, rows.length), T.RGBAFormat, T.HalfFloatType);
    map.minFilter = map.magFilter = T.LinearFilter;
    uniforms.ends.value = map;
    uniforms.rowsN.value = rows.length;
    uniforms.HW.value = width / 2;
    rows.forEach((_, r) => stock(r));

    const top = PITCH * 3;
    const count = Math.max(rows.length, floors);
    const low = -(count + 2) * PITCH;
    const wall = new T.Mesh(plane, light.wall);
    wall.scale.set(width + 0.1, top - low, 1);
    wall.position.set(0, (top + low) / 2, WALL);
    // Zuletzt gezeichnet: Was Hüllen verdecken, wird dann gar nicht erst gerechnet.
    wall.renderOrder = 3.6;
    shelf.add(wall);
    for (const s of [-1, 1]) {
      const side = new T.Mesh(box, light.side);
      side.scale.set(FRAME, top - low, FRONT - WALL + PROUD);
      side.position.set((s * (width + FRAME)) / 2, (top + low) / 2, (FRONT + WALL + PROUD) / 2);
      side.renderOrder = 3.5;
      // Daneben geht das Zimmer weiter.
      const room = new T.Mesh(plane, light.room);
      room.scale.set(ROOM, top - low, 1);
      room.position.set(s * (width / 2 + FRAME + GAP + ROOM / 2), (top + low) / 2, FRONT);
      room.renderOrder = 3.5;
      shelf.add(side, room);
    }
    const boards = new T.InstancedMesh(box, light.board, count + 5);
    for (let r = 0; r < boards.count; r++) boards.setMatrixAt(r, place4.makeScale(width, BOARD, FRONT - WALL).setPosition(0, -(r - 2) * PITCH - BOARD / 2, (FRONT + WALL) / 2));
    boards.frustumCulled = false;
    boards.renderOrder = 0.5;
    shelf.add(boards);
    bodies = new T.InstancedMesh(rounded, light.body, items.length);
    bodies.frustumCulled = false;
    const color = new T.Color();
    items.forEach((it, i) => {
      put(i, true);
      bodies.setColorAt(i, color.set(it.case.plastic));
    });
    if (items.length) shelf.add(bodies);
    signs();
  }
  /** Messingschilder, wo ein Buchstabe beginnt. */
  let plates: T.MeshBasicMaterial[] = [];
  const shineOn = (k: number) => plates.forEach((m) => m.color.setScalar(k));
  function signs() {
    plates = [];
    if (board) return;
    const made = new Map<string, T.MeshBasicMaterial>();
    items.forEach((it, i) => {
      if (i && items[i - 1].group === it.group) return;
      let material = made.get(it.group);
      if (!material) {
        const g = context(96, 48);
        plate(g, it.group);
        made.set(it.group, (material = new T.MeshBasicMaterial({ map: colored(g), transparent: true, toneMapped: false })));
        plates.push(material);
      }
      const sign = new T.Mesh(plane, material);
      sign.scale.set(0.27, 0.115, 1);
      sign.position.set(clamp(it.x - it.case.width / 2 + 0.14, -width / 2 + 0.17, width / 2), rows[it.row].y - 0.052, FRONT + 0.006);
      sign.renderOrder = 5;
      shelf.add(sign);
    });
  }
  /** Was gleich noch mit der gewählten Hülle passieren sollte, gilt nur für das Regal, das gerade dasteht. */
  function halt() {
    view.clearTimeout(telling);
    view.clearTimeout(settle);
  }
  function clear() {
    finish();
    returning = false;
    stage?.dispose();
    stage = undefined;
    cabinet?.dispose();
    cabinet = undefined;
    lamps(false);
    murals = [];
    halt();
    still = undefined;
    uniforms.dim.value = 0;
    held.forEach(drop);
    held = [];
    flanks.forEach(removeFlank);
    flanks = new Map();
    peeks = new Map();
    jobs = [];
    for (const s of slots) retire(s);
    slots = [];
    for (const s of sketches.values()) s.texture.dispose();
    sketches = new Map();
    scene.remove(shelf);
    shelf.traverse((o) => {
      if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshBasicMaterial)) return;
      o.material.map?.dispose();
      o.material.dispose();
    });
    shelf.traverse((o) => o instanceof T.InstancedMesh && o.dispose());
    uniforms.ends.value?.dispose();
  }

  /** In der Vitrine kommt das Licht aus dem Raum und von einer Lampe, die Schatten wirft. */
  function lamps(on: boolean) {
    renderer.shadowMap.enabled = sun.castShadow = on;
    rim.visible = on;
    // Ohne bunte Hüllen davor braucht die Rückwand mehr Licht, sonst gehen schwarze Konsolen unter.
    uniforms.hall.value = on ? 1 : 0;
    ambient.intensity = on ? 1.1 : 1.75;
    sun.intensity = on ? 2.3 : 1.9;
    sun.color.set(on ? "#fff8f0" : "#fff0de");
    sun.target.position.y = 0;
    sun.position.set(on ? -3 : -2.2, on ? 4.6 : 3.6, on ? 7.5 : 7);
    if (!on) return;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 4, bottom: -4, near: 0.5, far: 20 }).updateProjectionMatrix();
  }
  async function openCabinet(at: number) {
    const since = performance.now();
    build([], Math.ceil(exhibits.length / 3) + 1);
    lamps(true);
    const mine = shelf;
    selected = clamp(at, 0, exhibits.length - 1);
    // Bis die Konsolen geladen sind, steht der leere Schrank im Halbdunkel da.
    uniforms.glow.value = 0;
    uniforms.beam.value.set(0, 1, 0, 0);
    uniforms.focus.value = 1;
    emptyView(camera);
    paint();
    const made = await createCabinet(shelf, exhibits, width, camera, { view, base, light, sun, plane, spring, context, picture, wake }, selected);
    if (closed || shelf !== mine) return made.dispose();
    cabinet = made;
    night = since;
    uniforms.glow.value = 0;
    wake();
  }
  let shown = -1;
  /** Meldet, wo neben der gewählten Konsole Platz ist. */
  function announce(on: Cabinet) {
    const free = on.free();
    const now = free === undefined ? -1 : selected;
    if (now === shown) return;
    shown = now;
    onHeld(free === undefined ? undefined : { id: selected, left: 0, right: (free * 0.5 + 0.5) * canvas.clientWidth });
  }

  /* ---------- Bretter im Voraus bedrucken, solange niemand blättert ---------- */
  let studying = 0;
  let lesson = 0;
  /** Druckt ein Brett fertig, merkt es sich und zeichnet es in klein vor; so steht es beim Blättern gleich mit allen Covern da. */
  async function prefab(row: number, rest: () => Promise<boolean>): Promise<void> {
    const { w, h } = sheet();
    const list = listOf(row);
    const at = edges(list);
    const name = nameOf(list, w, h);
    const small = () => {
      const s = sketches.get(row);
      return s?.list[0] === list[0] ? s : undefined;
    };
    const known = await shelves.recall(name);
    if (known) {
      const s = small();
      if (s) {
        s.g.drawImage(known, 0, 0, w * SKETCH, h * SKETCH);
        s.done = list.length;
        s.texture.needsUpdate = true;
      }
      return known.close();
    }
    const { g, texture } = newSheet(w, h);
    let all = true;
    for (const [j, it] of list.entries()) {
      if (!(await rest())) return;
      let p = needsLarge(it.n) ? await first(it.large, COVER_PX) : undefined;
      p ??= await first(it.small, SMALL_PX);
      if (p) {
        try {
          study(it, p);
          resketch(it, p);
        } catch {
          // Ohne Freigabe bleibt es bei der Notfarbe.
          p = undefined;
        }
      }
      all &&= !!p || !it.small.length;
      print(g, it, at[j], p);
      if (p && "close" in p) p.close();
    }
    if (all && (await rest())) await shelves.keep(name, g.canvas);
    texture.dispose();
  }
  const first = async (urls: string[], most: number) => {
    for (const url of urls) {
      const p = await load(url, most);
      if (p) return p;
    }
    return undefined;
  };
  function learn() {
    view.clearTimeout(studying);
    const all = items;
    const mine = ++lesson;
    const on = () => !closed && items === all && lesson === mine && canvas.isConnected;
    const pause = (ms: number) => new Promise((done) => view.setTimeout(done, ms));
    /** Wartet, bis niemand mehr blättert; `false`, wenn dieses Regal nicht mehr dasteht. */
    const rest = async () => {
      await pause(STUDY_MS);
      while (on() && (dark() || (passing && Math.abs(finger.v) > 0.05) || jobs.length > 0 || pending.size > 0 || Math.abs(cam.vy) > 0.05)) await pause(300);
      return on();
    };
    const todo = rows.map((_, r) => r);
    const next = async () => {
      while (todo.length && (await rest())) {
        const here = all[selected].row;
        todo.sort((a, b) => Math.abs(b - here) - Math.abs(a - here));
        await prefab(todo.pop()!, rest);
      }
    };
    // Zuerst alle Bretter klein vorzeichnen, die nächsten zuerst; das dauert nur Sekunden.
    const blank = rows.map((_, r) => r).sort((a, b) => Math.abs(a - all[selected].row) - Math.abs(b - all[selected].row)).slice(0, MOST_SKETCHES);
    const outline = () => {
      if (closed || items !== all || !canvas.isConnected) return;
      while (blank.length && sketch(blank[0], 0).done === sketch(blank[0], 0).list.length) blank.shift();
      if (blank.length) sketch(blank[0], SPINES_PER_FRAME);
      studying = blank.length ? view.setTimeout(outline, 16) : view.setTimeout(() => void next(), 300);
    };
    studying = view.setTimeout(outline, 300);
  }

  /* ---------- Rücken eines Bretts: ein Bild und ein Netz für alle zusammen ---------- */
  const sheet = () => {
    // In einer Reihe dünner Hüllen kämen sonst Bilder heraus, die keine Grafikkarte mehr annimmt.
    const k = Math.min(frame().spinePx, 8192 / width);
    return { k, w: Math.ceil(width * k), h: Math.round(1.9 * k) };
  };
  function newSheet(w: number, h: number): Sheet {
    const g = context(w, h);
    const texture = new T.CanvasTexture(g.canvas);
    texture.anisotropy = 8;
    return { g, texture };
  }
  function sheetOf(w: number, h: number): Sheet {
    const fits = spare.findIndex((x) => x.g.canvas.width === w && x.g.canvas.height === h);
    if (fits >= 0) return spare.splice(fits, 1)[0];
    spare.forEach((x) => x.texture.dispose());
    spare = [];
    return newSheet(w, h);
  }
  const listOf = (row: number) => items.slice(rows[row].from, rows[row].to + 1);
  /** Linke Kanten der Rücken im gemeinsamen Bild. */
  function edges(list: Case3d[]) {
    let sum = 0;
    return list.map((it) => {
      const a = sum;
      sum += it.case.width + 0.004;
      return a;
    });
  }
  function print(g: Ctx, it: Case3d, at: number, shot: Picture | undefined, small = 1) {
    const { k } = sheet();
    g.setTransform(small, 0, 0, (small * it.tall) / it.case.height, 0, 0);
    spine(g, look(it, shot), at * k, k);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Von jedem Brett entsteht im Voraus ein kleines Bild. Damit steht es auch bei weiten Sprüngen sofort bedruckt da. */
  function sketch(row: number, most = Infinity): Sketch {
    let s = sketches.get(row);
    if (!s) {
      const { w, h } = sheet();
      const list = listOf(row);
      s = { ...newSheet(Math.ceil(w * SKETCH), Math.ceil(h * SKETCH)), list, at: edges(list), done: 0 };
      sketches.set(row, s);
    }
    const end = Math.min(s.list.length, s.done + most);
    if (s.done < end) s.texture.needsUpdate = true;
    for (; s.done < end; s.done++) print(s.g, s.list[s.done], s.at[s.done], undefined, SKETCH);
    return s;
  }
  function resketch(it: Case3d, shot: Picture) {
    const s = sketches.get(it.row);
    const j = s ? s.list.indexOf(it) : -1;
    if (!s || j < 0 || j >= s.done) return;
    print(s.g, it, s.at[j], shot, SKETCH);
    s.texture.needsUpdate = true;
  }

  /** Ende einer Überblendung oder ihr Abbruch. */
  function settled(s: Slot, map = s.sheet?.texture) {
    s.blend = 1;
    if (s.back) spare.push(s.back);
    s.back = undefined;
    for (const { material: { uniforms: u } } of [s.mesh, s.glass]) {
      if (map) u.map.value = u.old.value = map;
      u.blend.value = 1;
    }
  }
  function retire(s: Slot) {
    s.mesh.removeFromParent();
    s.glass.removeFromParent();
    if (s.detailed) s.list.forEach(cancel);
    settled(s);
    for (const x of [s.sheet, s.work]) if (x) spare.push(x);
    s.sheet = s.work = undefined;
    s.list = [];
    s.row = -1;
    s.detailed = false;
    s.loading = undefined;
    free.push(s);
  }
  function scrap(s: Slot) {
    for (const x of [s.sheet, s.work, s.back]) x?.texture.dispose();
    s.mesh.geometry.dispose();
    s.mesh.material.dispose();
    s.glass.material.dispose();
  }
  /** Stellt ein Brett auf, bedruckt mit seinem kleinen Bild. */
  function mount(row: number): Slot {
    const { list, at, texture } = sketch(row);
    const { k, w, h } = sheet();
    const [position, uv, normal, across, size, index] = [[], [], [], [], [], []] as number[][];
    list.forEach((it, j) => {
      const [u0, u1, v] = [(at[j] * k) / w, ((at[j] + it.case.width) * k) / w, 1 - (it.tall * k) / h];
      corners(it).forEach((p) => position.push(p.x, p.y, p.z));
      uv.push(u0, 1, u1, 1, u0, v, u1, v);
      across.push(0, 1, 1, 1, 0, 0, 1, 0);
      for (let q = 0; q < 4; q++) {
        normal.push(0, 0, 1);
        size.push(it.case.width, it.tall);
      }
      index.push(j * 4, j * 4 + 2, j * 4 + 1, j * 4 + 2, j * 4 + 3, j * 4 + 1);
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("across", new T.Float32BufferAttribute(across, 2));
    geometry.setAttribute("size", new T.Float32BufferAttribute(size, 2));
    geometry.setAttribute("chosen", new T.Float32BufferAttribute(new Float32Array(list.length * 4), 1));
    geometry.setIndex(index);
    let s = free.pop();
    if (s) {
      s.mesh.geometry.dispose();
      s.mesh.geometry = s.glass.geometry = geometry;
    } else {
      const mesh = new T.Mesh(geometry, light.spine(texture, 0, false));
      const glass = new T.Mesh(geometry, light.spine(texture, 0, true));
      mesh.renderOrder = 3;
      glass.renderOrder = 2;
      glass.scale.y = -1;
      mesh.frustumCulled = glass.frustumCulled = false;
      s = { mesh, glass, row, list, detailed: false, blend: 1 };
    }
    Object.assign(s, { row, list, full: false, flush: undefined });
    settled(s, texture);
    for (const m of [s.mesh, s.glass]) {
      m.position.set(0, rows[row].y, 0.002);
      m.material.uniforms.ground.value = rows[row].y;
      shelf.add(m);
    }
    slots.push(s);
    for (const x of held) if (items[x.i].row === row) put(x.i, x.free < 1, 0, x.free < 1 ? x.group : undefined);
    for (const [i, x] of peeks) if (items[i].row === row) put(i, true, x.p);
    return s;
  }
  /** Stellt das scharfe Bild eines Bretts in die Schlange; `now` zeichnet sofort. */
  function detail(s: Slot, now = false) {
    s.detailed = true;
    const { row, list } = s;
    const { w, h } = sheet();
    const at = edges(list);
    const shots: (Picture | undefined)[] = [];
    /** Womit jeder Rücken gedruckt ist; nur was sich ändert, wird neu gezeichnet. */
    const printed: string[] = [];
    const wants = (j: number) => `${colorsFor(list[j]).main}${colorsFor(list[j]).accent}${!!shots[j]}`;
    const gone = () => closed || s.list !== list;
    const name = nameOf(list, w, h);
    const complete = () => list.every((it, j) => shots[j] || !it.small.length);
    /** Gespeichert wird, wenn gerade nichts mehr gezeichnet wird und niemand es merkt. */
    const store = () => void view.setTimeout(() => {
      if (gone() || !s.sheet || !complete()) return;
      if (running) return store();
      void shelves.keep(name, s.sheet.g.canvas);
    }, KEEP_MS);
    let missing = list.length;
    /** Zeichnet auf ein zweites Bild, das danach weich über das erste blendet. */
    const renew = (which: number[], at_once = false) => {
      const work = (s.work = sheetOf(w, h));
      const steps = [
        () => {
          work.g.clearRect(0, 0, w, h);
          if (s.sheet) work.g.drawImage(s.sheet.g.canvas, 0, 0);
        },
      ];
      for (let a = 0; a < which.length; a += SPINES_PER_FRAME)
        steps.push(() => which.slice(a, a + SPINES_PER_FRAME).forEach((j) => {
          printed[j] = wants(j);
          print(work.g, list[j], at[j], shots[j]);
        }));
      steps.push(() => {
        work.texture.needsUpdate = true;
        [s.back, s.sheet, s.work] = [s.sheet, work, undefined];
        s.blend = 0;
        for (const { material: { uniforms: u } } of [s.mesh, s.glass]) {
          u.map.value = work.texture;
          u.blend.value = 0;
        }
        if (at_once) settled(s);
      });
      if (!missing)
        steps.push(() => {
          // Kommt man wieder vorbei, stehen auch im kleinen Bild schon die Cover.
          const small = sketches.get(row);
          if (small?.list[0] !== list[0] || !s.sheet) return;
          small.g.drawImage(s.sheet.g.canvas, 0, 0, w * SKETCH, h * SKETCH);
          small.texture.needsUpdate = true;
          store();
        });
      for (const step of steps) {
        if (at_once) step();
        else jobs.push(() => !gone() && (s.work === work || s.sheet === work) && step());
      }
    };
    const all = list.map((_, j) => j);
    let timer = 0;
    const redraw = () => {
      timer = 0;
      if (gone()) return;
      // Solange das Regal hinter einem aufgeklappten Titel wartet.
      if (!slots.includes(s)) return void (timer = view.setTimeout(redraw, 500));
      const stale = all.filter((j) => printed[j] !== wants(j));
      if (!stale.length) return void (s.full = !missing);
      if (s.work || s.back || s.blend < 1) return void (timer = view.setTimeout(redraw, 100));
      // Im Dunkeln sieht niemand, wie die Cover kommen.
      const unseen = dark();
      renew(stale, unseen);
      s.full = unseen && !missing;
      wake();
    };
    s.flush = redraw;
    // Beim Öffnen gleich scharf, sonst erst mit den Covern; so lange steht das kleine Bild da.
    if (now) renew(all, true);
    else if (!dark()) timer = view.setTimeout(redraw, PATIENCE_MS);
    // Beim ersten Besuch einer Konsole entstehen die kleinen Cover gerade erst; dann kommen sie in Schüben.
    // Die Cover neben der gewählten zuerst.
    const middle = row === items[selected].row ? selected - rows[row].from : list.length / 2;
    const queue = all.slice().sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    s.loading = performance.now();
    /** Das gemerkte Brett ersetzt alle Cover auf einmal. */
    const restore = (p: ImageBitmap) => {
      view.clearTimeout(timer);
      if (s.work) spare.push(s.work);
      s.work = undefined;
      settled(s);
      const ready = sheetOf(w, h);
      ready.g.drawImage(p, 0, 0, w, h);
      ready.texture.needsUpdate = true;
      const unseen = dark();
      [s.back, s.sheet] = [s.sheet, ready];
      s.blend = 0;
      for (const { material: { uniforms: u } } of [s.mesh, s.glass]) {
        u.map.value = ready.texture;
        u.blend.value = 0;
      }
      if (unseen) settled(s);
      const little = sketches.get(row);
      if (little?.list[0] === list[0]) {
        little.g.drawImage(p, 0, 0, w * SKETCH, h * SKETCH);
        little.done = list.length;
        little.texture.needsUpdate = true;
      }
      p.close();
      s.loading = undefined;
      s.flush = undefined;
      s.full = true;
      wake();
    };
    const fetchNext = async (): Promise<void> => {
      const j = gone() ? undefined : queue.shift();
      if (j === undefined) return;
      shots[j] = await small(list[j]);
      if (!--missing) {
        if (!gone()) s.loading = undefined;
        view.clearTimeout(timer);
        redraw();
      } else if (!dark()) timer ||= view.setTimeout(redraw, ARRIVE_MS);
      return fetchNext();
    };
    void shelves.recall(name).then((p) => {
      if (gone()) return p?.close();
      if (p) return restore(p);
      for (let n = 0; n < COVERS_AT_ONCE; n++) void fetchNext();
    });
  }
  let aim = { row: -1, since: 0 };
  function stream(): boolean {
    const here = clamp(Math.round(-(cam.y - 1) / PITCH), 0, rows.length - 1);
    const goal = items[selected].row;
    for (const s of slots.filter((x) => Math.abs(x.row - goal) > ROWS_AHEAD + 1 && Math.abs(x.row - here) > ROWS_AHEAD)) {
      slots.splice(slots.indexOf(s), 1);
      retire(s);
    }
    const around = (middle: number, far: number) => [middle, ...Array.from({ length: far }, (_, d) => [middle + d + 1, middle - d - 1]).flat()].filter((r) => r >= 0 && r < rows.length);
    const next = [...around(here, 2), ...around(goal, ROWS_AHEAD)].filter((r) => !slots.some((s) => s.row === r));
    next.slice(0, 2).forEach(mount);
    // In voller Fahrt und zwischen zwei schnellen Sprüngen genügt das kleine Bild.
    if (goal !== aim.row) aim = { row: goal, since: performance.now() };
    const slow = Math.abs(cam.vy) < FAST && performance.now() - aim.since > REST_MS;
    const rough = around(goal, ROWS_AHEAD).map((r) => slots.find((s) => s.row === r)).find((s) => s && !s.detailed);
    const waiting = slots.some((s) => s.loading && performance.now() - s.loading < ROW_WAIT_MS);
    if (slow && rough && !waiting && jobs.length < 2 * Math.ceil(60 / SPINES_PER_FRAME)) detail(rough);
    if (slow) jobs.shift()?.();
    return jobs.length > 0 || next.length > 0 || !!rough;
  }

  /* ---------- Eine herausgezogene Hülle ---------- */
  const plastic = (o: T.MeshPhysicalMaterialParameters) =>
    new T.MeshPhysicalMaterial({ envMap: light.studio, roughness: 0.5, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 1, clearcoatRoughnessMap: light.film, ...o });
  const shadow = (() => {
    const g = context(128, 128);
    const f = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    f.addColorStop(0, "#000f");
    f.addColorStop(0.55, "#000a");
    f.addColorStop(1, "#0000");
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(g.canvas);
  })();
  /** Das Innere der Hüllen wird erst geladen, wenn man in eine Serie hineinsieht. */
  const fibers = context(256, 256);
  grain(fibers);
  const insides = new Map<string, Promise<Inside>>();
  const pair = (name: string) => Promise.all([picture([`${base}/${name}-licht.webp`]), picture([`${base}/${name}-glanz.webp`])]);
  const inside = (kind: Kind) => {
    const load = async (): Promise<Inside> => {
      const [tray, lid, clip, paper, disc, card] = await Promise.all([pair(`schale-${kind}`), pair(`deckel-${kind}`), pair("klammer"), pair("heft"), picture([`${base}/scheibe-glanz.webp`]), kind === "switch" ? pair("karte") : undefined]);
      if (![...tray, ...lid, ...clip, ...paper, ...(card ?? []), disc].every(Boolean)) throw new Error("Bilder der Hülle fehlen");
      const g = context(900, 900);
      glare(g, disc!);
      return { tray, lid, clip, paper, card, glare: g.canvas } as Inside;
    };
    const known = insides.get(kind) ?? load();
    insides.set(kind, known);
    known.catch(() => insides.delete(kind));
    return known;
  };
  /** Module: das Netz nur einmal laden, der Aufkleber ist jedes Mal ein anderer. */
  const models = new Map<string, Promise<Model>>();
  const model = (name: string) => {
    const known = models.get(name) ?? loadModel(view, `${base}/${name}.bin`);
    models.set(name, known);
    known.catch(() => models.delete(name));
    return known;
  };
  let grained: T.Texture | undefined;
  const module = (name: string, cover: () => Picture | undefined, title: string) =>
    solid(`modul-${name}`, 0.3, LABEL_PX, (p, g) => (p.name === "label" ? () => sticker(g, name, title, cover()) : () => drawing(name, p)?.draw(g, g.canvas.width, g.canvas.height)));
  /** Player und Rechner sind durchgerechnete Bilder auf einer Form. */
  const photo = (name: string): Device => {
    const group = new T.Group();
    const glow = { value: 1 };
    const loading = loadPhoto(view, base, name, glow);
    let slide = 0;
    let drawer: T.Object3D | undefined;
    let gone = false;
    const ready = loading.then((p) => {
      if (gone || closed) {
        p.dispose();
        return p.size;
      }
      ({ slide, drawer } = p);
      group.add(p.body, p.drawer);
      wake();
      return p.size;
    });
    ready.catch((e: unknown) => console.error("[heimspiel] Gerät", e));
    return {
      group, ready,
      lit: (k) => void (glow.value = k),
      open: (k) => void (drawer && (drawer.position.z = slide * k)),
      dispose() {
        gone = true;
        group.removeFromParent();
        if (drawer) void loading.then((p) => p.dispose());
      },
    };
  };
  const device = (name: string, logo?: string): Device => {
    if (PHOTOS.has(name)) return photo(name);
    let picked: Picture | undefined;
    const made = solid(`konsole-${name}`, 0.5, 512, (p, g) => () => {
      const ink = drawing(name, p);
      if (ink && (!ink.needs || picked)) ink.draw(g, g.canvas.width, g.canvas.height, picked);
    }, SHOTS.has(name) ? name : undefined);
    if (logo) void picture([logo]).then((p) => {
      picked = p;
      made.refresh();
    });
    return made;
  };
  function solid(file: string, bumps: number, px: number, painter: (p: Model["prints"][number], g: Ctx) => () => void, shot?: string): Cartridge {
    const group = new T.Group();
    const glow = { value: 1 };
    const inks: T.MeshStandardMaterial[] = [];
    const owned: { dispose: () => void }[] = [];
    let gone = false;
    let paint = () => {};
    let swingOpen = (_: number) => {};
    const plain = { value: 1 };
    const ready = model(file).then(async (m) => {
      const photo = shot ? await loadShot(view, base, shot, plain, m.half, m.hatch).catch(() => undefined) : undefined;
      if (gone || closed) {
        photo?.dispose();
        return m.size;
      }
      if (photo) owned.push(photo);
      const skin = photo?.still ?? plastic3d(light, (grained ??= grainMap()), m.half, glow, bumps);
      const solid = (shape: T.BufferGeometry, to: T.Object3D, paint: T.Material = skin) => {
        const o = new T.Mesh(shape, paint);
        o.scale.setScalar(m.half);
        o.renderOrder = 9;
        to.add(o);
      };
      owned.push(skin);
      const flap = new T.Group();
      if (m.hatch) {
        const { pivot, turn, slide } = m.hatch;
        const hinge = new T.Group();
        hinge.position.set(...pivot);
        flap.position.set(-pivot[0], -pivot[1], -pivot[2]);
        hinge.add(flap);
        group.add(hinge);
        solid(m.hatch.still, group);
        solid(m.hatch.flap, flap, photo?.flap);
        swingOpen = (k) => {
          photo?.open(k);
          hinge.rotation.x = turn * k;
          hinge.position.z = pivot[2] + slide * k;
        };
      } else solid(m.body, group);
      const jobs = m.prints.flatMap((p) => {
        const wide = p.name === "label" || p.name === "logo" ? px : 256;
        const g = context(wide, Math.round(wide / p.ratio));
        const map = colored(g);
        map.anisotropy = 16;
        const ink = new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.34, envMap: light.studio, envMapIntensity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const o = new T.Mesh(p.shape, ink);
        o.renderOrder = 10;
        (p.moves ? flap : group).add(o);
        inks.push(ink);
        owned.push(map, ink);
        const draw = painter(p, g);
        return [() => { draw(); map.needsUpdate = true; }];
      });
      paint = () => jobs.forEach((f) => f());
      paint();
      wake();
      return m.size;
    });
    ready.catch((e: unknown) => console.error("[heimspiel] Modul", e));
    return {
      group, ready,
      lit(k) {
        glow.value = k * CLOSE_UP;
        plain.value = k;
        for (const m of inks) m.color.setScalar(k);
      },
      refresh: () => paint(),
      open: (k) => swingOpen(k),
      dispose() {
        gone = true;
        group.removeFromParent();
        owned.forEach((x) => x.dispose());
      },
    };
  }
  /** Schon laden, was gleich aufgeht. */
  function prepare(box: Item["case"]) {
    if (!box.card) void inside(insideOf(box)).catch(() => undefined);
    if (box.module) void model(`modul-${box.module}`).catch(() => undefined);
  }
  /** Alles, woraus eine Hülle zum Anfassen besteht; das Cover zeigt nach rechts. */
  function makeCase(it: Pick<Case3d, "n" | "tall"> & Item, px: number) {
    const { width: w, depth: d, band, foot } = it.case;
    const tall = it.tall - band - foot;
    // Genau so breit bedruckt wie im Regal, sonst bricht der Titel beim Herausrücken anders um.
    const printed = it.case.card ? w : w - 0.026;
    const back = context(Math.ceil(printed * HELD_PX), Math.round((it.case.height - band - foot) * HELD_PX));
    const across = d - 2 * (it.case.side ?? 0.025);
    const cover = context(px, Math.round((px * tall) / across));
    const text = context(512, 44);
    word(text, it.case);
    const textures = [colored(cover), colored(back), colored(text)];
    textures.forEach((t) => (t.anisotropy = 16));
    let whole = false;
    const print = (p: Picture | undefined, large: boolean) => {
      if (large) whole = !!p;
      if (large && !p) return;
      if (large || !whole) front(cover, look(it as Case3d, p));
      if (!large) {
        // In den Maßen des Bretts gesetzt, damit auch knappe Titel gleich umbrechen.
        const unit = Math.min(frame().spinePx, 8192 / width);
        const [wide, high] = [printed * unit, (it.case.height - band - foot) * unit];
        back.save();
        back.scale(back.canvas.width / wide, back.canvas.height / high);
        paper(back, look(it as Case3d, p), 0, 0, wide, high);
        back.restore();
      }
      textures.forEach((t) => (t.needsUpdate = true));
      wake();
    };
    print(undefined, false);
    void small(it as Case3d).then((p) => p && !closed && print(p, false));
    void picture(it.large, COVER_PX).then((p) => !closed && print(p, true));

    const group = new T.Group();
    const body = plastic({ color: it.case.plastic, roughness: 0.3, clearcoat: 0.7 });
    const shell = new T.Mesh(new RoundedBoxGeometry(w, it.tall, d, 4, it.case.card ? 0.007 : Math.min(0.032, w * 0.16)), body);
    shell.renderOrder = 6;
    const label = new T.MeshBasicMaterial({ map: textures[2], transparent: true, toneMapped: false });
    const prints = [plastic({ map: textures[0] }), plastic({ map: textures[1] })];
    const flat = (m: T.Material, wide: number, high: number, order = 7) => {
      const o = new T.Mesh(plane, m);
      o.scale.set(wide, high, 1);
      o.renderOrder = order;
      group.add(o);
      return o;
    };
    group.add(shell);
    const up = (foot - band) / 2;
    const face = flat(prints[0], across, tall);
    face.rotation.y = Math.PI / 2;
    face.position.set(w / 2 + 0.0012, up, -0.002);
    flat(prints[1], it.case.card ? w * 0.985 : printed, tall).position.set(0, up, d / 2 + 0.0012);
    if (it.case.word) {
      const name = flat(label, Math.min(0.8, d * 0.86), Math.min(0.069, d * 0.074), 8);
      name.rotation.y = Math.PI / 2;
      name.position.set(w / 2 + 0.002, it.tall / 2 - band / 2 - 0.004, 0);
    }
    return { group, shell, body, prints, label, textures };
  }
  type Parts = ReturnType<typeof makeCase>;
  function scrapCase({ group, shell, body, prints, label, textures }: Pick<Held, "group" | "shell" | "body" | "prints" | "label" | "textures">) {
    group.removeFromParent();
    shell.geometry.dispose();
    [body, label, ...prints, ...textures].forEach((x) => x.dispose());
  }
  function take(i: number): Held {
    const known = held.find((x) => x.i === i);
    if (known) return known;
    const it = items[i];
    const parts = makeCase(it, COVER_PX);
    const { group } = parts;
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0 }));
    shade.renderOrder = 5;
    shelf.add(group, shade);
    // Was schon ein Stück vorsteht, kommt von dort weiter.
    const n = peeks.get(i)?.p ?? 0;
    peeks.delete(i);
    const rim = new T.Mesh(frameOf(it.case.width, it.tall), new T.MeshBasicMaterial({ color: "#ff6a1f", transparent: true, toneMapped: false }));
    rim.position.z = it.case.depth / 2 + 0.003;
    rim.renderOrder = 9;
    group.add(rim);
    const flank = new T.Mesh(plane, light.cover(parts.textures[0]));
    flank.renderOrder = 6;
    beside(flank, it);
    group.add(flank);
    for (const m of [parts.body, ...parts.prints]) m.transparent = true;
    const h: Held = { ...parts, i, shade, rim, flank, free: 0, start: startOf(it), n, vn: 0, near: 0, p: 0, v: 0, q: 0, vq: 0, goal: 0, wait: 0, rest: 0, sway: 0, x: 0, lit: 0 };
    held.push(h);
    pose(h);
    return h;
  }
  /** Bringt ein Cover an die rechte Seite einer Hülle, deren Mitte im Ursprung liegt. */
  function beside(o: T.Object3D, it: Case3d) {
    const { width: w, depth: d, band, foot, side = 0.025 } = it.case;
    o.rotation.y = Math.PI / 2;
    o.position.set(w / 2 + 0.0006, (foot - band) / 2, -0.002);
    o.scale.set(d - 2 * side, it.tall - band - foot, 1);
  }
  const removeFlank = ({ mesh, map }: Flank) => {
    mesh.parent?.removeFromParent();
    mesh.material.dispose();
    map?.dispose();
  };
  /** Ob man die rechte Seite einer Hülle sieht, auch wenn neben ihr keine herausgezogen ist: weil sie höher ist oder die nächste schief steht. */
  const bare = (i: number) => i === rows[items[i].row].to || items[i].tall > items[i + 1].tall + OVER || Math.abs(items[i].lean - items[i + 1].lean) > 0.02;
  /** Jede Hülle, deren Seite man sieht, zeigt dort ihr Cover, sonst stünde da blankes Plastik. */
  function showFlanks() {
    const here = items[selected].row;
    const wanted = new Set<number>(peeks.keys());
    for (const { row } of slots) {
      if (Math.abs(row - here) > 1) wanted.add(rows[row].to);
      else for (let i = rows[row].from; i <= rows[row].to; i++) if (bare(i)) wanted.add(i);
    }
    for (let i = selected - FLANKS_AHEAD; i <= selected + FLANKS_AHEAD; i++) if (items[i]?.row === here) wanted.add(i);
    for (const { i } of held) if (i && items[i - 1].row === items[i].row) wanted.add(i - 1);
    for (const [i, x] of flanks) {
      if (wanted.has(i) || (items[i].row === here && Math.abs(i - selected) <= FLANKS_KEPT)) continue;
      flanks.delete(i);
      removeFlank(x);
    }
    for (const i of wanted) if (!flanks.has(i)) addFlank(i);
    for (const [i, { mesh, ready }] of flanks) {
      const n = Math.max(0, peeks.get(i)?.p ?? 0);
      mesh.visible = !!ready && !held.some((h) => h.i === i);
      mesh.material.uniforms.proud.value = n;
      path(mesh.parent!, items[i], 0, 0, 0, 0, n);
    }
  }
  function addFlank(i: number) {
    const it = items[i];
    const mesh = new T.Mesh(plane, light.cover(blank));
    const made: Flank = { mesh };
    const last = i === rows[it.row].to;
    flanks.set(i, made);
    mesh.renderOrder = 3;
    beside(mesh, it);
    shelf.add(new T.Group().add(mesh));
    const print = (p?: Picture) => {
      if (closed || mesh.parent?.parent == null) return;
      const px = last && board ? 700 : 320;
      const g = context(px, Math.round((px * mesh.scale.y) / mesh.scale.x));
      front(g, look(it, p));
      made.map?.dispose();
      made.map = mesh.material.uniforms.map.value = colored(g);
      made.map.anisotropy = 8;
      made.ready = true;
      wake();
    };
    // Eins je Bild, damit beim Wechsel des Bretts nichts hakt.
    const later = (p?: Picture) => {
      jobs.push(() => print(p));
      wake();
    };
    void small(it).then(async (p) => {
      if (p) later(p);
      const large = (last && board) || !p ? await picture(it.large, COVER_PX) : undefined;
      if (large || !p) later(large);
    });
  }
  function frameOf(w: number, h: number) {
    const edge = (o: T.Shape | T.Path, by: number) => {
      const [x, y, r] = [w / 2 - by, h / 2 - by, 0.028 - by / 2];
      o.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
      o.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
      return o;
    };
    const shape = edge(new T.Shape(), 0) as T.Shape;
    shape.holes.push(edge(new T.Path(), 0.02));
    return new T.ShapeGeometry(shape, 4);
  }
  function drop(h: Held) {
    scrapCase(h);
    h.flank.material.dispose();
    h.rim.geometry.dispose();
    h.rim.material.dispose();
    h.shade.removeFromParent();
    h.shade.material.dispose();
  }
  /** Im Regal so matt wie die Nachbarn, draußen im vollen Licht. Nur wenig Folienglanz, sonst liegt ein Schleier über den Farben. */
  function shine({ body, prints }: Pick<Parts, "body" | "prints">, { plastic, card }: Item["case"], lit: number) {
    const gloss = card ? 0.25 : 1;
    body.envMapIntensity = 0.05 + 0.95 * lit;
    body.clearcoat = 0.35 * gloss * (0.2 + 0.8 * lit);
    body.color.set(plastic).multiplyScalar(0.45 + 0.55 * lit);
    for (const m of prints) {
      m.envMapIntensity = (0.22 + 0.78 * lit) * (card ? 0.5 : 1);
      m.clearcoat = (0.1 + 0.3 * lit) * gloss;
      m.color.setScalar(0.95 + 0.05 * lit);
    }
  }
  function unfolded(x: Item, tall: number, parts: Parts, cover: () => Picture | undefined) {
    const kit = {
      plane, context, colored, inside, module, wake, fibers: fibers.canvas,
      picture: (url: string) => picture([url], COVER_PX),
      rear: (g: Ctx, it: Item, page: Page, shots: Picture[]) => rear(g, look({ ...it, n: hash(it.name) } as Case3d), page, shots, fibers.canvas),
    };
    const made = x.case.card ? unpack(kit, x, tall, parts.prints, parts.body, cover) : unfold(kit, x, tall, parts.prints[0], parts.body, parts.label, cover, () => still);
    const player = playerOf(x);
    if (!player || !made.media) return made;
    const dock = createDock(made.group, player, device(player, x.player?.logo), made.media, tall, x.case.card ? 0.08 - besideOf(x.case) / 2 : -0.35 * x.case.depth, made.across, spark(), shadow);
    const { dispose } = made;
    return Object.assign(made, { dock, dispose: () => (dock.dispose(), dispose()) });
  }
  /** Der Schein einer Lampe. */
  let sparkle: T.Texture | undefined;
  const spark = () => {
    if (sparkle) return sparkle;
    const g = context(128, 128);
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 1], [0.07, 0.95], [0.16, 0.4], [0.45, 0.09], [1, 0]]) f.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
    return (sparkle = new T.CanvasTexture(g.canvas));
  };
  /** Beim ersten Mal übersetzt die Grafikkarte Pappe, Heft und Modul. Eine Hülle je Art macht das vorab, unsichtbar, und bleibt, damit es übersetzt bleibt. */
  const warmed = new Map<string, () => void>();
  let warming = 0;
  function warm(it: Case3d) {
    view.clearTimeout(warming);
    const { case: c } = it;
    const key = `${c.card ? "card" : insideOf(c)}|${c.module ?? ""}`;
    if (warmed.has(key)) return;
    warming = view.setTimeout(async () => {
      warmed.set(key, () => undefined);
      try {
        await Promise.all([!c.card && inside(insideOf(c)), c.module && model(`modul-${c.module}`)]);
        if (closed) return;
        const parts = makeCase(it, 256);
        const made = unfolded(it, it.tall, parts, () => undefined);
        warmed.set(key, () => {
          made.dispose();
          scrapCase(parts);
        });
        // Schale und Modul hängen sich erst ein, wenn ihre Dateien da sind.
        await new Promise((done) => view.setTimeout(done, 60));
        if (!closed) await renderer.compileAsync(made.group, camera, scene);
      } catch {
        warmed.delete(key);
      }
    }, 400);
  }
  function openStage(at: number) {
    day();
    build([]);
    const mine = shelf;
    // Auch viele Staffeln passen nebeneinander, notfalls in schmaleren Hüllen.
    const most = (width - 0.6) / seasons.length - 0.012;
    const boxes = seasons.map((season): Box => {
      const x = { ...season, case: { ...season.case, width: Math.min(season.case.width, most) } };
      const tall = x.case.height;
      const parts = makeCase({ ...x, n: hash(x.name), tall }, STAGE_COVER_PX);
      const lit = (k: number) => {
        shine(parts, x.case, k);
        for (const m of parts.prints) m.color.setScalar(0.25 + 0.75 * k);
      };
      let whole: Picture | undefined;
      void picture(x.large, COVER_PX).then((p) => {
        whole = p;
        if (p && !closed && shelf === mine) stage?.refresh();
      });
      return {
        group: parts.group, tall, lit, depth: x.case.depth, wide: x.case.width, card: x.case.card, across: x.case.card ? unpacked(x.case) : 2 * x.case.depth,
        unfold: () => unfolded(x, tall, parts, () => whole),
        dispose: () => scrapCase(parts),
      };
    });
    // Schon jetzt laden, dann klappt die erste Hülle ohne Haken auf.
    for (const x of seasons) prepare(x.case);
    selected = clamp(at, 0, boxes.length - 1);
    stage = createStage(shelf, boxes, width, plane, shadow, spring, selected);
    Object.assign(cam, { x: 0, mx: 0, y: STAGE_MIDDLE, my: STAGE_MIDDLE, z: 2.2, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0 });
    hang();
    wake();
    tell();
  }
  /** Hängt das Szenenbild zum Gewählten an die Rückwand. */
  function hang() {
    const mine = shelf;
    const at = selected;
    void picture(backdrop(at), MURAL_PX).then((p) => {
      if (!p || closed || shelf !== mine || (board && selected !== at)) return;
      still = p;
      stage?.refresh();
      const g = context(MURAL_PX, Math.round((MURAL_PX * (PITCH - BOARD)) / width));
      poster(g, p);
      const wall = new T.Mesh(plane, new T.MeshBasicMaterial({ map: colored(g), toneMapped: false, transparent: true, depthWrite: false, opacity: murals.length || flight ? 0 : 1 }));
      wall.scale.set(width, PITCH - BOARD, 1);
      wall.position.set(0, (stage ? 0 : rows[items[at].row].y) + (PITCH - BOARD) / 2, WALL + 0.02);
      // Erst nach der Wand, die sonst darüber gezeichnet würde.
      wall.renderOrder = 3.7;
      murals.push(wall);
      mine.add(wall);
      wake();
    });
  }
  /** Neben den Staffeln steht nichts, also ist nur wichtig, welche gewählt ist. */
  const tell = () => onHeld({ id: selected, left: 0, right: 0 });

  /* ---------- Bewegung ---------- */
  const goalY = (i = selected) => rows[items[i].row].y + frame().middle;
  const goalX = (i = selected) => items[i].x * frame().follow;
  /** Gedämpfte Feder ohne Überschwingen, unabhängig von der Bildrate. */
  function spring<K extends string, V extends string>(o: Record<K | V, number>, at: K, speed: V, to: number, time: number, dt: number) {
    const w = 2 / time;
    const x = w * dt;
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = o[at] - to;
    const t = (o[speed] + w * d) * dt;
    (o as Record<string, number>)[speed] = (o[speed] - w * t) * e;
    (o as Record<string, number>)[at] = to + (d + t) * e;
  }
  function startOf(it: Case3d) {
    const s = new T.Vector3(it.case.width / 2, it.tall / 2, -it.case.depth / 2).applyMatrix4(it.base);
    s.y += rows[it.row].y;
    return s;
  }
  /**
   * Der Weg einer Hülle: wie mit dem Finger oben ankippen, unten bleibt sie auf dem Brett stehen; dann herausgleiten,
   * sich dabei aufrichten, erst draußen drehen, zur Ruhe kommen.
   */
  function path(o: T.Object3D, it: Case3d, p: number, aim: number, rest: number, sway: number, n = 0, s = startOf(it)) {
    const { out, turn, across } = board ? emerge(p) : { out: smoother(0.05, 0.8, p), turn: smoother(0.3, 1, p), across: smoother(PEEK, 0.96, p) };
    const tip = TIP * Math.max(n, board ? 0 : 0.6 * smooth(0, 0.11, p)) * (1 - smooth(0.12, 0.5, p));
    // Gedreht wird um die vordere untere Kante, auf der sie steht.
    const [high, deep] = [it.tall / 2, it.case.depth / 2];
    const rise = high * (Math.cos(tip) - 1) + deep * Math.sin(tip);
    const lead = high * Math.sin(tip) + deep * (1 - Math.cos(tip));
    const from = s.z + PROUDER * n;
    const x = s.x + (aim - s.x) * across;
    const y = s.y + (rows[it.row].y + frame().lift - s.y) * out + (board ? 0 : 0.1 * Math.sin(Math.PI * out));
    o.position.set(x, y + rise + Math.sin(rest * 1.1) * 0.012 * sway, from + (pullOf(it) - from) * out + lead);
    o.rotation.set(
      tip - 0.025 * out + Math.sin(rest * 0.8) * 0.012 * sway,
      it.yaw * (1 - out) + TURN * turn + Math.sin(rest * 0.62) * 0.05 * sway,
      it.lean * (1 - out) - 0.045 * Math.sin(Math.PI * turn),
    );
    return { x, out, turn };
  }
  function pose(h: Held) {
    const it = items[h.i];
    const p = clamp(h.p, 0, 1);
    const { distance } = frame();
    const near = (distance - pullOf(it)) / distance;
    const half = ((distance - pullOf(it)) * SLOPE * camera.aspect) / 2;
    const middle = goalX();
    const [first, last] = [middle - half + (board ? 1.5 : 1.15), middle + half - 1.5];
    h.x = apart ?? clamp(middle + (it.x - middle) * near, first, last);
    const { x, out, turn } = path(h.group, it, p, h.x, h.rest, h.sway, clamp(h.n, 0, 1), h.start);
    shine(h, it.case, Math.max(smooth(0.08, 0.6, p), 0.5 * h.n));
    // Solange sie im Regal steckt, gilt sein Licht, genau wie für die Nachbarn. Erst auf dem Weg hinaus blendet das volle darüber.
    const was = h.free;
    h.free = smooth(0.03, 0.3, p);
    for (const m of [h.body, h.label, ...h.prints]) m.opacity = h.free;
    for (const o of h.group.children) if (o !== h.rim && o !== h.flank) o.visible = h.free > 0;
    h.flank.visible = h.free < 1;
    h.flank.material.uniforms.proud.value = h.n;
    if (h.free < 1 || was < 1) put(h.i, h.free < 1, 0, h.free < 1 ? h.group : undefined);
    h.rim.material.opacity = smooth(0.25, 0.9, h.n) * (1 - smooth(0, 0.12, p));
    h.rim.visible = h.rim.material.opacity > 0.01;
    // An der Seitenwand läuft der Schatten weich aus, statt abgeschnitten zu werden.
    const reach = (it.case.width * 2.2 + 2.5 * turn + 0.6 * out) / 2;
    const [from, to] = [Math.max(x + 0.1 - reach, -width / 2), Math.min(x + 0.1 + reach, width / 2)];
    h.shade.position.set((from + to) / 2, h.start.y - 0.1, 0.075);
    h.shade.scale.set(Math.max(0.01, to - from), it.tall * (1.15 + 0.35 * out), 1);
    if (Math.abs(p - h.lit) > 0.02 || (p !== h.lit && (p === 0 || p === 1))) {
      h.lit = p;
      stock(it.row);
    }
    h.shade.material.opacity = Math.max(0.9 * smooth(0.04, 0.45, p), 0.3 * h.n);
  }
  function aimStage() {
    uniforms.cut.value = CUT;
    camera.position.set(cam.x, STAGE_MIDDLE + 0.42, STAGE_VIEW / SLOPE + cam.z);
    camera.lookAt(cam.x * 0.5, STAGE_MIDDLE, 0);
    camera.updateMatrixWorld();
  }
  function aimShelf() {
    uniforms.cut.value = board ? CUT : 0;
    camera.position.set(cam.x, cam.y + frame().high, frame().distance + cam.z);
    camera.lookAt(cam.x, cam.y, 0);
    camera.updateMatrixWorld();
  }
  /** Blendet ein neues Szenenbild über das alte; `bright` ist seine Helligkeit. */
  function fade(dt: number, bright: number): boolean {
    let fading = false;
    murals.forEach((m) => {
      m.material.color.setScalar(bright);
      m.material.opacity = Math.min(1, m.material.opacity + dt * 3);
      fading ||= m.material.opacity < 1;
    });
    if (murals.length > 1 && !fading) {
      for (const m of murals.splice(0, murals.length - 1)) {
        m.removeFromParent();
        m.material.map?.dispose();
        m.material.dispose();
      }
    }
    return fading;
  }
  function stepStage(on: Stage, dt: number): boolean {
    spring(cam, "z", "vz", 0, 0.42, dt);
    // Vor der aufgeklappten Hülle steht man genau davor, dahinter wird es dunkler.
    const open = on.open();
    spring(cam, "x", "vx", (1 - open) * (selected / Math.max(1, on.boxes.length - 1) - 0.5) * 0.35, 0.4, dt);
    uniforms.dim.value = 4.5 * open;
    const fading = fade(dt, 1 - 0.68 * open);
    uniforms.focus.value = STAGE_MIDDLE;
    aimStage();
    return on.step(selected, dt) || fading || Math.abs(cam.vz) > 0.002 || Math.abs(cam.vx) > 0.002;
  }
  /* ---------- Das Licht geht an, sobald alles fertig dasteht ---------- */
  let night: number | undefined;
  const dark = () => night !== undefined;
  const day = () => {
    [night, uniforms.glow.value] = [undefined, 1];
    shineOn(1);
  };
  let dawning = DAWN_S;
  function dawn() {
    if (!dark()) return;
    const quick = performance.now() - night! < BLINK_MS;
    dawning = quick ? BLINK_S : DAWN_S;
    night = undefined;
    for (const h of held) h.wait = quick ? BLINK_S : TIP_S;
    // Was bis jetzt fehlt, kommt im Hellen nach.
    for (const s of slots) if (!s.full) s.flush?.();
    wake();
  }
  function sunrise(dt: number): boolean {
    const { glow } = uniforms;
    if (dark() && cabinet) dawn();
    else if (dark()) {
      const here = items[selected].row;
      if (performance.now() - night! > DARK_MS || slots.every((s) => Math.abs(s.row - here) > 1 || s.full)) dawn();
    } else if (glow.value < 1) glow.value = Math.min(1, glow.value + dt / dawning);
    shineOn(0.1 + 0.9 * smooth(0.1, 0.8, glow.value));
    return glow.value < 1;
  }
  function sunriseIn(on: Cabinet, dt: number): boolean {
    const dusk = sunrise(dt);
    return on.step(selected, dt) || dusk;
  }
  function step(dt: number): boolean {
    const dusk = sunrise(dt);
    spring(cam, "my", "wy", goalY(), 0.25, dt);
    spring(cam, "y", "vy", cam.my, 0.25, dt);
    spring(cam, "mx", "wx", goalX(), 0.3, dt);
    spring(cam, "x", "vx", cam.mx, 0.3, dt);
    // Auf langen Wegen geht der Blick kurz etwas zurück.
    spring(cam, "z", "vz", clamp((Math.abs(cam.vy) - 7) * 0.16, 0, 5), 0.3, dt);
    let busy = dusk || Math.abs(cam.vy) > 0.002 || Math.abs(cam.y - goalY()) > 0.001 || Math.abs(cam.vx) > 0.002 || Math.abs(cam.vz) > 0.002;
    for (const h of [...held]) {
      if (h.wait > 0) {
        if (!dark()) h.wait -= dt;
        busy = true;
      }
      const time = board ? (h.goal ? 0.22 : 0.15) : h.goal ? 0.3 : 0.19;
      // Auf dem Brett macht die vorige erst Platz.
      const free = !board || !held.some((x) => x !== h && x.p > CLEAR);
      spring(h, "q", "vq", h.wait > 0 ? 0 : free ? h.goal : Math.min(h.goal, h.near ? 0 : PEEK), time, dt);
      spring(h, "p", "v", h.q, time, dt);
      spring(h, "n", "vn", h.wait > 0 ? 0 : h.near, 0.14, dt);
      if (h.goal === 1 && h.p > 0.9) {
        h.rest += dt;
        h.sway = smooth(0, 2.5, h.rest) * (1 - smooth(SWAY_S - 5, SWAY_S, h.rest));
        if (h.rest < SWAY_S) busy = true;
      } else {
        h.sway *= Math.max(0, 1 - dt * 5);
        h.rest = 0;
      }
      if (!h.goal && !h.near && h.p < 0.004 && h.q < 0.004 && h.n < 0.01) {
        held.splice(held.indexOf(h), 1);
        put(h.i, true);
        stock(items[h.i].row);
        drop(h);
        busy = true;
        continue;
      }
      if (Math.abs(h.p - h.goal) > 0.0008 || Math.abs(h.v) > 0.002 || Math.abs(h.n - h.near) > 0.002) busy = true;
      pose(h);
    }
    if (passing) {
      spring(finger, "at", "v", selected, 0.09, dt);
      for (const i of [Math.floor(finger.at), Math.ceil(finger.at)]) if (items[i] && !peeks.has(i) && !held.some((h) => h.i === i)) peeks.set(i, { p: 0, v: 0 });
    }
    for (const [i, x] of peeks) {
      // Steht der Finger genau auf einer, steht nur sie vor; dazwischen gibt die eine an die nächste ab.
      const goal = passing ? clamp(1.25 - 1.25 * Math.abs(i - finger.at), 0, 1) : 0;
      spring(x, "p", "v", goal, 0.035, dt);
      const there = Math.abs(x.p - goal) < 0.0008 && Math.abs(x.v) < 0.004;
      if (there && !goal) peeks.delete(i);
      put(i, true, peeks.has(i) ? Math.max(0, x.p) : 0);
      if (!there) busy = true;
    }
    showFlanks();
    for (const s of slots) {
      if (s.blend >= 1) continue;
      s.blend = Math.min(1, s.blend + dt / BLEND_S);
      s.mesh.material.uniforms.blend.value = s.glass.material.uniforms.blend.value = s.blend;
      if (s.blend === 1) settled(s);
      busy = true;
    }
    const now = held.find((h) => h.i === selected);
    uniforms.dim.value += ((now ? smooth(0.3, 1, now.p) : 0) - uniforms.dim.value) * Math.min(1, dt * 9);
    const seek = passing && !dark() ? 1 : 0;
    if (Math.abs(uniforms.seek.value - seek) > 0.004) busy = true;
    uniforms.seek.value += (seek - uniforms.seek.value) * Math.min(1, dt * 9);
    uniforms.focus.value = cam.y - 0.1;
    if (fade(dt, (1 - 0.2 * uniforms.dim.value) * (0.12 + 0.88 * uniforms.glow.value))) busy = true;
    aimShelf();
    report(now);
    return busy;
  }
  let reported = -1;
  /** Ein Regal wird ungesehen aufgestellt. */
  let quiet = false;
  const point = new T.Vector3();
  /** Meldet, wo die Hülle steht, sobald sie fast zur Ruhe gekommen ist. */
  function report(h?: Held) {
    if (quiet) return;
    if (!h || h.goal < 0.5 || h.p < 0.7 || (flight && flight.t < FLIGHT_S * 0.7) || Math.abs(cam.y - goalY()) > 0.3) {
      if (reported >= 0) onHeld(undefined);
      reported = -1;
      return;
    }
    if (reported === h.i) return;
    reported = h.i;
    // Schon jetzt laden, dann klappt sie ohne Haken auf.
    const { case: box } = items[h.i];
    prepare(box);
    warm(items[h.i]);
    const at = (x: number, z = pullOf(items[h.i])) => (point.set(x, cam.y, z).project(camera).x * 0.5 + 0.5) * canvas.clientWidth;
    const reach = (items[h.i].case.depth / 1.32) * 0.86;
    const last = items[items.length - 1];
    const ending = last.left + last.case.width + 0.05;
    onHeld({ id: items[h.i].id, left: at(h.x - reach), right: apart === undefined ? at(h.x + reach) : at(ending, 0) });
  }

  /* ---------- Bilder zeichnen, solange sich etwas bewegt ---------- */
  let running = false;
  let last = 0;
  let calm = 0;
  function wake() {
    calm = 0;
    if (running || closed) return;
    running = true;
    last = 0;
    view.requestAnimationFrame(tick);
  }
  function tick(t: number) {
    if (closed || !(items.length || stage || cabinet) || !canvas.isConnected) return void (running = false);
    const dt = last ? Math.min(0.034, (t - last) / 1000) : 0.016;
    last = t;
    try {
      const working = !stage && !cabinet ? stream() : false;
      let busy = cabinet ? sunriseIn(cabinet, dt) : stage ? stepStage(stage, dt) : step(dt);
      if (cabinet) announce(cabinet);
      if (stepFlight(dt)) busy = true;
      paint();
      calm = working || busy ? 0 : calm + 1;
    } catch (e) {
      // Der nächste Tastendruck versucht es wieder, sonst stünde das Regal für immer still.
      running = false;
      throw e;
    }
    if (calm < 40) view.requestAnimationFrame(tick);
    else running = false;
  }

  /* ---------- Übergang ohne Schnitt ---------- */
  /**
   * Fach und Regal sind zwei Welten mit eigener Kamera. Beim Wechsel behält die Hülle in der Hand ihre Lage vor der
   * Kamera und fliegt von dort weiter; ein Foto der alten Welt liegt über der neuen und verblasst. Das Regal bleibt
   * dabei stehen, zurück geht es also ohne Aufbau.
   */
  function grab() {
    const { dim, focus, ends, rowsN, HW } = uniforms;
    return { list, items, rows, selected, stage, cabinet, exhibits, lens: `${canvas.width}x${canvas.height}`, backdrop, board, apart, seasons, murals, still, width, shelf, bodies, slots, sketches, free, held, peeks, flanks, jobs, finger: { ...finger }, cam: { ...cam }, light: [dim.value, focus.value, ends.value, rowsN.value, HW.value] as const };
  }
  type World = ReturnType<typeof grab>;
  let parked: World | undefined;
  function enter(w: World) {
    ({ list, items, rows, selected, stage, cabinet, exhibits, backdrop, board, apart, seasons, murals, still, width, shelf, bodies, slots, sketches, free, held, peeks, flanks, jobs } = w);
    Object.assign(finger, w.finger);
    Object.assign(cam, w.cam);
    const { dim, focus, ends, rowsN, HW } = uniforms;
    [dim.value, focus.value, ends.value, rowsN.value, HW.value] = w.light;
    scene.add(shelf);
    lamps(!!cabinet);
    if (items.length) learn();
  }
  /** Lässt die jetzige Welt stehen, wie sie ist, und beginnt eine leere. */
  function leave(): World {
    const old = grab();
    halt();
    day();
    scene.remove(shelf);
    [items, rows, seasons, murals, slots, free, held, jobs] = [[], [], [], [], [], [], [], []];
    [stage, cabinet, still] = [undefined, undefined, undefined];
    [shelf, peeks, flanks, sketches] = [new T.Group(), new Map(), new Map(), new Map()];
    uniforms.ends.value = null;
    return old;
  }
  function scrapWorld(old: World) {
    const now = leave();
    enter(old);
    clear();
    free.forEach(scrap);
    scene.remove(shelf);
    enter(now);
  }
  function forget() {
    finish();
    home = undefined;
    if (parked) scrapWorld(parked);
    parked = undefined;
  }
  /** Die Vitrine, aus der man in das Regal einer Konsole gefahren ist. */
  let showroom: World | undefined;
  function closeShowroom() {
    if (showroom) scrapWorld(showroom);
    showroom = undefined;
  }
  /** Das Foto der alten Welt fährt weiter mit: hinein kommt es näher, hinaus wird es kleiner. */
  const pass = (photo: T.Texture, zoom: number) => {
    start({ kind: "in", pos: new T.Vector3(), quat: new T.Quaternion(), grow: 1, groups: [], zoom }, photo);
    // Sofort, sonst wäre die Fläche ein Bild lang leer.
    paint();
    wake();
  };

  /** `home`: Lage, aus der die Hüllen kommen oder in die sie zurückgehen; `sleeve`: Schuber, aus dem die Staffeln gleiten. */
  interface Flight { kind: "in" | "gather" | "out"; t: number; pos: T.Vector3; quat: T.Quaternion; grow: number; groups: T.Object3D[]; sleeve?: T.Object3D; zoom?: number }
  let flight: Flight | undefined;
  /** Der Schuber zeigt seine Öffnung, dann gleitet jede Staffel heraus und geht an ihren Platz; zurück etwas schneller. */
  const [SHOW_S, OUT_FROM, SLIDE_S, PLACE_S, BACK_SPEED] = [0.45, 0.36, 0.48, 0.48, 1.35];
  const WALL_OF_BOX = 0.014;
  /** Zurück ins Regal, sobald die Hülle zu ist. */
  let returning = false;
  /** Lage des Schubers im Fach; dorthin kehren die Staffeln zurück. */
  let home: Pick<Flight, "pos" | "quat" | "sleeve"> | undefined;
  /** Was fliegt, wird nach allem anderen gezeichnet, über dem verblassenden Foto. */
  const ahead = new T.Scene();
  const sky = sun.clone();
  ahead.add(sky, sky.target, new T.AmbientLight("#ffffff", 1.75));
  const veil = new T.Mesh(plane, new T.ShaderMaterial({
    uniforms: { map: { value: null as T.Texture | null }, k: { value: 0 }, zoom: { value: 1 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy * 2., .9999, 1.); }",
    fragmentShader: "uniform sampler2D map; uniform float k, zoom; varying vec2 at; void main() { vec2 p = .5 + (at - .5) / zoom, e = zoom < 1. ? smoothstep(0., .08, .5 - abs(p - .5)) : vec2(1.); gl_FragColor = vec4(texture2D(map, p).rgb, k * e.x * e.y); }",
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  veil.frustumCulled = false;
  veil.renderOrder = -1;
  veil.visible = false;
  ahead.add(veil);
  function paint() {
    renderer.render(scene, camera);
    if (!flight) return;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(ahead, camera);
    renderer.autoClear = true;
  }
  /** Fotografiert, was zu sehen ist, ohne die Hülle in der Hand. */
  function freeze(without: T.Object3D[]): T.Texture {
    const were = without.map((o) => o.visible);
    without.forEach((o) => (o.visible = false));
    paint();
    const photo = new T.FramebufferTexture(canvas.width, canvas.height);
    renderer.copyFramebufferToTexture(photo);
    without.forEach((o, i) => (o.visible = were[i]));
    return photo;
  }
  /** Macht aus dem offenen Schuber wieder einen Block. */
  let closeBox: (() => void) | undefined;
  function start(f: Omit<Flight, "t">, photo?: T.Texture) {
    flight = { ...f, t: 0 };
    veil.visible = !!photo;
    veil.material.uniforms.map.value = photo ?? null;
    veil.material.uniforms.k.value = veil.material.uniforms.zoom.value = 1;
    for (const g of f.groups) ahead.add(g);
    if (f.sleeve) {
      ahead.add(f.sleeve);
      const box = parked?.held.find((h) => h.group === f.sleeve);
      if (box) closeBox = hollow(box, parked!.items[box.i].case, parked!.items[box.i].tall);
    }
  }
  function finish() {
    if (!flight) return;
    stage?.aloft(0);
    const { groups, sleeve } = flight;
    flight = undefined;
    // Was inzwischen weggelegt wurde, hängt nirgends mehr.
    closeBox?.();
    closeBox = undefined;
    for (const g of groups) {
      g.scale.setScalar(1);
      g.visible = true;
      if (g.parent === ahead) shelf.add(g);
    }
    if (sleeve?.parent === ahead) {
      sleeve.scale.setScalar(1);
      (parked?.shelf ?? shelf).add(sleeve);
    }
    veil.material.uniforms.map.value?.dispose();
    veil.material.uniforms.map.value = null;
    veil.visible = false;
  }
  const HAND = new T.Matrix4();
  /** Lage der Hülle vor der Kamera. */
  const inHand = (o: T.Object3D) => {
    o.updateWorldMatrix(true, false);
    return HAND.copy(camera.matrixWorldInverse).multiply(o.matrixWorld).clone();
  };
  /** Dieselbe Lage vor der jetzigen Kamera. */
  function outOf(hand: T.Matrix4) {
    const [pos, quat, size] = [new T.Vector3(), new T.Quaternion(), new T.Vector3()];
    hand.clone().premultiply(camera.matrixWorld).decompose(pos, quat, size);
    return { pos, quat };
  }
  const chosen = () => held.find((h) => h.i === selected)?.group;
  function flyIn(next: Item[], at: number, options: NonNullable<Options["stage"]>) {
    const group = chosen()!;
    const { tall } = items[selected];
    const hand = inHand(group);
    const shades = held.filter((h) => h.i === selected).map((h) => h.shade);
    const photo = freeze([group, ...shades]);
    finish();
    parked = leave();
    seasons = next;
    list = next;
    backdrop = options.backdrop;
    board = false;
    measure();
    openStage(at);
    cam.z = 0;
    aimStage();
    // Staffeln kommen aus dem Schuber, sonst ist es dieselbe Hülle.
    const sleeve = next[at].label ? group : undefined;
    home = { ...outOf(hand), sleeve };
    start({ kind: "in", ...home, grow: sleeve ? 1 : tall / next[at].case.height, groups: stage!.boxes.map((b) => b.group) }, photo);
    stage!.arrive();
    wake();
  }
  /** Ob hinter dem Fach schon dieses Regal wartet. */
  const waits = (next: Item[], at: number) => !!parked && parked.selected === at && parked.list.map((x) => x.name).join("|") === next.map((x) => x.name).join("|");
  /**
   * Stellt ungesehen das Regal hinter das Fach, mit der gewählten Hülle draußen: Nach einem Spiel ging es gleich ins
   * Fach, und was gerade lief, ist unter „Zuletzt“ nach vorn gerückt. So lässt es sich trotzdem wieder einpacken.
   */
  function behind(next: Item[], at: number, options?: Options["stage"]) {
    if (!stage || flight || returning || !next[at]) return;
    const ready = waits(next, at);
    if (ready && parked!.held.some((h) => h.i === at && h.p > 0.98)) return;
    if (!ready) forget();
    const old = parked;
    const front = leave();
    quiet = true;
    if (old) enter(old);
    else {
      [board, backdrop, list] = [!!options?.board, options?.backdrop ?? (() => []), next];
      measure();
      build(next);
      selected = at;
      Object.assign(cam, { x: goalX(), mx: goalX(), y: goalY(), my: goalY(), z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0 });
      for (const r of [0, 1, -1].map((d) => items[at].row + d)) if (rows[r]) detail(mount(r), true);
    }
    passing = false;
    Object.assign(finger, { at, v: 0 });
    Object.assign(take(at), { goal: 1, near: 1 });
    for (let i = 0; i < 150; i++) step(0.03);
    const group = chosen()!;
    const hand = inHand(group);
    quiet = false;
    parked = leave();
    enter(front);
    aimStage();
    home = { ...outOf(hand), sleeve: list[selected]?.label ? group : undefined };
    wake();
  }
  /** Zurück in die Welt, die noch dasteht. */
  function land() {
    returning = false;
    if (!stage || !parked) return;
    const boxes = stage.boxes.map((b) => b.group);
    if (home?.sleeve) {
      home.sleeve.position.copy(home.pos);
      home.sleeve.quaternion.copy(home.quat);
      home.sleeve.visible = true;
    }
    const hand = inHand(home?.sleeve ?? boxes[selected]);
    const photo = freeze([...boxes, ...(home?.sleeve ? [home.sleeve] : [])]);
    const old = stage.boxes[selected].tall;
    const sleeved = !!home?.sleeve;
    finish();
    clear();
    const back = parked;
    parked = home = undefined;
    enter(back);
    aimShelf();
    // Im ungesehen aufgestellten hängt das Szenenbild noch nicht.
    if (board && !still) hang();
    reported = -1;
    const group = chosen();
    if (group) start({ kind: "out", ...outOf(hand), grow: sleeved ? 1 : old / items[selected].tall, groups: [group] }, photo);
    wake();
  }
  function mix(g: T.Object3D, f: Flight, k: number, behind = 0) {
    g.position.lerp(f.pos, k);
    g.position.z -= behind * 0.012 * k;
    g.quaternion.slerp(f.quat, k);
    g.scale.y = 1 + (f.grow - 1) * k;
  }
  /** Der Schuber ist auf einer Seite offen: fünf Pappen und innen dunkel, zur Öffnung hin heller. */
  function hollow({ group, shell, body }: Pick<Held, "group" | "shell" | "body">, { width: w, depth: d }: Item["case"], tall: number): () => void {
    const made = new T.Group();
    for (const [wide, high, deep, x, y, z] of [[w, WALL_OF_BOX, d, 0, 1, 0], [w, WALL_OF_BOX, d, 0, -1, 0], [WALL_OF_BOX, tall, d, 1, 0, 0], [WALL_OF_BOX, tall, d, -1, 0, 0], [w, tall, WALL_OF_BOX, 0, 0, 1]]) {
      const o = new T.Mesh(new RoundedBoxGeometry(wide, high, deep, 2, 0.006), body);
      o.position.set((x * (w - wide)) / 2, (y * (tall - high)) / 2, (z * (d - deep)) / 2);
      o.renderOrder = 6;
      made.add(o);
    }
    const inner = new T.BoxGeometry(w - 2 * WALL_OF_BOX - 0.004, tall - 2 * WALL_OF_BOX - 0.004, d - WALL_OF_BOX - 0.004, 1, 1, 12);
    const at = inner.attributes.position;
    inner.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: at.count * 3 }, (_, i) => [0.075, 0.066, 0.058][i % 3] * Math.exp(-4.5 * (at.getZ(Math.floor(i / 3)) / d + 0.5))), 3));
    const lining = new T.Mesh(inner, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }));
    lining.position.z = -WALL_OF_BOX / 2;
    lining.renderOrder = 6;
    made.add(lining);
    group.add(made);
    shell.visible = false;
    return () => {
      made.removeFromParent();
      for (const o of made.children as T.Mesh[]) o.geometry.dispose();
      lining.material.dispose();
      shell.visible = true;
    };
  }
  /** So lange dauert es, bis alle Staffeln aus dem Schuber an ihrem Platz sind. */
  const dealt = (n: number) => OUT_FROM + gapOf(n) * (n - 1) + SLIDE_S + PLACE_S;
  const gapOf = (n: number) => Math.min(0.12, 0.6 / Math.max(1, n - 1));
  const SHOWN = new T.Quaternion().setFromEuler(new T.Euler(0.02, -Math.PI / 2 - 0.62, 0));
  const [boxAt, boxTurn, slot, axis] = [new T.Vector3(), new T.Quaternion(), new T.Vector3(), new T.Vector3()];
  /**
   * Der Schuber dreht seine offene Seite her, eine Staffel nach der anderen gleitet heraus und dann an ihren Platz;
   * danach geht der leere Schuber nach links. `t` läuft zurück, wenn sie wieder hineinkommen.
   */
  function deal(f: Flight, t: number) {
    const o = f.sleeve!;
    const n = f.groups.length;
    const show = smoother(0, SHOW_S, t);
    const gone = dealt(n) - PLACE_S;
    const away = smooth(gone - 0.1, gone + 0.5, t);
    boxAt.copy(f.pos).lerp(slot.set(-0.95, STAGE_MIDDLE, Math.max(0.7, f.pos.z - 0.2)), show);
    boxTurn.copy(f.quat).slerp(SHOWN, show);
    o.position.copy(boxAt);
    o.position.x -= away * away * (width * 0.6 + 2.4);
    o.quaternion.copy(boxTurn);
    o.visible = away < 0.999;
    const { width: w, depth: d } = parked!.items[parked!.selected].case;
    const thick = (w - 2 * WALL_OF_BOX) / n;
    axis.set(0, 0, -1).applyQuaternion(boxTurn);
    f.groups.forEach((g, i) => {
      // Vorn im Schuber steckt die letzte: Sie kommt zuerst und geht am weitesten nach rechts, so kreuzt sich nichts.
      const rank = n - 1 - i;
      const from = OUT_FROM + rank * gapOf(n);
      const out = smoother(from, from + SLIDE_S, t);
      const placed = smoother(from + SLIDE_S * 0.8, from + SLIDE_S + PLACE_S, t);
      slot.set(w / 2 - WALL_OF_BOX - thick * (rank + 0.5), 0, 0).applyQuaternion(boxTurn).add(boxAt).addScaledVector(axis, out * d * 1.1);
      g.position.lerp(slot, 1 - placed);
      g.quaternion.slerp(boxTurn, 1 - placed);
      // Im Schuber sind sie so dünn, dass alle hineinpassen.
      const box = stage!.boxes[i];
      const free = smooth(0.35, 1, out);
      const fit = (is: number, room: number) => 1 + (Math.min(1, room / is) - 1) * (1 - free);
      g.scale.set(fit(box.wide, thick * 0.96), fit(box.tall, parked!.items[parked!.selected].tall - 3 * WALL_OF_BOX), fit(box.depth, d - 3 * WALL_OF_BOX));
      g.visible = t > SHOW_S * 0.3;
    });
  }
  /** Läuft nach dem Aufstellen und biegt die fliegenden Hüllen von ihrem Platz weg. */
  function stepFlight(dt: number): boolean {
    if (returning && stage && !flight && stage.open() < 0.04) {
      if (!home?.sleeve) land();
      else start({ kind: "gather", ...home, grow: 1, groups: stage.boxes.map((b) => b.group) });
    }
    const f = flight;
    if (!f) return returning;
    f.t += dt;
    veil.material.uniforms.k.value = 1 - smooth(0.04, 0.5, f.t);
    if (f.zoom) veil.material.uniforms.zoom.value = f.zoom ** (f.t / 0.5);
    if (f.kind === "gather") {
      stage?.aloft(smooth(0, 0.25, f.t));
      const left = dealt(f.groups.length) - f.t * BACK_SPEED;
      deal(f, Math.max(0, left));
      if (left <= 0) land();
      return true;
    }
    if (f.sleeve) {
      const long = dealt(f.groups.length);
      stage?.aloft(1 - smooth(long - 0.35, long, f.t));
      deal(f, f.t);
      if (f.t >= long + 0.25) finish();
      return true;
    }
    stage?.aloft(1 - smooth(0.25, FLIGHT_S, f.t));
    let still = true;
    f.groups.forEach((g, i) => {
      const rank = f.groups.length > 1 ? Math.min(6, Math.abs(i - selected)) : 0;
      const from = rank * 0.035;
      const k = 1 - smoother(from, from + FLIGHT_S, f.t);
      mix(g, f, k, rank);
      if (k > 0) still = false;
    });
    if (still && f.t > 0.56) finish();
    return true;
  }

  /** Breite des Regals oder des Fachs für diesen Bildschirm. */
  function measure() {
    width = exhibits.length ? CABINET_VIEW * camera.aspect * 0.985 - 0.9 : seasons.length ? STAGE_VIEW * camera.aspect * 0.985 - 0.35 : Math.max(2, frame().view * camera.aspect * 0.985 - frame().rim);
  }
  /** Passt alles an die Größe der Fläche an; `false`, wenn sie gleich geblieben ist. */
  function size(): boolean {
    const old = [canvas.width, canvas.height].join();
    const [w, h] = [canvas.clientWidth || view.innerWidth, canvas.clientHeight || view.innerHeight];
    renderer.setPixelRatio(Math.min(view.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    measure();
    return old !== [canvas.width, canvas.height].join();
  }
  /** Holt die gewählte Hülle ganz heraus. */
  function pull() {
    dawn();
    for (const h of held) h.wait = 0;
    view.clearTimeout(settle);
    passing = false;
    take(selected).goal = 1;
    wake();
  }
  /** Lässt die gewählte nur vorstehen. */
  function nudge() {
    view.clearTimeout(settle);
    passing = true;
    Object.assign(take(selected), { goal: 0, near: 1 });
    wake();
  }
  function choose(i: number) {
    dawn();
    if (returning) land();
    if (cabinet) {
      const next = clamp(i, 0, exhibits.length - 1);
      if (next !== selected) cabinet.present(false);
      selected = next;
      return wake();
    }
    if (stage) {
      selected = clamp(i, 0, stage.boxes.length - 1);
      tell();
      return wake();
    }
    if (!items.length) return;
    selected = clamp(i, 0, items.length - 1);
    for (const h of held) if (h.i !== selected) h.goal = h.near = 0;
    if (board) {
      view.clearTimeout(telling);
      telling = view.setTimeout(hang, TELL_MS);
    }
    // Am Ende des Regals gibt es nichts mehr, woran man vorbeifahren könnte.
    if (held.some((h) => h.i === selected && h.goal === 1)) return;
    view.clearTimeout(settle);
    const since = performance.now() - strode;
    strode += since;
    if (since > STRIDE_MS) {
      Object.assign(finger, { at: selected, v: 0 });
      return nudge();
    }
    settle = view.setTimeout(nudge, STRIDE_MS);
    // Aus der Ruhe und beim Wechsel des Bretts beginnt der Finger gleich an der neuen Stelle.
    if (!passing || Math.abs(finger.at - selected) > 6) Object.assign(finger, { at: selected, v: 0 });
    passing = true;
    wake();
  }
  function open(list: Item[], at: number) {
    reported = -1;
    onHeld(undefined);
    if (seasons.length) return openStage(at);
    build(list);
    if (!items.length) return;
    night = performance.now();
    uniforms.glow.value = 0;
    selected = clamp(at, 0, items.length - 1);
    Object.assign(cam, { x: goalX(), mx: goalX(), y: goalY(), my: goalY(), z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0 });
    for (const r of [0, 1, -1].map((d) => items[selected].row + d)) if (rows[r]) detail(mount(r), true);
    // Wie beim Blättern: Die erste kippt nur an, heraus kommt sie mit A.
    Object.assign(finger, { at: selected, v: 0 });
    nudge();
    for (const h of held) h.wait = TIP_S;
    learn();
    if (board) hang();
  }

  const ray = new T.Raycaster();
  return {
    canvas,
    show(next, at, options = {}) {
      if (options.carry) {
        onHeld(undefined);
        if (options.carry === "in") return flyIn(next, at, options.stage!);
        // Mitten im Hinflug geht es vom Ziel aus zurück.
        finish();
        stage!.unfold(selected, 0, 0);
        returning = true;
        return wake();
      }
      const photo = options.inside && cabinet ? freeze([]) : undefined;
      forget();
      if (photo) {
        closeShowroom();
        showroom = leave();
      } else if (!options.inside) closeShowroom();
      exhibits = [];
      board = !!options.stage?.board;
      seasons = options.stage && !board ? next : [];
      backdrop = options.stage?.backdrop ?? (() => []);
      list = next;
      size();
      open(next, at);
      if (!photo) return;
      cam.z = 2.6;
      aimShelf();
      pass(photo, 1.5);
    },
    present(on) {
      if (on) dawn();
      cabinet?.present(on);
      wake();
    },
    approach(on) {
      cabinet?.drive(on);
      wake();
    },
    async exhibit(next, at) {
      const same = (x: Exhibit[]) => JSON.stringify(x) === JSON.stringify(next);
      const back = showroom && same(showroom.exhibits) && showroom.lens === `${canvas.width}x${canvas.height}` ? showroom : undefined;
      if (back) {
        const photo = freeze([]);
        forget();
        clear();
        free.forEach(scrap);
        scene.remove(shelf);
        showroom = undefined;
        enter(back);
        choose(at);
        shown = -1;
        onHeld(undefined);
        cabinet!.drive(false, true);
        cabinet!.aim();
        return pass(photo, 0.7);
      }
      // Eine Liste statt des Regals: Die Vitrine steht noch da, wo man sie verlassen hat.
      if (cabinet && same(exhibits) && !size()) {
        choose(at);
        shown = -1;
        return cabinet.drive(false, true);
      }
      forget();
      closeShowroom();
      [list, seasons, board, exhibits] = [[], [], false, next];
      shown = -1;
      onHeld(undefined);
      size();
      await openCabinet(at);
    },
    carries(next, at, inside) {
      if (cabinet) return false;
      if (returning) land();
      if (!inside) return !!stage && waits(next, at);
      if (parked || stage) return false;
      if (passing) pull();
      return !!chosen();
    },
    behind,
    choose,
    pull: () => passing && items.length > 0 && (pull(), true),
    push() {
      if (stage || cabinet || !items.length) return;
      Object.assign(finger, { at: selected, v: 0 });
      nudge();
    },
    unfold(page) {
      if (!stage) return;
      const { depth, across, card } = stage.boxes[selected];
      // Links die offene Hülle, rechts daneben, was es zur Folge zu sagen gibt; auf breiten Bildschirmen beides zur Mitte.
      // Breite Hüllen stehen etwas weiter hinten, damit daneben noch Platz ist.
      const near = Math.min(NEAR, (STAGE_VIEW - (across + LEAST) / camera.aspect) / SLOPE);
      const wide = (STAGE_VIEW - near * SLOPE) * camera.aspect;
      const left = Math.max(card ? 0.34 : 0.16, (wide - across - SIDE) / 2);
      stage.unfold(selected, left + across - depth / 2 - wide / 2, near, page, flight ? (flight.sleeve ? dealt(stage.boxes.length) - 0.3 : 0.1) : 0);
      const px = canvas.clientWidth / wide;
      onHeld(page ? { id: selected, left: left * px, right: (left + across) * px } : { id: selected, left: 0, right: 0 });
      wake();
    },
    beside(i, dir) {
      if (cabinet) return cabinet.beside(i, dir);
      const it = items[i];
      const row = it && rows[it.row + dir];
      if (!row) return undefined;
      let best = row.from;
      for (let k = row.from; k <= row.to; k++) if (Math.abs(items[k].x - it.x) < Math.abs(items[best].x - it.x)) best = k;
      return best;
    },
    hit(x, y) {
      ray.setFromCamera(new T.Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2), camera);
      if (cabinet) return cabinet.hit(ray);
      if (stage) {
        const boxes = stage.boxes.map((b) => b.group);
        const found = ray.intersectObjects(boxes)[0]?.object.parent;
        return found ? boxes.indexOf(found as T.Group) : undefined;
      }
      const now = held.find((h) => h.i === selected);
      if (now && ray.intersectObject(now.shell).length) return selected;
      return ray.intersectObject(bodies)[0]?.instanceId;
    },
    resize() {
      const other = size();
      if (cabinet && other) {
        shown = -1;
        return void openCabinet(selected);
      }
      if (!other || !list.length) return wake();
      forget();
      open(list, selected);
    },
    get lost() {
      return gone();
    },
    dispose() {
      closed = true;
      forget();
      closeShowroom();
      view.clearTimeout(settle);
      clear();
      view.clearTimeout(warming);
      warmed.forEach((f) => f());
      free.forEach(scrap);
      spare.forEach((x) => x.texture.dispose());
      view.clearTimeout(studying);
      memory.dispose();
      light.dispose();
      shadow.dispose();
      plane.dispose();
      box.dispose();
      rounded.dispose();
      grained?.dispose();
      sparkle?.dispose();
      for (const m of models.values()) void m.then(({ body, prints }) => [body, ...prints.map((p) => p.shape)].forEach((x) => x.dispose()), () => undefined);
      pictures.clear();
      renderer.dispose();
      // Der Speicher der Grafikkarte gehört danach wieder dem Spiel.
      renderer.forceContextLoss();
    },
  };
}
