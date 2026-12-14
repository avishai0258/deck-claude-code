#!/usr/bin/env python3
"""
claude-bridge — a small local daemon that wraps the Claude Code CLI and exposes
it over a simple HTTP API (SSE for live progress + POST for input), plus it
serves the web chat UI.

Runs on the NAS where `claude` is installed and logged in. The Legion Go (Decky
plugin + Steam web app) connects to it, normally through an ssh tunnel.

No third-party dependencies — Python 3 stdlib only.

Endpoints:
  GET  /                 -> web chat UI (webapp/index.html)
  GET  /events           -> Server-Sent Events stream of session events
  GET  /status           -> JSON snapshot (running, busy, cwd, recent lines)
  POST /prompt  {text}   -> send a user message to the session (starts it if needed)
  POST /start   {cwd?}   -> start/ensure the session
  POST /stop             -> stop (kill) the session
  GET  /health           -> "ok"

Config via env:
  BRIDGE_HOST  (default 127.0.0.1)
  BRIDGE_PORT  (default 8765)
  BRIDGE_DIR   (default /work/steamos-plugins)  working directory for Claude
  BRIDGE_MODEL (optional)                        --model override
  BRIDGE_YOLO  (default 1)  1 = --dangerously-skip-permissions (needed so the
               assistant can actually run commands/edit files without an
               interactive approval prompt it cannot show here). Set to 0 to
               make Claude refuse tool calls it is not pre-allowed to run.
"""
import glob
import json
import os
import re
import signal
import subprocess
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from queue import Queue, Empty
from urllib.parse import urlparse, parse_qs

HOST = os.environ.get("BRIDGE_HOST", "127.0.0.1")
PORT = int(os.environ.get("BRIDGE_PORT", "8765"))
WORKDIR = os.environ.get("BRIDGE_DIR") or os.path.expanduser("~")
MODEL = os.environ.get("BRIDGE_MODEL") or None
YOLO = os.environ.get("BRIDGE_YOLO", "1") not in ("0", "", "false", "no")
WEBAPP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "webapp")
PROJECTS_DIR = os.path.join(os.path.expanduser("~"), ".claude", "projects")
REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # claude-remote/
REPO_URL = os.environ.get("REPO_URL", "")


def _git(args, timeout=90):
    try:
        r = subprocess.run(["git", "-C", REPO_DIR] + args,
                           capture_output=True, text=True, timeout=timeout)
        return r.returncode, (r.stdout + r.stderr).strip()
    except Exception as e:
        return 1, str(e)


def _is_git():
    return os.path.isdir(os.path.join(REPO_DIR, ".git"))


def _version():
    v = ""
    try:
        with open(os.path.join(REPO_DIR, "VERSION")) as f:
            v = f.read().strip()
    except Exception:
        pass
    rc, rev = _git(["rev-parse", "--short", "HEAD"]) if _is_git() else (1, "")
    return {"version": v, "rev": rev if rc == 0 else "",
            "repo_url": REPO_URL, "is_git": _is_git()}


def _slug(path):
    """Claude Code's project-dir slug: every non-alphanumeric char -> '-'."""
    return re.sub(r"[^A-Za-z0-9]", "-", path)


def _project_dir(cwd):
    return os.path.join(PROJECTS_DIR, _slug(cwd))


