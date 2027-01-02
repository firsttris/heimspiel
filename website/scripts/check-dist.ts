// Prüft die gebaute Website: Links und Anker, Angaben für Suchmaschinen, stehengebliebenes Markdown, das Datum unter
// jeder Seite, keine fremden Schriften. Was geprüft wird, steht in @speicherstadt/docs/check.
import { join } from "node:path";
import { runCheck } from "@speicherstadt/docs/check";
import { languages } from "../src/nav.ts";
import { SITE } from "../src/site.ts";

await runCheck(join(import.meta.dirname, "../dist"), { site: SITE, languages: Object.keys(languages) });
