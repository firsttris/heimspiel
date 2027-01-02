// Was auf dem Gerät Python beantwortet (main.py und py/), kommt hier aus den Demo-Daten.
// @ts-expect-error: reine Daten in JavaScript, damit Node sie beim Zeichnen mitlesen kann
import { CHANNELS, CONSOLES, FILMS, GAMES, MEDIA_ROWS, ROMS, SONGS, STANDS, STATIONS, STORE_GAMES, programme, slug } from "./daten.mjs";

export const MEDIA = `${location.origin}/medien`;
const pic = (path: string) => `${MEDIA}/${path}`;
const now = () => Date.now() / 1000;
const roms: any[] = Object.values(ROMS).flat();
const romOf = (system: string, path: string) => ROMS[system].find((r: any) => r.path === path);
const never = () => new Promise<never>(() => {});

/* ---------- Spiele ---------- */

const text = (name: string) => `${name} erzählt von Wegen, die man erst findet, wenn man sie geht. Erkunde eine Welt voller Geheimnisse, triff Entscheidungen, die bleiben, und richte dir dein eigenes Lager ein.`;
const shopData = (g: any) => ({
  short_description: text(g.name),
  about_the_game: `<p>${text(g.name)}</p><h2>Eine Welt, die sich erinnert</h2><p>Jede Region hat ihr eigenes Wetter, ihre eigenen Bewohner und Geschichten, die weitergehen, während du woanders bist.</p><ul><li>Über 30 Stunden Geschichte</li><li>Koop für zwei an einem Bildschirm</li><li>Vollständig auf Deutsch vertont</li></ul>`,
  genres: [{ description: "Abenteuer" }, { description: "Rollenspiel" }, { description: "Indie" }],
  developers: [g.studio],
  publishers: [g.studio],
  release_date: { date: `${12 + (g.appid % 14)}. März ${g.year}` },
  supported_languages: "Deutsch<strong>*</strong>, Englisch<strong>*</strong>, Französisch, Spanisch",
  screenshots: [0, 1, 2, 3].map((i) => ({ path_thumbnail: pic(`spiel/${g.id}/bild${i}`), path_full: pic(`spiel/${g.id}/bild${i}`) })),
  categories: [{ id: 2 }, { id: 9 }, { id: 22 }, { id: 23 }, { id: 28 }],
  pc_requirements: {
    minimum: "<ul><li><strong>Betriebssystem:</strong> SteamOS 3</li><li><strong>Prozessor:</strong> 4 Kerne, 2,8 GHz</li><li><strong>Arbeitsspeicher:</strong> 8 GB RAM</li><li><strong>Grafik:</strong> 4 GB VRAM</li></ul>",
    recommended: "<ul><li><strong>Prozessor:</strong> 6 Kerne, 3,4 GHz</li><li><strong>Arbeitsspeicher:</strong> 16 GB RAM</li><li><strong>Grafik:</strong> 8 GB VRAM</li></ul>",
  },
});
const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
/** Steams Shop und ProtonDB, soweit die Spieleseite sie fragt. */
export async function shopFetch(url: string): Promise<Response> {
  const id = Number(/(?:appids=|\/app\/|nAppID=|summaries\/)(\d+)|apphoverpublic\/(\d+)/.exec(url)?.slice(1).find(Boolean));
  const g = GAMES.find((x: any) => x.appid === id);
  if (url.includes("appdetails")) return json({ [id]: { success: !!g, data: g && shopData(g) } });
  if (url.includes("apphoverpublic")) {
    return new Response(
      `<div class="hover_review_summary">Rezensionen: <span class="game_review_summary positive">Sehr positiv</span> (12.480 Rezensionen)</div>${["Abenteuer", "Erkundung", "Tolle Atmosphäre", "Koop", "Handlung"].map((t) => `<div class="app_tag">${t}</div>`).join("")}`,
    );
  }
  if (url.includes("protondb")) return json({ tier: "platinum" });
  if (url.includes("compatibilityreport")) return json({ results: { appid: id, machine_resolved_category: 3, machine_resolved_items: [], resolved_category: 3, resolved_items: [] } });
  return json({ items: [] });
}

/* ---------- Konsolen ---------- */

