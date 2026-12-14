#!/usr/bin/env bash
# claude-remote :: device side (Legion Go / SteamOS).
# Opens the Claude Code web app FULLSCREEN in a dedicated, chromeless browser
# (kiosk) window — made to run as a Steam non-Steam game in Game Mode.
#
# The bridge is reached at 127.0.0.1:PORT through the reverse ssh tunnel the NAS
# keeps open (nas/up.sh). Nothing to configure on the device.
PORT="${BRIDGE_PORT:-8765}"
URL="http://127.0.0.1:${PORT}/"
PROFILE="$HOME/.config/claude-code-app"
SCALE="${APP_SCALE:-1.15}"     # text scale; raise for bigger UI

# Wait up to ~30s for the tunnel + bridge so launching right after boot shows
# the UI instead of a connection error.
for i in $(seq 1 30); do
  curl -sf -m2 "$URL" >/dev/null 2>&1 && break
  sleep 1
done

COMMON=(--kiosk --start-fullscreen --window-position=0,0
  --force-device-scale-factor="$SCALE" --high-dpi-support=1
  --no-first-run --no-default-browser-check --disable-translate
  --disable-features=TranslateUI --overscroll-history-navigation=0
  --user-data-dir="$PROFILE" --class=claude-code --app="$URL")

if flatpak info com.google.Chrome >/dev/null 2>&1; then
  exec flatpak run com.google.Chrome "${COMMON[@]}"
elif flatpak info com.microsoft.Edge >/dev/null 2>&1; then
  exec flatpak run com.microsoft.Edge "${COMMON[@]}"
elif command -v chromium >/dev/null 2>&1; then
  exec chromium "${COMMON[@]}"
else
  exec xdg-open "$URL"   # last resort
fi
