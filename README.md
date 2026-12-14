# claude-remote

Drive **Claude Code** on a Steam Deck / handheld without the terminal.

Claude Code runs on a **host** (a NAS, a server, or the handheld itself — wherever
`claude` is installed and logged in). The handheld is a thin client: a **Decky
plugin** (start/stop + live progress in the Quick Access Menu) and a **Steam web
app** (a full chat UI in a browser window).

```
  Handheld (SteamOS)                          Host (where claude runs)
  ┌───────────────────────────┐   ssh -R     ┌──────────────────────────┐
  │ Browser app ─┐            │◀────tunnel────│ claude-bridge daemon      │
  │ Decky plugin ┴▶ 127.0.0.1:8765            │  wraps `claude` (stream)  │
  │                           │               │  serves web UI + SSE API  │
  └───────────────────────────┘               └──────────────────────────┘
```

When the handheld can't ssh **to** the host, the host pushes the bridge port onto
the device with a reverse tunnel (`ssh -R`). Both the daemon and the tunnel are
supervised (auto-restart) by `nas/up.sh`.

## Layout

| path | what |
|------|------|
| `bridge/claude_bridge.py` | the daemon (stdlib only): SSE + REST, serves the UI |
| `bridge/webapp/index.html` | the chat web app (no build step) |
| `nas/up.sh` `down.sh` `status.sh` | start / stop / inspect on the NAS |
| `device/claude-remote-app.sh` | launcher for the Steam web app (runs on the device) |
| `decky/` | the Decky plugin (`plugin.json`, `main.py`, `src/`, built `dist/`) |

## Configuration

Copy `claude-remote.conf.example` to `claude-remote.conf` and edit it (the real
file is git-ignored). `nas/up.sh` sources it. Keys: `BRIDGE_PORT`, `BRIDGE_DIR`
(initial working dir — you can switch projects live in the app), `DEVICE_SSH`
(ssh host of the handheld, as seen from the bridge machine), `APP_SCALE`,
`BRIDGE_YOLO` (1 = accept tool calls without a prompt, needed for a headless
session; 0 = refuse un-allowed tools), and `REPO_URL` (for OTA updates).

## Host side (where Claude runs)

```bash
cd claude-remote
cp claude-remote.conf.example claude-remote.conf   # then edit
./nas/up.sh        # starts the bridge + reverse tunnel (idempotent)
./nas/status.sh    # bridge up? tunnel up? device reachable?
./nas/down.sh      # stop both
```

Runs anywhere `claude` is installed and logged in — a NAS, a server, or the
handheld itself. There is no systemd assumption; to survive a reboot add
`up.sh` to whatever runs at boot (e.g. a cron `@reboot` entry).

## Device side

**Web app (Steam):** copy `device/claude-remote-app.sh` to the device, then in
Desktop Mode → Steam → *Add a Non-Steam Game* → point it at the script, name it
"Claude Code". It opens the UI in a dedicated Chrome window (flatpak
`com.google.Chrome`). Nothing to configure — it reaches the bridge through the
tunnel at `127.0.0.1:8765`.

**Decky plugin:** copy the `decky/` tree to `~/homebrew/plugins/Claude Code` on
the device and restart Decky (`sudo systemctl restart plugin_loader`). The panel
shows session state, a live tail of what Claude is doing, and a quick message box.

## Rebuilding the Decky frontend

Needs Node. Built in the `touchkeys-build` podman container on the device:

```bash
rsync -az decky/ steamos:dev/claude-code-decky/
ssh steamos 'podman exec touchkeys-build bash -lc "cd /src/claude-code-decky && npm install && npm run build"'
rsync -az steamos:dev/claude-code-decky/dist/ decky/dist/
```

## Updating (OTA)

Set `REPO_URL` in `claude-remote.conf` (a public repo needs no credentials) and
make the host's `claude-remote` dir a clone of it. Then the Decky plugin's
**OTA** panel has a **בדוק ועדכן** button that:
1. tells the bridge to `git pull` and restart (updates the bridge + web app), and
2. pulls the repo on the device and refreshes the plugin files (then restart
   Decky to load them).

## Security note

`BRIDGE_YOLO=1` means the Claude session accepts every tool call without a
prompt (it has to — there is no interactive approver on the device). It runs as
the host user with the working directory you configure (`BRIDGE_DIR`, default
`$HOME`). The bridge binds
only to `127.0.0.1` and is reachable from the device solely through the ssh
tunnel; it is never exposed on the LAN.