const rom = ({ system, path, name, favorite, last, rating, year }: any) => ({ system, path, name, favorite, last, rating, year });

/* ---------- Filme ---------- */

const title = (f: any) => ({
  id: f.id,
  kind: f.kind,
  title: f.title,
  year: f.year,
  genres: f.genres,
  runtime: f.runtime,
  addedAt: f.addedAt,
  rating: f.rating,
  quality: f.quality,
  episodes: f.episodes,
  seasonCount: f.seasonCount,
  poster: pic(`film/${f.slug}/poster`),
  backdrop: pic(`film/${f.slug}/hinten`),
});
const details = (f: any) => ({
  ...title(f),
  overview: f.overview,
  trailer: "https://www.youtube.com/watch?v=demo",
  ratings: { imdb: { value: f.rating, votes: 18400 }, rottenTomatoes: Math.round(f.rating * 11), metacritic: Math.round(f.rating * 10) - 4, tmdb: null },
  theme: false,
  files: f.files,
  seasons: f.seasons?.map((s: any) => ({
    ...s,
    poster: pic(`film/${f.slug}/staffel${s.season}`),
    episodes: s.episodes.map((e: any) => ({ ...e, still: pic(`film/${f.slug}/folge${(e.episode - 1) % 6}`) })),
  })),
});

/* ---------- Fernsehen und Radio ---------- */

const shows = new Map<string, any[]>(CHANNELS.map((c: any, i: number) => [c.id, programme(c, i)]));
const liveAt = (id: string) => shows.get(id)?.find((p) => p.start <= now() && now() < p.stop);
const channel = (c: any) => ({
  id: c.id,
  name: c.name,
  logo: pic(`sender/${c.id}`),
  group: c.group,
  pack: c.pack,
  badge: c.badge,
  color: c.color,
  radio: c.radio,
  kinds: c.kinds,
  band: c.band,
  favorite: c.favorite,
  favOrder: c.favOrder,
  last: c.last,
  now: liveAt(c.id),
  next: shows.get(c.id)?.find((p) => p.start > now()),
});
const allChannels: any[] = [...CHANNELS, ...STATIONS];
let onAir: string | undefined;
const song = (id: string) => {
  const i = STATIONS.findIndex((s: any) => s.id === id) % SONGS.length;
  return { artist: SONGS[i][0], title: SONGS[i][1], cover: pic(`lied/${i}`) };
};

/* ---------- Mediathek ---------- */

const mediaStands: any[] = [];
const mediaRows = MEDIA_ROWS.map(([id, label, list]: [string, string, any[]]) => ({
  id,
  title: label,
  titles: list.map((s, i) => {
    const key = slug(s.title);
    const t = {
      id: `${id}-${key}`,
      ref: `ard:${key}`,
      kind: s.series ? "series" : "film",
      title: s.title,
      line: s.line,
      sender: s.sender,
      text: "Ein ruhiger Blick dorthin, wo sonst niemand hinschaut: auf Menschen und Landschaften, die mehr zu erzählen haben, als in eine Stunde passt.",
      poster: s.film || s.series ? pic(`media/${key}/poster`) : "",
      tile: pic(`media/${key}/tile`),
      picture: pic(`media/${key}/bild`),
      duration: s.minutes * 60,
      until: 0,
      date: Math.floor(now()) - (i + 1) * 3 * 86400,
      fsk: s.film ? 12 : 0,
      season: 0,
      episode: 0,
      show: "",
      showTitle: "",
      seasons: s.series,
    };
    if (s.progress) mediaStands.push({ id: t.id, last: now() - i * 3600, position: s.progress * t.duration, duration: t.duration, seen: false });
    return t;
  }),
}));

/* ---------- Antworten ---------- */

