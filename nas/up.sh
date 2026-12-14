#!/usr/bin/env bash
# claude-remote :: NAS side.
# Starts (and keeps alive) two background supervisors on the NAS:
#   1. the claude-bridge daemon            (wraps Claude Code, serves the web UI)
#   2. a reverse ssh tunnel to the device  (exposes the bridge on the Legion Go)
#
# No systemd here, so each runs in its own session/process-group via `setsid`
# with a restart loop. The pidfile stores the session-leader pid (== pgid), so
# down.sh can kill the whole group with `kill -- -<pgid>` — no fragile pattern
# matching that could ever signal the wrong process. Re-running is safe.
#
# Env overrides: BRIDGE_PORT (8765) · BRIDGE_DIR (/work/steamos-plugins) ·
#   BRIDGE_MODEL · BRIDGE_YOLO (1) · DEVICE_SSH (steamos)
set -u

HERE="$(cd "$(dirname "$0")/.." && pwd)"          # .../claude-remote
BRIDGE="$HERE/bridge/claude_bridge.py"
# load user config if present (KEY=VALUE, shell syntax)
[ -f "$HERE/claude-remote.conf" ] && . "$HERE/claude-remote.conf"
RUN="${CLAUDE_REMOTE_RUN:-$HOME/.claude-remote}"
mkdir -p "$RUN"

PORT="${BRIDGE_PORT:-8765}"
DEVICE_SSH="${DEVICE_SSH:-steamos}"
export BRIDGE_HOST=127.0.0.1
export BRIDGE_PORT="$PORT"
export BRIDGE_DIR="${BRIDGE_DIR:-$HOME}"
[ -n "${BRIDGE_MODEL:-}" ] && export BRIDGE_MODEL
export BRIDGE_YOLO="${BRIDGE_YOLO:-1}"
export REPO_URL="${REPO_URL:-}"

alive(){ [ -f "$1" ] && kill -0 "$(cat "$1" 2>/dev/null)" 2>/dev/null; }

# 1) bridge daemon ----------------------------------------------------------
if alive "$RUN/bridge.pid"; then
  echo "bridge: already running (pgid $(cat "$RUN/bridge.pid"))"
else
  setsid bash -c '
    echo $$ > "'"$RUN"'/bridge.pid"
    while true; do
      python3 "'"$BRIDGE"'"
      echo "[$(date "+%F %T")] bridge exited rc=$? — restarting in 3s"
      sleep 3
    done' >>"$RUN/bridge.log" 2>&1 &
  sleep 0.3
  echo "bridge: started (pgid $(cat "$RUN/bridge.pid" 2>/dev/null), port $PORT, dir $BRIDGE_DIR, yolo $BRIDGE_YOLO)"
fi

# 2) reverse tunnel to the device ------------------------------------------
if alive "$RUN/tunnel.pid"; then
  echo "tunnel: already running (pgid $(cat "$RUN/tunnel.pid"))"
else
  setsid bash -c '
    echo $$ > "'"$RUN"'/tunnel.pid"
    while true; do
      ssh -o ControlMaster=no -o ControlPath=none \
          -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 \
          -o ServerAliveCountMax=3 -o ConnectTimeout=10 -o BatchMode=yes -N \
          -R 127.0.0.1:'"$PORT"':127.0.0.1:'"$PORT"' "'"$DEVICE_SSH"'"
      echo "[$(date "+%F %T")] tunnel dropped rc=$? — retry in 5s"
      sleep 5
    done' >>"$RUN/tunnel.log" 2>&1 &
  sleep 0.3
  echo "tunnel: started (pgid $(cat "$RUN/tunnel.pid" 2>/dev/null), -> $DEVICE_SSH localhost:$PORT)"
fi

echo
echo "run dir : $RUN"
echo "logs    : $RUN/bridge.log  $RUN/tunnel.log"
echo "local UI: http://127.0.0.1:$PORT/"
