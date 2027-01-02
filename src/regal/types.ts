/** Maße und Aussehen einer Hülle. Eine Einheit sind zehn Zentimeter. */
export interface Case {
  /** Farbe des Kunststoffs. */
  plastic: string;
  /** Zeichen auf dem Rücken, etwa „DVD“. */
  mark?: string;
  /** Unter dem Zeichen liegt keine Scheibe. */
  discless?: boolean;
  /** Steht oben auf der Hülle. */
  word?: string;
  height: number;
  /** So breit wie das Cover. */
  depth: number;
  /** Breite des Rückens. */
  width: number;
  /** Höhe des Streifens über und unter dem Einleger. */
  band: number;
  foot: number;
  /** Rand links und rechts neben dem Cover, bei Modulen breiter. */
  side?: number;
  /** Eine Schachtel aus Pappe: bis an die Kante bedruckt und matt. */
  card?: boolean;
  /** Was darin steckt, wenn es keine Scheibe ist: eine kleine Spielkarte oder ein Modul. */
  holds?: "card" | "module";
  /** Welches Modul: regal/modul-<module>.bin. */
  module?: string;
}
/** Was im Regal steht. */
export interface Item {
  id: number;
  name: string;
  /** Kleines Cover für den Rücken und großes für die Vorderseite; je die Adressen, die der Reihe nach probiert werden. */
  small: string[];
  large: string[];
  /** Anfangsbuchstabe oder Jahr; ein Schild am Brett zeigt, wo eine Gruppe beginnt. */
  group: string;
  case: Case;
  /** Bestimmt die Schrift auf dem Rücken. */
  genre?: string;
  /** Kleingedrucktes über dem Feld mit der Bewertung: Staffeln oder Fassung. */
  facts?: string[];
  /** Bewertung auf dem Rücken: bei Spielen in Prozent, bei Filmen und Serien etwa „7,4“. */
  rating?: string;
  year?: string;
  /** Die Konsole, in die es beim Start wandert. */
  player?: Pick<Exhibit, "model" | "logo">;
  /** Steht groß auf dem Cover, etwa „Staffel 2“. */
  label?: string;
}
/** Wo die gehaltene Hülle steht, in Bildpunkten, mit einer kurzen Reihe daneben auch diese; daneben ist Platz für die Beschreibung. */
export interface Held {
  id: number;
  left: number;
  right: number;
}
export interface Options {
  /**
   * Ein einzelnes Fach aus der Nähe, an der Rückwand das Szenenbild zum gewählten: die Staffeln einer Serie, die Cover nach vorn.
   * `board`: verschiedene Titel wie im Regal, mit dem Rücken nach vorn; was nicht passt, steht auf dem Brett darunter.
   */
  stage?: { backdrop: (i: number) => string[]; board?: boolean };
  /** Ohne Schnitt: Die Hülle in der Hand bleibt, wo sie ist, und nur dahinter wechselt das Bild. `in` in eine Hülle hinein, `back` zurück dorthin, wo man herkam. Vorher `carries` fragen. */
  carry?: "in" | "back";
  /** Die Spiele einer Konsole aus der Vitrine: Die Kamera fährt dort hinein, und die Vitrine bleibt für den Rückweg stehen. */
  inside?: boolean;
}
/** Eine Folge im Heft; `part` ist der Anteil, wenn sie angefangen ist. */
export interface Line {
  n: string;
  text: string;
  seen?: boolean;
  part?: number;
}
/** Was im Heft einer aufgeklappten Hülle steht. */
export interface Page {
  title: string;
  label: string;
  lines: Line[];
  /** Steht im Heft, wenn es keine Folgen gibt: langer Text und darunter die Angaben. Ohne Text füllt das Bild den Platz. */
  text?: string;
  facts?: [string, string][];
  /** Szenenbilder für die Rückseite einer Pappschachtel. */
  pictures?: string[];
  at: number;
  /** Die Folge startet gerade, die Scheibe dreht sich. */
  playing?: boolean;
}
/** Eine Konsole in der Vitrine. */
export interface Exhibit {
  /** Name des Modells: regal/konsole-<model>.bin. Ohne Modell steht ein Schild mit dem Bild da. */
  model?: string;
  /** Name des Controllers daneben: regal/controller-<pad>.bin. */
  pad?: string;
  picture?: string[];
  color?: string;
  /** Steht auf dem Schild, wenn das Bild es nicht sagt. */
  label?: string;
  /** Hersteller, danach ist die Vitrine sortiert. */
  group?: string;
  /** Name auf dem Messingschild am Brett. */
  sign?: string;
  /** Adresse des Schriftzugs, der auf dem Gehäuse steht. */
  logo?: string;
}
export interface Regal {
  readonly canvas: HTMLCanvasElement;
  /** Die Grafikkarte hat alles verloren; zu retten ist nichts, es braucht ein neues. */
  readonly lost: boolean;
  show(items: Item[], at: number, options?: Options): void;
  /** Die Vitrine mit den Konsolen statt des Regals. */
  exhibit(list: Exhibit[], at: number): Promise<void>;
  /** Holt die gewählte Konsole nach vorn oder stellt sie zurück; beim Blättern steht sie nur im Licht. */
  present(front: boolean): void;
  /** Fährt in der Vitrine auf die gewählte Konsole zu oder wieder zurück. */
  approach(near: boolean): void;
  /** Ob es von hier ohne Schnitt weitergeht: in eine Hülle hinein (`inside`) oder zurück zu dem, was vorher da war. */
  carries(items: Item[], at: number, inside: boolean): boolean;
  /** Stellt ungesehen das Regal bereit, in das die offene Hülle zurückgeht, falls es nicht mehr dasteht. */
  behind(items: Item[], at: number, stage?: Options["stage"]): void;
  /** `down`: Es wird geblättert. Die Hülle steht nur ein Stück vor, damit man die Rücken daneben lesen kann. */
  choose(index: number): void;
  /** Holt die vorstehende Hülle ganz heraus; `false`, wenn sie schon draußen ist. */
  pull(): boolean;
  /** Steckt die Hülle wieder zurück. */
  push(): void;
  /** Klappt die gewählte Hülle auf, schreibt ihr Heft neu oder klappt sie ohne Angabe zu. */
  unfold(page?: Page): void;
  /** Nachbar im Brett darüber oder darunter; am Rand nichts. */
  beside(index: number, dir: number): number | undefined;
  /** Welche Hülle an dieser Stelle des Bildes steht. */
  hit(x: number, y: number): number | undefined;
  resize(): void;
  dispose(): void;
}
export interface Setup {
  /** Das Fenster, das zu sehen ist; Heimspiel selbst läuft in einem anderen. */
  view: Window & typeof globalThis;
  /** Adresse, unter der Holz, Licht und Schriften liegen. */
  base: string;
  onHeld: (held: Held | undefined) => void;
}