def _first_text(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        for b in content:
            if isinstance(b, dict) and b.get("type") == "text":
                return b.get("text", "")
    return ""


def _is_toolresult_only(content):
    if not isinstance(content, list):
        return False
    return len(content) > 0 and all(
        isinstance(b, dict) and b.get("type") == "tool_result" for b in content)


def list_conversations(cwd):
    """Metadata for every past session in this project directory, newest first."""
    pdir = _project_dir(cwd)
    out = []
    for fp in glob.glob(os.path.join(pdir, "*.jsonl")):
        sid = os.path.splitext(os.path.basename(fp))[0]
        title = ""
        first_ts = None
        try:
            with open(fp, "r", errors="replace") as f:
                for i, ln in enumerate(f):
                    if i > 400:
                        break
                    ln = ln.strip()
                    if not ln:
                        continue
                    try:
                        o = json.loads(ln)
                    except Exception:
                        continue
                    if o.get("type") == "user" and isinstance(o.get("message"), dict):
                        c = o["message"].get("content")
                        if _is_toolresult_only(c):
                            continue
                        txt = _first_text(c).strip()
                        # skip command/meta-ish first messages
                        if not txt or txt.startswith("<") or txt.startswith("Caveat:"):
                            continue
                        title = txt
                        first_ts = o.get("timestamp")
                        break
        except Exception:
            continue
        st = 0
        try:
            st = os.path.getmtime(fp)
        except Exception:
            pass
        out.append({
            "id": sid,
            "title": (title[:70] or "(שיחה ללא כותרת)"),
            "mtime": st,
            "first_ts": first_ts,
        })
    out.sort(key=lambda x: x["mtime"], reverse=True)
    return out


def read_conversation(cwd, sid, cap=600):
    """Parse a session jsonl into displayable items for the web UI."""
    fp = os.path.join(_project_dir(cwd), sid + ".jsonl")
    items = []
    if not os.path.isfile(fp):
        return items
    with open(fp, "r", errors="replace") as f:
        for ln in f:
            ln = ln.strip()
            if not ln:
                continue
            try:
                o = json.loads(ln)
            except Exception:
                continue
            t = o.get("type")
            m = o.get("message")
            if t == "user" and isinstance(m, dict):
                c = m.get("content")
                if _is_toolresult_only(c):
                    continue
                txt = _first_text(c).strip()
                if not txt or txt.startswith("<command") or txt.startswith("Caveat:"):
                    continue
                items.append({"type": "user", "text": txt})
            elif t == "assistant" and isinstance(m, dict):
                for b in (m.get("content") or []):
                    if not isinstance(b, dict):
                        continue
                    if b.get("type") == "text" and b.get("text", "").strip():
                        items.append({"type": "assistant", "text": b["text"]})
                    elif b.get("type") == "tool_use":
                        items.append({"type": "tool", "name": b.get("name"),
                                      "summary": _tool_summary(b.get("name"), b.get("input"))})
    if len(items) > cap:
        items = items[-cap:]
    return items


def list_projects():
    """Every Claude project dir whose real cwd still exists on this machine."""
    out, seen = [], set()
    for d in glob.glob(os.path.join(PROJECTS_DIR, "*")):
        if not os.path.isdir(d):
            continue
        js = sorted(glob.glob(os.path.join(d, "*.jsonl")),
                    key=lambda p: os.path.getmtime(p), reverse=True)
        if not js:
            continue
        cwd = None
        try:
            with open(js[0], "r", errors="replace") as f:
                for i, ln in enumerate(f):
                    if i > 80:
                        break
                    try:
                        o = json.loads(ln)
                    except Exception:
                        continue
                    if o.get("cwd"):
                        cwd = o["cwd"]
                        break
        except Exception:
            pass
        if not cwd or not os.path.isdir(cwd) or cwd in seen:
            continue
        seen.add(cwd)
        out.append({"cwd": cwd,
                    "name": os.path.basename(cwd.rstrip("/")) or cwd,
                    "count": len(js),
                    "mtime": os.path.getmtime(js[0])})
    out.sort(key=lambda x: x["mtime"], reverse=True)
    return out


def _short(v, n=140):
    try:
        s = v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
    except Exception:
        s = str(v)
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1] + "…"


def _tool_summary(name, inp):
    inp = inp or {}
    if name == "Bash":
        return "$ " + _short(inp.get("command", ""))
    if name in ("Edit", "Write", "Read", "NotebookEdit"):
        return name + " " + _short(inp.get("file_path", ""))
    if name in ("Grep", "Glob"):
        return name + " " + _short(inp.get("pattern", inp.get("query", "")))
    return name + " " + _short(inp)


