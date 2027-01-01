// SponsorBlock für YouTube in Heimspiel: überspringt Werbung, Eigenwerbung, Intros & Co. und markiert sie auf der Zeitleiste.
var heimspielSponsorBlock = (() => {
  const KEY = "heimspiel-sponsorblock";
  const TOAST_MS = 4500;
  const LABELS = {
    sponsor: ["Sponsor", "#00d400"],
    selfpromo: ["Eigenwerbung", "#ffff00"],
    interaction: ["Abo-Hinweis", "#cc00ff"],
    intro: ["Intro", "#00ffff"],
    outro: ["Abspann", "#0202ed"],
    preview: ["Vorschau", "#008fd6"],
    music_offtopic: ["Nicht-Musik", "#ff9900"],
  };

  let currentId = "";
  let list = [];
  let skipped = new Set();
  let undone = new Set();
  let lastSkipped = null;
  let toast, toastTimer;
  const listeners = new Set();

  const isEnabled = () => localStorage.getItem(KEY) !== "aus";
  const setEnabled = (on) => {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "aus");
    if (!on) hideToast();
    notify();
  };
  const toggle = () => (setEnabled(!isEnabled()), isEnabled());
  const notify = () => listeners.forEach((fn) => fn());
  const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

  const videoId = () => (location.pathname === "/watch" ? new URLSearchParams(location.search).get("v") || "" : "");
  const isLive = () => !!document.querySelector("#movie_player .ytp-live");
  const isAd = () => !!document.querySelector("#movie_player.ad-showing");
  const video = () => document.querySelector("#movie_player video");

  function seekTo(seconds) {
    dispatchEvent(new CustomEvent("heimspiel-stand", { detail: String(Math.max(0, seconds)) }));
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastTimer = undefined;
    lastSkipped = null;
    toast?.classList.remove("da");
  }

  function showToast(seg) {
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "heimspiel-sb-toast";
      document.documentElement.append(toast);
    }
    const [label, color] = LABELS[seg.category] ?? ["Abschnitt", "#00d400"];
    toast.style.setProperty("--sb-color", color);
    toast.innerHTML = "";
    const dot = document.createElement("i");
    const text = document.createElement("span");
    text.textContent = `${label} übersprungen`;
    const hint = document.createElement("small");
    hint.textContent = "L1  Rückgängig";
    toast.append(dot, text, hint);
    toast.classList.add("da");
    lastSkipped = seg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, TOAST_MS);
  }

  function undo() {
    if (!lastSkipped) return false;
    const seg = lastSkipped;
    undone.add(seg.uuid);
    skipped.delete(seg.uuid);
    hideToast();
    seekTo(seg.start);
    return true;
  }

  function load(id) {
    if (id === currentId) return;
    currentId = id;
    list = [];
    skipped = new Set();
    undone = new Set();
    hideToast();
    notify();
    if (!id) return;
    chrome.runtime.sendMessage({ kind: "sponsorblock", id }, (segments) => {
      if (chrome.runtime.lastError || id !== currentId) return;
      list = Array.isArray(segments) ? segments : [];
      notify();
    });
  }

  function check() {
    const id = videoId();
    if (id !== currentId) load(id);
    if (!id || !isEnabled() || !list.length || isLive() || isAd()) return;
    const v = video();
    if (!v || v.paused || !Number.isFinite(v.currentTime)) return;
    const now = v.currentTime;
    for (const seg of list) {
      if (skipped.has(seg.uuid) || undone.has(seg.uuid)) continue;
      if (now >= seg.start && now < seg.end - 0.5) {
        skipped.add(seg.uuid);
        // Liegt das Ende am Videorand, kurz davor bleiben, sonst springt YouTube ins nächste Video.
        const target = Number.isFinite(v.duration) && seg.end >= v.duration - 0.3 ? Math.max(seg.start, v.duration - 0.2) : seg.end;
        seekTo(target);
        showToast(seg);
        return;
      }
    }
  }

  for (const event of ["DOMContentLoaded", "yt-navigate-finish"]) addEventListener(event, () => load(videoId()));
  setInterval(check, 250);

  return {
    enabled: isEnabled,
    toggle,
    undo,
    onChange,
    segments: () => (isEnabled() ? list.map((s) => ({ ...s, color: (LABELS[s.category] ?? ["", "#00d400"])[1] })) : []),
  };
})();
