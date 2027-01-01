// Läuft in der Seite selbst: Spulen nimmt Netflix nur über seinen eigenen Player an, direkt am Video bricht es ab.
addEventListener("heimspiel-spulen", (e) => {
  try {
    const { videoPlayer } = netflix.appContext.state.playerApp.getAPI();
    const id = videoPlayer.getAllPlayerSessionIds().find((x) => x.startsWith("watch")) ?? videoPlayer.getAllPlayerSessionIds()[0];
    const player = videoPlayer.getVideoPlayerBySessionId(id);
    player.seek(Math.max(0, Math.min(player.getDuration() - 1000, player.getCurrentTime() + e.detail * 1000)));
  } catch (error) {
    console.warn("[heimspiel] Spulen", error);
  }
});
