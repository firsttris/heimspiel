#!/bin/bash
# Baut das Plugin, spielt es auf das Gerät und lädt es dort neu. Das Ziel steht in .deploy.env:
#   DECK=deck@steammachine
#   SSH_OPTS="-i ~/.ssh/mein_schluessel"
# Weitere Geräte: eigene Datei anlegen und angeben, etwa ./deploy.sh .deploy.env.deck
set -e; cd "$(dirname "$0")"
env="${1:-.deploy.env}"; [ -f "$env" ] && . "./$env"
: "${DECK:?DECK fehlt, siehe Kopf dieser Datei}"
PORT=18081; TARGET=homebrew/plugins/Heimspiel
npx tsc --noEmit; npm run -s build >/dev/null 2>&1; cp py/*.py dist/
scp -qr $SSH_OPTS dist/index.js dist/*.py dist/regal dist/browser "$DECK:$TARGET/dist/"
scp -q $SSH_OPTS main.py package.json "$DECK:$TARGET/"
# Steams Entwicklerschnittstelle, über die sich das Plugin neu laden lässt
ssh $SSH_OPTS -o ExitOnForwardFailure=yes -L "127.0.0.1:$PORT:127.0.0.1:8080" "$DECK" sleep 25 & TUNNEL=$!
trap 'kill $TUNNEL 2>/dev/null' EXIT
sleep 1; node tools/neu-laden.mjs $PORT