class Session:
    def __init__(self):
        self.proc = None
        self.lock = threading.Lock()
        self.busy = False
        self.session_id = None
        self.model = None
        self.cwd = WORKDIR
        self.started_at = None
        self.last_result = None
        self.subscribers = set()          # set[Queue]
        self.backlog = deque(maxlen=600)   # recent events for replay
        self.lines = deque(maxlen=40)      # compact one-liners for Decky tail

    # ---- event fan-out -------------------------------------------------
    def emit(self, ev):
        ev.setdefault("t", round(time.time(), 3))
        self.backlog.append(ev)
        for q in list(self.subscribers):
            try:
                q.put_nowait(ev)
            except Exception:
                pass

    def _line(self, s):
        self.lines.append({"t": round(time.time(), 3), "s": s})

    # ---- lifecycle -----------------------------------------------------
    def running(self):
        return self.proc is not None and self.proc.poll() is None

    def start(self, cwd=None, resume=None):
        with self.lock:
            if self.running():
                return
            if cwd:
                self.cwd = cwd
            if not os.path.isdir(self.cwd):
                self.cwd = WORKDIR
            cmd = [
                "claude", "-p",
                "--input-format", "stream-json",
                "--output-format", "stream-json",
                "--verbose",
            ]
            if resume:
                cmd += ["--resume", resume]
            if YOLO:
                cmd.append("--dangerously-skip-permissions")
            if self.model or MODEL:
                cmd += ["--model", self.model or MODEL]
            self.proc = subprocess.Popen(
                cmd, cwd=self.cwd,
                stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                stderr=subprocess.PIPE, text=True, bufsize=1,
            )
            self.busy = False
            self.session_id = None
            self.started_at = time.time()
            self.backlog.clear()
            self.lines.clear()
            self.emit({"type": "status", "state": "starting", "cwd": self.cwd})
            threading.Thread(target=self._read_loop, args=(self.proc,), daemon=True).start()
            threading.Thread(target=self._err_loop, args=(self.proc,), daemon=True).start()

    def send(self, text):
        self.start()
        msg = {"type": "user",
               "message": {"role": "user", "content": [{"type": "text", "text": text}]}}
        with self.lock:
            if not self.running():
                self.emit({"type": "error", "text": "session not running"})
                return
            self.busy = True
            self.emit({"type": "user", "text": text})
            self._line("\U0001F9D1 " + _short(text, 80))
            try:
                self.proc.stdin.write(json.dumps(msg, ensure_ascii=False) + "\n")
                self.proc.stdin.flush()
            except Exception as e:
                self.emit({"type": "error", "text": "write failed: %s" % e})
                self.busy = False

    def set_cwd(self, cwd):
        if not cwd or not os.path.isdir(cwd):
            return False
        self.stop()
        with self.lock:
            self.cwd = cwd
            self.backlog.clear()
            self.lines.clear()
            self.last_result = None
        self.emit({"type": "cleared"})
        self.emit({"type": "status", "state": "stopped", "cwd": cwd})
        return True

    def stop(self):
        with self.lock:
            p = self.proc
            self.proc = None
            self.busy = False
            self.session_id = None
        if p:
            try:
                p.stdin.close()
            except Exception:
                pass
            try:
                p.terminate()
                for _ in range(20):
                    if p.poll() is not None:
                        break
                    time.sleep(0.1)
                if p.poll() is None:
                    p.kill()
            except Exception:
                pass
        self.emit({"type": "status", "state": "stopped"})
        self._line("⏹ הופסק")

    # ---- readers -------------------------------------------------------
    def _err_loop(self, proc):
        for ln in proc.stderr:
            ln = ln.strip()
            if ln:
                self.emit({"type": "stderr", "text": _short(ln, 200)})

    def _read_loop(self, proc):
        for ln in proc.stdout:
            ln = ln.strip()
            if not ln:
                continue
            try:
                o = json.loads(ln)
            except Exception:
                continue
            try:
                self._handle(o)
            except Exception as e:
                self.emit({"type": "error", "text": "handle: %s" % e})
        self.busy = False
        self.emit({"type": "status", "state": "exited"})
        self._line("⚠ התהליך הסתיים")

    def _handle(self, o):
        t = o.get("type")
        if t == "system":
            if o.get("subtype") == "init":
                self.session_id = o.get("session_id")
                self.model = o.get("model") or self.model
                self.emit({"type": "status", "state": "ready",
                           "session": self.session_id, "model": self.model,
                           "cwd": o.get("cwd") or self.cwd})
                self._line("✅ מוכן (%s)" % _short(self.model or "", 24))
        elif t == "assistant":
            for b in o.get("message", {}).get("content", []):
                bt = b.get("type")
                if bt == "text" and b.get("text", "").strip():
                    self.emit({"type": "assistant", "text": b["text"]})
                    self._line("\U0001F4AC " + _short(b["text"], 80))
                elif bt == "tool_use":
                    summ = _tool_summary(b.get("name"), b.get("input"))
                    self.emit({"type": "tool", "name": b.get("name"), "summary": summ})
                    self._line("\U0001F527 " + _short(summ, 80))
        elif t == "user":
            for b in o.get("message", {}).get("content", []):
                if b.get("type") == "tool_result":
                    c = b.get("content")
                    if isinstance(c, list):
                        c = " ".join(x.get("text", "") for x in c if isinstance(x, dict))
                    self.emit({"type": "tool_result", "text": _short(c, 300),
                               "is_error": bool(b.get("is_error"))})
        elif t == "result":
            self.busy = False
            self.last_result = {"result": o.get("result"),
                                "is_error": bool(o.get("is_error")),
                                "cost": o.get("total_cost_usd"),
                                "duration_ms": o.get("duration_ms"),
                                "t": round(time.time(), 3)}
            self.emit({"type": "result", **self.last_result})
            self._line(("✖ שגיאה" if o.get("is_error") else "✔ סיים"))

    def status(self):
        return {
            "running": self.running(),
            "busy": self.busy,
            "session": self.session_id,
            "model": self.model,
            "cwd": self.cwd,
            "yolo": YOLO,
            "started_at": self.started_at,
            "lines": list(self.lines),
            "last_result": self.last_result,
        }


