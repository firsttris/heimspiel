// Titelmusik: läuft leise auf der Seite eines Films oder einer Serie, einmal durch.
import { Router } from "@decky/ui";
import { useEffect } from "react";

const KEY = "heimspiel-musik-aus";
export const musicOn = () => !localStorage.getItem(KEY);
export const setMusicOn = (on: boolean) => (on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, "1"));

const VOLUME = 0.35;
/** Wer nur vorbeiblättert, soll nichts hören. */
const DWELL_MS = 1200;
const IN_MS = 2000;
const OUT_MS = 500;
const STEP_MS = 50;

function fade(audio: HTMLAudioElement, to: number, ms: number, done?: () => void) {
  const by = ((to - audio.volume) * STEP_MS) / ms;
  const timer = window.setInterval(() => {
    const next = audio.volume + by;
    const there = by >= 0 ? next >= to : next <= to;
    audio.volume = there ? to : next;
    if (!there) return;
    window.clearInterval(timer);
    done?.();
  }, STEP_MS);
  return () => window.clearInterval(timer);
}

/** Spielt `load`, solange die Seite offen ist; `quiet`: gerade startet etwas. Nach Film und Trailer bleibt es still. */
export function useMusic(load: (() => Promise<string>) | undefined, quiet: boolean) {
  const wanted = !!load && !quiet;
  useEffect(() => {
    if (!wanted || !musicOn() || Router.MainRunningApp) return;
    let audio: HTMLAudioElement | undefined;
    let still: (() => void) | undefined;
    let over = false;
    const stop = () => {
      if (over) return;
      over = true;
      window.clearTimeout(timer);
      window.clearInterval(watch);
      still?.();
      const a = audio;
      if (a) fade(a, 0, OUT_MS, () => (a.pause(), a.removeAttribute("src"), a.load()));
    };
    const timer = window.setTimeout(async () => {
      try {
        const url = await load!();
        if (over) return;
        audio = new Audio(url);
        audio.volume = 0;
        await audio.play();
        if (!over) still = fade(audio, VOLUME, IN_MS);
      } catch (e) {
        console.error("[heimspiel] Musik", e);
      }
    }, DWELL_MS);
    // Auch ein Spiel, das woanders gestartet wurde, soll nicht dagegen anspielen müssen.
    const watch = window.setInterval(() => (Router.MainRunningApp || !musicOn()) && stop(), 500);
    return stop;
  }, [wanted]);
}
