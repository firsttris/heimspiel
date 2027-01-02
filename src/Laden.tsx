// biome-ignore-all lint/correctness/useJsxKeyInIterable: Zeilen als [Zeitpunkt, Inhalt]; den Schlüssel bekommt erst die Zeile drumherum
// Der Bildschirm, solange etwas startet: Statt Steams Zeichen geht ein alter Röhrenfernseher an und zeigt, was zum
// Gestarteten passt. Was Steam sonst dort tut (Tasten, Abbrechen mit B, Weggehen, sobald das Spiel da ist), bleibt.
import { Router } from "@decky/ui";
import { type ReactElement, type ReactNode, cloneElement, isValidElement, useEffect, useRef, useState } from "react";

import { Fallback } from "./common";
import { mediaBase } from "./konsolen";
import { BRANDS, type Brand, brandOf } from "./marken";
import { started } from "./start";
import { ROM_LAUNCHER, launched } from "./steam";
import { watchStarts } from "./vorhang";

type El = ReactElement<any>;
type Kind = "modul" | "gameboy" | "halle" | "disc" | "pc" | "video" | "tv";

const DISCS = /^(3do|dreamcast|gc|ps[2345x]|psp|saturn|segacd|megacd|wii|wiiu|pcfx|neogeocd|xbox)/;
const HALLS = /^(mame|arcade|consolearcade|fbneo|fba|neogeo$|cps|naomi|atomiswave|model[23])/;
const PCS = /^(dos|pc|windows|scummvm|amiga|c64)$/;

interface Start {
  kind: Kind;
  title: string;
  sub?: string;
  cover?: string;
  channel?: number;
}

/** Ganz am Anfang kennt Steam das Laufende noch nicht; dann gilt, was wir zuletzt gestartet haben. */
const running = () => Router.MainRunningApp ?? launched.app;

function current(): Start {
  const app = running();
  const own = !app || app.display_name === ROM_LAUNCHER;
  if (!own || !started.page) return { kind: own ? "modul" : "pc", title: own ? "Heimspiel" : app.display_name };
  const [title, ...rest] = (started.name ?? "").split("  ·  ");
  const base = { title, sub: rest.join("  "), cover: started.cover, channel: started.channel };
  if (started.page === "tv") return { ...base, kind: "tv" };
  if (started.page !== "rom") return { ...base, kind: "video" };
  const system = started.system ?? "";
  const kind = /^(gb|sgb)$/.test(system) ? "gameboy" : HALLS.test(system) ? "halle" : PCS.test(system) ? "pc" : DISCS.test(system) ? "disc" : "modul";
  return { ...base, kind };
}

