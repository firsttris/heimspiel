// Läuft, bevor die Seite etwas zeichnet: unser Stil gilt ab dem ersten Bild, und beim Öffnen der App steht erst das Logo da.
var heimspielStart = (() => {
  const OPENED = "heimspiel-offen";
  const LONGEST_MS = 12000;
  const root = document.documentElement;
  const mark = () => root.classList.contains("heimspiel") || root.classList.add("heimspiel");
  mark();
  // Manche Seiten setzen ihre eigenen Klassen neu und werfen unsere dabei hinaus.
  new MutationObserver(mark).observe(root, { attributes: true, attributeFilter: ["class"] });

  const LOGOS = {
    "www.youtube.com": [
      "#ff0033",
      "0 0 576 512",
      "M549.655 124.083c-6.281-23.65-24.787-42.276-48.284-48.597C458.781 64 288 64 288 64S117.22 64 74.629 75.486c-23.497 6.322-42.003 24.947-48.284 48.597-11.412 42.867-11.412 132.305-11.412 132.305s0 89.438 11.412 132.305c6.281 23.65 24.787 41.5 48.284 47.821C117.22 448 288 448 288 448s170.78 0 213.371-11.486c23.497-6.321 42.003-24.171 48.284-47.821 11.412-42.867 11.412-132.305 11.412-132.305s0-89.438-11.412-132.305zm-317.51 213.508V175.185l142.739 81.205-142.739 81.201z",
    ],
    "www.netflix.com": ["#e50914", "0 0 24 24", "m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"],
    "www.amazon.de": ["#1a98ff"],
  };
  let curtain;
  /** Auf unserer eigenen ersten Seite (start.html): wohin es gleich geht. */
  const next = location.protocol === "file:" && location.search.slice(1);
  const logo = LOGOS[next ? new URL(next).hostname : location.hostname];
  if (logo && window === top && (next || !sessionStorage.getItem(OPENED))) {
    const [color, box, path] = logo;
    curtain = document.createElement("div");
    curtain.className = "heimspiel-vorhang";
    curtain.style.color = color;
    if (path) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", box);
      svg.append(document.createElementNS("http://www.w3.org/2000/svg", "path"));
      svg.firstChild.setAttribute("d", path);
      curtain.append(svg);
    } else curtain.append("prime video");
    root.append(curtain);
    if (!next) setTimeout(done, LONGEST_MS);
    // Erst wenn das Logo wirklich zu sehen ist
    else requestAnimationFrame(() => setTimeout(() => location.replace(next), 50));
  }
  /** Die Seite ist bedienbar: Der Vorhang geht auf. */
  function done() {
    if (!curtain) return;
    const old = curtain;
    curtain = undefined;
    sessionStorage.setItem(OPENED, "1");
    // Einen Moment für die ersten Bilder
    setTimeout(() => old.classList.add("auf"), 400);
    setTimeout(() => old.remove(), 1000);
  }
  return { done };
})();