export const backend: Record<string, (...args: any[]) => unknown> = {
  media_url: () => MEDIA,
  apps: () => [],
  consoles: () => ({ consoles: CONSOLES }),
  console_mine: () => roms.filter((r) => r.last || r.favorite).map(rom),
  console_games: (id: string) => ({ games: ROMS[id].map(rom) }),
  // Als Hintergrund der Konsole macht sich Pixelgrafik nicht gut.
  console_scenes: (id: string) => ROMS[id].filter((r: any) => r.motif !== "pixel").map(rom),
  console_search: (q: string) => {
    const games = roms.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())).map(rom);
    return { result: { games, count: games.length } };
  },
  console_same: () => ({ result: null }),
  console_details: (system: string, path: string) => {
    const r = romOf(system, path);
    return {
      result: {
        text: `${r.name} gehört zu den Modulen, die man nicht aus der Hand legt: kurze Level, ein Soundtrack, der hängen bleibt, und am Ende jeder Welt ein Geheimnis.`,
        developer: "Tintenfass",
        publisher: "Messingwerk",
        genre: "Abenteuer / Geschicklichkeit",
        players: "1-2",
        release: `${r.year}0915`,
        rating: r.rating / 100,
        emulator: "RetroArch",
        seconds: r.last ? 5 * 3600 : 0,
        media: ["screenshots", "titlescreens", "fanart"],
      },
    };
  },
  console_favorite: () => undefined,
  // Bleibt hängen: So sieht man das Einlegen so lange, wie man will.
  console_launch: never,

  available: () => true,
  launcher: () => "",
  library: () => STORE_GAMES.map((g: any) => ({ key: g.key, name: g.name, source: g.source, gameId: null, steamId: null, cover: pic(`spiel/${g.id}/cover`), wide: pic(`spiel/${g.id}/hero`) })),
  library_cached: () => backend.library(),
  artwork: () => ({}),
  install_status: () => null,
  clear_install: () => undefined,
  get_created: () => [],
  set_created: () => undefined,
  store_info: () => ({ text: "", tags: [], hero: null, shots: [], free: 0 }),

  films: () => ({ result: { set: true, titles: FILMS.map(title), stands: STANDS } }),
  film: (id: number) => ({ result: details(FILMS.find((f: any) => f.id === id)) }),
  film_stands: () => ({ result: STANDS }),
  film_mark: () => ({ result: STANDS }),
  film_launch: never,
  film_trailer: never,
  film_lookup: () => ({ result: null }),
  film_setup: () => ({ result: { url: "", token: false } }),
  stremio_home: () => ({ result: { set: false, library: [], fresh: [], stands: [] } }),
  stremio_sync: () => ({ result: { set: false, library: [], fresh: [], stands: [] } }),
  stremio_discover: () => ({ result: { rows: [], titles: [] } }),
  stremio_search: () => ({ result: [] }),
  stremio_setup: () => ({ result: { set: false, email: "", addons: 0 } }),

  tv_channels: () => ({ result: { set: true, channels: allChannels.map(channel) } }),
  tv_channel: (id: string) => {
    const c = allChannels.find((x) => x.id === id);
    const list = shows.get(id) ?? [];
    return { result: { ...channel(c), now: liveAt(id) ?? null, schedule: list.filter((p) => p.start > now()).slice(0, 8) } };
  },
  tv_guide: (ids: string[]) => ({ result: Object.fromEntries(ids.map((id) => [id, shows.get(id) ?? []])) }),
  tv_favorite: () => ({ result: [] }),
  tv_setup: () => ({ result: { packs: ["dach"], customUrl: "", customEpg: "", available: [] } }),
  radio_play: (id: string) => ({ result: { id: (onAir = id), ready: true, song: song(id) } }),
  radio_stop: () => void (onAir = undefined),
  radio_state: () => ({ result: onAir ? { id: onAir, ready: true, song: song(onAir) } : {} }),
  radio_peek: (id: string) => ({ result: song(id) }),

  mediathek_list: () => ({ result: { shows: [], watching: [], stands: [] } }),
  mediathek_search: () => ({ result: { items: [] } }),
  rubrik_page: (area: string) => {
    const pick: Record<string, string[]> = { start: ["weiter", "highlights", "filme", "serien"], filme: ["filme"], serien: ["serien"], dokus: ["highlights"] };
    return { result: { rows: mediaRows.filter((r: any) => pick[area]?.includes(r.id)), marked: [], stands: mediaStands } };
  },
  rubrik_about: () => ({ result: { text: "", blocked: "" } }),
  rubrik_search: () => ({ result: { rows: [], stands: [] } }),

  care: () => ({ on: false, running: false, log: [], problems: [], version: "demo" }),
};
