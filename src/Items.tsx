import { Focusable } from "@decky/ui";
import { CSSProperties, memo, useEffect, useLayoutEffect, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED } from "./common";
import { App, badge, coverUrls, isFavorite, isLauncher, isPlayable, openDetails, play } from "./steam";

export type Layout = "grid" | "list" | "regal";
export const LAYOUT_LABELS: Record<Layout, string> = { grid: "Als Raster", list: "Als Liste", regal: "Als Regal" };
/** Sprung zu einem Spiel; `n` unterscheidet zwei Sprünge zum selben. */
export interface Jump {
  appid: number;
  n: number;
}

const FEW = 4;
/** Höhe einer Karte in vh; die Breite folgt aus dem Seitenverhältnis. */
const CARD_HEIGHT = 26.4;
/** Gezeichnete Reihen vor und nach der gewählten; das Fenster rückt in Schritten nach, nicht bei jeder Bewegung. */
const WINDOW: Record<Layout, { before: number; step: number; after: number }> = { grid: { before: 4, step: 3, after: 5 }, list: { before: 16, step: 8, after: 18 }, regal: { before: 4, step: 3, after: 5 } };
/** Steam verteilt den Fokus beim Seitenwechsel selbst noch einmal; danach holen wir ihn zurück. */
const RETRY_MS = [40, 160];

interface Actions {
  onSort?: () => void;
  sortLabel?: string;
  onLayout?: () => void;
  layoutLabel?: string;
  /** Favoriten mit Stern markieren. */
  stars?: boolean;
  /** Hier stehen PC- und Konsolenspiele durcheinander: Dann steht an jedem, woher es ist. */
  mixed?: boolean;
}
interface ItemProps extends Actions {
  app: App;
  layout: Layout;
  first: boolean;
  navs: Map<number, any>;
}

const Item = memo(function Item({ app, layout, first, navs, onSort, sortLabel, onLayout, layoutLabel, stars, mixed }: ItemProps) {
  const nav = useRef<any>(null);
  useLayoutEffect(() => {
    navs.set(app.appid, nav);
    return () => void navs.delete(app.appid);
  }, [app.appid]);
  const tag = [stars && isFavorite(app) && "★", app.own?.seen && "✓", badge(app) ?? (mixed && "PC")].filter(Boolean).join("  ");
  const direct = isLauncher(app);
  const color = app.own?.color;
  const list = layout === "list";
  const tile = list ? undefined : app.own?.tile;
  return (
    <Focusable
      className={`${list ? "hs-row" : "hs-card"} ${isPlayable(app) ? "" : "hs-off"} ${color && !list ? "hs-console" : ""} ${tile ? "hs-tiled" : ""} ${app.own?.caption && !list ? "hs-capped" : ""}`}
      style={color || tile ? ({ "--hs-tile": color ?? tile } as CSSProperties) : undefined}
      focusClassName={FOCUSED}
      noFocusRing
      preferredFocus={first}
      onActivate={() => (direct ? play(app) : openDetails(app))}
      onOKActionDescription={direct ? "Öffnen" : "Ansehen"}
      onSecondaryButton={direct || !isPlayable(app) ? undefined : () => play(app)}
      onSecondaryActionDescription={direct || !isPlayable(app) ? undefined : "Direkt starten"}
      onOptionsButton={onSort}
      onOptionsActionDescription={onSort && (sortLabel ?? "Sortieren")}
      onMenuButton={onLayout}
      onMenuActionDescription={onLayout && (layoutLabel ?? (list ? "Als Raster" : "Als Liste"))}
      {...({ "data-appid": app.appid, navRef: nav } as any)}
    >
      {list ? (
        <span className="hs-name">
          {app.display_name}
          {app.own?.note && <small>{app.own.note}</small>}
        </span>
      ) : (
        <Art urls={coverUrls(app)} wait={<div className="hs-noart hs-wait">{app.display_name}</div>} fallback={<div className="hs-noart">{app.display_name}</div>} />
      )}
      {!list && app.own?.caption && (
        <div className="hs-cap">
          <b>{app.own.caption}</b>
        </div>
      )}
      {tag && <div className="hs-badge">{tag}</div>}
      {app.own?.progress !== undefined && (
        <div className="hs-bar hs-stand">
          <i style={{ width: `${100 * app.own.progress}%` }} />
        </div>
      )}
    </Focusable>
  );
});

function scrollTo(grid: HTMLElement, el: HTMLElement) {
  const g = grid.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const top = g.height * 0.06;
  const bottom = g.height * 0.8;
  const delta = r.top - g.top < top ? r.top - g.top - top : r.bottom - g.top > bottom ? r.bottom - g.top - bottom : 0;
  if (delta) grid.scrollBy({ top: delta, behavior: "smooth" });
}

/** Platzhalter, solange die Spiele noch gelesen werden. */
export const Ghosts = ({ layout }: { layout: Layout }) => (
  <>
    {Array.from({ length: layout === "list" ? 14 : 33 }, (_, i) =>
      layout === "list" ? (
        <div key={i} className="hs-row">
          <i className="hs-load" style={{ width: `${28 + ((i * 13) % 34)}%` }} />
        </div>
      ) : (
        <div key={i} className="hs-card hs-load" />
      ),
    )}
  </>
);
export const frame = (layout: Layout, ratio: number, few = false) => ({
  className: layout === "list" ? "hs-list" : `hs-grid ${few ? "hs-few" : ""}`,
  style: { "--hs-ratio": ratio, "--hs-card": `${(CARD_HEIGHT * ratio).toFixed(1)}vh` } as CSSProperties,
});

