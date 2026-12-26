"""Vercel path: tools/build_and_ship/build_public.py keeps answers out of public/, api/index.py (WSGI) serves the API through
serve.dispatch, and tries go to KV (faked here) when KV_REST_API_URL/TOKEN are set.
Run: python3 -m unittest discover -s tests -p 'test_*.py'"""
import io
import json
import os
import re
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.SERVER_DIR)
sys.path.insert(0, paths.tool("build_and_ship"))
sys.argv = [sys.argv[0]]
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
from http_server import serve  # noqa: E402
import build_public  # noqa: E402
sys.path.insert(0, paths.API_DIR)
import index  # noqa: E402  api/index.py


def call(method, path, body=b"", cookie=""):
    out = {}
    env = {"REQUEST_METHOD": method, "PATH_INFO": "/api/index", "QUERY_STRING": "path=" + path, "HTTP_COOKIE": cookie,
           "CONTENT_LENGTH": str(len(body)), "wsgi.input": io.BytesIO(body)}
    data = b"".join(index.app(env, lambda s, h: out.update(status=int(s.split()[0]), headers=dict(h))))
    return out["status"], out["headers"], json.loads(data)


class BuildPublic(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = build_public.build(os.path.join(tempfile.mkdtemp(prefix="stem-public-"), "public"))

    def test_no_server_side_files(self):
        for f in serve.BLOCK:
            self.assertFalse(os.path.exists(os.path.join(self.out, f.lstrip("/"))), f)
        for d in serve.BLOCK_PREFIX:
            self.assertFalse(os.path.exists(os.path.join(self.out, d.strip("/"))), d)
        self.assertFalse(os.path.exists(os.path.join(self.out, "api")))
        self.assertEqual([f for f in os.listdir(self.out) if f.startswith(".")], [], "a dotfile (.env.local holds tokens) reached public/")

    def test_client_and_shared_ship_whole(self):
        lic = re.compile(r"licen[cs]e|notice|copying|copyright|^ofl", re.I)   # literal on purpose, not build_public.NOTICE
        want = [os.path.relpath(os.path.join(d, f), ROOT) for top in ("client", "shared")
                for d, _, fs in os.walk(os.path.join(ROOT, top)) for f in fs if not f.endswith(".md") or lic.search(f)]
        self.assertEqual([p for p in want if not os.path.exists(os.path.join(self.out, p))], [])

    def test_no_internal_notes(self):
        """E-CI-07: only the pages, the service worker, the stamp and the license ship at the root; no .md note ships anywhere"""
        self.assertEqual(sorted(f for f in os.listdir(self.out) if f != "version.json"),
                         ["LICENSE", "calc.html", "client", "index.html", "privacy.html", "shared", "stem-stuff.html", "sw.js"])
        notes = [os.path.relpath(os.path.join(d, f), self.out) for d, _, fs in os.walk(self.out) for f in fs if f.endswith(".md")]
        self.assertEqual(notes, ["client/vendor/marked.LICENSE.md"])
        pages = {f for f in os.listdir(ROOT) if f.endswith(".html")}
        self.assertEqual(pages - build_public.ROOT_FILES - {"stem-stuff.html"}, set(), "a new root page needs its name in ROOT_FILES, else it is a 404 on the live site")

    def test_client_is_there(self):
        for f in ("index.html", "sw.js", "client/answer/drill_core/app.js", "client/answer/drill_core/app.css", "client/shell/offline.js",
                  "client/vendor/katex/katex.min.js"):
            self.assertTrue(os.path.exists(os.path.join(self.out, f)), f)


class Stamp(unittest.TestCase):
    """version.json (tools/build_and_ship/ship.sh) → a sw.js of its own per deploy + the badge's meta; none → both stay "dev" (docs/design/DEPLOY.md)"""
    def dir(self, version=None):
        d = tempfile.mkdtemp(prefix="stem-stamp-")
        for f in ("sw.js", "index.html"):
            with open(os.path.join(ROOT, f)) as a, open(os.path.join(d, f), "w") as b:
                b.write(a.read())
        if version is not None:
            with open(os.path.join(d, "version.json"), "w") as f:
                f.write(version)
        return d

    def read(self, d, f):
        with open(os.path.join(d, f)) as h:
            return h.read()

    def test_stamped(self):
        d = self.dir('{"pr":"#83+1","sha":"abc1234","built":"2026-10-06T17:00:00Z"}')
        self.assertEqual(build_public.stamp(d), "#83+1")
        self.assertIn('const VERSION = "stem-83+1-abc1234";', self.read(d, "sw.js"))
        self.assertIn('<meta name="stem-build" content="#83+1" data-sha="abc1234" data-built="2026-10-06T17:00:00Z">', self.read(d, "index.html"))

    def test_unstamped_stays_dev(self):
        d = self.dir()
        self.assertIsNone(build_public.stamp(d))
        self.assertIn('<meta name="stem-build" content="dev">', self.read(d, "index.html"))

    def test_no_markup_from_version_json(self):
        d = self.dir('{"pr":"\\"><script>x</script>","sha":"a b","built":"1"}')
        build_public.stamp(d)
        self.assertNotIn("<script>x", self.read(d, "index.html"))


class Wsgi(unittest.TestCase):
    def test_problem_has_no_answer_and_sets_cookie(self):
        status, head, p = call("GET", "/p/PHYS_F3N.json")
        self.assertEqual(status, 200)
        self.assertNotIn("answer", p)
        self.assertIn("sid=", head["Set-Cookie"])
        self.assertEqual(head["Cache-Control"], "no-store")

    def test_check_wrong_then_right(self):
        cookie = "sid=" + "a" * 32
        body = lambda a: json.dumps({"code": "PHYS_F3N", "answer": a}).encode()
        s1, h1, r1 = call("POST", "/check", body("1"), cookie)
        s2, _, r2 = call("POST", "/check", body("3.2"), cookie)
        self.assertEqual((s1, s2), (200, 200))
        self.assertNotIn("Set-Cookie", h1)
        self.assertNotEqual(r1["verdict"], "correct")
        self.assertEqual(r2["verdict"], "correct")

    def test_bad_paths(self):
        self.assertEqual(call("GET", "/p/NOPE_XX.json")[0], 404)
        self.assertEqual(call("GET", "/problems.json")[0], 404)
        self.assertEqual(call("POST", "/check", b"not json")[0], 400)
        self.assertEqual(call("GET", "/b/last.json", cookie="sid=" + "b" * 32)[2], None)

    def test_chat_routes_to_its_stream_with_a_big_body(self):
        got, old = {}, serve.STREAMS["/chat"]
        serve.STREAMS["/chat"] = lambda c, b: (got.update(n=len(b)) or (200, {"Content-Type": "text/plain"}, iter([b"{}"])))
        try:
            status = call("POST", "/chat", b"x" * 9000)[0]
        finally:
            serve.STREAMS["/chat"] = old
        self.assertEqual((status, got["n"]), (200, 9000))
        with open(os.path.join(ROOT, "vercel.json")) as f:
            self.assertIn({"source": "/chat", "destination": "/api/index?path=/chat"}, json.load(f)["rewrites"])

    def test_repair_route(self):                                                     # C1: /repair/<code> reaches serve.dispatch on Vercel
        self.assertEqual(call("GET", "/repair/CALC1_T6B")[0], 404)                     # no ladder: 404, not the static fallthrough
        with open(os.path.join(ROOT, "vercel.json")) as f:
            self.assertIn({"source": "/repair/:code", "destination": "/api/index?path=/repair/:code"}, json.load(f)["rewrites"])

    def test_repair_check_route(self):                                               # Tony #29.7: POST /repair/<code>/check reaches serve.dispatch
        self.assertEqual(call("POST", "/repair/CALC1_T6B/check", b'{"value": "1"}')[0], 404)
        with open(os.path.join(ROOT, "vercel.json")) as f:
            self.assertIn({"source": "/repair/:code/check", "destination": "/api/index?path=/repair/:code/check"}, json.load(f)["rewrites"])

    def test_mini_route_has_a_rewrite(self):                                         # POST /mini was an edge 404 on live: serve.py served it, vercel.json had no rewrite
        with open(os.path.join(ROOT, "vercel.json")) as f:
            self.assertIn({"source": "/mini", "destination": "/api/index?path=/mini"}, json.load(f)["rewrites"])

    def test_account_files_unreachable_encoded_or_doubled(self):
        # E-CI-07: root server code (/acct.py) must 404 however it is spelled; serve.blocked()
        # decodes and slash-collapses before judging (leak hotfix 2026-11-07). Public assets
        # (must-not-catch) are not blocked.
        for p in ("/acct.py", "/%61cct.py", "//acct.py"):
            self.assertEqual(call("GET", p)[0], 404, p)
            self.assertTrue(serve.blocked(p), p)
        for p in ("/index.html", "/sw.js", "/calc.html", "/privacy.html", "/client/vendor/katex/katex.min.js"):
            self.assertFalse(serve.blocked(p), p)

    def test_every_post_path_has_a_rewrite(self):                                    # any exact POST path serve.py answers needs a vercel.json rewrite
        with open(os.path.join(ROOT, "server", "http_server", "serve.py")) as f:
            src = f.read()
        post = src[src.index("def _dispatch("):]
        post = post[:post.index('if path == "/health"')]                              # the POST block of _dispatch (GET routes follow it)
        paths = set(re.findall(r'path == "(/[^"]+)"', post))
        for tup in re.findall(r'path in \(([^)]*)\)', post):
            paths |= set(re.findall(r'"(/[^"]+)"', tup))
        paths |= set(serve.STREAMS) | set(serve.STAGED_POSTS)                        # the streamed POST paths (/chat, /explain, /check)
        self.assertIn("/mini", paths)                                                # the scan itself works
        with open(os.path.join(ROOT, "vercel.json")) as f:
            rewrites = json.load(f)["rewrites"]
        missing = [p for p in sorted(paths) if {"source": p, "destination": "/api/index?path=" + p} not in rewrites]
        self.assertEqual(missing, [])


class VercelLimits(unittest.TestCase):
    """vercel.json stays under Vercel's hard limits: 256 includeFiles per function, 2048 redirects, 2048 rewrites."""
    def test_counts_under_limits(self):
        with open(os.path.join(ROOT, "vercel.json")) as f:
            cfg = json.load(f)
        for name, fn in cfg.get("functions", {}).items():
            self.assertLessEqual(len(fn.get("includeFiles", [])), 256, name)
        self.assertLessEqual(len(cfg.get("redirects", [])), 2048)
        self.assertLessEqual(len(cfg.get("rewrites", [])), 2048)


class Kv(unittest.TestCase):
    def setUp(self):
        from test_kv_frugal import KV_URL, FakeKV
        self.KV_URL, self.kv = KV_URL, FakeKV()
        self.ps = [mock.patch.object(serve, "KV", (KV_URL, "t")), mock.patch.object(serve.urllib.request, "urlopen", self.kv.urlopen)]
        for p in self.ps:
            p.start()

    def tearDown(self):
        for p in reversed(self.ps):
            p.stop()

    def test_tries_live_in_kv_and_survive_a_cold_start(self):
        cookie = "sid=" + "c" * 32
        call("POST", "/check", json.dumps({"code": "PHYS_F3N", "answer": "1"}).encode(), cookie)
        self.assertIn(serve.tries_key("c" * 32), self.kv.db)
        serve.MEM.clear()                         # a new instance: nothing in process memory
        status, _, st = call("GET", "/state/PHYS_F3N", cookie=cookie)
        self.assertEqual((status, st["wrong"]), (200, 1))

    def test_unreadable_kv_is_never_overwritten(self):
        key = serve.tries_key("d" * 32)
        self.kv.db[key] = {"_gen": "7", "PHYS_F3N": json.dumps({"wrong": [], "done": False, "gen": 7})}
        before = dict(self.kv.db[key])
        good = self.kv.urlopen

        def down(req, timeout=None):
            body = json.loads(req.data or b"[]")
            ops = [str(c[0]).upper() for c in (body if req.full_url.rstrip("/").endswith("/pipeline") else [body])]
            if any(o in ("GET", "HGETALL", "MGET") for o in ops):
                raise OSError("network down")
            return good(req, timeout)
        with mock.patch.object(serve.urllib.request, "urlopen", down):
            status, _, _ = call("POST", "/check", json.dumps({"code": "PHYS_F3N", "answer": "1"}).encode(), "sid=" + "d" * 32)
        self.assertEqual(status, 503)
        self.assertEqual(self.kv.db[key], before)


if __name__ == "__main__":
    unittest.main()
