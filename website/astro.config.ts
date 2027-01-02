// docs/ als Website unter https://firsttris.github.io/heimspiel/; das meiste kommt aus @speicherstadt/docs
// (Speicherstadt/bausteine). .github/workflows/docs.yml veröffentlicht.
import { docsConfig } from "@speicherstadt/docs";
import { defineConfig } from "astro/config";
import { version } from "../package.json";
import { languages, nav } from "./src/nav.ts";
import { DESCRIPTION, REPO, SITE } from "./src/site.ts";

export default defineConfig(
  docsConfig({
    site: SITE,
    title: "Heimspiel",
    description: DESCRIPTION,
    languages,
    // Das Orange aus src/farben.ts (#ff6a1f); im hellen Thema abgedunkelt, damit es als Text auf Weiß 5,4:1 erreicht
    accent: { light: "#b84500", dark: "#ff6a1f", button: true },
    version,
    repo: REPO,
    nav,
    files: ["bilder/*.png"],
    pictures: "bilder/*.png",
    previewImage: "bilder/start.png",
    footer: {
      claim: "Die Startseite für den SteamOS Game Mode.",
      columns: [
        {
          title: "Anfangen",
          links: [
            { label: "Installation", href: `${SITE}/installation.html` },
            { label: "Bedienung", href: `${SITE}/bedienung.html` },
            { label: "Fehlersuche", href: `${SITE}/fehlersuche.html` },
          ],
        },
        {
          title: "Projekt",
          links: [
            { label: "Quellcode", href: REPO },
            { label: "Fehler melden", href: `${REPO}/issues/new` },
            { label: "Entwicklung", href: `${SITE}/entwicklung.html` },
          ],
        },
      ],
      legal: {
        text: "© Tristan Teufel und Mitwirkende · GPL-3.0. Genannte Namen sind Marken ihrer Inhaber; Heimspiel steht mit ihnen nicht in Verbindung.",
        links: [],
      },
    },
  }),
);
