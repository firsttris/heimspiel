#!/bin/bash
# Auf dem Gerät mit sudo ausführen: legt das Backend in Deckys Plugin-Ordner und startet Decky neu.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
target=/home/deck/homebrew/plugins/Heimspiel
install -o deck -g deck -m 644 "$here/main.py" "$target/main.py"
systemctl restart plugin_loader
echo "Heimspiel ist eingerichtet."
