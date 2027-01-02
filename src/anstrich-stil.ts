// Der Anstrich fürs Steam-Fenster auf dem Desktop. Die Klassen heißen hier, wie anstrich-namen.ts sie nennt.
import { NAMEN } from "./anstrich-namen";

export const STIL = `
:root { --hs-g:#131315; --hs-f:#1b1b1e; --hs-h:#26262a; --hs-h2:#323237; --hs-t:#f3f3f4; --hs-l:#a3a3ab; --hs-a:#ff6a1f }
body .Fenster { background:var(--hs-g)!important; border-color:transparent!important }
/* Kopf, Fuß */
.Kopf, .KopfStreifen, .Fuss, .ListenKopf { background:var(--hs-g)!important; box-shadow:none!important }
.ReiterText { font-weight:600!important; font-size:15px!important; letter-spacing:0!important; text-transform:none!important; color:var(--hs-l)!important }
.Reiter { border-radius:99px; padding:5px 14px!important; margin:0 2px!important; height:auto!important; border:0!important; text-decoration:none!important }
.Reiter:hover { background:var(--hs-f) }
.Reiter.ReiterAktiv { background:var(--hs-h) }
.Reiter.ReiterAktiv .ReiterText { color:var(--hs-t)!important }
.Reiter .ReiterText, .Reiter .ReiterText::after, .Reiter::after { border-bottom:0!important; text-decoration:none!important }
.Megafon, .GlockeNeu, .Glocke { background:var(--hs-h)!important; border-radius:99px!important }
.Megafon { background:var(--hs-a)!important }
.Konto { background:var(--hs-h)!important; border-radius:99px!important; overflow:hidden; color:var(--hs-t)!important }
.Konto * { color:var(--hs-t)!important }
.avatarStatus { display:none!important }
.avatarHolder, .avatarHolder img { border-radius:50%!important; border:0!important; box-shadow:none!important }
.title-area-highlight { display:none!important }
.HauptMenue { border-radius:8px; color:var(--hs-l)!important }
.HauptMenue:hover { background:var(--hs-h) }
/* Linke Seite */
.LinkeSeite { background:var(--hs-g)!important }
.Trenner { background:transparent!important }
.ListenKnopf { background:var(--hs-f)!important; border-radius:12px!important; overflow:hidden }
.ListenKnopf.ListenKnopfAktiv { background:var(--hs-h)!important; font-weight:600 }
.ListenKnopf.ListenKnopfAktiv .ListenKnopfBild { display:none }
.ListenKnopf:hover { background:var(--hs-h2)!important }
.Kachelzeichen { background:var(--hs-l)!important; border-radius:2px }
.ArtenWahl, .Suche { background:var(--hs-f)!important; border-radius:12px!important }
.SortierKnopf .SVGIcon_Button { border-radius:12px; background:var(--hs-f)!important; border-color:transparent!important }
input.DialogInput { border:0!important; border-radius:12px!important; color:var(--hs-t)!important; background-color:transparent!important }
.FilterAktiv svg, .FilterAktiv { color:var(--hs-a)!important; fill:var(--hs-a)!important }
.Gruppe { background:transparent!important; border:0!important }
.Gruppe * { text-transform:none!important; letter-spacing:0!important }
.GruppenName { color:var(--hs-l)!important; font-weight:600!important }
.Zeile { border-radius:8px!important; margin:0 8px!important; width:auto!important; border:0!important }
.Zeile:hover { background:var(--hs-h)!important }
.Zeile img { border-radius:5px!important }
.ZeilenBild { background:none!important }
.Bild { border-radius:5px }
/* Rechte Seite: eine Fläche mit runder Ecke */
.RechteSeite, .RechteFlaeche { background:var(--hs-f)!important; border-radius:16px 0 0 0!important; overflow:hidden }
.RechterRand { border-color:transparent!important }
.Inhalt, .Neuigkeiten, .Regale { background:var(--hs-f)!important }
.Linie { background:none!important }
.Meldung .MeldungRahmen, .Meldung .MeldungBild, .Meldung img.MeldungFoto { border-radius:14px!important }
.MeldungSpiel { background:var(--hs-h)!important; border-radius:99px!important; padding-right:10px }
.MeldungSpiel img { border-radius:50%!important }
.DialogDropDown { background:var(--hs-h)!important; border-radius:99px!important; overflow:hidden }
.DialogDropDown_CurrentDisplay, .DialogDropDown_Arrow { background:transparent!important }
.SortierWort { text-transform:none!important; letter-spacing:0!important; color:var(--hs-l)!important }
.Kachel, .Kachel .KachelBild { border-radius:14px!important }
.Kachel { border:0!important; overflow:hidden; box-shadow:0 6px 18px #0006!important }
.Kachel .KachelGlanz { opacity:.25!important }
.NachOben>div { background:var(--hs-h2)!important; border-radius:99px!important; box-shadow:0 4px 14px #0008!important; text-transform:none!important; letter-spacing:0!important; color:var(--hs-t)!important }
/* Knöpfe, Häkchen, Menüs, Leisten */
.DialogButton { border-radius:99px!important; background:var(--hs-h)!important }
.DialogButton.Primary { background:var(--hs-a)!important; color:#1a0d05!important }
.FussMeldung { background:var(--hs-f)!important }
.DialogCheckbox { border-radius:6px!important; background:var(--hs-h)!important; box-shadow:none!important }
.FilterFenster { background:var(--hs-f)!important; border-radius:16px!important; box-shadow:0 12px 40px #000a!important }
::-webkit-scrollbar { width:10px!important; background:transparent!important }
::-webkit-scrollbar-thumb { background:var(--hs-h2)!important; border-radius:99px!important; border:2px solid transparent!important; background-clip:padding-box!important }
::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background:transparent!important }
.Reiter.ReiterAktiv::before, .Reiter.ReiterAktiv::after, .ReiterAktiv .ReiterText::before, .ReiterAktiv .ReiterText::after { display:none!important }
.ReiterAktiv .ReiterText { border:0!important; box-shadow:none!important; text-decoration:none!important; background:none!important }
.StatusStrich { display:none!important }
.NachOben>div { background:var(--hs-h2)!important; border-radius:99px!important; color:var(--hs-t)!important; box-shadow:0 4px 14px #0008!important; text-transform:none!important; letter-spacing:0!important }
.ReiterAktiv .ReiterText { text-shadow:none!important }
.FilterLeiste .FilterAktiv { --library-filter-checkbox-icon-color:var(--hs-a)!important }
.SVGIcon_ReadyToPlay circle { stroke:var(--hs-a)!important }
.SVGIcon_ReadyToPlay path { fill:var(--hs-a)!important }
.SVGIcon_ProgressCircle circle { stroke:var(--hs-a)!important }
.FilterTitel { color:var(--hs-l)!important; font-weight:600!important }
.MeldungBalken, .FussMeldung { background:var(--hs-a)!important }
.MeldungDatum, .MeldungText, .MeldungSpielName, .SortierWort, .ZuletztText, .ZuletztDatum, .DialogButton, .MeldungBild * { font-weight:400!important }
.MeldungDatum, .ZuletztDatum, .MeldungSpielName { color:var(--hs-l)!important }
/* Ausgeblendet: Community, Profil-Reiter, Werbe-Megafon, Neuigkeiten */
.ReiterLeiste>.Reiter:nth-child(n+5) { display:none!important }
.tool-tip-source:has(>.Megafon) { display:none!important }
.Neuigkeiten { display:none!important }
.Regal.RegalLeer { display:none!important }
.KachelKnopf, .KachelKnopf * { border-radius:12px }
.KachelKnopf.KachelSpielen { background:var(--hs-a)!important; border-radius:12px!important }

/* ===== Spielseite ===== */
/* weg: Aktivität und Community-Inhalte, Link-Leiste, Bewertung */
.Aktivitaet, .Abschnitt.LinkLeiste, .Bewertung { display:none!important }
/* Steams Infokasten gibt es nur bei Steam-Spielen; unserer darunter zeigt dasselbe bei allen */
.InfoKasten, .RundKnopf.InfoKnopf, .RundKnopf:has(.InfoKnopf) { display:none!important }
.Seite.SpielSeite { background:var(--hs-f)!important }
.SpielVerlauf { background:linear-gradient(transparent,var(--hs-f) 70%)!important }
.SpielLeiste, .SpielLeisteSchatten { background:none!important }
.SpielLeisteRahmen:not(.SpielLeisteUnten) .SpielLeiste { background:var(--hs-f)!important }
/* Knöpfe und Angaben */
.AngabeTitel, .AbschnittTitel { text-transform:none!important; letter-spacing:0!important; color:var(--hs-t)!important; font-weight:600!important; font-size:14px!important }
.Angabe { color:var(--hs-l)!important; font-weight:400!important }
.RundKnopf { background:var(--hs-h)!important; border-radius:50%!important }
.RundKnopf:hover { background:var(--hs-h2)!important }
.ErfolgBalken { background:var(--hs-h2)!important; border-radius:9px }
.ErfolgBalkenVoll { background:var(--hs-a)!important; border-radius:9px }
/* Karten */
.Karte, .Frage { background:var(--hs-h)!important; border:0!important; border-radius:16px!important; box-shadow:none!important; overflow:hidden }
.ErfolgKopf { background:transparent!important; box-shadow:none!important }
.Balken.BalkenBreit { background:#0005!important; border-radius:9px }
.BalkenVoll { background:var(--hs-a)!important; border-radius:9px!important }
.ErfolgBild { border-radius:8px!important; box-shadow:none!important }
.ErfolgName, .FrageTitel { font-weight:600!important }
.ErfolgText { font-weight:400!important; color:var(--hs-l)!important }
.KartenKnopf.DialogButton, .Frage .DialogButton.Secondary { background:var(--hs-h2)!important }
.SpielInhalt { display:flex!important; flex-direction:column }
.SpielInhalt>.SpielSpalte { float:none!important; width:auto!important; max-width:none!important; margin:0 10px!important; display:block!important; columns:2 480px; column-gap:12px }
/* Spalten statt Zeilen: So rücken die Karten nach oben, statt Lücken zu lassen. */
.SpielInhalt>.SpielSpalte>* { break-inside:avoid }
.SpielInhalt>.FrageRahmen { width:auto!important; max-width:none!important }
.Spielen.SpielenBereit, .SpielenPfeil.SpielenBereit { background:var(--hs-a)!important; box-shadow:none!important }
.Spielen { border-radius:23px 6px 6px 23px!important }
.SpielenPfeil { border-radius:6px 23px 23px 6px!important }
.Spielen:hover, .SpielenPfeil:hover { filter:brightness(1.1) }
.SpielenText { font-weight:700!important; letter-spacing:0!important; text-transform:none!important }
.SpielBild.SpielBildUnscharf.SpielBildSpiegel { display:none!important }
/* Spielen-Knopf ohne Pfeil daneben ist ganz rund */
.Spielen:last-child { border-radius:23px!important }

/* ===== Downloads ===== */
.Downloads { background:var(--hs-f)!important }
.DownloadTeil.DownloadKopf { background:var(--hs-g)!important }
.DownloadSchein { background:linear-gradient(90deg,#ff6a1f40,transparent)!important }
.DownloadGeraet, .DownloadGeraetText { text-transform:none!important }
.DownloadGeraetText { background:transparent!important }
.DownloadGeraetWahl { background:var(--hs-h)!important; box-shadow:none!important }
.DownloadLinie { background:transparent!important }
.DownloadWert, .DownloadFertig *, .DownloadMenge * { text-transform:none!important; letter-spacing:0!important }
.DownloadZeichen * { fill:var(--hs-a)!important; stroke:none }
.DownloadZeile { border-radius:14px }
.DownloadZeile:hover { background:var(--hs-h)!important }
.DownloadZeile .DownloadZeileInhalt img { border-radius:10px!important }

/* ===== Menüs ===== */
body.ContextMenuPopupBody, .Menue, .MenueInhalt { background:var(--hs-h)!important; box-shadow:none!important }
body.ContextMenuPopupBody { border:0!important }
.contextMenuItem { color:var(--hs-t)!important; border-radius:8px!important; margin:0 5px!important; padding-left:13px!important; padding-right:13px!important }
.contextMenuItem:hover { background:var(--hs-h2)!important; color:#fff!important }
.contextMenuItem .MenueZusatz { color:var(--hs-l)!important }
.Hinweis { background:var(--hs-h2)!important; border-radius:12px!important }
.HinweisKnopf { background:var(--hs-h2)!important; border-radius:99px!important }

/* ===== Einstellungen und Fenster ===== */
body.ModalDialogBody, .ModalDialogBody .DialogContentTransition, .ModalDialogBody .DialogContent, .ModalDialogBody .ModalPosition_Content { background:var(--hs-f)!important }
.ModalDialogBody .ModalPosition_Content { box-shadow:none!important }
.PageListColumn { background:var(--hs-g)!important }
.EinstTitel { color:var(--hs-t)!important; text-transform:none!important; letter-spacing:0!important; font-size:18px!important }
.PageListColumn .EinstReiter { border-radius:12px!important; margin:0 10px!important; padding-left:14px!important; width:auto!important }
.PageListColumn .EinstReiter:hover { background:var(--hs-f)!important }
.PageListColumn .EinstReiter.EinstReiterAktiv { background:var(--hs-h)!important }
.PageListColumn .EinstReiter.EinstReiterAktiv .EinstReiterBild { color:var(--hs-a)!important }
.Feld.FeldFlaeche { background:var(--hs-h)!important; border-radius:14px!important }
.Feld .DialogButton { background:var(--hs-h2)!important }
.GrossKnopf.DialogButton { border-radius:16px!important }
.FeldName { font-weight:500!important }
.FeldWert { font-weight:400!important; color:var(--hs-l)!important }
.PersonName *, .PersonStatus * { color:var(--hs-t)!important; font-weight:500!important }

.Schalter.SchalterAn .SchalterBahn { background:var(--hs-a)!important }
.FeldTitel, .DialogToggle_Label * { font-weight:500!important }
.DialogDropDown_Arrow svg * { fill: var(--hs-l)!important }
`;

