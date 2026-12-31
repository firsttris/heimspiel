// Die Konsolen der Vitrine: Modelle aus tools/regal/konsole.py und was auf ihnen gedruckt steht.
import * as T from "three";

import type { Ctx, Picture } from "./print";

/** `half`: So viel ist ein voller Ausschlag der Eckpunkte; `prints`: leere Felder für Aufdrucke. */
interface Head { points: number; faces: number; half: number; size: [number, number, number]; prints: { name: string; points: number; faces: number; ratio: number }[] }
export interface Model { body: T.BufferGeometry; half: number; size: [number, number, number]; prints: { name: string; shape: T.BufferGeometry; ratio: number }[] }

export async function loadModel(view: Window & typeof globalThis, url: string): Promise<Model> {
  const answer = await view.fetch(url);
  if (!answer.ok || !answer.body) throw new Error(`${url} fehlt`);
  const file = await new view.Response(answer.body.pipeThrough(new view.DecompressionStream("gzip"))).arrayBuffer();
  const long = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Head;
  let at = 4 + long;
  const next = <A>(Kind: new (b: ArrayBuffer, o: number, n: number) => A, bytes: number, n: number) => {
    const a = new Kind(file, at, n);
    at += bytes * n;
    return a;
  };
  const body = new T.BufferGeometry();
  const n = head.points * 4;
  body.setAttribute("position", new T.BufferAttribute(next(Int16Array, 2, n), 4, true));
  body.setAttribute("normal", new T.BufferAttribute(next(Int8Array, 1, n), 4, true));
  body.setAttribute("tint", new T.BufferAttribute(next(Uint8Array, 1, n), 4, true));
  body.setAttribute("skin", new T.BufferAttribute(next(Uint8Array, 1, n), 4, true));
  body.setIndex(new T.BufferAttribute(next(Uint32Array, 4, head.faces * 3), 1));
  // Die Eckpunkte stehen als Bruchteile da; Three.js rechnet die Hülle selbst falsch aus vier Werten.
  body.boundingSphere = new T.Sphere(new T.Vector3(0, 0.2, 0), 1.5);
  const prints = head.prints.map((p) => {
    const mixed = new T.InterleavedBuffer(next(Float32Array, 4, p.points * 8), 8);
    const shape = new T.BufferGeometry();
    shape.setAttribute("position", new T.InterleavedBufferAttribute(mixed, 3, 0));
    shape.setAttribute("normal", new T.InterleavedBufferAttribute(mixed, 3, 3));
    shape.setAttribute("uv", new T.InterleavedBufferAttribute(mixed, 2, 6));
    shape.setIndex(new T.BufferAttribute(next(Uint32Array, 4, p.faces * 3), 1));
    return { name: p.name, shape, ratio: p.ratio };
  });
  return { body, half: head.half, size: head.size, prints };
}

type Draw = (g: Ctx, w: number, h: number, logo?: Picture) => void;
const word = (text: string, color: string, font = "italic 600", size = 0.86): Draw => (g, w, h) => {
  g.font = `${font} ${h * size}px "Barlow Condensed", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.letterSpacing = `${h * 0.08}px`;
  g.fillStyle = color;
  g.fillText(text, w / 2, h * 0.54);
};
/** Der Schriftzug kommt aus dem ES-DE-Theme des Geräts und wird nur umgefärbt; ohne Theme bleibt das Feld leer. */
const logo = (color: (g: Ctx, w: number, h: number) => string | CanvasGradient): Draw => (g, w, h, picture) => {
  if (!picture) return;
  const k = Math.min(w / picture.width, h / picture.height);
  g.drawImage(picture, (w - picture.width * k) / 2, (h - picture.height * k) / 2, picture.width * k, picture.height * k);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color(g, w, h);
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
};
const dots: Draw = (g, w, h) => {
  for (const [x, y, color] of [[0.5, 0.2, "#2f63c4"], [0.8, 0.5, "#c8322f"], [0.2, 0.5, "#1f9a57"], [0.5, 0.8, "#e0aa1c"]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(w * x, h * y, w * 0.145, h * 0.15, -0.35, 0, 7);
    g.fill();
  }
};
const power: Draw = (g, w, h) => {
  g.strokeStyle = "#35b98d";
  g.lineWidth = w * 0.09;
  g.lineCap = "round";
  g.beginPath();
  g.arc(w / 2, h * 0.55, w * 0.3, -1.05, 4.19);
  g.moveTo(w / 2, h * 0.12);
  g.lineTo(w / 2, h * 0.5);
  g.stroke();
};
const eject: Draw = (g, w, h) => {
  g.strokeStyle = "#5b7df0";
  g.lineWidth = w * 0.07;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(w * 0.2, h * 0.58);
  g.lineTo(w * 0.5, h * 0.2);
  g.lineTo(w * 0.8, h * 0.58);
  g.closePath();
  g.rect(w * 0.2, h * 0.7, w * 0.6, h * 0.12);
  g.stroke();
};
export const DRAWN: Record<string, Record<string, Draw>> = {
  snes: {
    logo: logo(() => "#3b3d46"), dots, power: word("POWER", "#d5d6da"), reset: word("RESET", "#d5d6da"), eject: word("EJECT", "#a9acb4"),
    one: word("1", "#8b8983", "600"), two: word("2", "#8b8983", "600"),
  },
  n64: { logo: logo(() => "#e9e9ec") },
  ps2: {
    logo: logo((g, _, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, "#4b4fd0");
      f.addColorStop(1, "#3ba6dc");
      return f;
    }),
    power, eject,
  },
};