/** Ein Punkt der Pixelbilder: 144 davon füllen die Höhe. */
const css = (fonts: string) => `
${fonts}
.hsl { --u: calc(100vh / 144); position: absolute; inset: 0; background: #050506; color: #fff; overflow: hidden; }
.hsl * { box-sizing: border-box; }
/* Wie der Vorhang im Browser (browser/stil.css): So geht ein Bild ins andere über. */
.hsl-brand { position: absolute; inset: 0; display: grid; place-items: center; background: #0b0b0d; animation: hsl-line 0.3s both; }
.hsl-brand svg { width: 19.8vh; height: 17.6vh; }
.hsl-brand b { font: 700 7.8vh/1 "Red Hat Display", "Noto Sans", sans-serif; letter-spacing: -0.03em; }
.hsl-tube { position: absolute; inset: 1.6vh 1.8vh; border-radius: 7vh / 9vh; overflow: hidden; background: #020203; box-shadow: 0 0 0 0.5vh #101012, 0 0 9vh #7896ff21; }
.hsl-tube > div, .hsl canvas { position: absolute; inset: 0; }
.hsl canvas { width: 100%; height: 100%; image-rendering: pixelated; }
.hsl-lines { background: repeating-linear-gradient(0deg, #00000057 0 0.18vh, transparent 0.22vh 0.48vh, #00000057 0.52vh), repeating-linear-gradient(90deg, #ff00000b 0 0.16vh, #00ff0009 0.16vh 0.32vh, #0000ff0d 0.32vh 0.48vh); }
.hsl-glass { border-radius: inherit; background: radial-gradient(ellipse at 50% 50%, transparent 52%, #0000009e 100%), radial-gradient(ellipse 60% 34% at 30% 3%, #ffffff17, transparent); box-shadow: inset 0 0 14vh #000000bf; }
.hsl-pic { overflow: hidden; animation: hsl-on 0.62s linear both; }
.hsl .hsl-beam { position: absolute; inset: 0; background: #fff; animation: hsl-beam 0.62s linear both; }
@keyframes hsl-on { 0% { transform: scale(0, 0.006); } 34% { transform: scale(0.8, 0.006); } 48% { transform: scale(0.96, 0.006); } 100% { transform: none; animation-timing-function: ease-out; } }
@keyframes hsl-beam { 0%, 50% { opacity: 1; } 75% { opacity: 0.4; } 100% { opacity: 0; } }
.hsl-mid { position: absolute; left: 6%; right: 6%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.hsl-px { font-family: hsl-px, monospace; font-size: calc(8 * var(--u)); line-height: 1.4; -webkit-font-smoothing: none; text-transform: uppercase; }
.hsl-px.hsl-long { font-size: calc(6 * var(--u)); }
.hsl-dos { font-family: hsl-dos, monospace; line-height: 1.12; text-shadow: 0 0 1.2vh currentColor; }
.hsl-bar { display: flex; gap: var(--u); padding: calc(2 * var(--u)); border: var(--u) solid currentColor; }
.hsl-bar i { width: calc(6 * var(--u)); height: calc(6 * var(--u)); background: currentColor; animation: hsl-block 1ms both; }
.hsl-bar i:last-child { animation: hsl-block 1ms both, hsl-blink 1s steps(1) 22s infinite; }
@keyframes hsl-block { from { opacity: 0.13; } to { opacity: 1; } }
@keyframes hsl-blink { 0% { opacity: 1; } 50% { opacity: 0.1; } }
.hsl-play { display: inline-block; width: 5vh; height: 5.6vh; margin-left: 1.5vh; background: currentColor; clip-path: polygon(0 0, 100% 50%, 0 100%); animation: hsl-blink 1s steps(1) infinite; }
.hsl-blink { animation: hsl-blink 1s steps(1) infinite; }
.hsl-disc { width: 44vh; height: 44vh; border-radius: 50%; box-shadow: 0 0 0 0.4vh #dfe3ee, 0 0 8vh #96aaff59; animation: hsl-spin 2.4s cubic-bezier(0.5, 0, 0.75, 0.62) both, hsl-spin 0.8s linear 2.4s infinite;
  background: radial-gradient(circle, #05060f 0 7%, #b9bfd0 7.4% 8.4%, #6d7387 8.6% 17%, #d9deea 17.4% 18.2%, transparent 18.6%), repeating-radial-gradient(circle, #0000001a 0 0.15vh, transparent 0.15vh 0.5vh),
    conic-gradient(#aeb4c8, #f6f8ff 8%, #9aa2ba 15%, #7fd0d8 21%, #c3a4ee 26%, #e6a6b4 30%, #8c93aa 37%, #aeb4c8 50%, #f6f8ff 58%, #9aa2ba 65%, #8fe0b0 71%, #e9d88c 76%, #e09a80 80%, #8c93aa 87%, #aeb4c8); }
@keyframes hsl-spin { from { transform: none; } to { transform: rotate(360deg); } }
.hsl-line { animation: hsl-line 1ms both; white-space: pre; }
@keyframes hsl-line { from { opacity: 0; } to { opacity: 1; } }
.hsl canvas.hsl-snow { inset: -25%; width: 150%; height: 150%; animation: hsl-snow 0.5s steps(1) infinite; }
@keyframes hsl-snow { 0% { transform: translate(3%, -7%); } 14% { transform: translate(-9%, 5%) scaleX(-1); } 28% { transform: translate(11%, 9%); } 42% { transform: translate(-4%, -11%) scaleY(-1); } 57% { transform: translate(8%, 2%) scaleX(-1); } 71% { transform: translate(-12%, -3%); } 85% { transform: translate(1%, 12%) scale(-1); } }
.hsl-roll { height: 16%; background: linear-gradient(transparent, #ffffff26, transparent); animation: hsl-roll 3.2s linear infinite; }
@keyframes hsl-roll { from { transform: translateY(-100%); } to { transform: translateY(640%); } }
`;

