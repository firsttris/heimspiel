// Woher die Seite eines Films oder einer Serie ihre Angaben nimmt: aus Namarr (filme.ts) oder aus Stremio (stremio.ts).
import type { Ratings } from "./filme";

export interface Folge {
  season: number;
  episode: number;
  title: string | null;
  airDate: string | null;
  runtime: number | null;
  overview: string | null;
  still: string | null;
}
/** Wie weit es ist, in Sekunden; ohne Stelle gesehen oder noch nicht angefangen. */
export interface Fortschritt {
  position: number | null;
  duration: number | null;
  watched: boolean;
}
export interface Angaben {
  overview: string | null;
  seasons?: { season: number; episodes: Folge[] }[];
  /** YouTube-Adresse. */
  trailer?: string | null;
  ratings?: Ratings;
  /** Ob es Titelmusik dazu gibt. */
  theme?: boolean;
}
/** Eine Quelle zum Aussuchen, etwa ein Stream. */
export interface Auswahl {
  id: string;
  label: string;
  detail: string;
}

/** Ohne Folge ist jeweils der Film gemeint, oder was der große Knopf einer Serie startet. */
export interface Quelle<F extends Folge = Folge> {
  /** Steht schon aus der Liste da, bevor die Einzelheiten geladen sind. */
  head?: { title: string; year: number | null; poster: string | null; backdrops: string[] };
  details?: Omit<Angaben, "seasons"> & { seasons?: { season: number; episodes: F[] }[] };
  error?: string;
  /** Mit dieser Staffel öffnen. */
  season?: number;
  /** Ändert sich mit dem Stand. */
  version: number;
  /** Zeile unter dem Titel: Jahr, Länge, Genres. */
  status: string;
  /** Womit man zuletzt beschäftigt war. */
  last?: { season: number | null; episode: number | null; watched: boolean };
  standOf: (folge?: F) => Fortschritt | undefined;
  /** Ab wo es weitergeht, 0 von vorn. */
  resume: (folge?: F) => number;
  playable: (folge?: F) => boolean;
  running: (folge?: F) => boolean;
  play: (folge: F | undefined, name: string, again?: boolean, choice?: string) => Promise<unknown>;
  markSeen: (folge: F | undefined, seen: boolean) => void;
  trailerRunning: () => boolean;
  playTrailer: (url: string) => void;
  music?: () => Promise<string>;
  /** Weitere Knöpfe, etwa andere Fassungen derselben Datei. */
  versions?: (folge?: F) => { key: string | number; label: string; play: (name: string) => Promise<unknown> }[];
  /** Was man über die Datei oder die beste Quelle eines Films weiß. */
  facts: () => [string, string][];
  /** Quellen, die man selbst wählen kann, die beste zuerst. */
  choices?: (folge?: F) => Promise<Auswahl[]>;
  star?: { on: boolean; toggle: () => void };
  /** Der Titel liegt auch in der eigenen Sammlung. */
  collection?: () => void;
}
