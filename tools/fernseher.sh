#!/bin/bash
# Fernseher aus, Steam Machine bleibt an: zum Entwickeln, ohne jemanden zu stören. Läuft über HDMI-CEC.
#   tools/fernseher.sh aus     Fernseher aus, das Gerät bleibt wach
#   tools/fernseher.sh an      Fernseher an, das Gerät schläft wieder zusammen mit ihm ein
#   tools/fernseher.sh normal  nur die Einstellung zurück, der Fernseher bleibt, wie er ist
#   tools/fernseher.sh stand   zeigt die Einstellung
# Ziel wie bei deploy.sh aus .deploy.env; eine andere Datei als zweites Argument.
set -e; cd "$(dirname "$0")/.."
env="${2:-.deploy.env}"; [ -f "$env" ] && . "./$env"
: "${DECK:?DECK fehlt, siehe Kopf von deploy.sh}"
case "$1" in aus|an|normal|stand) ;; *) sed -n '2,7s/^# \{0,1\}//p' "$0"; exit 1;; esac
ssh $SSH_OPTS "$DECK" bash -s "$1" <<'GERAET'
set -e; export XDG_RUNTIME_DIR="/run/user/$(id -u)"
steamos="com.steampowered.SteamOSManager1 /com/steampowered/SteamOSManager1 com.steampowered.SteamOSManager1.HdmiCec2"
cec="com.steampowered.CecDaemon1 /com/steampowered/CecDaemon1/Devices/Cec0 com.steampowered.CecDaemon1.CecDevice1"
# Derselbe Schalter wie in Steam unter Einstellungen, Anzeige, HDMI-CEC.
mit_fernseher() { busctl --user set-property $steamos SuspendDevice b "$1"; }
case "$1" in
  aus) mit_fernseher false
       [ "$(busctl --user get-property $steamos SuspendDevice)" = "b false" ] || { echo "Die Einstellung greift nicht, der Fernseher bleibt an."; exit 1; }
       sleep 1; busctl --user call $cec Standby y 0 ;;
  an) mit_fernseher true; busctl --user call $cec Wake ;;
  normal) mit_fernseher true ;;
esac
[ "$(busctl --user get-property $steamos SuspendDevice)" = "b true" ] && echo "Das Gerät schläft mit dem Fernseher ein." || echo "Das Gerät bleibt an, wenn der Fernseher ausgeht."
GERAET