const WIDTH = 256;
const HEIGHT = 144;
type Pen = (color: string, x: number, y: number, w: number, h: number) => void;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number) => BAYER[(y % 4) * 4 + (x % 4)] / 16;

/** Sterne, Abendrot und ein Gitter bis zum Horizont. */
function night(g: CanvasRenderingContext2D, pen: Pen) {
  const sky = ["#0a0a24", "#12103a", "#1e1450", "#34185e", "#561c5c", "#86264a"];
  for (let y = 0; y < 92; y++)
    for (let x = 0; x < WIDTH; x++) {
      const step = (y / 92) * 5;
      pen(sky[Math.floor(step) + (step % 1 > dither(x, y) ? 1 : 0)], x, y, 1, 1);
    }
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 55; i++) pen(random() > 0.6 ? "#fff" : "#8d8ad0", Math.floor(random() * WIDTH), Math.floor(random() * 70), 1, 1);
  pen("#0a0a24", 0, 92, WIDTH, 52);
  for (let i = 0; i < 7; i++) pen("#3b2a86", 0, 92 + Math.round(i * i * 1.1 + i), WIDTH, 1);
  g.fillStyle = "#3b2a86";
  for (let i = -14; i <= 14; i++) for (let y = 92; y < HEIGHT; y++) g.fillRect(Math.round(128 + i * (5 + (y - 92) * 0.55)), y, 1, 1);
}

function cartridge(pen: Pen) {
  pen("#15131c", 93, 17, 70, 66);
  pen("#8e8c9a", 94, 18, 68, 64);
  pen("#b6b4c2", 94, 18, 68, 2);
  pen("#b6b4c2", 94, 18, 2, 64);
  pen("#5f5d6c", 160, 20, 2, 62);
  for (let i = 0; i < 4; i++) for (const x of [97, 153]) pen("#5f5d6c", x, 60 + i * 5, 6, 2);
  pen("#15131c", 106, 24, 44, 46);
  pen("#5f5d6c", 104, 74, 48, 8);
  for (let i = 0; i < 11; i++) pen("#ffd23e", 107 + i * 4, 76, 2, 6);
}

function handheld(pen: Pen) {
  pen("#9bbc0f", 0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += 16)
    for (const y of [0, 128]) {
      pen("#306230", x, y, 16, 16);
      pen("#8bac0f", x + 1, y + 1, 14, 6);
      pen("#8bac0f", x + 1, y + 9, 6, 6);
      pen("#8bac0f", x + 9, y + 9, 6, 6);
    }
  pen("#0f380f", 102, 20, 52, 58);
  pen("#8bac0f", 104, 22, 48, 54);
  pen("#306230", 104, 22, 48, 7);
  for (let i = 0; i < 4; i++) pen("#0f380f", 111, 23 + i * 2, 34, 1);
  pen("#0f380f", 108, 32, 40, 36);
  for (let i = 0; i < 4; i++) pen("#0f380f", 125 + i, 70 + i, 7 - i * 2, 1);
}

