#!/usr/bin/env bash
# claude-remote :: show NAS-side status.
set -u
RUN="${CLAUDE_REMOTE_RUN:-$HOME/.claude-remote}"
PORT="${BRIDGE_PORT:-8765}"
DEVICE_SSH="${DEVICE_SSH:-steamos}"

show(){ local f="$1" n="$2"; if [ -f "$f" ] && kill -0 "$(cat "$f")" 2>/dev/null; then
  echo "$n: UP (supervisor $(cat "$f"))"; else echo "$n: down"; fi; }
show "$RUN/bridge.pid" bridge
show "$RUN/tunnel.pid" tunnel

echo -n "local bridge  : "; curl -s -m3 "http://127.0.0.1:$PORT/health" || echo "unreachable"; echo
echo -n "device tunnel : "
timeout 12 ssh -o BatchMode=yes -o ConnectTimeout=6 "$DEVICE_SSH" \
  "curl -s -m3 http://127.0.0.1:$PORT/health || echo unreachable" 2>/dev/null || echo "device offline"
echo
echo "recent bridge log:"; tail -n 5 "$RUN/bridge.log" 2>/dev/null | sed 's/^/  /'
echo "recent tunnel log:"; tail -n 5 "$RUN/tunnel.log" 2>/dev/null | sed 's/^/  /'
