/** Liest beim Bauen das JSON-Plugin ein; TypeScript selbst soll nicht außerhalb von src suchen. */
declare module "*/package.json" {
  export const version: string;
}
