// Was eine Seite nicht selbst darf.
const LOGIN = /^(SID|HSID|SSID|APISID|SAPISID|SIDCC|LOGIN_INFO|__Secure-.*(SID|SIDTS|SIDCC))$/;

/** „Ohne Konto“: YouTube vergisst die Anmeldung, Google nicht. So geht es später ohne Passwort zurück. */
async function signOut() {
  for (const cookie of await chrome.cookies.getAll({ domain: "youtube.com" })) if (LOGIN.test(cookie.name)) await chrome.cookies.remove({ url: `https://${cookie.domain.replace(/^\./, "")}${cookie.path}`, name: cookie.name });
}

async function quit() {
  for (const w of await chrome.windows.getAll()) chrome.windows.remove(w.id);
}

/** Nur Werbung; Intros, Vorschauen und Teile von Musikvideos bleiben. */
const SB_CATEGORIES = ["sponsor", "selfpromo", "interaction"];
const sbCache = new Map();

/** Fragt SponsorBlock nur mit den ersten vier Zeichen des SHA-256-Hashs an (Video-ID bleibt lokal). */
async function sponsorblock(videoId) {
  if (!videoId || !/^[\w-]{6,20}$/.test(videoId)) return [];
  if (sbCache.has(videoId)) return sbCache.get(videoId);
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(videoId));
    const prefix = [...new Uint8Array(digest)]
      .slice(0, 2)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const query = SB_CATEGORIES.map((c) => `category=${encodeURIComponent(c)}`).join("&");
    const res = await fetch(`https://sponsor.ajay.app/api/skipSegments/${prefix}?${query}`, { signal: AbortSignal.timeout(8000) });
    const list = res.ok ? await res.json() : [];
    const hit = Array.isArray(list) ? list.find((v) => v.videoID === videoId) : null;
    const segments = (hit?.segments ?? [])
      .filter((s) => s.actionType === "skip" && Array.isArray(s.segment) && s.segment[1] > s.segment[0])
      .map((s) => ({ uuid: s.UUID, category: s.category, start: s.segment[0], end: s.segment[1] }))
      .sort((a, b) => a.start - b.start);
    if (sbCache.size > 120) sbCache.delete(sbCache.keys().next().value);
    sbCache.set(videoId, segments);
    return segments;
  } catch {
    return [];
  }
}

chrome.runtime.onMessage.addListener((what, _, answer) => {
  if (what === "ende") void quit();
  else if (what === "ohne-konto") {
    signOut().finally(() => answer(true));
    return true;
  } else if (what && typeof what === "object" && what.kind === "sponsorblock") {
    sponsorblock(what.id).then(answer, () => answer([]));
    return true;
  }
});
