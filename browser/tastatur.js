// Bildschirmtastatur für Textfelder. Was man tippt, geht nur in das Feld der Seite.
var heimspielTastatur = (() => {
  const LETTERS = ["1234567890", "qwertzuiopü", "asdfghjklöä", "yxcvbnmß.-_"];
  const SIGNS = ["1234567890", '!"§$%&/()=?', "+*#'~<>|{}[]", "€,;:\\^°`´.-_"];
  let box,
    field,
    at = { r: 1, c: 0 },
    signs = false,
    big = false,
    rows = [],
    done;

  const type = (value) => {
    // React merkt sich den Wert selbst; nur über den echten Setter bekommt es die Änderung mit.
    Object.getOwnPropertyDescriptor(field.constructor.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const put = (text) => type(field.value + text);
  const erase = () => type([...field.value].slice(0, -1).join(""));
  const space = () => put(" ");
  const finish = () => {
    const end = done;
    close();
    end?.();
  };
  function draw() {
    const keys = (signs ? SIGNS : LETTERS).map((line) =>
      [...line].map((k) => {
        const text = big && !signs && k !== "ß" ? k.toUpperCase() : k;
        return { text, run: () => put(text) };
      }),
    );
    rows = [
      ...keys,
      [
        { text: big ? "⇧ groß" : "⇧ klein", run: () => (big = !big) },
        { text: signs ? "abc" : "#+=", run: () => (signs = !signs) },
        { text: "@", run: () => put("@") },
        { text: "Leerzeichen", wide: true, run: space },
        { text: "⌫", run: erase },
        { text: "Fertig", run: finish },
      ],
    ];
    at.c = Math.min(at.c, rows[at.r].length - 1);
    box.replaceChildren(
      ...rows.map((row, r) => {
        const line = document.createElement("div");
        line.append(
          ...row.map((key, c) => {
            const b = document.createElement("b");
            b.textContent = key.text;
            b.className = (r === at.r && c === at.c ? "da " : "") + (key.wide ? "weit" : "");
            return b;
          }),
        );
        return line;
      }),
      Object.assign(document.createElement("small"), { textContent: "X löscht · Y Leerzeichen · ☰ fertig · B schließt" }),
    );
  }
  function open(input, end) {
    close();
    [field, done] = [input, end];
    field.focus();
    box = Object.assign(document.createElement("div"), { className: "heimspiel-tasten" });
    document.documentElement.append(box);
    draw();
  }
  function close() {
    box?.remove();
    box = undefined;
  }
  function press(what) {
    if (!field.isConnected) return close();
    const line = rows[at.r];
    if (what === "links" || what === "rechts") at.c = (at.c + (what === "links" ? -1 : 1) + line.length) % line.length;
    else if (what === "hoch" || what === "runter") {
      // Die letzte Reihe hat weniger Tasten: dieselbe Stelle, nicht dieselbe Nummer.
      const share = (at.c + 0.5) / line.length;
      at.r = (at.r + (what === "hoch" ? -1 : 1) + rows.length) % rows.length;
      at.c = Math.floor(share * rows[at.r].length);
    } else if (what === "A") line[at.c].run();
    else if (what === "B") close();
    else if (what === "X") erase();
    else if (what === "Y") space();
    else if (what === "start") finish();
    if (box) draw();
  }
  return {
    open,
    close,
    press,
    get isOpen() {
      return !!box;
    },
  };
})();