export const HOST = "hs-spielinfo";
/** Fehlt ein Name, steht der Zusatz nur anders; die Reihenfolge macht `order`. */
export const SPIELINFO = `
.FrageRahmen { order: -2 }
.${HOST} { order: -1; margin: 10px 20px 26px }
.hs-i { display: grid; grid-template-columns: minmax(0,800px) minmax(300px,1fr); gap: 28px; align-items: start; color: var(--hs-t); font-size: 14px; line-height: 1.5 }
.hs-i-only { grid-template-columns: 1fr }
.hs-i button { appearance: none; border: 0; cursor: pointer; font: inherit; color: inherit }
.hs-i-big { position: relative; aspect-ratio: 16/9; border-radius: 16px; overflow: hidden; background: #000 }
.hs-i-big > img, .hs-i-big video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }
.hs-i-big video { object-fit: contain; opacity: 0; transition: opacity .3s }
.hs-i-big video.hs-playing { opacity: 1; background: #000 }
.hs-i .hs-i-play { position: absolute; left: 16px; bottom: 16px; padding: 10px 20px; border-radius: 99px; background: var(--hs-a); color: #1a0d05; font-weight: 700 }
.hs-i .hs-i-stop { position: absolute; right: 12px; top: 12px; width: 36px; height: 36px; border-radius: 50%; background: #000a; color: #fff }
.hs-i-whole > img { object-fit: contain }
.hs-i-strip { display: flex; gap: 8px; margin-top: 10px; padding-bottom: 6px; overflow-x: auto }
.hs-i-strip button { position: relative; isolation: isolate; flex: 0 0 120px; aspect-ratio: 16/9; padding: 0; border-radius: 10px; overflow: hidden; background: var(--hs-h); opacity: .6 }
.hs-i-strip button:hover, .hs-i-strip button.hs-i-at { opacity: 1 }
.hs-i-strip button.hs-i-at { box-shadow: inset 0 0 0 2px var(--hs-a) }
.hs-i-strip img { width: 100%; height: 100%; object-fit: cover; position: relative; z-index: -1 }
.hs-i-strip i { position: absolute; inset: 0; display: grid; place-items: center; font-style: normal; text-shadow: 0 0 8px #000 }
.hs-i .hs-ratings { display: flex; flex-wrap: wrap; gap: 8px; font-size: 13px }
.hs-i .hs-ratings span { display: flex; gap: 7px; align-items: baseline; padding: 6px 13px; border-radius: 99px; background: var(--hs-h); color: var(--hs-l) }
.hs-i .hs-positive b { color: #7fdc8a } .hs-i .hs-mixed b { color: #ffc861 } .hs-i .hs-negative b { color: #ff8a75 }
.hs-i p { margin: 14px 0; user-select: text }
.hs-i-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px }
.hs-i-tags span { padding: 3px 11px; border-radius: 99px; background: var(--hs-h); color: var(--hs-l); font-size: 12px }
.hs-i dl { margin: 0; display: grid; gap: 6px }
.hs-i dl div { display: grid; grid-template-columns: 120px 1fr; gap: 10px }
.hs-i-cells { display: flex }
.hs-i-sign { color: #fff6 }
.hs-i-sign svg { display: block; width: 26px; height: 26px; margin: 2px }
.hs-wait { background: linear-gradient(100deg, var(--hs-h) 40%, var(--hs-h2) 50%, var(--hs-h) 60%) 0 0/300% 100%; animation: hs-wait 1.6s linear infinite }
.hs-line { height: 14px; margin: 10px 0; border-radius: 99px }
@keyframes hs-wait { from { background-position: 100% 0 } to { background-position: 0 0 } }
@media (prefers-reduced-motion: reduce) { .hs-wait { animation: none } }
.hs-i dt { color: var(--hs-l) } .hs-i dd { margin: 0 }
`;

