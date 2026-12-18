"""tools/build_and_ship/ship.sh --print-banks: which file each bank comes from ([banks-dir] > newest in the brain repo > checkout server/data/banks/),
--no-brain, and BRAIN_TOKEN never reaching stdout/stderr (not even under bash -x). No worktree, no Vercel.
ship.sh runs from a copy in a temp root, so this checkout's server/data/banks/ and .env stay out; HOME is a temp dir and SHIP_BRAIN_SEARCH is empty, so ~/brain and /home/claude/brain do too.
Run: python3 -m unittest discover -s tests -p 'test_*.py'"""
import base64
import functools
import http.server
import json
import threading
import urllib.parse
import os
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = "glpat-FAKE-do-not-print-7f3a9c"
SECRETS = (TOKEN, base64.b64encode(("oauth2:" + TOKEN).encode()).decode())   # raw, and as the Basic auth header


def git(cwd, *args, when=None):
    env = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")
    if when:
        env.update(GIT_AUTHOR_DATE=when, GIT_COMMITTER_DATE=when)
    subprocess.run(["git", "-C", cwd, *args], check=True, capture_output=True, env=env)


def put(base, rel, text):
    p = os.path.join(base, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        f.write(text)
    return p


FIG_CODE = "CALC1_A9R"                                                   # a num item whose body[1] is a graph block
FIG_ASSETS = ("client/cluck/figures/figcheck.js", "client/cluck/figures/graph.js", "client/answer/drill_core/app.css", "client/vendor/math.min.js")              # + vendor/katex/: what fig_png.mjs's page loads


@functools.lru_cache(None)
def chromium():
    """can tests/node_modules/playwright-core launch Chromium (fig_png.mjs's browser lookup)? The unit CI job has none."""
    env = dict(os.environ)
    if not env.get("PLAYWRIGHT_BROWSERS_PATH") and os.path.isdir("/opt/pw-browsers"):
        env["PLAYWRIGHT_BROWSERS_PATH"] = "/opt/pw-browsers"
    js = "require(%r).chromium.launch().then(b => b.close())" % os.path.join(ROOT, "tests", "node_modules", "playwright-core")
    try:
        return subprocess.run(["node", "-e", js], capture_output=True, env=env, timeout=60).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


class Stub:
    """A fake GitLab API for the bank hatch (tools/build_and_ship/brain_banks.py): tree in 2 pages, raw files, commits. bad = "token" | "json"."""
    OLD = "projects/beta/_files/exam-bank/BANK_ZZ1.json"
    NEW = "projects/alpha/_files/quiz-bank/BANK_ZZ1.json"
    ZZ2 = "projects/alpha/_files/quiz-bank/BANK_ZZ2.json"
    TREE = [[{"type": "blob", "path": OLD}, {"type": "blob", "path": "projects/beta/_files/notes/BANK_NOPE.json"}],
            [{"type": "blob", "path": NEW}, {"type": "blob", "path": ZZ2}, {"type": "tree", "path": "projects/alpha"}]]
    WHEN = {OLD: "2026-01-01T00:00:00.000Z", NEW: "2026-02-01T00:00:00.000Z", ZZ2: "2026-01-15T00:00:00.000Z"}

    def __init__(self, bad=None):
        self.bad, self.tokens, self.raw_paths = bad, set(), set()

    def __enter__(self):
        stub = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def send(self, code, body, headers=()):
                self.send_response(code)
                for k, v in headers:
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(body if isinstance(body, bytes) else json.dumps(body).encode())

            def do_GET(self):
                stub.tokens.add(self.headers.get("PRIVATE-TOKEN"))
                if stub.bad == "token":
                    return self.send(401, {"message": "401 Unauthorized"})
                u = urllib.parse.urlparse(self.path)
                q = dict(urllib.parse.parse_qsl(u.query))
                if u.path.endswith("/repository/tree"):
                    page = int(q.get("page", "1"))
                    return self.send(200, stub.TREE[page - 1], [("X-Next-Page", "2" if page == 1 else "")])
                if u.path.endswith("/repository/commits"):
                    return self.send(200, [{"committed_date": stub.WHEN[q["path"]]}])
                if u.path.endswith("/raw"):
                    p = urllib.parse.unquote(u.path.split("/repository/files/")[1][:-len("/raw")])
                    stub.raw_paths.add(p)
                    return self.send(200, b"not json" if stub.bad == "json" else json.dumps({"v": p, "problems": []}).encode())
                return self.send(404, {})

        self.srv = http.server.HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = "http://127.0.0.1:%d/api/v4" % self.srv.server_port
        return self

    def __exit__(self, *a):
        self.srv.shutdown()
        self.srv.server_close()


class PrintBanks(unittest.TestCase):
    OLD = "projects/beta/_files/exam-bank/BANK_ZZ1.json"
    NEW = "projects/alpha/_files/quiz-bank/BANK_ZZ1.json"

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="stem-ship-")
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = os.path.join(self.tmp, "root")
        os.makedirs(os.path.join(self.root, "tools", "build_and_ship"))
        os.makedirs(os.path.join(self.root, "server", "data", "banks"))
        for f in ("ship.sh", "brain_banks.py"):
            shutil.copy(os.path.join(ROOT, "tools", "build_and_ship", f), os.path.join(self.root, "tools", "build_and_ship", f))
        self.home = os.path.join(self.tmp, "home")
        os.makedirs(self.home)
        self.brain = os.path.join(self.tmp, "brain")
        os.makedirs(self.brain)
        git(self.brain, "init", "-q")
        put(self.brain, self.OLD, '{"v": "old"}')
        put(self.brain, "projects/beta/_files/notes/BANK_NOPE.json", "{}")   # not in a *-bank dir: ignored
        git(self.brain, "add", "-A")
        git(self.brain, "commit", "-q", "-m", "old", when="2026-01-01T00:00:00Z")
        put(self.brain, self.NEW, '{"v": "new"}')
        git(self.brain, "add", "-A")
        git(self.brain, "commit", "-q", "-m", "new", when="2026-02-01T00:00:00Z")

    def ship(self, *args, bash_x=False, expect=0, **env):
        e = {k: v for k, v in os.environ.items() if not k.startswith(("BRAIN_", "SHIP_", "GIT_"))}
        e.update(HOME=self.home, BRAIN_DIR=self.brain, SHIP_BRAIN_SEARCH="")
        e.update(env)
        cmd = ["bash"] + (["-x"] if bash_x else []) + [os.path.join(self.root, "tools", "build_and_ship", "ship.sh"), "--print-banks", *args]
        r = subprocess.run(cmd, capture_output=True, text=True, env=e, timeout=60)
        self.assertEqual(r.returncode, expect, r.stderr)
        return r

    def chosen(self, r):
        rows = [line.split("\t") for line in r.stdout.splitlines() if "\t" in line]
        return {name: (src, path) for name, src, path in rows}

    def test_newest_brain_path_wins(self):
        r = self.ship()
        self.assertEqual(self.chosen(r), {"BANK_ZZ1.json": ("brain", os.path.join(self.brain, self.NEW))})
        self.assertIn("banks: BANK_ZZ1(brain)", r.stdout)

    def test_stray_brain_banks_warn_but_do_not_ship(self):
        put(self.brain, "projects/calc/_files/px2/BANK_P2XA.json", "{}")
        put(self.brain, "projects/alpha/_files/quiz-bank/old/BANK_ZZ3.json", "{}")   # nested below a *-bank dir: not shipped either
        r = self.ship()
        self.assertEqual(sorted(self.chosen(r)), ["BANK_ZZ1.json"])
        for rel in ("projects/beta/_files/notes/BANK_NOPE.json", "projects/calc/_files/px2/BANK_P2XA.json",
                    "projects/alpha/_files/quiz-bank/old/BANK_ZZ3.json"):
            self.assertIn("ship: brain: %s is not in a projects/*/_files/*-bank/ folder, not shipped" % rel, r.stderr)
        self.assertNotIn(self.NEW, r.stderr)
        self.assertNotIn(self.OLD, r.stderr)

    def test_newest_by_commit_not_by_path(self):
        put(self.brain, self.OLD, '{"v": "newest"}')
        git(self.brain, "commit", "-q", "-am", "touch beta", when="2026-03-01T00:00:00Z")
        self.assertEqual(self.chosen(self.ship())["BANK_ZZ1.json"], ("brain", os.path.join(self.brain, self.OLD)))

    def test_brain_beats_checkout_banks_and_banks_dir_beats_both(self):
        put(self.root, "server/data/banks/BANK_ZZ1.json", "{}")           # a stale local copy never wins over the brain
        self.assertEqual(self.chosen(self.ship())["BANK_ZZ1.json"][0], "brain")
        only = put(self.root, "server/data/banks/BANK_ZZ9.json", "{}")    # a bank the brain does not have still ships
        self.assertEqual(self.chosen(self.ship())["BANK_ZZ9.json"], ("repo", only))
        extra = os.path.join(self.tmp, "extra")
        mine = put(extra, "BANK_ZZ1.json", "{}")
        put(extra, "BANK_ZZ2.json", "{}")
        r = self.ship(extra)
        self.assertEqual(self.chosen(r), {"BANK_ZZ1.json": ("arg", mine), "BANK_ZZ2.json": ("arg", os.path.join(extra, "BANK_ZZ2.json")),
                                          "BANK_ZZ9.json": ("repo", only)})
        self.assertIn("banks: BANK_ZZ1(arg) BANK_ZZ2(arg)", r.stdout)

    def test_no_brain(self):
        self.assertEqual(self.chosen(self.ship("--no-brain")), {})
        self.assertEqual(self.chosen(self.ship(SHIP_NO_BRAIN="1")), {})

    def test_mode_arg_still_accepted(self):
        self.assertIn("BANK_ZZ1.json", self.chosen(self.ship("demo")))

    def test_token_not_printed_with_a_clone(self):
        for x in (False, True):
            r = self.ship(bash_x=x, BRAIN_TOKEN=TOKEN)
            for s in SECRETS:
                self.assertNotIn(s, r.stdout + r.stderr)

    def test_hatch_without_a_clone(self):
        with Stub() as api:
            put(self.root, ".env", "BRAIN_TOKEN=%s\nBRAIN_API=%s\n" % (TOKEN, api.url))
            for x in (False, True):
                r = self.ship(bash_x=x, BRAIN_DIR="")
                for s in SECRETS:
                    self.assertNotIn(s, r.stdout + r.stderr)
                ch = self.chosen(r)
                self.assertEqual(sorted(ch), ["BANK_ZZ1.json", "BANK_ZZ2.json"])        # BANK_NOPE (not in a *-bank dir) skipped
                self.assertEqual(ch["BANK_ZZ1.json"][0], "brain")
                self.assertFalse(os.path.exists(ch["BANK_ZZ1.json"][1]), "the hatch's temp dir outlived the script")
            self.assertEqual(api.tokens, {TOKEN})                                     # every request carried the token
            self.assertEqual(api.raw_paths, {Stub.NEW, Stub.ZZ2})                     # only the winners were downloaded

    def test_hatch_failure_stops_the_deploy(self):
        for bad in ("token", "json"):
            with Stub(bad=bad) as api:
                r = self.ship(BRAIN_DIR="", BRAIN_TOKEN=TOKEN, BRAIN_API=api.url, expect=1)
                for s in SECRETS:
                    self.assertNotIn(s, r.stdout + r.stderr)
                self.assertIn("rejected" if bad == "token" else "not a bank", r.stderr)


    def test_no_clone_no_token_skips_quietly(self):
        r = self.ship(BRAIN_DIR="")
        self.assertEqual(self.chosen(r), {})
        self.assertIn("no BRAIN_TOKEN", r.stderr)

    def test_stale_ship_sh_stops_the_deploy(self):
        origin = os.path.join(self.tmp, "origin.git")
        subprocess.run(["git", "init", "-q", "--bare", origin], check=True)
        git(self.root, "init", "-q", "-b", "main")
        git(self.root, "add", "tools")
        git(self.root, "commit", "-q", "-m", "tools")
        git(self.root, "remote", "add", "origin", origin)
        git(self.root, "push", "-q", "origin", "main")
        with open(os.path.join(self.root, "tools", "build_and_ship", "ship.sh"), "a") as f:
            f.write("# an old copy\n")
        e = {k: v for k, v in os.environ.items() if not k.startswith(("BRAIN_", "SHIP_", "GIT_"))}
        e.update(HOME=self.home, BRAIN_DIR=self.brain, SHIP_BRAIN_SEARCH="")
        r = subprocess.run(["bash", os.path.join(self.root, "tools", "build_and_ship", "ship.sh"), "demo"], capture_output=True, text=True, env=e, timeout=60)
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("pull --ff-only", r.stderr)
        self.assertNotIn("deploying", r.stdout)

    def test_main_checkout_pulls_itself_and_restarts(self):
        origin = os.path.join(self.tmp, "origin.git")
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", origin], check=True)
        git(self.root, "init", "-q", "-b", "main")
        git(self.root, "add", "tools")
        git(self.root, "commit", "-q", "-m", "tools")
        git(self.root, "remote", "add", "origin", origin)
        git(self.root, "push", "-q", "-u", "origin", "main")
        other = os.path.join(self.tmp, "other")
        subprocess.run(["git", "clone", "-q", origin, other], check=True)
        with open(os.path.join(other, "tools", "build_and_ship", "ship.sh"), "a") as f:
            f.write("# newer\n")
        git(other, "commit", "-q", "-am", "newer ship.sh")
        git(other, "push", "-q", "origin", "main")
        r = self.ship()
        self.assertIn("restarting with the new version", r.stdout)
        with open(os.path.join(self.root, "tools", "build_and_ship", "ship.sh")) as f:
            self.assertTrue(f.read().endswith("# newer\n"))
        self.assertIn("BANK_ZZ1.json", self.chosen(r))


