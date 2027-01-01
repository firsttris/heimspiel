// Läuft in der Seite selbst: wechselt die Ansicht ohne Neuladen und merkt Videos für „Später ansehen“.
for (const event of ["DOMContentLoaded", "yt-navigate-finish"])
  addEventListener(event, () => (document.documentElement.dataset.heimspielWer = (window.ytcfg?.get("LOGGED_IN") && ytcfg.get("USER_ACCOUNT_NAME")) || ""));

let rescue;
addEventListener("yt-navigate-start", () => clearTimeout(rescue));
addEventListener("heimspiel-geh", (e) => {
  const url = e.detail;
  clearTimeout(rescue);
  const browseId = { "/": "FEwhat_to_watch", "/feed/subscriptions": "FEsubscriptions", "/feed/history": "FEhistory", "/feed/playlists": "FEplaylist_aggregation", "/playlist?list=WL": "VLWL" }[url] ?? url.match(/^\/channel\/(.+)/)?.[1];
  const query = url.startsWith("/results") && new URLSearchParams(url.split("?")[1]);
  const app = document.querySelector("ytd-app");
  if (!app || (!browseId && !query)) return void (location.href = url);
  const webPageType = query ? "WEB_PAGE_TYPE_SEARCH" : browseId.startsWith("UC") ? "WEB_PAGE_TYPE_CHANNEL" : browseId === "VLWL" ? "WEB_PAGE_TYPE_PLAYLIST" : "WEB_PAGE_TYPE_BROWSE";
  const endpoint = { commandMetadata: { webCommandMetadata: { url, webPageType, rootVe: query ? 4724 : 3854, apiUrl: query ? "/youtubei/v1/search" : "/youtubei/v1/browse" } } };
  if (query) endpoint.searchEndpoint = { query: query.get("search_query"), params: decodeURIComponent(query.get("sp") ?? "") };
  else endpoint.browseEndpoint = { browseId };
  // Hat YouTube das nicht verstanden, tut es auch die gewöhnliche Adresse.
  rescue = setTimeout(() => (location.href = url), 2500);
  app.dispatchEvent(new CustomEvent("yt-navigate", { bubbles: true, composed: true, detail: { endpoint } }));
});

addEventListener("heimspiel-merken", async (e) => {
  const [videoId, remove] = e.detail.split(" ");
  const say = (ok) => dispatchEvent(new CustomEvent("heimspiel-gemerkt", { detail: ok ? (remove ? "entfernt" : "gemerkt") : "fehler" }));
  try {
    const key = document.cookie.match(/(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/)?.[1];
    if (!key) return say(false);
    const now = Math.floor(Date.now() / 1000);
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${now} ${key} ${location.origin}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const headers = { "Content-Type": "application/json", "X-Origin": location.origin, "X-Goog-AuthUser": String(ytcfg.get("SESSION_INDEX") ?? 0), Authorization: `SAPISIDHASH ${now}_${hash}` };
    if (ytcfg.get("DELEGATED_SESSION_ID")) headers["X-Goog-PageId"] = ytcfg.get("DELEGATED_SESSION_ID");
    const action = remove ? { action: "ACTION_REMOVE_VIDEO_BY_VIDEO_ID", removedVideoId: videoId } : { action: "ACTION_ADD_VIDEO", addedVideoId: videoId };
    const body = JSON.stringify({ context: ytcfg.get("INNERTUBE_CONTEXT"), playlistId: "WL", actions: [action] });
    // Kurz nach einer anderen Änderung lehnt YouTube manchmal ab; beim zweiten Mal geht es.
    for (let i = 0; i < 2; i++) {
      if (i) await new Promise((done) => setTimeout(done, 1200));
      const answer = await fetch("/youtubei/v1/browse/edit_playlist?prettyPrint=false", { method: "POST", credentials: "include", headers, body });
      if (answer.ok && (await answer.json()).status === "STATUS_SUCCEEDED") return say(true);
    }
    say(false);
  } catch {
    say(false);
  }
});

/** Untertitel reihum: aus, Deutsch, Englisch, Originalsprache. Mehr Auswahl hilft am Fernseher nicht. */
addEventListener("heimspiel-untertitel", (e) => {
  const player = document.getElementById("movie_player");
  const say = (text) => dispatchEvent(new CustomEvent("heimspiel-untertitel-ist", { detail: text }));
  if (!player?.getOption) return say("");
  player.loadModule?.("captions");
  const all = player.getOption("captions", "tracklist", { includeAsr: true }) ?? [];
  const own = all.find((t) => t.kind === "asr");
  const list = [...new Set([all.find((t) => /^de/.test(t.languageCode)), all.find((t) => /^en/.test(t.languageCode)), own && (all.find((t) => t.kind !== "asr" && t.languageCode === own.languageCode) ?? own)])].filter(Boolean);
  if (!list.length) return say("");
  const on = player.isSubtitlesOn?.() ? player.getOption("captions", "track") : undefined;
  let i = list.findIndex((t) => t.languageCode === on?.languageCode);
  if (e.detail === "weiter") {
    i = i + 1 < list.length ? i + 1 : -1;
    if (i < 0) player.isSubtitlesOn?.() && player.toggleSubtitles?.();
    else {
      if (!player.isSubtitlesOn?.()) player.toggleSubtitlesOn?.();
      player.setOption("captions", "track", list[i]);
    }
  }
  say(i < 0 ? "aus" : new Intl.DisplayNames("de", { type: "language" }).of(list[i].languageCode));
});

/** Bei Livestreams kennt nur YouTubes Player das wahre Ende. Die Antwort steht sofort im Dokument. */
addEventListener("heimspiel-stand", (e) => {
  const player = document.getElementById("movie_player");
  if (e.detail === "live") player?.seekToLiveHead?.();
  else if (e.detail) player?.seekTo?.(Number(e.detail), true);
  const s = player?.getProgressState?.();
  document.documentElement.dataset.heimspielStand = s ? JSON.stringify({ now: s.current, start: s.seekableStart, end: s.seekableEnd, atLive: s.isAtLiveHead }) : "";
});
