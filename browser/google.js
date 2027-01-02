// Nur die Anmeldung bei Google: Rahmen und Tastatur, sonst nichts.
var heimspielSeite = {
  name: "YouTube",
  playing: () => false,
  video: () => undefined,
  seek() {},
  isRoot: () => history.length < 2,
  layer: () => undefined,
  closeLayer: () => undefined,
  nextPage: () => undefined,
  offer: () => undefined,
  leavePlayer: () => undefined,
  languages: () => undefined,
  needless: () => false,
  pauseButton: "button",
  controls: () => undefined,
};