class Gate(unittest.TestCase):
    """The bank gate: a bank set with one bank failing slips.py --strict or the "problems" schema stops before any Vercel step; a clean
    set gets to `vercel deploy`; an old bank (v < CUTOFF) also stops it (retired: the server would not load it). Vercel is a fake npx on PATH that logs its args; the root is a git repo with
    an origin, so the run gets as far as a real one
    The fake root has server/data/problems.json and the committed server/data/banks/figs PNGs; the banks go in server/data/banks/."""
    FILES = ("tools/build_and_ship/ship.sh", "tools/build_and_ship/brain_banks.py", "tools/build_and_ship/version.sh", "tools/bank_tools/slips.py", "tools/bank_tools/tol.py", "tools/bank_tools/schema-check.mjs",
             "server/answer_grading/slips.py", "server/data/problems.json", "SCHEMA.md", "tests/schemas.mjs", "client/pure_logic_modules/titles.mjs", "tools/bank_tools/fig_png.mjs", "tools/bank_tools/bankcheck.py") + FIG_ASSETS

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="stem-gate-")
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = os.path.join(self.tmp, "root")
        for f in self.FILES:
            os.makedirs(os.path.dirname(os.path.join(self.root, f)), exist_ok=True)
            shutil.copy(os.path.join(ROOT, f), os.path.join(self.root, f))
        shutil.copytree(os.path.join(ROOT, "client", "vendor", "katex"), os.path.join(self.root, "client", "vendor", "katex"))
        shutil.copytree(os.path.join(ROOT, "server"), os.path.join(self.root, "server"), dirs_exist_ok=True, ignore=shutil.ignore_patterns("data"))   # bankcheck.py imports serve.py (rules, no copies)
        os.symlink(os.path.join(ROOT, "tests", "node_modules"), os.path.join(self.root, "tests", "node_modules"))
        put(self.root, ".gitignore", "tests/node_modules\n")
        put(self.root, "server/data/banks/.keep", "")
        shutil.copytree(os.path.join(ROOT, "server", "data", "banks", "figs"), os.path.join(self.root, "server", "data", "banks", "figs"))   # committed PNGs, as in a checkout
        os.makedirs(os.path.join(self.root, ".vercel"))                    # linked: no `vercel link`
        origin = os.path.join(self.tmp, "origin.git")
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", origin], check=True)
        git(self.root, "init", "-q", "-b", "side")                          # not main: no self-update
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "root")
        git(self.root, "remote", "add", "origin", origin)
        git(self.root, "push", "-q", "origin", "side:main")
        self.bin, self.log = os.path.join(self.tmp, "bin"), os.path.join(self.tmp, "npx.log")
        self.figs = os.path.join(self.tmp, "deployed-figs")                # what the upload's banks/figs held at `vercel deploy`
        put(self.bin, "npx", '#!/bin/sh\necho "$*" >>"%s"\ncase "$*" in *" deploy"*) cp -r server/data/banks/figs "%s" 2>/dev/null; echo https://t.vercel.app ;; esac\n'
            % (self.log, self.figs))
        os.chmod(os.path.join(self.bin, "npx"), 0o755)
        with open(os.path.join(ROOT, "server", "data", "problems.json"), encoding="utf-8") as f:
            ps = json.load(f)["problems"]
        self.num = next(p for p in ps if p["type"] == "num" and p.get("form"))
        self.fig = next(p for p in ps if p["code"] == FIG_CODE)

    def bank(self, d, name, v=20261022, **change):
        p = {k: x for k, x in {**self.num, **change}.items() if x is not None}
        return put(os.path.join(self.tmp, d), name + ".json", json.dumps({"v": v, "problems": [p]}))

    def ship(self, banks, path=None, brain=None, mode="demo", **env):
        e = {k: v for k, v in os.environ.items() if not k.startswith(("BRAIN_", "SHIP_", "GIT_", "VERCEL_"))}
        e.update(HOME=self.tmp, PATH=path or self.bin + os.pathsep + e["PATH"])
        e.update(BRAIN_DIR=brain, SHIP_BRAIN_SEARCH="") if brain else e.update(SHIP_NO_BRAIN="1")
        e.update(env)
        return subprocess.run(["bash", os.path.join(self.root, "tools", "build_and_ship", "ship.sh"), mode, *([os.path.join(self.tmp, banks)] if banks else [])],
                              capture_output=True, text=True, env=e, timeout=180)

    def unseed_fig(self):
        """the deploy is built from origin/main, which holds the seeded PNG of FIG_CODE: commit + push its removal, so the gate must render it"""
        os.remove(os.path.join(self.root, "server", "data", "banks", "figs", FIG_CODE + "-1.png"))
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "no PNG for the brain figure")
        git(self.root, "push", "-q", "origin", "side:main")

    def fig_brain(self):
        """a brain clone whose exam bank (like BANK_P3X) has one figure item: the bank exists only there, never in server/data/banks/ or its figs/"""
        brain = os.path.join(self.tmp, "brain")
        put(brain, "projects/calc/_files/exam3-bank/BANK_FIG.json", json.dumps({"v": 20261022, "problems": [self.fig]}))
        self.unseed_fig()
        git(brain, "init", "-q")
        git(brain, "add", "-A")
        git(brain, "commit", "-q", "-m", "bank")
        return brain

    def deployed(self):
        if not os.path.exists(self.log):
            return False
        with open(self.log) as f:
            return " deploy" in f.read()

    def test_a_clean_set_deploys(self):
        self.bank("ok", "BANK_GOOD")
        r = self.ship("ok")
        self.assertNotIn("BANK_GOOD v", r.stderr)
        self.assertIn("demo ready: https://t.vercel.app", r.stdout, r.stderr)
        self.assertTrue(self.deployed())

    def test_an_old_bank_stops_the_deploy(self):
        self.bank("ok", "BANK_GOOD")
        self.bank("ok", "BANK_OLD", v=1, form=None)                       # v1: retired, so the gate refuses the set
        r = self.ship("ok", STEM_TODAY="2026-11-04")                      # the old date no longer rescues it: v alone decides
        self.assertIn("BANK_OLD v1: stops loading 2026-11-05", r.stderr)
        self.assertIn("B-VER", r.stderr)
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("nothing deployed", r.stderr)
        self.assertNotIn("deploying", r.stdout)
        self.assertFalse(self.deployed())

    def test_live_deploys_main_only(self):
        r = self.ship(None, mode="live", SHIP_REF="b-train")
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("ship: live deploys origin/main only (SHIP_REF=b-train)", r.stderr)
        self.assertFalse(os.path.exists(self.log))                          # stopped before any npx (Vercel) call

    def test_bad_ship_ref_exits_2(self):
        r = self.ship(None, SHIP_REF="bad;ref")
        self.assertEqual(r.returncode, 2, r.stderr)
        self.assertFalse(os.path.exists(self.log))

    def test_a_failing_bank_stops_before_vercel(self):
        for name, change, why in (("BANK_NOFORM", {"form": None}, "NOFORM"), ("BANK_LONG", {"title": "x" * 61}, "BANK_LONG: /problems/0/title")):
            with self.subTest(name):
                d = "bad-" + name
                self.bank(d, "BANK_GOOD")
                self.bank(d, name, **change)
                r = self.ship(d)
                self.assertEqual(r.returncode, 1, r.stderr)
                self.assertIn(why, r.stderr)
                self.assertIn("nothing deployed", r.stderr)
                self.assertNotIn("deploying", r.stdout)
                self.assertFalse(self.deployed())

    def test_a_slips_only_bank_stops_before_vercel(self):
        # E-CI-05: form "12+0" passes the schema and bankcheck but fails slips.py --strict (the sign
        # slip of +0 equals the answer: SAME), so only the slips gate stops it. Must-not-catch:
        # test_a_clean_set_deploys (the same BANK_GOOD alone) still deploys.
        self.bank("bad", "BANK_GOOD")
        self.bank("bad", "BANK_SAME", form="12+0")
        r = self.ship("bad")
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("SAME", r.stderr)
        self.assertIn("slips.py --strict failed", r.stderr)
        self.assertIn("nothing deployed", r.stderr)
        self.assertNotIn("deploying", r.stdout)
        self.assertFalse(self.deployed())

    def test_no_ajv_fails_closed(self):
        os.remove(os.path.join(self.root, "tests", "node_modules"))
        self.bank("ok", "BANK_GOOD")
        r = self.ship("ok")
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("needs node and tests/node_modules", r.stderr)
        self.assertFalse(self.deployed())


    @unittest.skipUnless(chromium(), "no Chromium for playwright-core (tests/node_modules + PLAYWRIGHT_BROWSERS_PATH)")
    def test_brain_bank_figure_ships_its_png(self):
        # todo 134: Exam 3's figures (brain-only BANK_P3X) had no banks/figs PNG in the deploy, so serve.fig_images skipped them
        r = self.ship(None, brain=self.fig_brain())
        self.assertIn("demo ready: https://t.vercel.app", r.stdout, r.stderr)   # (the fake Vercel's smoke is red: not checked here)
        self.assertIn("BANK_FIG(brain)", r.stdout)
        self.assertTrue(self.deployed())
        png = os.path.join(self.figs, FIG_CODE + "-1.png")
        self.assertTrue(os.path.isfile(png), "deployed banks/figs: %s" % (os.listdir(self.figs) if os.path.isdir(self.figs) else None))
        with open(png, "rb") as f:
            self.assertEqual(f.read(8), b"\x89PNG\r\n\x1a\n")
        self.assertNotIn(".render.html", os.listdir(self.figs))

    def test_a_figure_without_png_stops_before_vercel(self):
        # the renderer fails (here: ImageMagick; on a runner with no Chromium, the launch) -> the PNG gate stops the deploy
        put(self.bin, "convert", "#!/bin/sh\nexit 1\n")
        os.chmod(os.path.join(self.bin, "convert"), 0o755)
        r = self.ship(None, brain=self.fig_brain())
        self.assertEqual(r.returncode, 1, r.stderr)
        self.assertIn("figure PNG", r.stderr)
        self.assertIn("nothing deployed", r.stderr)
        self.assertNotIn("deploying", r.stdout)
        self.assertFalse(self.deployed())


