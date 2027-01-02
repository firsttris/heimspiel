// Steams Shop auf dem Desktop in unseren Farben, ohne Werbung für Aktionen. Der Shop ist eine Webseite von Valve. Ihre
// Stildateien rechnen wir hier um, die Seite bekommt nur, was sich ändert (py/ladenstil.py). Passt etwas nicht mehr,
// sieht es eben wieder aus wie bei Valve.
import { addEventListener, callable, fetchNoCors, removeEventListener } from "@decky/api";

import { recolor, swap } from "./farben";

declare const MainWindowBrowserManager: any;

const api = { open: callable<[css: string], boolean>("shop_open"), close: callable<[], void>("shop_close") };
const LOOK_MS = 400;
const OURS = /^https:\/\/[\w.-]+\.steamstatic\.com\//;
const HEX = /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gi;

const OWN = `
:root { --hs-g:#131315; --hs-f:#1b1b1e; --hs-h:#26262a; --hs-h2:#323237; --hs-l:#a3a3ab; --hs-a:#ff6a1f }
html, body.v6, body.v7 { background: var(--hs-f) !important }
/* weg: Aktionsbilder, Steam Awards, Geschenkkarten */
.menu_takeover_background, #takeover_videos, .page_background_overlay, .home_page_takeover_sizer, .home_steamawards_ctn, .home_seasonal_banners, .home_gift_card_link, .page_background_holder { display: none !important }
/* Aktionen färben einzelne Kästen in der Seite selbst */
.ctn_background, .tab_row_item, .tab_preview_details, .tab_item { background: var(--hs-h) !important }
.tab_row_item:hover { background: var(--hs-h2) !important }
.home_tab_bg_ctn { background: none !important }
.ctn_background { border-radius: 16px }
.page_header_ctn { background-image: none !important }
.tab_filter_control_row.checked, .tab_filter_control.checked { background: var(--hs-h2) !important }
footer { background: var(--hs-g) !important }
.home_page_body_ctn { background: none !important }
.home_page_body_ctn.has_takeover { padding-top: 24px }
::-webkit-scrollbar { width: 10px; background: transparent }
::-webkit-scrollbar-thumb { background: var(--hs-h2); border-radius: 99px; border: 2px solid transparent; background-clip: padding-box }
`;

const hex = (css: string) =>
  css.replace(HEX, (all, ...parts: string[]) => {
    const [r, g, b] = parts.slice(0, 3).map((x) => Number.parseInt(x, 16));
    const c = recolor(r, g, b, true);
    return c ? `rgb(${c.join(", ")})` : all;
  });

/** Nur die Angaben, deren Farbe sich ändert; gleiche Selektoren, damit sie genauso stark sind. */
export function changes(rules: Iterable<any>): string {
  return Array.from(rules, (rule) => {
    if (rule.style && rule.selectorText) {
      const changed = Array.from(rule.style as ArrayLike<string>).flatMap((name) => {
        const old: string = rule.style.getPropertyValue(name);
        const next = name.startsWith("--") ? hex(swap(old, true)) : swap(old, true);
        return next === old ? [] : [`${name}:${next}${rule.style.getPropertyPriority(name) ? "!important" : ""}`];
      });
      return changed.length ? `${rule.selectorText}{${changed.join(";")}}` : "";
    }
    if (!rule.cssRules || !rule.conditionText) return "";
    const inside = changes(rule.cssRules);
    return inside && `${rule.cssText.slice(0, rule.cssText.indexOf("{"))}{${inside}}`;
  }).join("");
}

/** Je Stildatei, was sich darin ändert. Die Adresse trägt ihre Fassung. */
const known = new Map<string, Promise<string>>();
async function read(url: string): Promise<string> {
  const res = await fetchNoCors(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(await res.text());
  return changes(sheet.cssRules);
}
const learn = (url: string) =>
  known.get(url) ??
  known
    .set(
      url,
      read(url).catch((e) => (console.warn("[heimspiel] Shop", e), known.delete(url), "")),
    )
    .get(url)!;

const fail = (e: unknown) => console.warn("[heimspiel] Shop", e);

/** Hält den Shop im Anstrich, solange das Steam-Fenster offen ist; zurück kommt, was es beendet. */
export function addShop(): () => void {
  const state = { css: OWN, inside: false };
  const inShop = () => MainWindowBrowserManager?.m_lastLocation?.pathname === "/browser/";
  const give = async () => {
    state.inside = await api.open(state.css);
  };
  const loaded = async (links: string[]) => {
    const fresh = links.filter((l) => OURS.test(l) && !known.has(l));
    if (!fresh.length) return;
    await Promise.all(fresh.map(learn));
    state.css = (await Promise.all(known.values())).join("\n") + OWN;
    await give();
  };
  const onLinks = (links: string[] | null) => {
    if (links) void loaded(links).catch(fail);
    else state.inside = false;
  };
  addEventListener<[string[] | null]>("ladenstile", onLinks);
  // Steam öffnet den Shop jedes Mal neu; verbunden wird, sobald er da ist.
  const look = () => {
    if (!inShop()) state.inside = false;
    else if (!state.inside) void give().catch(fail);
  };
  const timer = window.setInterval(look, LOOK_MS);
  return () => {
    window.clearInterval(timer);
    removeEventListener<[string[] | null]>("ladenstile", onLinks);
    void api.close().catch(fail);
  };
}