/** Die eigenen Reiter und ihre Seiten. */
const STORES = `
.hs-reiter { appearance: none; border: 0; background: none; border-radius: 99px; padding: 5px 14px; margin: 0 2px; height: 32px; font-family: inherit; font-size: 15px; font-weight: 600; line-height: 22px; color: var(--hs-l); cursor: pointer; -webkit-app-region: no-drag }
.hs-reiter:hover { background: var(--hs-f) }
.hs-reiter.hs-reiter-open { background: var(--hs-h); color: var(--hs-t) }
.hs-stores-open .Reiter.ReiterAktiv { background: none }
.hs-stores-open .Reiter.ReiterAktiv .ReiterText { color: var(--hs-l)!important }
.hs-stores { position: absolute; inset: 0; z-index: 5; background: var(--hs-f); color: var(--hs-t); font-size: 14px }
.hs-s-page { position: absolute; isolation: isolate; inset: 0; overflow-y: auto; background: var(--hs-f) }
.hs-stores button { appearance: none; border: 0; cursor: pointer; font: inherit; color: inherit }
.hs-s-head { position: sticky; top: 0; z-index: 2; display: flex; align-items: flex-start; gap: 8px; padding: 18px 28px; background: var(--hs-f) }
.hs-s-head h1 { flex: none; margin: 0 14px 0 0; line-height: 36px; font-size: 22px; font-weight: 700 }
.hs-s-choices { display: flex; flex-wrap: wrap; gap: 8px; flex: 1 1 0 }
.hs-s-head button, .hs-stores .hs-s-button { padding: 8px 16px; border-radius: 99px; background: var(--hs-h); color: var(--hs-l) }
.hs-s-head button:hover, .hs-stores .hs-s-button:hover { background: var(--hs-h2) }
.hs-s-head button.hs-s-at { background: var(--hs-t); color: var(--hs-g); font-weight: 600 }
.hs-s-head input { flex: 0 1 280px; order: 1; margin-left: auto; padding: 9px 16px; border: 0; outline: 0; border-radius: 99px; background: var(--hs-h); color: var(--hs-t); font: inherit }
.hs-s-head input:focus { box-shadow: inset 0 0 0 2px var(--hs-a) }
.hs-s-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(150px * max(1, var(--hs-ratio) * 1.15)), 1fr)); align-items: start; gap: 22px 16px; padding: 6px 28px 40px }
.hs-stores .hs-s-game { padding: 0; background: none; text-align: left; content-visibility: auto; contain-intrinsic-size: 150px 265px }
.hs-s-cover { position: relative; display: grid; place-items: center; aspect-ratio: var(--hs-ratio); padding: 12px; box-sizing: border-box; overflow: hidden; border-radius: 14px; background: var(--hs-h); color: var(--hs-l); text-align: center; transition: transform .15s }
.hs-s-game:hover .hs-s-cover { transform: scale(1.03) }
.hs-s-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }
.hs-s-whole img { object-fit: contain }
.hs-s-cover b { position: absolute; left: 8px; bottom: 8px; padding: 3px 10px; border-radius: 99px; background: var(--hs-a); color: #1a0d05; font-size: 12px }
.hs-s-name { margin-top: 8px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }
.hs-s-store { color: var(--hs-l); font-size: 12px }
.hs-s-empty { padding: 40px 28px; color: var(--hs-l) }
.hs-s-detail { padding: 10px 30px 40px }
.hs-s-hero { position: relative; height: 320px; overflow: hidden; background: var(--hs-g) }
.hs-s-hero > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 25% }
.hs-s-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(#0000 55%, var(--hs-f)) }
.hs-s-hero > :is(h1, .hs-s-logo) { position: absolute; z-index: 1; left: 30px; bottom: 24px; inset-block-start: auto; width: auto; height: auto; max-width: 320px; max-height: 150px; margin: 0; object-fit: contain }
.hs-s-hero > h1 { max-width: 70%; font-size: 34px; text-shadow: 0 2px 12px #000 }
.hs-stores .hs-s-back { position: absolute; z-index: 1; left: 20px; top: 16px; background: #000a; color: #fff }
.hs-s-act { display: flex; align-items: center; gap: 10px; margin: 0 0 22px -10px }
.hs-stores .hs-s-button.hs-s-main { min-width: 164px; height: 46px; font-size: 18px; background: var(--hs-a); color: #1a0d05; font-weight: 700 }
.hs-stores .hs-s-button:disabled { cursor: default; opacity: .8 }
.hs-s-bar { flex: 0 1 320px; height: 8px; border-radius: 9px; background: var(--hs-h2); overflow: hidden }
.hs-s-bar i { display: block; height: 100%; border-radius: 9px; background: var(--hs-a); transition: width .4s }
.hs-s-wrong { color: #ff8a75 }
`;

/** Kennt Steam mehr Namen nicht mehr als diesen Anteil, sähe das Fenster zusammengestückelt aus. */
const LOST = 0.15;

/** Der Stil mit Steams Namen. */
export const sheetOf = (names: Record<string, string>) => (STIL + SPIELINFO + STORES).replace(/\.([A-Z][A-Za-z]+)(?![\w-])/g, (all, name) => (names[name] ? `.${names[name]}` : all));

/** Ob der Stil zu den Klassen passt, die Steam gerade hat. */
export function fits(known: Set<string>, names: Record<string, string> = NAMEN): boolean {
  const all = Object.values(names);
  return all.filter((n) => !known.has(n)).length <= all.length * LOST;
}