SESSION = Session()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _text(self, s, code=200, ctype="text/plain; charset=utf-8"):
        body = s.encode("utf-8") if isinstance(s, str) else s
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n).decode("utf-8") or "{}")
        except Exception:
            return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            return self._text("ok")
        if path == "/status":
            return self._json(SESSION.status())
        if path == "/version":
            return self._json({"ok": True, **_version()})
        if path == "/projects":
            try:
                return self._json({"ok": True, "current": SESSION.cwd,
                                   "projects": list_projects()})
            except Exception as e:
                return self._json({"ok": False, "error": str(e), "projects": []})
        if path == "/conversations":
            try:
                return self._json({"ok": True, "cwd": SESSION.cwd,
                                   "conversations": list_conversations(SESSION.cwd)})
            except Exception as e:
                return self._json({"ok": False, "error": str(e), "conversations": []})
        if path == "/conversation":
            qs = parse_qs(urlparse(self.path).query)
            sid = (qs.get("id") or [""])[0]
            if not sid:
                return self._json({"ok": False, "error": "no id"}, 400)
            try:
                return self._json({"ok": True, "id": sid,
                                   "items": read_conversation(SESSION.cwd, sid)})
            except Exception as e:
                return self._json({"ok": False, "error": str(e), "items": []})
        if path == "/events":
            return self._sse()
        if path in ("/", "/index.html"):
            return self._serve_file("index.html", "text/html; charset=utf-8")
        # any other static asset under webapp/
        safe = os.path.normpath(path).lstrip("/")
        if safe and not safe.startswith(".."):
            full = os.path.join(WEBAPP, safe)
            if os.path.isfile(full):
                return self._serve_file(safe, self._ctype(safe))
        return self._text("not found", 404)

    def _ctype(self, name):
        if name.endswith(".html"):
            return "text/html; charset=utf-8"
        if name.endswith(".js"):
            return "application/javascript; charset=utf-8"
        if name.endswith(".css"):
            return "text/css; charset=utf-8"
        if name.endswith(".svg"):
            return "image/svg+xml"
        return "application/octet-stream"

    def _serve_file(self, name, ctype):
        full = os.path.join(WEBAPP, name)
        try:
            with open(full, "rb") as f:
                return self._text(f.read(), 200, ctype)
        except Exception:
            return self._text("not found", 404)

    def _sse(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self._cors()
        self.end_headers()
        q = Queue(maxsize=1000)
        SESSION.subscribers.add(q)
        try:
            # Only replay a status snapshot (not past messages): the web UI loads
            # full conversation history from disk, so replaying would duplicate it.
            self._write_sse({"type": "status", "state": "ready" if SESSION.running() else "stopped",
                             "snapshot": True, **SESSION.status()})
            while True:
                try:
                    ev = q.get(timeout=15)
                    self._write_sse(ev)
                except Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except Exception:
            pass
        finally:
            SESSION.subscribers.discard(q)

    def _write_sse(self, ev):
        data = "data: " + json.dumps(ev, ensure_ascii=False) + "\n\n"
        self.wfile.write(data.encode("utf-8"))
        self.wfile.flush()

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        b = self._body()
        if path == "/prompt":
            text = (b.get("text") or "").strip()
            if not text:
                return self._json({"ok": False, "error": "empty"}, 400)
            SESSION.send(text)
            return self._json({"ok": True})
        if path == "/start":
            resume = b.get("resume")
            cwd = b.get("cwd")
            if resume or (cwd and cwd != SESSION.cwd) or b.get("force"):
                SESSION.stop()
                time.sleep(0.2)
            SESSION.start(cwd=cwd, resume=resume)
            return self._json({"ok": True, "status": SESSION.status()})
        if path == "/update":
            if not _is_git():
                return self._json({"ok": False, "error": "bridge dir is not a git repo"}, 400)
            rc, out = _git(["pull", "--ff-only"])
            ok = rc == 0
            resp = {"ok": ok, "output": out, "version": _version()}
            if ok:
                threading.Thread(target=lambda: (time.sleep(1.0), os._exit(0)),
                                 daemon=True).start()
                resp["restarting"] = True
            return self._json(resp)
        if path == "/project":
            cwd = b.get("cwd")
            ok = SESSION.set_cwd(cwd)
            return self._json({"ok": ok, "cwd": SESSION.cwd})
        if path == "/new":
            SESSION.stop()
            SESSION.backlog.clear()
            SESSION.lines.clear()
            SESSION.last_result = None
            SESSION.emit({"type": "cleared"})
            return self._json({"ok": True})
        if path == "/stop":
            SESSION.stop()
            return self._json({"ok": True})
        return self._json({"ok": False, "error": "unknown"}, 404)


def main():
    os.makedirs(WEBAPP, exist_ok=True)
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    httpd.daemon_threads = True

    def _bye(*a):
        try:
            SESSION.stop()
        finally:
            os._exit(0)
    signal.signal(signal.SIGTERM, _bye)
    signal.signal(signal.SIGINT, _bye)
    print("claude-bridge on http://%s:%d  dir=%s  yolo=%s" % (HOST, PORT, WORKDIR, YOLO), flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
