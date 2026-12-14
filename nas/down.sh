#!/usr/bin/env bash
# claude-remote :: stop the bridge daemon and the reverse tunnel on the NAS.
# Kills each supervisor's whole process group by the pgid stored in its pidfile
# (via setsid in up.sh). No pattern matching, so it can never signal the wrong
# process — including this script or its parent shell.
set -u
RUN="${CLAUDE_REMOTE_RUN:-$HOME/.claude-remote}"

stop_group(){
  local f="$1" name="$2"
  if [ ! -f "$f" ]; then echo "$name: not running"; return; fi
  local g; g="$(cat "$f" 2>/dev/null)"
  if [ -n "$g" ] && kill -0 "$g" 2>/dev/null; then
    kill -TERM -- -"$g" 2>/dev/null
    for _ in $(seq 1 20); do kill -0 "$g" 2>/dev/null || break; sleep 0.1; done
    kill -KILL -- -"$g" 2>/dev/null
    echo "$name: stopped (pgid $g)"
  else
    echo "$name: stale pidfile"
  fi
  rm -f "$f"
}

stop_group "$RUN/bridge.pid" bridge
stop_group "$RUN/tunnel.pid" tunnel
echo "done."
