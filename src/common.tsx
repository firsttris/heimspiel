import { Focusable } from "@decky/ui";
import { Component, ReactNode, useEffect, useRef, useState } from "react";

export const FOCUSED = "hs-focused";

/** Stürzt eine Seite ab, erscheint die von Steam. */
export class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("[heimspiel] abgestürzt, zeige Steams Seite", e);
    // Danach sieht die nächtliche Pflege, ob eine neue Fassung taugt.
    if (window.heimspiel) window.heimspiel.error = String(e).slice(0, 200);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Probiert die Bildadressen der Reihe nach durch. */
/** `wait` steht da, bis das Bild geladen ist. */
export function Art({ urls, className, fallback, wait }: { urls: string[]; className?: string; fallback?: ReactNode; wait?: ReactNode }) {
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  const key = urls.join("|");
  useEffect(() => setI(0), [key]);
  if (i >= urls.length) return <>{fallback ?? null}</>;
  return (
    <>
      {!ready && wait}
      <img className={className} src={urls[i]} loading="lazy" decoding="async" draggable={false} onLoad={() => setReady(true)} onError={() => setI(i + 1)} />
    </>
  );
}

/** Die Farben eines Bildes, groß und weich über die ganze Seite. Winzig gezeichnet statt mit Filter verwischt: kostet beim Zeichnen nichts. */
export function Glow({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const view = canvas.current?.ownerDocument.defaultView as (Window & typeof globalThis) | null | undefined;
    if (!view) return;
    const image = new view.Image();
    image.onload = () => {
      const g = canvas.current?.getContext("2d");
      if (!g) return;
      g.filter = "blur(5px) saturate(1.5)";
      g.drawImage(image, -8, -8, 80, 52);
      setReady(true);
    };
    image.src = url;
    return () => void (image.onload = null);
  }, [url]);
  return <canvas ref={canvas} width={64} height={36} className={`hs-glow ${ready ? "hs-on" : ""}`} />;
}

export function Btn({ main, first, onActivate, children }: { main?: boolean; first?: boolean; onActivate: () => void; children: ReactNode }) {
  return (
    <Focusable className={`hs-btn ${main ? "hs-main" : ""}`} focusClassName={FOCUSED} noFocusRing preferredFocus={first} onActivate={onActivate}>
      {children}
    </Focusable>
  );
}

/** Platzhalter für Text, der noch geladen wird. */
export const Lines = () => (
  <div className="hs-lines">
    <i className="hs-load" style={{ width: "34%" }} />
    <i className="hs-load" style={{ width: "96%" }} />
    <i className="hs-load" style={{ width: "90%" }} />
    <i className="hs-load" style={{ width: "62%" }} />
  </div>
);
