// Schließt den Browser; eine Seite darf das nicht selbst.
chrome.runtime.onMessage.addListener(async (what) => {
  if (what !== "ende") return;
  for (const w of await chrome.windows.getAll()) chrome.windows.remove(w.id);
});