const GREENS = [
  [15, 56, 15],
  [48, 98, 48],
  [139, 172, 15],
  [155, 188, 15],
];
/** Das Cover grob gerastert: in wenigen Farben, auf dem Game Boy in seinen vier Grüntönen. */
function sticker(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, green: boolean) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  g.imageSmoothingQuality = "high";
  g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 3, sw, sh, x, y, w, h);
  const data = g.getImageData(x, y, w, h);
  const d = data.data;
  const light = (i: number) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  let [low, high] = [255, 0];
  for (let i = 0; i < d.length; i += 4) (low = Math.min(low, light(i))), (high = Math.max(high, light(i)));
  for (let i = 0; i < d.length; i += 4) {
    const at = dither((i / 4) % w, Math.floor(i / 4 / w));
    if (green) {
      const level = ((light(i) - low) / Math.max(1, high - low)) * 3;
      d.set(GREENS[Math.min(3, Math.floor(level) + (level % 1 > at ? 1 : 0))], i);
    } else {
      for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, Math.floor(d[i + c] / 51 + at * 0.99) * 51);
    }
  }
  g.putImageData(data, x, y);
}

function Picture({ kind, cover }: { kind: "modul" | "gameboy" | "halle"; cover?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d", { willReadFrequently: true });
    if (!g) return;
    const pen: Pen = (color, x, y, w, h) => ((g.fillStyle = color), g.fillRect(x, y, w, h));
    const box: [number, number, number, number] = kind === "gameboy" ? [110, 34, 36, 32] : kind === "halle" ? [92, 12, 72, 72] : [107, 25, 42, 44];
    if (kind === "gameboy") handheld(pen);
    else night(g, pen);
    if (kind === "modul") cartridge(pen);
    // Ohne Cover: Sonne über dem Meer.
    const [x, y, w, h] = box;
    if (kind === "halle") pen("#ffd23e", x - 2, y - 2, w + 4, h + 4);
    const tones = kind === "gameboy" ? ["#8bac0f", "#9bbc0f", "#306230"] : ["#d9481c", "#ffd23e", "#3a1030"];
    pen(tones[0], x, y, w, h);
    pen(tones[1], x + (w >> 1) - 7, y + 6, 14, 14);
    pen(tones[2], x, y + Math.round(h * 0.6), w, h - Math.round(h * 0.6));
    if (!cover) return;
    let gone = false;
    const img = new Image();
    img.onload = () => {
      if (!gone) sticker(g, img, x, y, w, h, kind === "gameboy");
    };
    img.src = cover;
    return () => void (gone = true);
  }, [kind, cover]);
  return <canvas ref={ref} width={WIDTH} height={HEIGHT} />;
}

const BLOCKS = 16;
/** Wie weit es ist, weiß Steam nicht: Die Klötzchen werden langsamer, das letzte blinkt. */
const Bar = () => (
  <div className="hsl-bar">
    {Array.from({ length: BLOCKS }, (_, i) => (
      <i key={i} style={{ animationDelay: `${0.7 + i ** 1.7 * 0.21}s` }} />
    ))}
  </div>
);
const Title = ({ children, style }: { children: string; style: object }) => (
  <div className={`hsl-mid hsl-px ${children.length > 44 ? "hsl-long" : ""}`} style={style}>
    {children}
  </div>
);

function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const { width, height } = g.canvas;
    const data = g.createImageData(width, height);
    const points = new Uint32Array(data.data.buffer);
    for (let i = 0; i < points.length; i++) {
      const v = Math.floor(Math.random() * Math.random() * 235);
      points[i] = 0xff000000 | (v << 16) | (v << 8) | v;
    }
    g.putImageData(data, 0, 0);
  }, []);
  return (
    <>
      <canvas ref={ref} className="hsl-snow" width={375} height={422} />
      <div className="hsl-roll" />
    </>
  );
}

const MEMORY = 65536;
function Memory() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= MEMORY) return;
    const timer = window.setTimeout(() => setN(Math.min(MEMORY, n + 4096)), 55);
    return () => window.clearTimeout(timer);
  }, [n]);
  return <>{`SPEICHERTEST   : ${String(n).padStart(5)}K${n >= MEMORY ? " OK" : ""}`}</>;
}

/** Dateinamen hatten damals acht Zeichen. */
function exe(title: string) {
  const plain =
    title
      .toUpperCase()
      .replace(/Ä/g, "AE")
      .replace(/Ö/g, "OE")
      .replace(/Ü/g, "UE")
      .normalize("NFD")
      .replace(/[^A-Z0-9]/g, "") || "SPIEL";
  return `${plain.length > 8 ? `${plain.slice(0, 6)}~1` : plain}.EXE`;
}