interface Props extends Actions {
  apps: App[];
  layout: Layout;
  start?: number;
  jump?: Jump;
  ratio: number;
  loading?: boolean;
  /** Den Fokus nicht holen, weil gerade getippt wird. */
  passive?: boolean;
  /** Mit Leiste darüber: B und Hoch führen hinauf. */
  home?: boolean;
  onPick: (appid: number) => void;
}

/** Raster oder Liste. Gezeichnet werden nur die Reihen um das gewählte Spiel, auch bei Tausenden bleibt es flott. */
export function Items({ apps, layout, start, jump, ratio, loading, onPick, onSort, sortLabel, onLayout, layoutLabel, stars, mixed, passive, home }: Props) {
  const indexOf = (appid?: number) =>
    Math.max(
      0,
      apps.findIndex((a) => a.appid === appid),
    );
  const [picked, setPicked] = useState(() => apps[indexOf(start)].appid);
  const [size, setSize] = useState<{ cols: number; row: number }>();
  const [first] = useState(picked);
  const root = useRef<HTMLDivElement>(null);
  const navs = useRef(new Map<number, any>()).current;
  /** Das Spiel, das den Fokus bekommen soll; bis dahin zählen andere Fokuswechsel nicht. */
  const want = useRef<number | undefined>(passive || (home && bar.held) ? undefined : picked);
  const report = useRef(onPick);
  report.current = onPick;

  useContent(() => {
    const el = root.current?.querySelector<HTMLElement>(`[data-appid="${picked}"]`);
    if (el) navs.get(picked)?.current?.TakeFocus?.();
  });

  const lastJump = useRef(jump?.n);
  if (jump && jump.n !== lastJump.current) {
    lastJump.current = jump.n;
    want.current = jump.appid;
    setPicked(jump.appid);
  }

  // Spalten und Reihenhöhe gibt das Stylesheet vor; hier werden sie nur abgelesen.
  useLayoutEffect(() => {
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const measure = () => {
      const item = el.querySelector<HTMLElement>("[data-appid]");
      if (!item) return;
      const style = view.getComputedStyle(el);
      const row = parseFloat(view.getComputedStyle(item).height) + (parseFloat(style.rowGap) || 0);
      const cols = style.gridTemplateColumns.split(" ").length;
      setSize((old) => (old?.cols === cols && old.row === row ? old : { cols, row }));
    };
    measure();
    view.addEventListener("resize", measure);
    return () => view.removeEventListener("resize", measure);
  }, []);

  // Steam setzt die Fokus-Klasse; das ist das verlässlichste Zeichen, welches Spiel gewählt ist.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const item = target as HTMLElement;
        const appid = Number(item.dataset.appid);
        if (!appid || !item.classList.contains(FOCUSED)) continue;
        if (want.current !== undefined && want.current !== appid) continue;
        want.current = undefined;
        bar.held = false;
        setPicked(appid);
        report.current(appid);
        scrollTo(el, item);
      }
    });
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!size || want.current === undefined) return;
    const goal = want.current;
    const take = () => {
      const el = root.current;
      const item = el?.querySelector<HTMLElement>(`[data-appid="${goal}"]`);
      if (!el || !item || (want.current !== undefined && want.current !== goal)) return;
      if (item.classList.contains(FOCUSED)) return void (want.current = undefined);
      // Das Ziel eines Sprungs steht oben, darunter geht es weiter.
      el.scrollTop += item.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight * 0.06;
      navs.get(goal)?.current?.TakeFocus?.();
    };
    take();
    const view = root.current?.ownerDocument.defaultView ?? window;
    const timers = RETRY_MS.map((ms) => view.setTimeout(() => want.current === goal && take(), ms));
    timers.push(view.setTimeout(() => want.current === goal && (want.current = undefined), 400));
    return () => timers.forEach((t) => view.clearTimeout(t));
  }, [size, jump?.n]);

  const { before, step, after } = WINDOW[layout];
  const cols = size?.cols ?? 1;
  const row = Math.floor(indexOf(picked) / cols / step) * step;
  const from = size ? Math.max(0, row - before) : 0;
  const shown = apps.slice(from * cols, (row + step + after) * cols);
  return (
    <Focusable
      {...frame(layout, ratio, apps.length <= FEW && !loading)}
      flow-children={layout === "list" ? "column" : "grid"}
      {...(home ? { ...upward, onGamepadDirection: layout === "list" && indexOf(picked) === 0 ? onUp : undefined } : {})}
      ref={root}
    >
      {from > 0 && size && <div style={{ gridColumn: "1 / -1", height: `calc(${from * size.row}px - var(--hs-gap))` }} />}
      {(size ? shown : apps.slice(0, 1)).map((a) => (
        <Item key={a.appid} app={a} layout={layout} first={a.appid === first} navs={navs} onSort={onSort} sortLabel={sortLabel} onLayout={onLayout} layoutLabel={layoutLabel} stars={stars} mixed={mixed} />
      ))}
      {loading && <Ghosts layout={layout} />}
    </Focusable>
  );
}
