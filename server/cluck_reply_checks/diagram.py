"""Mermaid parser bridge for the views gate (FIG_DIAGRAM): parse(source) -> parse.mjs JSON or {ok: false, code: "internal"}.
Local: node api/_mermaid/cli.mjs (stdin source, one JSON line, no shell, 2 s, 64 KB, PATH-only env). Vercel: POST
https://<VERCEL_PROJECT_PRODUCTION_URL>/api/mermaid (FIG_DIAGRAM_URL test override, 2 s, no redirects). Never raises."""
import json, math, os, re, select, shutil, subprocess, time, urllib.error, urllib.request
from urllib.parse import urlsplit
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLI = os.path.join(ROOT, "api", "_mermaid", "cli.mjs")
TIMEOUT, CAP = 2.0, 65536
KINDS = {"flowchart", "state", "sequence", "pie", "timeline", "mindmap"}
CODES = {"too_long", "unknown_kind", "syntax", "unsafe", "too_big", "internal", "too_large"}
_missing = {}
def _fail(): return {"ok": False, "code": "internal", "message": "The diagram parser failed."}
def _error(o):
    m = o.get("message"); return {"ok": False, "code": o["code"], "message": m[:200] if isinstance(m, str) else "The diagram parser failed."}
def _known(o): return isinstance(o, dict) and o.get("ok") is False and o.get("code") in CODES
def _good(o):
    if not isinstance(o, dict) or o.get("ok") is not True or type(o.get("v")) is not int or o["v"] != 1 or o.get("kind") not in KINDS:
        return False
    k, lists = o["kind"], (("nodes", "label"), ("edges", "label"))
    if k == "sequence":
        lists = (("actors", "label"), ("messages", "text"))
    if k in ("flowchart", "state", "sequence"):
        return all(isinstance(o.get(x), list) and all(isinstance(i, dict) and isinstance(i.get(f), str) for i in o[x]) for x, f in lists)
    if k == "pie":
        s = o.get("slices")
        return (isinstance(s, list) and isinstance(o.get("title", ""), str) and all(
            isinstance(x, dict) and isinstance(x.get("label"), str) and isinstance(x.get("value"), (int, float))
            and not isinstance(x.get("value"), bool) and math.isfinite(x["value"]) for x in s))
    if k == "timeline":
        p = o.get("periods")
        return (isinstance(p, list) and isinstance(o.get("title", ""), str) and all(
            isinstance(x, dict) and isinstance(x.get("label"), str) and isinstance(x.get("events"), list)
            and all(isinstance(e, str) for e in x["events"]) for x in p))
    def rec(n):
        return isinstance(n, dict) and isinstance(n.get("label"), str) and isinstance(n.get("children"), list) and all(rec(c) for c in n["children"])
    return rec(o.get("root"))
def _local(source):
    path, now = os.environ.get("PATH", ""), time.monotonic()
    if _missing.get(path, 0) > now:
        return _fail()
    if not shutil.which("node", path=path):
        _missing[path] = now + 60
        return _fail()
    try:
        p = subprocess.Popen(["node", CLI], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             cwd=ROOT, env={"PATH": path}, shell=False)
    except OSError:
        _missing[path] = now + 60
        return _fail()
    out, deadline = bytearray(), time.monotonic() + TIMEOUT
    try:
        try:
            p.stdin.write(source.encode("utf-8")); p.stdin.close()
        except OSError:
            pass
        fd = p.stdout.fileno(); os.set_blocking(fd, False)
        while True:
            left = deadline - time.monotonic()
            if left <= 0:
                return _fail()
            try:
                ready, _, _ = select.select([fd], [], [], left)
            except (OSError, ValueError):
                return _fail()
            if not ready:
                if p.poll() is not None: break
                return _fail()
            chunk = os.read(fd, CAP + 1 - len(out))
            if not chunk: break
            out.extend(chunk)
            if len(out) > CAP: return _fail()
        try:
            p.wait(timeout=max(0.0, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            return _fail()
        if p.returncode != 0:
            return _fail()
        raw = bytes(out).decode("utf-8", "replace")
        if "\n" in raw.strip():
            return _fail()
        try:
            res = json.loads(raw)
        except ValueError:
            return _fail()
        if _known(res):
            return _error(res)
        return res if _good(res) else _fail()
    finally:
        if p.poll() is None:
            try: p.kill()
            except OSError: pass
        try: p.wait(timeout=0.2)
        except Exception: pass  # noqa: BLE001
        for s in (p.stdin, p.stdout):
            try: s.close()
            except Exception: pass  # noqa: BLE001
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
def _url():
    ov = os.environ.get("FIG_DIAGRAM_URL", "").strip()
    if ov:
        u = urlsplit(ov)
        if not u.hostname or u.username or u.password:
            return None
        return ov if u.scheme == "https" or (u.scheme == "http" and u.hostname.lower() in ("127.0.0.1", "localhost")) else None
    host = os.environ.get("VERCEL_PROJECT_PRODUCTION_URL", "").strip()
    return "https://" + host + "/api/mermaid" if host and re.fullmatch(r"[A-Za-z0-9.-]+", host) else None
def _read(r):
    d = r.read(CAP + 1); return d if len(d) <= CAP else None
def _remote(source):
    url = _url()
    if not url:
        return _fail()
    req = urllib.request.Request(url, data=json.dumps({"source": source}, ensure_ascii=False).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.build_opener(_NoRedirect).open(req, timeout=TIMEOUT) as r:
            raw = _read(r)
            if raw is None:
                return _fail()
            try:
                obj = json.loads(raw.decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                return _fail()
            return obj if _good(obj) else _fail()
    except urllib.error.HTTPError as e:
        try:
            if e.code in (422, 413):
                raw = _read(e)
                if raw is not None:
                    try:
                        obj = json.loads(raw.decode("utf-8"))
                        if _known(obj):
                            return _error(obj)
                    except (ValueError, UnicodeDecodeError):
                        pass
        except Exception: pass  # noqa: BLE001
        finally:
            try: e.close()
            except Exception: pass  # noqa: BLE001
        return _fail()
    except Exception:  # noqa: BLE001
        return _fail()
def parse(source):
    """Mermaid source -> parse.mjs JSON or {ok:false, code:"internal"}; never raises."""
    try: return _remote(source) if isinstance(source, str) and os.environ.get("VERCEL") else _local(source) if isinstance(source, str) else _fail()
    except Exception: return _fail()  # noqa: BLE001