function Typed({ text, delay }: { text: string; delay: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) return;
    const timer = window.setTimeout(() => setN(n + 1), n ? 75 : delay);
    return () => window.clearTimeout(timer);
  }, [n, text, delay]);
  return <>{text.slice(0, n)}</>;
}

function Pc({ title }: { title: string }) {
  const lines: [number, ReactNode][] = [
    [0.5, <span style={{ color: "#ff8a3a" }}>HEIMSPIEL BIOS v1.0</span>],
    [0.5, `Copyright (C) 1996-${new Date().getFullYear()}`],
    [0.5, " "],
    [0.7, "HAUPTPROZESSOR : 486DX2-66"],
    [0.8, <Memory />],
    [0.8, " "],
    [1.9, "Laufwerk A: ... 1.44 MB"],
    [2.3, "Laufwerk D: ... CD-ROM gefunden"],
    [2.3, " "],
    [2.8, <span style={{ color: "#fff" }}>Heimspiel-DOS wird gestartet ...</span>],
    [2.8, " "],
    [3.2, <>{"C:\\>D:"}</>],
    [
      3.4,
      <>
        {"D:\\>"}
        <Typed text={exe(title)} delay={3600} />
        <span className="hsl-blink">_</span>
      </>,
    ],
  ];
  return (
    <div className="hsl-dos" style={{ position: "absolute", inset: 0, padding: "8vh 9vh", fontSize: "5.2vh", color: "#cfcfcf", background: "#050505" }}>
      {lines.map(([at, line], i) => (
        <div key={i} className="hsl-line" style={{ animationDelay: `${at}s` }}>
          {line}
        </div>
      ))}
    </div>
  );
}

const at = (style: object) => ({ position: "absolute", ...style }) as const;
function Video({ title, sub }: Start) {
  return (
    <div className="hsl-dos" style={{ position: "absolute", inset: 0, background: "linear-gradient(#1226c4, #0a17a0)", fontSize: "8vh" }}>
      <div style={at({ left: "11vh", top: "9vh" })}>
        PLAY <i className="hsl-play" />
      </div>
      <div style={at({ right: "11vh", top: "9vh" })}>DVD</div>
      <div className="hsl-mid" style={{ top: "24%", bottom: "24%", gap: "2vh" }}>
        <div style={{ fontSize: title.length > 26 ? "9vh" : "12vh", lineHeight: 1, textTransform: "uppercase" }}>{title}</div>
        {sub && <div style={{ fontSize: "6.4vh", color: "#c8d2ff", textTransform: "uppercase" }}>{sub}</div>}
      </div>
      <div style={at({ left: "11vh", bottom: "9vh", whiteSpace: "pre" })}>{"TITEL 01  KAPITEL 01"}</div>
      <div style={at({ right: "11vh", bottom: "9vh" })}>0:00:00</div>
    </div>
  );
}

function Screen(s: Start) {
  switch (s.kind) {
    case "tv":
      return (
        <>
          <Snow />
          <div className="hsl-dos" style={at({ right: "11vh", top: "7vh", color: "#3dff5a", display: "flex", flexDirection: "column", alignItems: "flex-end" })}>
            {s.channel && <div style={{ fontSize: "22vh", lineHeight: 0.9, WebkitTextStroke: "0.3vh #3dff5a" }}>{s.channel}</div>}
            <div style={{ fontSize: "9vh", background: "#000", padding: "0 1.5vh" }}>{s.title}</div>
          </div>
        </>
      );
    case "video":
      return <Video {...s} />;
    case "pc":
      return <Pc title={s.title} />;
    case "disc":
      return (
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 50% 42%, #1b1d3a, #05060f 65%)" }}>
          <div className="hsl-mid" style={{ top: "14%" }}>
            <div className="hsl-disc" />
          </div>
          <Title style={{ top: "66%", height: "14%", fontSize: "4.6vh" }}>{s.title}</Title>
          <div className="hsl-mid hsl-px" style={{ top: "83%", fontSize: "2.6vh", color: "#8f9bd8" }}>
            <span>
              Disc wird gelesen <span className="hsl-blink">...</span>
            </span>
          </div>
        </div>
      );
    default:
      return (
        <>
          <Picture kind={s.kind} cover={s.cover} />
          <Title style={s.kind === "gameboy" ? { top: "56%", height: "16%", color: "#0f380f" } : { top: "62%", height: "17%", color: "#ffd23e", textShadow: "0 var(--u) #b03a12" }}>{s.title}</Title>
          <div className="hsl-mid hsl-px" style={{ top: s.kind === "gameboy" ? "74%" : "81%", color: s.kind === "gameboy" ? "#0f380f" : "#ff6a1f" }}>
            {s.kind === "halle" ? <span className="hsl-blink">Insert Coin</span> : <Bar />}
          </div>
        </>
      );
  }
}