class FigPng(unittest.TestCase):
    """tools/bank_tools/fig_png.mjs --root DIR: renders and checks DIR/server/data/problems.json + DIR/server/data/banks/*.json into DIR/server/data/banks/figs (ship.sh points it at the
    deploy dir, which holds the brain banks); without --root it is this checkout, as before."""
    CODE = "ZZFIG_W1F"   # not in this checkout: a PNG for it here would mean --root leaked into the repo

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="stem-figpng-")
        self.addCleanup(shutil.rmtree, self.tmp, True)
        with open(os.path.join(ROOT, "server", "data", "problems.json"), encoding="utf-8") as f:
            p = next(p for p in json.load(f)["problems"] if p["code"] == FIG_CODE)
        put(self.tmp, "server/data/banks/BANK_FIG.json", json.dumps({"v": 20261022, "problems": [dict(p, code=self.CODE)]}))
        self.png = os.path.join(self.tmp, "server", "data", "banks", "figs", self.CODE + "-1.png")

    def fig(self, *args):
        return subprocess.run(["node", os.path.join(ROOT, "tools", "bank_tools", "fig_png.mjs"), "--root", self.tmp, *args],
                              capture_output=True, text=True, timeout=120)

    def test_render_page_loads_figcheck_before_graph_and_bars_unit_row_clears(self):
        # E-CI-08: fig_png's render page must load figcheck.js BEFORE graph.js (index.html's order:
        # the figcheck module, then graph.js), or Graph.render ships PNGs with no label placement
        # or figcheck findings. Must-not-catch bars: unit-less bars take the `: 0` branch below.
        with open(os.path.join(ROOT, "tools", "bank_tools", "fig_png.mjs")) as f:
            src = f.read()
        start = src.index("const html = `")
        html = src[start:src.index("`;", start)]
        tags = [m.group(0) for m in re.finditer(r"<script\b.*?</script>", html, re.S)]
        graph = next(i for i, t in enumerate(tags) if "graph.js" in t)
        self.assertTrue(any("figcheck" in t for t in tags[:graph]),
                        "fig_png render page must load figcheck.js before graph.js: %r" % (tags,))
        # bars(): a unit gets its own row above the top tick label (pt reserve, conditional on g.unit);
        # the unit label box (anchor nw at pt-U, mount offset OFF*0.7) must clear the top tick box (LH 19).
        with open(os.path.join(ROOT, "client", "cluck", "figures", "graph.js")) as f:
            g = f.read()
        bars = g[g.index("function bars(g)"):]
        bars = bars[:bars.index("// == §circuit ==")]
        reserve = int(re.search(r"g\.unit \? (\d+) : 0", bars).group(1))
        unit_dy = int(re.search(r'k\.label\(g\.unit, \[pl - 4, pt - (\d+)\], "nw"', bars).group(1))
        off = int(re.search(r"const OFF = (\d+)", g).group(1))
        self.assertGreaterEqual(reserve, unit_dy, "bars() must reserve a unit row at least the unit label offset")
        self.assertGreater(unit_dy + off * 0.7 - 19 / 2, 0, "bars unit label would sit on the top tick label")

    def test_check_fails_on_a_bank_figure_with_no_png(self):
        r = self.fig("--check")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn(self.CODE + "-1.png", r.stderr)
        put(self.tmp, "server/data/banks/figs/%s-1.png" % self.CODE, "png")
        r = self.fig("--check")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("ok 1 figure PNGs", r.stdout)

    @unittest.skipUnless(chromium(), "no Chromium for playwright-core (tests/node_modules + PLAYWRIGHT_BROWSERS_PATH)")
    def test_render_writes_into_root_only(self):
        for a in FIG_ASSETS:
            put(self.tmp, a, "")
            shutil.copy(os.path.join(ROOT, a), os.path.join(self.tmp, a))
        shutil.copytree(os.path.join(ROOT, "client", "vendor", "katex"), os.path.join(self.tmp, "client", "vendor", "katex"))
        self.assertFalse(os.path.exists(self.png))
        r = self.fig()
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(self.png, "rb") as f:
            self.assertEqual(f.read(8), b"\x89PNG\r\n\x1a\n")
        self.assertEqual(sorted(os.listdir(os.path.dirname(self.png))), [self.CODE + "-1.png"])
        self.assertFalse(os.path.exists(os.path.join(ROOT, "server", "data", "banks", "figs", self.CODE + "-1.png")))
        self.assertEqual(self.fig("--check").returncode, 0)


class Workflow(unittest.TestCase):
    """.github/workflows/ship.yml installs what the gate needs before tools/build_and_ship/ship.sh runs (run 54 on 2026-10-25 stopped at the gate:
    "needs node and tests/node_modules", nothing deployed). The figure PNGs (tools/bank_tools/fig_png.mjs) need Chromium and ImageMagick too. The pip line is requirements.txt (sympy + jsonschema): ship 65b26bd died at BANKCHECK B-DEPS with sympy alone (#590)."""
    def test_gate_deps_before_ship(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ship.yml")) as f:
            y = f.read()
        ship = y.index('tools/build_and_ship/ship.sh "$MODE"')
        for need in ("tools/operations/ci-install.sh", "imagemagick"):   # C2: one install script (+ the figure PNG gate)
            self.assertIn(need, y)
            self.assertLess(y.index(need), ship, need)
        with open(os.path.join(ROOT, "tools", "operations", "ci-install.sh")) as f:
            sh = f.read()
        for need in ("pip install -r requirements.txt", "npm ci", "--only-shell"):   # what the script must still do
            self.assertIn(need, sh)


if __name__ == "__main__":
    unittest.main()
