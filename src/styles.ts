// Größen in vh, damit es auf 3440x1440 und auf dem Deck passt. Eigennamen mit hs-, weil Steam kurze
// Variablennamen selbst registriert.
export const CSS = `
.hs-root { --hs-acc: #ff6a1f; --hs-pad: 3.4vw;
  position: absolute; top: 0; left: 0; width: 100%; height: 100vh; overflow: hidden; color: #f4f1ee; background: #0b0b0d; }
/* Steams eigene Leiste (Suche, Benachrichtigungen, WLAN, Akku, Uhr, Profil): Steam blendet sie auf der
   Startseite aus. Der Suchbereich reicht über unsere Reiter, lässt Mausklicks dort aber durch. */
#header { opacity: 1 !important; background: none !important; }
#header > :first-child:not(:focus-within) { pointer-events: none; }
.hs-root * { box-sizing: border-box; }
.hs-content { position: absolute; inset: 0; }
.hs-back { position: absolute; inset: 0; }
.hs-hero { position: absolute; top: 0; right: 0; width: 74%; height: 68vh; overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 45%); animation: hs-in 450ms ease both; }
.hs-hero img { width: 100%; height: 100%; object-fit: cover; object-position: center 25%; }
.hs-shade { position: absolute; inset: 0; background: linear-gradient(#0b0b0dcc, transparent 15%, transparent 32%, #0b0b0de0 56%, #0b0b0d 72%); }
@keyframes hs-in { from { opacity: 0; } to { opacity: 1; } }

.hs-tabs { position: absolute; top: 1.4vh; left: var(--hs-pad); z-index: 5; display: flex; align-items: center; gap: 1.1vh; }
.hs-tab { padding: 0.9vh 2.2vh; border-radius: 99px; font-size: 2.1vh; font-weight: 600; color: #cfc9c4; white-space: nowrap; }
.hs-tab.hs-on { background: var(--hs-acc); color: #140800; }
.hs-tab.hs-focused { box-shadow: 0 0 0 0.35vh #fff; }
.hs-key { border: 1.5px solid #ffffff66; border-radius: 0.8vh; font-size: 1.4vh; font-weight: 700; padding: 0.2vh 0.9vh; color: #ddd; margin: 0 0.6vh; }

.hs-info { position: absolute; left: var(--hs-pad); top: 9vh; height: 32vh; max-width: 46vw; display: flex; flex-direction: column;
  justify-content: flex-end; align-items: flex-start; gap: 1.6vh; }
.hs-logo { max-width: 50vh; max-height: 16vh; object-fit: contain; object-position: left bottom; filter: drop-shadow(0 0.5vh 2vh #000); }
.hs-title { font-size: 5vh; line-height: 1.1; font-weight: 800; text-shadow: 0 0.4vh 2vh #000; }
.hs-meta { font-size: 1.95vh; color: #d8d2cc; white-space: pre; text-shadow: 0 1px 6px #000; }
.hs-buttons { display: flex; gap: 1.5vh; }
.hs-btn { padding: 1.2vh 3.2vh; border-radius: 1.4vh; font-size: 2.2vh; font-weight: 700; background: #ffffff26; }
.hs-btn.hs-main { background: var(--hs-acc); color: #140800; padding: 1.2vh 4.6vh; }
.hs-btn.hs-focused { box-shadow: 0 0 0 0.35vh #fff, 0 0 3vh #ffffff55; }

.hs-grid { position: absolute; top: 43vh; left: 0; right: 0; bottom: 0; overflow: hidden; padding: 2.6vh var(--hs-pad) 12vh;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--hs-card, 17.6vh), 1fr)); --hs-gap: 2.2vh; gap: var(--hs-gap); align-content: start; overflow-anchor: none;
  -webkit-mask-image: linear-gradient(transparent, #000 2vh, #000 82%, transparent 94%); }
.hs-grid.hs-few { grid-template-columns: repeat(auto-fill, 22vh); }
.hs-card { position: relative; aspect-ratio: var(--hs-ratio, 0.667); border-radius: 1.4vh; background: #1b1a1c; box-shadow: 0 0.8vh 2.2vh #0009;
  transition: transform 130ms ease, box-shadow 130ms ease; }
.hs-card img, .hs-noart { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; display: block; }
.hs-noart { display: grid; place-items: center; padding: 1.4vh; text-align: center; font-size: 1.9vh; font-weight: 700;
  background: linear-gradient(160deg, #3a1c0d, #161214 70%); }
.hs-wait { position: absolute; inset: 0; background: none; color: #ffffff80; }
.hs-card.hs-off img { filter: saturate(0.55) brightness(0.62); }
.hs-card.hs-focused { transform: scale(1.07); z-index: 2; box-shadow: 0 0 0 0.35vh #0b0b0d, 0 0 0 0.75vh var(--hs-acc), 0 0 5vh 0.6vh #ff6a1f99; }
.hs-card.hs-off.hs-focused img { filter: none; }
.hs-badge { position: absolute; right: 0.8vh; bottom: 0.8vh; font-size: 1.35vh; font-weight: 700; background: #0b0b0dd0; border-radius: 0.8vh;
  padding: 0.4vh 0.9vh; color: #ffb48a; }
.hs-empty { position: absolute; top: 48vh; left: var(--hs-pad); font-size: 2.2vh; color: #cfc9c4; }


/* ---------- Detailseite ---------- */
.hs-full { position: absolute; inset: 0; animation: hs-in 450ms ease both; }
.hs-full img { width: 100%; height: 100%; object-fit: cover; object-position: center 25%; }
.hs-dshade { position: absolute; inset: 0; transition: opacity 250ms ease;
  background: linear-gradient(#0b0b0dcc, transparent 15%), linear-gradient(90deg, #0b0b0df2, #0b0b0dcc 28%, transparent 62%), linear-gradient(transparent 40%, #0b0b0de6 74%, #0b0b0d); }
.hs-scroll { position: absolute; inset: 0; overflow: hidden; padding: 0 var(--hs-pad) 40vh; transition: opacity 250ms ease; }
.hs-fold { height: 89vh; display: flex; flex-direction: column; justify-content: flex-end; gap: 2.6vh; padding-bottom: 2vh; }
.hs-dhead { display: flex; flex-direction: column; align-items: flex-start; gap: 1.6vh; max-width: 92vh; transition: opacity 250ms ease; }
.hs-looking .hs-dhead { opacity: 0.15; }
.hs-looking .hs-dshade { opacity: 0.6; }
.hs-below .hs-dshade { opacity: 1; background: #0b0b0de8; }
.hs-cinema .hs-scroll, .hs-cinema .hs-dshade { opacity: 0; }
.hs-video { width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 400ms ease; }
.hs-video.hs-playing { opacity: 1; }
.hs-cinema .hs-video, .hs-cinema .hs-full:not(:first-child) img { object-fit: contain; background: #000; }
.hs-ratings { display: flex; gap: 1vh; font-size: 1.7vh; }
.hs-ratings span { display: flex; gap: 0.9vh; align-items: baseline; padding: 0.6vh 1.5vh; border-radius: 1vh; background: #0b0b0db0; color: #cfc9c4; }
.hs-ratings .hs-positive b { color: #7fdc8a; } .hs-ratings .hs-mixed b { color: #ffc861; } .hs-ratings .hs-negative b { color: #ff8a75; }
.hs-critics { display: flex; text-shadow: 0 1px 6px #000; }
.hs-critics div { display: flex; flex-direction: column; gap: 0.5vh; padding: 0 3vh; border-left: 1px solid #ffffff30; }
.hs-critics div:first-child { padding-left: 0; border: 0; }
.hs-critics b { font-size: 3.4vh; line-height: 1.1; } .hs-critics small { font-size: 1.8vh; font-weight: 400; color: #d8d2cc; }
.hs-critics span { display: flex; align-items: center; gap: 0.8vh; font-size: 1.8vh; font-weight: 600; } .hs-critics i { width: 1.1vh; height: 1.1vh; border-radius: 0.3vh; }
.hs-critics em { font-size: 1.6vh; font-style: normal; color: #d8d2cc; }
.hs-play { position: absolute; inset: 0; margin: auto; width: 6vh; height: 6vh; border-radius: 50%; background: #0b0b0dc0; }
.hs-play::after { content: ""; position: absolute; left: 2.35vh; top: 1.75vh; border-style: solid; border-width: 1.25vh 0 1.25vh 2vh; border-color: transparent transparent transparent #fff; }
.hs-device { border-left: 0.6vh solid #6b6560; } .hs-device h3 { color: #a39c96; font-size: 1.8vh; margin: 0; }
.hs-device b { display: block; font-size: 2.6vh; } .hs-device p { margin: 0.6vh 0 0; font-size: 1.8vh; }
.hs-device.hs-positive { border-color: #7fdc8a; } .hs-device.hs-mixed { border-color: #ffc861; } .hs-device.hs-negative { border-color: #ff8a75; }
.hs-device.hs-positive b { color: #7fdc8a; } .hs-device.hs-mixed b { color: #ffc861; } .hs-device.hs-negative b { color: #ff8a75; }
.hs-scroll section { max-width: 150vh; margin-bottom: 4vh; }
.hs-scroll h2 { font-size: 2.6vh; font-weight: 800; margin: 0 0 1.6vh; }
.hs-scroll h3 { font-size: 2.1vh; font-weight: 700; margin: 0 0 1vh; }
.hs-part { background: #1a191bd9; border-radius: 1.6vh; padding: 2.2vh 2.6vh; margin-bottom: 1.4vh; font-size: 2vh; line-height: 1.55; color: #ddd7d2; }
.hs-part.hs-focused { box-shadow: 0 0 0 0.35vh var(--hs-acc); }
.hs-part p { margin: 0 0 1vh; } .hs-part p:last-child { margin: 0; }
.hs-part dl { margin: 0; } .hs-part dl > div { display: grid; grid-template-columns: 22vh 1fr; gap: 2vh; padding: 0.5vh 0; }
.hs-part dl > div.hs-whole { display: block; }
.hs-part dt { color: #a39c96; } .hs-part dd { margin: 0; }
.hs-pair { display: flex; gap: 2vh; align-items: stretch; } .hs-pair .hs-part { flex: 1; } .hs-pair dl > div { grid-template-columns: 17vh 1fr; }
.hs-detail .hs-logo { max-height: 20vh; max-width: 62vh; }
.hs-text { font-size: 2.1vh; line-height: 1.5; color: #e9e4df; text-shadow: 0 1px 8px #000;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.hs-chips { display: flex; flex-wrap: wrap; gap: 1vh; }
.hs-chips span { font-size: 1.7vh; font-weight: 600; padding: 0.5vh 1.5vh; border-radius: 99px; background: #ffffff1f; }
.hs-detail .hs-btn { white-space: pre; }
.hs-pulse { animation: hs-pulse 1s ease-in-out infinite alternate; }
@keyframes hs-pulse { from { opacity: 1; } to { opacity: 0.45; } }
.hs-lower { display: flex; gap: 2vh; height: 21vh; align-items: stretch; }
.hs-panel { flex: none; background: #1a191bd9; border-radius: 1.6vh; padding: 2vh 2.4vh; }
.hs-facts { display: grid; grid-template-columns: auto auto; gap: 1vh 3.4vh; align-content: center; }
.hs-facts b { display: block; font-size: 2.7vh; line-height: 1.2; }
.hs-facts span { font-size: 1.55vh; color: #b9b2ac; }
.hs-ach { width: 40vh; display: flex; flex-direction: column; justify-content: space-between; }
.hs-achhead { display: flex; justify-content: space-between; align-items: baseline; font-size: 2.1vh; }
.hs-achhead span { font-size: 1.7vh; color: #b9b2ac; }
.hs-bar { height: 0.8vh; border-radius: 99px; background: #ffffff22; overflow: hidden; }
.hs-bar i { display: block; height: 100%; border-radius: 99px; background: var(--hs-acc); }
.hs-icons { display: flex; gap: 1vh; height: 6vh; }
.hs-icons img { height: 6vh; width: 6vh; border-radius: 0.9vh; }
.hs-shots { flex: 1; min-width: 0; display: flex; gap: 1.6vh; overflow: hidden; padding: 0.9vh; margin: -0.9vh; }
.hs-shot { position: relative; flex: none; height: 100%; aspect-ratio: 16 / 9; border-radius: 1.4vh; }
.hs-shot img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; display: block; }
.hs-ach.hs-focused, .hs-shot.hs-focused { box-shadow: 0 0 0 0.45vh var(--hs-acc), 0 0 3vh #ff6a1f88; }
.hs-note { font-size: 1.9vh; color: #b9b2ac; display: grid; place-items: center; }

/* ---------- Laufzeit: Auswahl und Store-Spiele ---------- */
.hs-subs { position: absolute; top: 7.4vh; left: var(--hs-pad); z-index: 5; display: flex; align-items: center; gap: 1vh; }
.hs-sub { padding: 0.5vh 1.7vh; border-radius: 99px; font-size: 1.75vh; font-weight: 600; color: #b9b2ac; white-space: nowrap; }
.hs-sub.hs-on { background: #ffffff26; color: #fff; }
.hs-sub.hs-focused { box-shadow: 0 0 0 0.3vh #fff; }
.hs-subs ~ .hs-info { top: 12vh; height: 29vh; }
.hs-subs ~ .hs-info .hs-logo { max-height: 13vh; }
.hs-wide { width: 62vh; margin-top: 0.6vh; }
.hs-wide i { transition: width 400ms ease; }
.hs-error { font-size: 1.9vh; color: #ff9a80; max-width: 80vh; }

/* ---------- Konsolen ---------- */
.hs-console { background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--hs-tile) 75%, #fff), var(--hs-tile) 45%, color-mix(in srgb, var(--hs-tile) 45%, #000)); }
.hs-console img { object-fit: contain; padding: 1vh; }
.hs-tiled { background: linear-gradient(color-mix(in srgb, var(--hs-tile) 45%, #17161a), #17161a); }
.hs-tiled img { object-fit: contain; }
.hs-glow { background: radial-gradient(circle at 65% 40%, color-mix(in srgb, var(--hs-tile) 70%, #0b0b0d), #0b0b0d 65%); }
.hs-glow img { object-fit: contain; padding: 5vh 0 27vh 20vw; }
.hs-info .hs-text { max-width: 84vh; }
.hs-warn { position: absolute; top: 7.8vh; left: var(--hs-pad); z-index: 5; font-size: 1.8vh; color: #ffc861; }
.hs-place { font-size: 2.6vh; font-weight: 800; padding: 0 0.6vh; }
.hs-hint { font-size: 1.8vh; color: #b9b2ac; white-space: pre; margin: 0 1.6vh; }

/* ---------- Suche ---------- */
.hs-grid { transition: top 220ms ease; }
.hs-typing .hs-grid { top: 13vh; }
.hs-typing .hs-info, .hs-typing:not(.hs-aslist) .hs-hero { display: none; }
.hs-past { display: flex; flex-wrap: wrap; gap: 1.2vh; margin-top: 2vh; }

/* Steams Suchfeld, sonst eine weiße Leiste über die ganze Breite */
#header > :first-child > div:first-child { background: #232125 !important; border-radius: 99px; top: 0.5vh !important; bottom: 0.5vh !important; left: 0.8vh !important; right: 1.6vh !important; width: auto !important; height: auto !important; }
#header > :first-child:focus-within > div:first-child { box-shadow: 0 0 0 0.25vh #ff6a1f; }
#header > :first-child input { color: #f4f1ee !important; caret-color: #ff6a1f; }
#header > :first-child svg { color: #f4f1ee !important; }
#header > :first-child > svg:first-of-type { left: 2vh !important; }
#header > :first-child input::-webkit-search-cancel-button { margin-right: 2vh; }

/* Bildschirmtastatur: Steams Standardfarben gegen unsere getauscht. Wer in Steam eine andere Tastatur gewählt hat, behält sie. */
div.DefaultTheme.DefaultTheme { --background-color: #0b0b0d; --key-background-color: #232125; --key-spacebar-background-color: #232125; --key-spacer-background-color: #17161a;
  --key-meta-background-color: #17161a; --key-tab-background-color: #17161a; --key-caps-background-color: #17161a; --key-shift-background-color: #17161a;
  --key-backspace-background-color: #17161a; --key-deadkey-background-color: #17161a; --key-enter-background-color: #6b2f12;
  --key-focused-background-color: #ff6a1f; --key-focused-color: #140800; --key-focused-shift-label-color: #140800; --key-touched-background-color: #ff8a4d; --key-touched-color: #140800;
  --key-extendedkey-background-color: #3a1c0d; --key-extendedkey-focused-background-color: #ff6a1f; --key-extendedkey-focused-color: #140800;
  --key-extendedkey-hover-background-color: #ff6a1f; --key-extendedkey-hover-color: #140800; --key-toggleon-background-color: #ff6a1f; --key-toggleon-color: #140800;
  --key-toggleoneshot-color: #ff6a1f; --key-emoji-focused-background-color: #ff6a1f; --key-emoji-category-highlight-background-color: #3a1c0d;
  --key-pointer-background-color: #ff6a1f; --key-deadkeyactive-color: #ff6a1f; }
.DefaultTheme [data-key] > div { border-radius: 0.8vh; }

/* ---------- Liste und Buchstaben ---------- */
.hs-list { --hs-gap: 0.4vh; position: absolute; top: 12.5vh; left: 0; width: 46vw; bottom: 0; overflow: hidden; padding: 2vh 1.5vw 12vh var(--hs-pad);
  display: grid; grid-template-columns: 1fr; gap: var(--hs-gap); align-content: start; overflow-anchor: none;
  -webkit-mask-image: linear-gradient(transparent, #000 2vh, #000 86%, transparent 95%); }
.hs-row { height: 5.4vh; display: flex; align-items: center; gap: 1.5vh; padding: 0 2vh; border-radius: 1.2vh; color: #d8d2cc; }
.hs-row .hs-name { flex: 1; min-width: 0; font-size: 2.3vh; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-row .hs-badge { position: static; }
.hs-row.hs-off { color: #8f8983; }
.hs-row.hs-focused { background: var(--hs-acc); color: #140800; }
.hs-row small { font-size: 1.7vh; font-weight: 500; opacity: 0.65; margin-left: 1.2vh; }
.hs-aslist .hs-hero { height: 100vh; width: 66%; }
.hs-aslist .hs-shade { background: linear-gradient(#0b0b0dcc, #0b0b0d80 15%, #0b0b0dd0 55%, #0b0b0d 90%), linear-gradient(90deg, #0b0b0d 34%, transparent 62%); }
.hs-side { position: absolute; left: 49vw; right: 5vw; top: 13vh; bottom: 10vh; display: flex; flex-direction: column; align-items: flex-start; gap: 1.7vh; animation: hs-in 250ms ease both; }
.hs-side > * { flex: none; max-width: 100%; }
.hs-media { display: flex; gap: 2vh; height: 35vh; width: 100%; }
.hs-cover { height: 100%; max-width: 38%; object-fit: contain; object-position: left center; border-radius: 1.2vh; }
.hs-screen { position: relative; height: 100%; aspect-ratio: 16 / 9; flex: 0 1 auto; min-width: 0; border-radius: 1.2vh; overflow: hidden; background: #000; box-shadow: 0 1vh 3vh #000a; }
.hs-screen > .hs-load, .hs-screen img, .hs-screen video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.hs-side .hs-logo { max-height: 9vh; max-width: 46vh; }
.hs-side .hs-title { font-size: 4vh; }
.hs-side .hs-meta { white-space: pre-wrap; }
.hs-side .hs-about { flex: 1; min-height: 0; overflow: hidden; font-size: 2vh; line-height: 1.5; color: #e2dcd7; -webkit-mask-image: linear-gradient(#000 75%, transparent); }
.hs-about p { margin: 0 0 1vh; }
@media (max-aspect-ratio: 2/1) {
  .hs-media { height: auto; } .hs-side .hs-cover { display: none; } .hs-side .hs-cover:only-child { display: block; height: 35vh; }
  .hs-screen { width: 100%; height: auto; }
  .hs-list { width: 47vw; }
}
.hs-aslist .hs-glow img { padding: 12vh 6vw 45vh 24vw; }
.hs-abc { position: absolute; right: 0.9vw; top: 12vh; bottom: 11vh; z-index: 6; display: flex; flex-direction: column; justify-content: center; align-items: center; }
/* Vor den Staffeln einer Serie gibt es keine Buchstaben. */
.hs-abc:has(~ .hs-inside) { display: none; }
.hs-abc .hs-key { margin: 0.6vh 0; padding: 0.1vh 0.6vh; font-size: 1.3vh; }
.hs-abc span:not(.hs-key) { width: 2.8vh; height: 2.5vh; display: grid; place-items: center; font-size: 1.55vh; font-weight: 700; color: #ffffff80; text-shadow: 0 1px 4px #000; }
.hs-abc span.hs-on:not(.hs-key) { background: var(--hs-acc); color: #140800; border-radius: 0.7vh; text-shadow: none; font-size: 1.8vh; }
.hs-letter { position: absolute; inset: 0; margin: auto; width: 24vh; height: 24vh; z-index: 9; display: grid; place-items: center; border-radius: 3vh;
  background: #0b0b0de0; font-size: 15vh; font-weight: 800; pointer-events: none; animation: hs-letter 900ms ease forwards; }
@keyframes hs-letter { 0%, 60% { opacity: 1; } 100% { opacity: 0; } }

/* ---------- Noch am Laden: erscheint erst nach kurzem Warten, sonst blitzt es bei gemerkten Spielen auf ---------- */
.hs-load { background: linear-gradient(100deg, #ffffff12 35%, #ffffff2b 50%, #ffffff12 65%) 0 0 / 250% 100%; box-shadow: none; opacity: 0;
  animation: hs-in 250ms ease 200ms forwards, hs-shimmer 1.5s linear infinite; }
@keyframes hs-shimmer { from { background-position: 125% 0; } to { background-position: -25% 0; } }
.hs-lines { display: flex; flex-direction: column; gap: 1.4vh; width: 80vh; max-width: 100%; }
.hs-lines i { display: block; height: 2vh; border-radius: 0.7vh; }
.hs-row > .hs-load { display: block; height: 2vh; border-radius: 0.7vh; }

/* ---------- Karussell der Konsolen ---------- */
.hs-wheel { background: #0b0b0d; }
.hs-wash { position: absolute; inset: 0; transition: background-color 500ms ease; background-color: color-mix(in srgb, color-mix(in srgb, var(--hs-tile) 62%, #0b0b0d) 62%, transparent);
  -webkit-mask-image: linear-gradient(#000, #000 55%, #0009); }
.hs-wheel .hs-back::after { content: ""; position: absolute; inset: 0;
  background: radial-gradient(ellipse at 50% 36%, #ffffff26, transparent 42%), linear-gradient(#0b0b0db0, transparent 18%, transparent 45%, #0b0b0dd9 70%, #0b0b0d 100%); }
.hs-scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 1400ms ease; }
.hs-scene.hs-ready { opacity: 0.8; }
.hs-stage { position: absolute; left: 0; right: 0; top: 10vh; height: 50vh; outline: none; }
.hs-stop { position: absolute; left: 50%; top: 50%; width: 50vh; height: 50vh; margin: -25vh 0 0 -25vh; display: grid; place-items: center;
  transform: translateX(calc(var(--hs-d) * 37vh + min(1, max(-1, var(--hs-d))) * 9vh)) scale(var(--hs-size));
  transition: transform 320ms cubic-bezier(.2,.8,.25,1), opacity 320ms ease; }
.hs-stop img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 1.4vh; filter: drop-shadow(0 1.4vh 2.4vh #0008); }
.hs-caption { position: absolute; left: 50%; top: 62vh; width: 110vh; max-width: 88vw; margin-left: max(-55vh, -44vw); text-align: center; display: flex; flex-direction: column; align-items: center; gap: 1vh; animation: hs-in 300ms ease both; }
.hs-caption .hs-title { font-size: 4vh; }
.hs-caption .hs-text { font-size: 1.95vh; }
.hs-dots { position: absolute; left: 0; right: 0; bottom: 8vh; display: flex; justify-content: center; align-items: center; gap: 0.9vh; }
.hs-dots i { width: 0.8vh; height: 0.8vh; border-radius: 99px; background: #ffffff45; transition: width 200ms ease, background 200ms ease; }
.hs-dots .hs-on { width: 2.4vh; background: #fff; }

/* ---------- Filme und Serien ---------- */
.hs-stand { position: absolute; left: 1vh; right: 1vh; bottom: 0.9vh; height: 0.6vh; background: #0b0b0db0; }
.hs-card:has(.hs-stand) .hs-badge { bottom: 2.2vh; }
.hs-row .hs-stand { position: static; width: 12vh; background: #ffffff22; }
.hs-row.hs-focused .hs-stand i { background: #140800; }
.hs-under { top: 11.6vh; }
.hs-full .hs-blur { filter: blur(6vh) brightness(0.55); transform: scale(1.2); }
.hs-episode { font-size: 2.8vh; font-weight: 700; margin-bottom: -0.6vh; text-shadow: 0 1px 8px #000; }
.hs-season { display: flex; align-items: center; font-size: 2.2vh; margin-bottom: -1.2vh; }
.hs-season b { padding: 0 0.6vh; }
.hs-ep { background: linear-gradient(160deg, #3a1c0d, #161214 70%); }
.hs-ep span { position: absolute; left: 0; right: 0; bottom: 0; padding: 4vh 1.4vh 1.8vh; border-radius: 0 0 1.4vh 1.4vh; font-size: 1.75vh; font-weight: 600;
  background: linear-gradient(transparent, #0b0b0de6 65%); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-tech dl { margin: 0; font-size: 1.9vh; } .hs-tech dl > div { display: grid; grid-template-columns: 14vh auto; padding: 0.55vh 0; }
.hs-tech dt { color: #a39c96; } .hs-tech dd { margin: 0; }
.hs-streams { display: flex; gap: 1.6vh; flex-wrap: nowrap; overflow-x: auto; padding: 0.5vh 0.4vh 1vh; scrollbar-width: none; }
.hs-streams::-webkit-scrollbar { display: none; }
.hs-stream { flex: 0 0 38vh; display: flex; flex-direction: column; gap: 0.7vh; padding: 1.8vh 2.1vh; border-radius: 1.4vh; transition: transform 140ms ease, background 140ms ease; }
.hs-stream b { font-size: 2vh; color: #f4f1ee; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-stream span { font-size: 1.65vh; color: #c4cccf; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-stream.hs-focused { background: var(--hs-acc); box-shadow: 0 0 0 0.35vh #fff; transform: scale(1.03); }
.hs-stream.hs-focused b, .hs-stream.hs-focused span { color: #140800; }
/* Auf dem Deck wird die Reiterzeile sonst breiter als der Bildschirm. */
@media (max-aspect-ratio: 2/1) { .hs-tab { padding: 0.9vh 1.2vh; font-size: 1.95vh; } }

/* ---------- Regal ---------- */
.hs-asregal { background: #060608; }
.hs-regal { position: absolute; inset: 0; }
/* Dicht genug, dass die beleuchteten Regalkanten nicht durch die Schrift der Leiste laufen. */
.hs-asregal .hs-content::before { content: ""; position: absolute; inset: 0 0 auto; height: 15.5vh; z-index: 4; background: linear-gradient(#0b0b0df7 70%, #0b0b0db0 82%, #0b0b0d00); pointer-events: none; }
.hs-stage3d { position: absolute; inset: 0; opacity: 1; transition: opacity 180ms ease; }
.hs-stage3d.hs-gone { opacity: 0; }
.hs-stage3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.hs-vitrine::before { content: ""; position: absolute; z-index: 1; left: 0; right: 0; top: 0; height: 13vh; background: linear-gradient(#0b0b0df5 45%, #0b0b0dc0 68%, transparent); }
.hs-stage3d::after { content: ""; position: absolute; inset: 0; background: radial-gradient(120% 95% at 50% 48%, transparent 55%, #000a); }
.hs-rcard.hs-vcard { top: 27vh; } .hs-rcard.hs-vcard .hs-text { -webkit-line-clamp: 4; }
.hs-rcard { position: absolute; top: 50%; width: 62vh; max-width: 46vw; padding: 3vh 3.2vh; border-radius: 1.6vh; z-index: 3; transform: translateY(-50%);
  background: linear-gradient(135deg, #0b0b0ff2, #0b0b0fd0); box-shadow: 0 2vh 6vh #000a, inset 0 0 0 0.12vh #fff2; animation: hs-rcard 420ms cubic-bezier(0.16, 0.84, 0.3, 1); }
@keyframes hs-rcard { from { opacity: 0; transform: translateY(-46%); } }
.hs-rside { position: absolute; top: 52.5%; max-height: 80vh; padding: 2.8vh 3vh; border-radius: 1.6vh; z-index: 3; display: flex; flex-direction: column; transform: translateY(-50%);
  background: linear-gradient(135deg, #0b0b0fe8, #0b0b0fc4); box-shadow: 0 2vh 6vh #000a, inset 0 0 0 0.12vh #fff2; animation: hs-rside 380ms 460ms cubic-bezier(0.16, 0.84, 0.3, 1) backwards; }
/* Aus einer Pappschachtel kommt erst das Modul heraus, und sie macht dabei Platz. */
.hs-rside.hs-late { animation-delay: 1100ms; }
@keyframes hs-rside { from { opacity: 0; transform: translate(-3vh, -50%); } }
.hs-rpic { width: 100%; position: relative; flex: none; aspect-ratio: 16 / 9; max-height: 46vh; background: #000; border-radius: 1.2vh; overflow: hidden; box-shadow: 0 1.5vh 5vh #000c, inset 0 0 0 0.12vh #fff2; }
.hs-rpic img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%; display: block; }
.hs-rpic .hs-screen img, .hs-rpic .hs-screen video { object-fit: cover; }
.hs-rpic .hs-screen { position: relative; width: 100%; height: 100%; margin: 0; border-radius: 0; box-shadow: none; }
.hs-rbig { position: absolute; inset: 0; z-index: 5; background: #000; animation: hs-rbig 260ms ease; } .hs-rbig img, .hs-rbig .hs-video { width: 100%; height: 100%; object-fit: contain; display: block; }
/* Hochkant zählt jeder Rand: nichts unter Kopf- und Fußzeile. */
.hs-rbig.hs-whole { padding: 6vh 0 7vh; box-sizing: border-box; }
@keyframes hs-rbig { from { opacity: 0; } }
.hs-rside .hs-ratings { flex-wrap: wrap; gap: 0.8vh; margin-top: 1.6vh; font-size: 1.6vh; } .hs-rside .hs-ratings span { background: #ffffff14; }
.hs-rside .hs-title { margin-top: 2.2vh; font-size: 4.2vh; text-wrap: balance; }
.hs-rside .hs-episode { margin: 1vh 0 0; }
.hs-rside .hs-meta { margin: 0.9vh 0 0; white-space: pre-wrap; }
/* Der Trailer bleibt immer groß, und die Knöpfe stehen immer da; die Beschreibung nimmt sich den Rest (Kasten.tsx). */
.hs-rside > * { flex: none; } .hs-rtext { margin-top: 1.8vh; font-size: 2vh; line-height: 1.5; color: #e9e4df; text-shadow: 0 1px 8px #000; overflow: hidden; }
.hs-rtext.hs-runs { -webkit-mask-image: linear-gradient(transparent, #000 0.5em, #000 calc(100% - 0.5em), transparent); } .hs-rtext.hs-runs > div { animation: hs-runs var(--hs-long) linear 1s infinite alternate; }
@keyframes hs-runs { from, 12% { transform: none; } 88%, to { transform: translateY(var(--hs-far)); } }
.hs-low .hs-title { margin-top: 1.5vh; font-size: 3.3vh; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } .hs-low .hs-episode, .hs-low .hs-meta { margin-top: 0.5vh; }
.hs-low .hs-critics { margin-top: 1.1vh; gap: 0.5vh 2vh; } .hs-low .hs-critics div { flex-direction: row; align-items: center; gap: 0.8vh; } .hs-rside.hs-low .hs-critics b { font-size: 2.1vh; } .hs-low .hs-critics small { font-size: 1.4vh; } .hs-low .hs-critics em { display: none; }
.hs-low .hs-ratings { margin-top: 1vh; } .hs-low .hs-rbuttons { margin-top: 1.5vh; }
.hs-over { position: absolute !important; inset: 0; background: none; }
/* Alte Spiele haben ein fast quadratisches Bild; beschnitten fehlten oben und unten die Anzeigen. */
.hs-rpic.hs-square { aspect-ratio: 4 / 3; } .hs-rpic.hs-square .hs-screen img, .hs-rpic.hs-square .hs-screen video { object-fit: contain; }
.hs-rpic.hs-focused { box-shadow: 0 0 0 0.4vh #fff, 0 1.5vh 5vh #000c; }
.hs-rplay { position: absolute; left: 1.4vh; bottom: 1.4vh; padding: 0.7vh 1.5vh; border-radius: 1vh; background: #0b0b0de0; font-size: 1.8vh; white-space: pre; }
.hs-rside .hs-critics { margin-top: 1.8vh; flex-wrap: wrap; gap: 1.2vh 2.6vh; } .hs-rside .hs-critics div { padding: 0; border: 0; }
.hs-rside .hs-critics b { font-size: 2.9vh; } .hs-rside .hs-critics span, .hs-rside .hs-critics em { font-size: 1.55vh; white-space: nowrap; }
/* Schmale Bildschirme wie das Steam Deck: lieber ein ordentliches Bild als viel Text. */
@media (max-aspect-ratio: 17/10) { .hs-rside .hs-critics em { display: none; } .hs-rside .hs-critics { gap: 1vh 2.2vh; } }
.hs-rbuttons { display: flex; gap: 1.2vh; margin-top: 2.4vh; text-shadow: none; }
.hs-rbuttons .hs-btn { white-space: pre; padding: 1.1vh 2.4vh; font-size: 2vh; flex: none; display: flex; align-items: center; gap: 1vh; }
.hs-rbuttons svg { flex: none; }
/* Zu eng für alle Texte: Der wichtigste Knopf behält seinen, die anderen zeigen ihr Symbol. */
.hs-tight { gap: 0.8vh; } .hs-tight .hs-btn { padding: 1.1vh 1.3vh; min-height: 2.9vh; flex: 0 1 auto; min-width: 0; } .hs-tight .hs-btn span { overflow: hidden; text-overflow: ellipsis; }
.hs-tight .hs-iconic { flex: none; } .hs-tight .hs-iconic span { display: none; }
/* Hinter diesen Knöpfen steht das Regal, darum sind sie deckend. */
.hs-rbuttons .hs-btn:not(.hs-main) { background: #3a3a42; }
.hs-rcard .hs-title { font-size: 3.6vh; line-height: 1.18; text-wrap: balance; }
.hs-rcard .hs-meta { margin: 1vh 0 0; white-space: normal; }
.hs-rcard .hs-bar { margin-top: 1.4vh; height: 0.6vh; }
.hs-rcard .hs-ratings { flex-wrap: wrap; gap: 0.7vh; margin-top: 1.4vh; font-size: 1.45vh; } .hs-rcard .hs-ratings span { background: #ffffff14; padding: 0.5vh 0.95vh; gap: 0.6vh; }
.hs-rcard .hs-text { margin-top: 1.4vh; font-size: 1.85vh; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 7; -webkit-box-orient: vertical; overflow: hidden; max-width: none; }

/* ---------- Radio ---------- */
/* Ein Bild aus Blender in Ebenen. Gezeigt werden 16 mal 9 Teile davon, der Rest füllt breitere und höhere Bildschirme. */
.hs-radio { --hs-u: min(100vw / 16, 100vh / 9); background: #120d0a; }
.hs-rscene { position: absolute; left: 50%; top: 50%; width: calc(22 * var(--hs-u)); height: calc(10 * var(--hs-u)); transform: translate(-50%, -50%); opacity: 0; transition: opacity 400ms; }
.hs-rscene.hs-on { opacity: 1; }
.hs-rscene img { position: absolute; width: 100%; height: 100%; display: block; }
.hs-rpart { position: absolute; overflow: hidden; }
.hs-rlit { opacity: 0; transition: opacity 500ms ease; } .hs-lit .hs-rlit { opacity: 1; }
.hs-rknob { border-radius: 50%; -webkit-mask-image: radial-gradient(closest-side, #000 88%, transparent); background-size: 1000% 900%; }
.hs-rdial { font-size: calc(0.142 * var(--hs-u)); font-weight: 600; color: #c9995c; transition: color 500ms, text-shadow 500ms; border-radius: 0.6vh;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 3%, #000 97%, transparent); }
.hs-lit .hs-rdial { color: #ffd799; text-shadow: 0 0 calc(0.07 * var(--hs-u)) #ff9a3c99; }
.hs-rstrip { position: absolute; top: 0; bottom: 0; left: 0; transition: transform 260ms cubic-bezier(0.3, 0.8, 0.3, 1); will-change: transform; }
.hs-rstrip::before { content: ""; position: absolute; left: 0; right: 0; top: 43%; height: 14%; opacity: 0.55;
  background: repeating-linear-gradient(90deg, transparent 0 calc(var(--hs-slot) / 16 - 1px), currentColor calc(var(--hs-slot) / 16 - 1px) calc(var(--hs-slot) / 16 + 1px), transparent calc(var(--hs-slot) / 16 + 1px) calc(var(--hs-slot) / 8)); }
.hs-rstrip::after { content: ""; position: absolute; left: 0; right: 0; top: calc(50% - 1px); height: 2px; background: currentColor; opacity: 0.55; }
.hs-rname { position: absolute; width: calc(var(--hs-slot) * 1.86); transform: translate(-50%, -50%); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.5; }
.hs-rname.hs-on { color: #fff3de; font-weight: 800; }
.hs-rneedle { position: absolute; left: 0; width: calc(0.026 * var(--hs-u)); border-radius: 1vh; background: #e8632a; transition: transform 260ms cubic-bezier(0.3, 0.8, 0.3, 1), top 160ms, bottom 160ms, box-shadow 500ms; }
.hs-lit .hs-rneedle { background: #ff6a2c; box-shadow: 0 0 calc(0.09 * var(--hs-u)) #ff5a1f; }
.hs-rtop { position: absolute; left: 0; right: 0; top: 0; height: 17vh; background: linear-gradient(#0b0b0df0 40%, #0b0b0db0 68%, transparent); }
.hs-rfoot { position: absolute; left: 0; right: 0; bottom: 0; height: 12vh; background: linear-gradient(transparent, #0b0b0dd0 60%); }
.hs-rinfo { position: absolute; left: calc(50% + 3.02 * var(--hs-u)); top: calc(50% - 2.57 * var(--hs-u)); width: calc(4.4 * var(--hs-u)); padding: calc(0.28 * var(--hs-u)); border-radius: calc(0.2 * var(--hs-u));
  background: linear-gradient(135deg, #0b0b0ff5, #0b0b0fe0); box-shadow: 0 2vh 6vh #000a, inset 0 0 0 0.12vh #fff2; }
.hs-rhead, .hs-rsong { display: flex; align-items: center; gap: calc(0.2 * var(--hs-u)); } .hs-rhead > div, .hs-rsong > div { min-width: 0; }
.hs-rlogo { flex: none; width: calc(0.95 * var(--hs-u)); height: calc(0.95 * var(--hs-u)); border-radius: calc(0.14 * var(--hs-u)); background: #f2efec; padding: calc(0.08 * var(--hs-u)); display: grid; place-items: center; overflow: hidden; color: #17161a; font-size: calc(0.4 * var(--hs-u)); font-weight: 800; }
.hs-rlogo img { width: 100%; height: 100%; object-fit: contain; min-height: 0; filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000a); }
/* Breite Bilder mit dem Logo in der Mitte. */
.hs-rlogo:has([src*="images.80s80s.de"]) { padding: 0; } .hs-rlogo [src*="images.80s80s.de"] { object-fit: cover; transform: scale(1.55); }
.hs-rinfo b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.2; font-weight: 800; text-wrap: balance; }
.hs-rhead b { font-size: calc(0.3 * var(--hs-u)); } .hs-rsong b { font-size: calc(0.235 * var(--hs-u)); margin: calc(0.03 * var(--hs-u)) 0; }
.hs-rinfo span { display: block; font-size: calc(0.18 * var(--hs-u)); color: #c9c2bc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hs-rinfo small { font-size: calc(0.165 * var(--hs-u)); font-weight: 600; color: #ff8a45; }
.hs-rsong { margin-top: calc(0.25 * var(--hs-u)); padding-top: calc(0.25 * var(--hs-u)); border-top: 1px solid #ffffff1f; animation: hs-in 300ms ease both; }
.hs-rcover { flex: none; width: calc(1.15 * var(--hs-u)); height: calc(1.15 * var(--hs-u)); border-radius: calc(0.1 * var(--hs-u)); object-fit: cover; }
.hs-rvinyl { border-radius: 50%; background: radial-gradient(circle, #1a1a1d 0 4%, #ff6a1f 5% 21%, #0c0c0e 22% 24%, #1d1d21 25% 34%, #0e0e10 35% 47%, #1d1d21 48% 57%, #0c0c0e 58%); }
.hs-rgo { margin-top: calc(0.25 * var(--hs-u)); padding: calc(0.13 * var(--hs-u)); border-radius: calc(0.12 * var(--hs-u)); text-align: center; font-size: calc(0.215 * var(--hs-u)); font-weight: 800; background: #ffffff1c; }
.hs-rgo.hs-main { background: var(--hs-acc); color: #140800; }
.hs-focused .hs-rgo { box-shadow: 0 0 0 0.35vh #fff; }
/* Nach einer Weile ohne Tastendruck: nur noch schwach, damit sich auf dem Fernseher nichts einbrennt. */
.hs-rnight { position: absolute; inset: 0; z-index: 9; background: #000; opacity: 0; pointer-events: none; transition: opacity 400ms; }
.hs-rnight.hs-on { opacity: 0.78; transition-duration: 4s; }

/* ---------- Laufzeit und ES-DE öffnen ---------- */
.hs-app { display: flex; align-items: center; gap: 1vh; margin-left: 0.4vh; padding: 0.4vh; border-radius: 1.2vh; font-size: 1.8vh; font-weight: 600; white-space: nowrap; }
.hs-key + .hs-app { margin-left: 2vh; }
.hs-app i { width: 3.4vh; height: 3.4vh; display: grid; place-items: center; border-radius: 0.9vh; background: #ffffff1c; color: #cfc9c4; font-style: normal; font-weight: 800; font-size: 1.5vh; }
.hs-app i svg { width: 2.2vh; height: 2.2vh; }
.hs-app span { display: none; }
.hs-app.hs-focused { background: #ffffff26; box-shadow: 0 0 0 0.3vh #fff; }
.hs-app.hs-focused span { display: inline; padding-right: 1vh; }
.hs-app.hs-focused.hs-laufzeit i { background: var(--hs-acc); color: #140800; }
.hs-app.hs-focused.hs-esde i { background: #b0122b; color: #fff; }
.hs-app.hs-focused.hs-youtube i { background: #f03; color: #fff; }
.hs-app.hs-focused.hs-netflix i { background: #000; color: #e50914; }
.hs-app.hs-prime i { font-size: 1.15vh; letter-spacing: -0.03em; }
.hs-app.hs-focused.hs-prime i { background: #0f79af; color: #fff; }

/* ---------- Live-TV ---------- */
.hs-tvbg { background: radial-gradient(ellipse at 25% 20%, color-mix(in srgb, var(--hs-tile, #2b5c8f) 42%, #111014), #0b0b0d 72%); }
.hs-tvhead { display: flex; align-items: center; gap: 2.6vh; }
.hs-tvlogo { width: 14vh; height: 10vh; flex: 0 0 auto; border-radius: 1.4vh; padding: 1.2vh; box-sizing: border-box;
  background: linear-gradient(color-mix(in srgb, var(--hs-tile, #2b5c8f) 45%, #17161a), #17161a); box-shadow: 0 0.8vh 2.2vh #0009; }
.hs-tvlogo img { width: 100%; height: 100%; object-fit: contain; display: block; }
.hs-tvnow { display: flex; flex-direction: column; gap: 1.2vh; max-width: 96vh; margin-top: 1.2vh; }
.hs-tvnowhead { display: flex; align-items: baseline; gap: 1.4vh; flex-wrap: wrap; font-size: 2.2vh; }
.hs-tvnowhead b { flex: 1; min-width: 0; }
.hs-tvnowhead span:last-child { color: #b5afa8; font-size: 1.9vh; white-space: nowrap; }
.hs-live { color: var(--hs-acc); font-weight: 800; font-size: 1.7vh; letter-spacing: 0.06em; }
.hs-tvlist { display: flex; flex-direction: column; gap: 1.2vh; max-width: 96vh; }
.hs-tvrow { display: grid; grid-template-columns: 16vh 1fr; gap: 2vh; align-items: start; }
.hs-tvtime { color: #b5afa8; font-size: 1.9vh; font-variant-numeric: tabular-nums; padding-top: 0.2vh; }
.hs-tvtime small { display: block; font-size: 1.55vh; opacity: 0.8; margin-top: 0.3vh; }
.hs-tvrow b { font-size: 2.1vh; display: block; }
.hs-tvrow p { margin: 0.5vh 0 0; color: #b5afa8; font-size: 1.8vh; line-height: 1.45; }

/* Programmübersicht: links die Sender, nach rechts die Zeit. Die gewählte Zeile ist groß, die Farben kommen aus ihrem Bild. */
.hs-tvguide { --hs-chw: 31vh; --hs-epgrow: 5.2vh; --hs-epgmore: 11.6vh; }
.hs-glow { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 0.6s ease; }
.hs-glow.hs-on { opacity: 0.34; }
.hs-tvguide .hs-hero { height: 58vh; width: 72%; -webkit-mask-image: linear-gradient(90deg, transparent, #000 48%), linear-gradient(#000 50%, transparent 88%); -webkit-mask-composite: source-in; }
.hs-tvguide .hs-hero img { object-position: center 15%; }
.hs-tvguide .hs-shade { background: linear-gradient(#0b0b0de6, #0b0b0d99 10%, transparent 20%, transparent 30%, #0b0b0d99 62%, #0b0b0dcc); }
.hs-tvguide .hs-info { top: 11.5vh; height: 26vh; gap: 1.1vh; max-width: 60vw; }
.hs-tvguide .hs-title { font-size: 4.8vh; letter-spacing: -0.02em; padding-bottom: 0.1em; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.hs-tvguide .hs-meta b { color: #ff8f54; }
.hs-tvguide .hs-text { height: 6vh; font-size: 1.95vh; -webkit-line-clamp: 2; }
.hs-epgtags { display: flex; gap: 1vh; font-size: 1.75vh; font-weight: 700; }
.hs-epgtags span { display: flex; align-items: center; gap: 0.8vh; padding: 0.45vh 1.4vh; border-radius: 99px; background: #0b0b0db8; }
.hs-epgtags i { width: 0.9vh; height: 0.9vh; border-radius: 50%; background: currentColor; }
.hs-epgtags .hs-grade { color: #ffc94d; } .hs-epgtags small { font-size: inherit; font-weight: 500; color: #d8d2cc; }
.hs-epg { position: absolute; top: 39.5vh; left: var(--hs-pad); right: var(--hs-pad); }
.hs-epgtimes { display: grid; grid-template-columns: var(--hs-chw) 1fr; height: 3.8vh; font-size: 1.7vh; font-weight: 600; color: #c3bdb8; }
.hs-epgtimes div { position: relative; }
.hs-epgtimes span { position: absolute; font-variant-numeric: tabular-nums; }
.hs-epgrows { position: relative; height: calc(7 * var(--hs-epgrow) + var(--hs-epgmore)); }
.hs-epgrow { position: absolute; top: 0; left: 0; right: 0; display: grid; grid-template-columns: var(--hs-chw) 1fr; height: var(--hs-epgrow); transition: transform 0.2s cubic-bezier(.2,.8,.3,1), height 0.2s cubic-bezier(.2,.8,.3,1), opacity 0.2s ease; }
.hs-epgrow.hs-on { height: calc(var(--hs-epgrow) + var(--hs-epgmore)); z-index: 2; }
.hs-epgrow.hs-out { opacity: 0; }
.hs-epgch { display: flex; align-items: center; gap: 1.2vh; padding-right: 1.4vh; min-width: 0; font-size: 1.8vh; font-weight: 600; color: #cfc9c4; }
.hs-epgch i { width: 6.4vh; height: 3.9vh; flex: 0 0 auto; border-radius: 0.8vh; padding: 0.45vh; display: grid; place-items: center; font-style: normal; font-size: 1.4vh; transition: width 0.2s ease, height 0.2s ease;
  background: linear-gradient(color-mix(in srgb, var(--hs-tile, #2b5c8f) 30%, #6a6a74), #3a3a42); }
.hs-epgch img { width: 100%; height: 100%; min-height: 0; object-fit: contain; display: block; }
.hs-epgch span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-epgrow.hs-on .hs-epgch { color: #fff; font-size: 2vh; }
.hs-epgrow.hs-on .hs-epgch i { width: 12vh; height: 7.3vh; border-radius: 1.3vh; padding: 0.9vh; font-size: 2.2vh; }
.hs-epgrow.hs-on .hs-epgch span { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.2; }
.hs-epgline { position: relative; }
.hs-epgcell { position: absolute; top: 0.28vh; bottom: 0.28vh; padding-right: 0.5vh; }
.hs-epgcell > div { position: relative; height: 100%; border-radius: 0.9vh; padding: 0 1.2vh 0 1.6vh; display: flex; align-items: center; gap: 1vh; background: #ffffff14; overflow: hidden; }
.hs-epgcell > div::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 0.42vh; background: var(--hs-genre); }
.hs-epgcell.hs-now > div { background: #ffffff26; }
.hs-epgcell.hs-none > div { background: #ffffff0a; } .hs-epgcell.hs-none > div::before { content: none; }
.hs-epgcell p { position: relative; flex: 1; min-width: 0; margin: 0; }
.hs-epgcell b { display: block; font-size: 1.75vh; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-epgcell small { display: block; white-space: pre; overflow: hidden; text-overflow: ellipsis; font-size: 1.65vh; color: #ded8d3; font-variant-numeric: tabular-nums; margin-top: 0.3vh; }
.hs-epgcell em { position: relative; font-style: normal; font-weight: 700; font-size: 1.65vh; color: #ffc94d; }
.hs-epgrow.hs-on .hs-epgcell { top: 0.8vh; bottom: 0.8vh; }
.hs-epgrow.hs-on .hs-epgcell > div { align-items: flex-end; padding: 0 1.6vh 1.3vh 2vh; border-radius: 1.4vh; background: linear-gradient(110deg, #232127 30%, color-mix(in srgb, var(--hs-genre) 26%, #232127)); }
.hs-epgrow.hs-on .hs-epgcell b { font-size: 2.3vh; font-weight: 700; text-shadow: 0 0.2vh 1vh #000; }
.hs-epgrow.hs-on .hs-epgcell small { text-shadow: 0 0.1vh 0.8vh #000; }
.hs-epgrow.hs-on .hs-epgcell:not(.hs-on) > div { filter: brightness(0.72); }
.hs-epgpic { position: absolute; top: 0; right: 0; bottom: 0; width: min(100%, 30vh); -webkit-mask-image: linear-gradient(90deg, transparent, #000 55%); animation: hs-in 300ms ease both; }
.hs-epgpic img { width: 100%; height: 100%; object-fit: cover; object-position: center 18%; display: block; }
.hs-epgpic::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 45%, #0b0b0db0); }
.hs-epgcell u { position: absolute; left: 0; bottom: 0; height: 0.55vh; background: var(--hs-acc); }
.hs-epgcell.hs-on > div { box-shadow: 0 0 0 0.3vh #ffffff70; }
.hs-epg.hs-focused .hs-epgcell.hs-on > div { box-shadow: 0 0 0 0.4vh var(--hs-acc), 0 0 4vh #ff6a1f66; }
.hs-epgnow { position: absolute; top: 3.8vh; bottom: 0; left: var(--hs-chw); right: 0; pointer-events: none; z-index: 1; }
.hs-epgnow i { position: absolute; top: 0; bottom: 0; width: 0.28vh; margin-left: -0.14vh; border-radius: 1vh; background: var(--hs-acc); box-shadow: 0 0 1.6vh 0.2vh #ff6a1f88; }
.hs-epgnow b { position: absolute; bottom: calc(100% + 0.3vh); left: 50%; transform: translateX(-50%); padding: 0.25vh 1.1vh; border-radius: 99px; background: var(--hs-acc); color: #140800; font-style: normal; font-size: 1.7vh; font-weight: 800; font-variant-numeric: tabular-nums; }
.hs-mbar { max-width: 52vh; margin: 0.4vh 0 0.8vh; }
.hs-mrow { transition: transform 0.14s ease, box-shadow 0.14s ease; }
.hs-mrow.hs-focused { transform: scale(1.015); box-shadow: 0 0 0 0.3vh var(--hs-acc), 0 1vh 3vh #000a; background: #ffffff18; }
.hs-mstand { display: inline-block; color: var(--hs-acc); font-size: 1.65vh; font-weight: 600; margin-top: 0.3vh; }
.hs-mfilters ~ .hs-info .hs-title { font-size: 3.8vh; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
/* Vorschaubilder tragen anders als Plakate keinen Titel. */
.hs-cap { position: absolute; inset: auto 0 0; padding: 3.4vh 1.2vh 1vh; border-radius: 0 0 1.4vh 1.4vh; font-size: 1.6vh; line-height: 1.25; font-weight: 600; background: linear-gradient(transparent, #000c 55%);
  text-shadow: 0 1px 4px #000; }
.hs-cap b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-weight: 600; }
.hs-capped .hs-badge { top: 0.8vh; bottom: auto; }
.hs-capped img { object-fit: cover; }

.hs-abc.hs-years span:not(.hs-key) { width: 5.2vh; height: 3vh; }
.hs-letter.hs-years { width: 44vh; }

/* Reihen untereinander: Weiterschauen, Neue Folgen, Anbieter */
.hs-shelves { --hs-step: 16.9vh; --hs-line: 31vh; }
.hs-shelves .hs-info { top: 12vh; height: 27vh; }
.hs-shelves .hs-title { font-size: 4.4vh; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.hs-shelves .hs-text { max-width: 96vh; font-size: 1.95vh; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.hs-stack { position: absolute; top: 40.5vh; left: 0; right: 0; bottom: 6vh; overflow: hidden; }
.hs-stack > div { transition: transform 200ms ease; }
.hs-shelf { position: relative; height: var(--hs-line); opacity: 0.55; transition: opacity 200ms ease; }
.hs-shelf.hs-on { opacity: 1; }
.hs-shelf h3 { margin: 0; height: 5vh; padding: 0.4vh var(--hs-pad) 0; font-size: 2.3vh; line-height: 3.4vh; font-weight: 700; color: #f4f1ee; }
.hs-shelf h3 small { font-size: 1.7vh; font-weight: 500; color: #b9b2ac; margin-left: 1.4vh; }
.hs-track { position: absolute; top: 5vh; left: var(--hs-pad); transition: transform 180ms ease; }
.hs-track .hs-card { position: absolute; top: 0; width: 15vh; height: 22.5vh; aspect-ratio: auto; }
.hs-track .hs-noart { font-size: 1.7vh; }
.hs-kinds { position: absolute; top: 7.6vh; right: var(--hs-pad); z-index: 5; display: flex; align-items: center; gap: 1.6vh; font-size: 1.75vh; font-weight: 600; color: #b9b2ac; }
.hs-kinds .hs-on { color: var(--hs-acc); }
/* Die Bretter unter „Weiterschauen“, übereinander wie im Schrank */
.hs-boards { position: absolute; top: 14vh; left: var(--hs-pad); z-index: 5; display: flex; flex-direction: column; gap: 0.6vh; font-size: 1.75vh; font-weight: 600; color: #b9b2ac; }
.hs-boards .hs-on { color: #f4f1ee; font-size: 2.4vh; }
.hs-stack.hs-focused .hs-chosen { transform: scale(1.06); z-index: 2; box-shadow: 0 0 0 0.35vh #0b0b0d, 0 0 0 0.75vh var(--hs-acc), 0 0 4vh 0.5vh #ff6a1f99; }

/* ---------- Mediathek: große Bühne und Reihen darunter ---------- */
.hs-backdrop { position: absolute; top: 0; right: 0; width: 82vw; height: 78vh; overflow: hidden; animation: hs-in 420ms ease both; }
.hs-backdrop img { width: 100%; height: 100%; object-fit: cover; object-position: center 22%; }
.hs-stshade { position: absolute; inset: 0; background: linear-gradient(#0b0b0dd0, #0b0b0d00 17%), linear-gradient(90deg, #0b0b0d 18%, #0b0b0dc8 36%, #0b0b0d00 64%), linear-gradient(#0b0b0d00 34%, #0b0b0dd8 60%, #0b0b0d 76%); }
.hs-sttext { position: absolute; left: var(--hs-pad); top: 13vh; height: 34vh; width: 46vw; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; gap: 1.3vh; }
.hs-sttext .hs-title { font-size: 5.8vh; line-height: 1.06; letter-spacing: -0.02em; padding-bottom: 0.3vh; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.hs-sttext .hs-title.hs-long { font-size: 4.5vh; }
.hs-sttext .hs-text { font-size: 2vh; line-height: 1.45; max-width: 76vh; }
.hs-stkick { font-size: 1.9vh; font-weight: 700; color: #ff8a4a; text-shadow: 0 1px 6px #000; }
.hs-stmeta { display: flex; align-items: center; gap: 1vh; font-size: 1.9vh; color: #e2dcd6; white-space: nowrap; text-shadow: 0 1px 6px #000; }
.hs-stmeta span + span::before { content: "·"; margin-right: 1vh; color: #8b847e; }
.hs-stmeta b { background: var(--hs-acc); color: #140800; border-radius: 0.8vh; padding: 0.35vh 1.1vh; margin-left: 0.6vh; text-shadow: none; }
.hs-tstack { position: absolute; top: 49.5vh; left: 0; right: 0; bottom: 6vh; overflow: hidden; -webkit-mask-image: linear-gradient(#000 88%, transparent); }
.hs-tstack > div { transition: transform 200ms ease; }
.hs-trow { position: relative; opacity: 0.5; transition: opacity 200ms ease; }
.hs-trow.hs-on { opacity: 1; }
.hs-trow h3 { margin: 0; height: 5.4vh; padding: 0.4vh var(--hs-pad) 0; font-size: 2.2vh; line-height: 3.4vh; font-weight: 700; }
.hs-ttrack { position: absolute; top: 5.4vh; left: var(--hs-pad); transition: transform 180ms ease; }
.hs-tslot { position: absolute; top: 0; }
.hs-tposter { width: 19.2vh; text-align: center; } .hs-twide { width: 36vh; }
.hs-timg { position: relative; border-radius: 1.4vh; background: #1b1a1c; box-shadow: 0 0.8vh 2.2vh #0009; transition: transform 130ms ease, box-shadow 130ms ease; }
.hs-tposter .hs-timg { height: 25.6vh; } .hs-twide .hs-timg { height: 20.2vh; }
.hs-timg img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; display: block; }
.hs-tcard b { display: block; margin-top: 1.2vh; font-size: 1.9vh; line-height: 2.4vh; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-tcard small { display: block; font-size: 1.6vh; line-height: 2.2vh; color: #a9a29b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-tposter small { margin-top: 1.1vh; font-weight: 600; } .hs-tcard small.hs-hot { color: #ffb48a; }
.hs-tname { position: absolute; left: 0; right: 0; bottom: 0; padding: 5vh 1.3vh 1.3vh; border-radius: 0 0 1.4vh 1.4vh; background: linear-gradient(transparent, #0b0b0de8 62%); text-align: left; font-size: 1.85vh; line-height: 1.2; font-weight: 800; }
.hs-tposter .hs-timg:has(.hs-stand) .hs-tname { padding-bottom: 2.4vh; }
/* Fehlt das Bild, steht der Name schon groß in der Kachel, und hinten bleibt es dunkel statt beim Bild von vorher. */
.hs-timg:has(> .hs-noart) .hs-tname { display: none; }
.hs-nopic { position: absolute; inset: 0; background: #0b0b0d; }
.hs-mfilters ~ .hs-info .hs-text { -webkit-line-clamp: 2; }
.hs-mfilters ~ .hs-info > * { flex: none; }
.hs-tstar { position: absolute; right: 0.9vh; top: 0.9vh; width: 3vh; height: 3vh; display: grid; place-items: center; border-radius: 50%; background: #0b0b0dc8; color: var(--hs-acc); font-size: 1.7vh; }
.hs-tnew { position: absolute; left: 0.9vh; top: 0.9vh; padding: 0.35vh 1vh; border-radius: 0.8vh; background: var(--hs-acc); color: #140800; font-size: 1.4vh; font-weight: 800; }
.hs-tstack.hs-focused .hs-chosen .hs-timg { transform: scale(1.04); z-index: 2; box-shadow: 0 0 0 0.35vh #0b0b0d, 0 0 0 0.8vh var(--hs-acc), 0 0 5vh 0.6vh #ff6a1f88; }
.hs-tstack.hs-focused .hs-tslot:has(.hs-chosen) { z-index: 2; }
.hs-sendung .hs-sttext { top: 9vh; height: 42vh; }
.hs-seasons { display: flex; align-items: center; gap: 1vh; margin-top: 0.8vh; font-size: 1.8vh; font-weight: 600; color: #cfc9c4; white-space: nowrap; }
.hs-seasons > span:not(.hs-key) { padding: 0.7vh 1.8vh; border-radius: 99px; background: #26252ad0; } .hs-seasons > .hs-on:not(.hs-key) { background: #f4f1ee; color: #140800; }
.hs-seasons em { font-style: normal; color: #b9b2ac; }
.hs-sendung .hs-tstack { top: 54vh; }
.hs-sendung .hs-ttrack { top: 1.6vh; } .hs-sendung .hs-twide { width: 39vh; } .hs-sendung .hs-twide .hs-timg { height: 22vh; }
.hs-eptext { position: absolute; top: 31.5vh; left: var(--hs-pad); margin: 0; max-width: 130vh; font-size: 1.85vh; line-height: 1.45; color: #c9c2bb; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
`;
