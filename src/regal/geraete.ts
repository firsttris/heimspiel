// Alles, was in die Hand kommt und keine Hülle ist: Module, Konsolen, Player, und das Innere der Hüllen. Jedes Netz lädt nur einmal.
import * as T from "three";

import type { Device } from "./dock";
import { loadPhoto, loadShot } from "./geraet";
import type { Light } from "./light";
import { type Model, drawing, loadModel } from "./modelle";
import { type Ctx, type Picture, glare, sticker } from "./print";
import type { Cartridge, Inside, Kind } from "./unfold";
import { grainMap, plastic } from "./vitrine";

/** Die Geräte aus tools/regal/geraet.py. */
const PHOTOS = new Set(["dvd", "bluray", "uhd", "pc"]);
/** Konsolen, von denen es ein Foto aus tools/regal/konsolenfoto.py gibt. */
const SHOTS = new Set("n64 snes genesis mastersystem sega32x gb gbc gba gamegear dos nes psx saturn dreamcast gc segacd ps2 3do wii wiiu ps3 psp switch switch2 nds n3ds".split(" "));
/** So nah vor der Kamera bekommt ein Modul weniger Licht als eine Konsole in der Vitrine. */
const CLOSE_UP = 0.66;
/** Breite des Aufklebers auf einem Modul. */
const LABEL_PX = 1024;

interface Tools {
  view: Window & typeof globalThis;
  base: string;
  light: Light;
  context: (w: number, h: number) => Ctx;
  colored: (g: Ctx) => T.CanvasTexture;
  picture: (urls: string[]) => Promise<Picture | undefined>;
  wake: () => void;
  closed: () => boolean;
}

export function createThings({ view, base, light, context, colored, picture, wake, closed }: Tools) {
  /** Das Innere der Hüllen wird erst geladen, wenn man in eine Serie hineinsieht. */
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
      if (gone || closed()) {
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
      group,
      ready,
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
    const made = solid(
      `konsole-${name}`,
      0.5,
      512,
      (p, g) => () => {
        const ink = drawing(name, p);
        if (ink && (!ink.needs || picked)) ink.draw(g, g.canvas.width, g.canvas.height, picked);
      },
      SHOTS.has(name) ? name : undefined,
    );
    if (logo)
      void picture([logo]).then((p) => {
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
      if (gone || closed()) {
        photo?.dispose();
        return m.size;
      }
      if (photo) owned.push(photo);
      const skin = photo?.still ?? plastic(light, (grained ??= grainMap()), m.half, glow, bumps);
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
        return [
          () => {
            draw();
            map.needsUpdate = true;
          },
        ];
      });
      paint = () => jobs.forEach((f) => f());
      paint();
      wake();
      return m.size;
    });
    ready.catch((e: unknown) => console.error("[heimspiel] Modul", e));
    return {
      group,
      ready,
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
  return {
    inside,
    model,
    module,
    device,
    dispose() {
      grained?.dispose();
      for (const m of models.values())
        void m.then(
          ({ body, prints }) => [body, ...prints.map((p) => p.shape)].forEach((x) => x.dispose()),
          () => undefined,
        );
    },
  };
}
