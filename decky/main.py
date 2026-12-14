"""
Claude Code — Decky plugin backend.

Talks to the claude-bridge daemon, reached on the device at 127.0.0.1:<port>
via the reverse ssh tunnel that the NAS keeps open. All HTTP work runs in a
thread-pool executor so the Decky asyncio loop is never blocked.
"""
import asyncio
import base64
import json
import os
import shutil
import subprocess
import urllib.request

PORT = int(os.environ.get("CLAUDE_BRIDGE_PORT", "8765"))
BASE = "http://127.0.0.1:%d" % PORT


def _http(path, obj=None, timeout=10):
    url = BASE + path
    if obj is None:
        req = urllib.request.Request(url, method="GET")
    else:
        req = urllib.request.Request(
            url, data=json.dumps(obj).encode("utf-8"),
            headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8") or "{}")


def _self_update(repo_url):
    """Clone/pull the repo and copy the plugin's runtime files into place.
    Runs as root (Decky backend), so it can write the root-owned plugin dir.
    Works without credentials for a public repo."""
    plugin_dir = os.path.dirname(os.path.abspath(__file__))
    src = "/tmp/claude-remote-src"
    try:
        if os.path.isdir(os.path.join(src, ".git")):
            subprocess.run(["git", "-C", src, "pull", "--ff-only"],
                           capture_output=True, text=True, timeout=120)
        else:
            shutil.rmtree(src, ignore_errors=True)
            r = subprocess.run(["git", "clone", "--depth", "1", repo_url, src],
                               capture_output=True, text=True, timeout=180)
            if r.returncode != 0:
                return {"ok": False, "error": (r.stdout + r.stderr).strip()[:300]}
        decky_src = os.path.join(src, "decky")
        if not os.path.isdir(decky_src):
            return {"ok": False, "error": "decky/ not found in repo"}
        for item in ["dist", "assets", "main.py", "plugin.json", "package.json"]:
            s = os.path.join(decky_src, item)
            d = os.path.join(plugin_dir, item)
            if os.path.isdir(s):
                shutil.rmtree(d, ignore_errors=True)
                shutil.copytree(s, d)
            elif os.path.isfile(s):
                shutil.copy2(s, d)
        return {"ok": True, "note": "restart Decky to load the new plugin"}
    except Exception as e:
        return {"ok": False, "error": str(e)}


class Plugin:
    async def _run(self, path, obj=None, timeout=10):
        loop = asyncio.get_event_loop()
        try:
            res = await loop.run_in_executor(None, lambda: _http(path, obj, timeout))
            if isinstance(res, dict):
                res.setdefault("ok", True)
                return res
            return {"ok": True, "data": res}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    # --- callables exposed to the frontend ---
    async def status(self):
        return await self._run("/status", None, 5)

    async def send(self, text):
        return await self._run("/prompt", {"text": text}, 15)

    async def start(self):
        return await self._run("/start", {}, 15)

    async def stop(self):
        return await self._run("/stop", {}, 10)

    async def get_version(self):
        return await self._run("/version", None, 8)

    async def apply_update(self):
        out = {"ok": True, "steps": []}
        ver = await self._run("/version", None, 8)
        repo = (ver or {}).get("repo_url") or ""
        nas = await self._run("/update", {}, 90)
        out["steps"].append({"nas": nas})
        if repo:
            loop = asyncio.get_event_loop()
            dev = await loop.run_in_executor(None, lambda: _self_update(repo))
            out["steps"].append({"device": dev})
        else:
            out["steps"].append({"device": {"ok": False, "error": "no repo_url configured"}})
        out["version"] = ver
        out["ok"] = bool(nas.get("ok"))
        return out

    async def get_assets(self):
        """Return the Steam artwork as base64 (+ icon path on disk)."""
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")

        def b64(name):
            try:
                with open(os.path.join(d, name), "rb") as f:
                    return base64.b64encode(f.read()).decode("ascii")
            except Exception:
                return ""
        return {
            "ok": True,
            "icon_path": os.path.join(d, "icon.png"),
            "portrait": b64("portrait.png"),
            "hero": b64("hero.png"),
            "logo": b64("logo.png"),
            "header": b64("header.png"),
        }

    # --- decky lifecycle ---
    async def _main(self):
        pass

    async def _unload(self):
        pass
