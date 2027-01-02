/** Dreht man an der Uhr nicht, bleibt alles „gerade eben“. */
export const now = Math.floor(Date.now() / 1000);
export const day = 86400;
export const ago = (days, hours = 0) => now - days * day - hours * 3600;
export const slug = (s) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
