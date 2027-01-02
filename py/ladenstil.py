"""Steams Shop in unseren Farben. Der Shop ist eine Webseite in Steam; der Stil kommt hinein, bevor sie etwas zeigt.

Was darin steht, rechnet die Oberfläche aus (src/ladenstil.ts). Hier wird er nur übergeben und gemeldet, welche
Stildateien eine Seite benutzt.
"""
import json
import threading
from urllib.parse import urlparse

import seite

SHOP = "store.steampowered.com"
# Anmelden, Warenkorb und Konto bleiben, wie Valve sie zeigt.
SCRIPT = """(() => {
  if (location.host !== %s || top !== self || /^\\/(login|join|cart|checkout|account|parental|twofactor|phone)/.test(location.pathname)) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(%s);
  const old = window.__heimspiel;
  window.__heimspiel = sheet;
  document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter((s) => s !== old), sheet];
})()"""
UNDO = "document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== window.__heimspiel)"
LINKS = "[...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href)"


class Shop:
    def __init__(self, tell):
        """`tell` bekommt die Adressen der Stildateien jeder Seite, die geladen hat, und None, wenn der Shop zu ist."""
        self.tell = tell
        self.css = ""
        self.lock = threading.Lock()
        self.tab = None
        self.script = None
        self.asked = set()

    def open(self, css: str) -> bool:
        """Hängt sich an den Shop, falls er offen ist, und gibt ihm den Stil. Eine bestehende Verbindung bleibt."""
        with self.lock:
            fresh = css != self.css
            self.css = css
            if self.tab:
                if fresh:
                    self._style()
                return True
            page = next((p for p in seite.pages() if p.get("type") == "page" and urlparse(p["url"]).hostname == SHOP), None)
            if not page:
                return False
            self.tab = seite.Page(page, None)
            threading.Thread(target=self._listen, args=(self.tab,), daemon=True).start()
            self.tab.send("Page.enable")
            self._style()
            self._ask()
            return True

    def close(self):
        """Ohne Verbindung vergisst Steam den Stil für neue Seiten."""
        with self.lock:
            if self.tab:
                try:
                    self.tab.send("Runtime.evaluate", expression=UNDO)
                except OSError:
                    pass
                self._forget(self.tab)

    def _forget(self, tab):
        """Gleich und nicht erst, wenn das Lesen endet: Sonst gälte die alte Verbindung beim nächsten Öffnen noch."""
        tab.close()
        if self.tab is tab:
            self.tab = self.script = None
            self.asked.clear()

    def _style(self):
        source = SCRIPT % (json.dumps(SHOP), json.dumps(self.css))
        if self.script:
            self.tab.send("Page.removeScriptToEvaluateOnNewDocument", identifier=self.script)
        self.tab.send("Page.addScriptToEvaluateOnNewDocument", source=source)
        self.tab.send("Runtime.evaluate", expression=source)

    def _ask(self):
        self.asked.add(self.tab.send("Runtime.evaluate", expression=LINKS, returnByValue=True))

    def _listen(self, tab):
        try:
            while True:
                message = tab.read()
                result = message.get("result") or {}
                if message.get("method") in ("Page.domContentEventFired", "Page.loadEventFired"):
                    self._ask()
                elif "identifier" in result:
                    self.script = result["identifier"]
                elif message.get("id") in self.asked:
                    self.asked.discard(message["id"])
                    self.tell(result.get("result", {}).get("value") or [])
        except (OSError, ValueError, AttributeError):
            pass
        finally:
            with self.lock:
                lost = self.tab is tab
                self._forget(tab)
            if lost:
                self.tell(None)