let fonts = "";
const Logo = ({ brand }: { brand: Brand }) => (
  <div className="hsl-brand" style={{ color: BRANDS[brand].color }}>
    {BRANDS[brand].logo}
  </div>
);

function Laden() {
  const brand = brandOf(running()?.display_name ?? "");
  if (brand)
    return (
      <div className="hsl">
        <style>{css(fonts)}</style>
        <Logo brand={brand} />
      </div>
    );
  const start = current();
  return (
    <div className="hsl">
      <style>{css(fonts)}</style>
      <div className="hsl-tube">
        <div className="hsl-pic">
          <Screen {...start} />
          <div className="hsl-beam" />
        </div>
        <div className="hsl-lines" />
        <div className="hsl-glass" />
      </div>
    </div>
  );
}

/** Liegt über allem, wo Steam selbst kein Ladebild zeigt. */
export function Vorhang() {
  const [on, setOn] = useState(false);
  useEffect(() => watchStarts(setOn), []);
  if (!on) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999 }}>
      <Fallback fallback={null}>
        <Laden />
      </Fallback>
    </div>
  );
}

/** Steams Bauteile laufen weiter wie immer, nur das Zeichen darin wird ersetzt. Je Bauteil gibt es eine Hülle. */
const wrapped = new Map<unknown, (props: any) => ReactNode>();
function rewrap(el: El, change: (out: El) => ReactNode): El {
  const inner = typeof el.type === "function" ? el.type : (el.type as any)?.type;
  if (typeof inner !== "function") return el;
  let Outer = wrapped.get(inner);
  if (!Outer) {
    // biome-ignore lint/correctness/noComponentHookFactories: eine Hülle je Steam-Bauteil, gemerkt in `wrapped`
    Outer = (props) => {
      const out = inner(props);
      return isValidElement(out) ? change(out as El) : out;
    };
    wrapped.set(inner, Outer);
  }
  return <Outer key={el.key} {...el.props} />;
}

const throbber = (out: El) =>
  isValidElement(out.props.children)
    ? cloneElement(
        out,
        {},
        <Fallback fallback={out.props.children}>
          <Laden />
        </Fallback>,
      )
    : out;
/** Dieselbe Seite zeigt auch anderes; nur Steams Ladebild kennt `bDoneLoading`. */
const loading = (out: El) => ("bDoneLoading" in out.props ? rewrap(out, throbber) : out);

/** Der Inhalt von Steams Seite /apprunning. */
export const loadingScreen = (original: ReactNode): ReactNode => {
  const holder = original as El;
  const page = holder?.props?.children;
  return isValidElement(page) ? cloneElement(holder, {}, rewrap(page as El, loading)) : original;
};

export async function startLaden() {
  try {
    const base = `${await mediaBase()}/regal/schriften`;
    fonts = [
      ["hsl-px", "press-start-2p"],
      ["hsl-dos", "vt323"],
    ]
      .map(([name, file]) => `@font-face { font-family: ${name}; src: url(${base}/${file}.woff2); font-display: block; }`)
      .join("\n");
  } catch (e) {
    console.error("[heimspiel] Schriften des Ladebilds", e);
  }
}
