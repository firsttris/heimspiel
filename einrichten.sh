#!/bin/bash
# Auf einem neuen Gerät einmal mit sudo ausführen: installiert Decky, falls es fehlt, und richtet Heimspiel ein.
# Danach das Gerät neu starten. Spätere Fassungen spielt deploy.sh ohne sudo auf.
set -e
: "${SUDO_USER:?Bitte mit sudo ausführen}"
here="$(cd "$(dirname "$0")" && pwd)"
home="$(getent passwd "$SUDO_USER" | cut -d: -f6)"
target="$home/homebrew/plugins/Heimspiel"
if [ ! -x "$home/homebrew/services/PluginLoader" ]; then
  installer="$(mktemp -d)/install_release.sh"
  curl -fL https://github.com/SteamDeckHomebrew/decky-installer/releases/latest/download/install_release.sh -o "$installer"
  bash "$installer"
fi
[ -x "$home/homebrew/services/PluginLoader" ] || { echo "Decky ließ sich nicht installieren."; exit 1; }
mkdir -p "$target"
install -m 644 "$here/plugin.json" "$target/"
# Diese Teile darf deploy.sh später ohne sudo ersetzen
install -d -o "$SUDO_USER" -g "$SUDO_USER" "$target/dist"
install -o "$SUDO_USER" -g "$SUDO_USER" -m 644 "$here/main.py" "$here/package.json" "$target/"
install -o "$SUDO_USER" -g "$SUDO_USER" -m 644 "$here"/dist/index.js "$here"/dist/*.py "$target/dist/"
install -d -o "$SUDO_USER" -g "$SUDO_USER" "$target/dist/regal" "$target/dist/regal/schriften"
install -o "$SUDO_USER" -g "$SUDO_USER" -m 644 "$here"/dist/regal/*.* "$target/dist/regal/"
install -o "$SUDO_USER" -g "$SUDO_USER" -m 644 "$here"/dist/regal/schriften/* "$target/dist/regal/schriften/"
install -d -o "$SUDO_USER" -g "$SUDO_USER" "$target/dist/browser"
install -o "$SUDO_USER" -g "$SUDO_USER" -m 644 "$here"/dist/browser/* "$target/dist/browser/"
systemctl restart plugin_loader
echo "Heimspiel ist eingerichtet. Bitte das Gerät jetzt neu starten."
