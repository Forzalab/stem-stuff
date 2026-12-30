"""codemap.py fix/map and real comment, CSS move, and section size proofs."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
CODEMAP_PY = os.path.join(HERE, "..", "tools", "repo_checks", "codemap.py")

BASE_MD = """# CODEMAP

| path | owns | open when you touch |
|---|---|---|
| `old.js` | the old file. | old work |
| `gone.py` | a file that gets deleted. | never |
| `dir/` | the dir folder. | dir work |
"""

AFTER_MD = """# CODEMAP

| path | owns | open when you touch |
|---|---|---|
| `new.js` | the old file. | old work |
| `dir/` | the dir folder. | dir work |
| `aaa.mjs` | TODO | TODO |
| `added.js` | TODO | TODO |
"""


def run(cwd, *args):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True)


def write(base, rel, text):
    p = os.path.join(base, rel)
    with open(p, "w", encoding="utf-8") as f: f.write(text)
    return p


def sheet(kind, body, name="main"):
    if kind == "py": h = "# CODEMAP HEADER\n#  §%s\n# END CODEMAP HEADER\n# == §%s ==\n"
    elif kind == "js": h = "/* CODEMAP HEADER\n  §%s\nEND CODEMAP HEADER */\n// == §%s ==\n"
    else: h = "/* CODEMAP HEADER\n  §%s\nEND CODEMAP HEADER */\n/* == §%s == */\n"
    return h % (name, name) + body


class CodemapFixTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = self.tmp.name
        git = lambda *a: run(self.repo, "git", *a)
        git("init", "-q")
        git("config", "user.email", "t@example.com")
        git("config", "user.name", "t")
        git("config", "commit.gpgsign", "false")
        self._write("CODEMAP.md", BASE_MD)
        self._write("old.js", "const a = 1;\n")
        self._write("gone.py", "print('gone')\n")
        self._write("dir/x.js", "export const x = 2;\n")
        git("add", "-A")
        git("commit", "-qm", "base")
        self.base = git("rev-parse", "HEAD").stdout.strip()
        # change: rename old.js, delete gone.py, add two code files (stubs sort by path)
        git("mv", "old.js", "new.js")
        git("rm", "-q", "gone.py")
        self._write("added.js", "console.log('added');\n")
        self._write("aaa.mjs", "export default 3;\n")
        git("add", "-A")
        git("commit", "-qm", "change")

    def tearDown(self):
        self.tmp.cleanup()

    def _write(self, rel, text):
        p = os.path.join(self.repo, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def test_fix_renames_drops_and_stubs(self):
        r = run(self.repo, sys.executable, CODEMAP_PY, "fix", "--base", self.base)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(
            r.stdout.splitlines(),
            [
                "rename: old.js -> new.js",
                "drop: gone.py",
                "stub: aaa.mjs",
                "stub: added.js",
            ],
        )
        with open(os.path.join(self.repo, "CODEMAP.md"), encoding="utf-8") as f:
            self.assertEqual(f.read(), AFTER_MD)

    def test_map_fails_on_todo_rows(self):
        run(self.repo, sys.executable, CODEMAP_PY, "fix", "--base", self.base)
        r = run(self.repo, sys.executable, CODEMAP_PY, "map")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("FAIL: TODO row: aaa.mjs", r.stdout)
        self.assertIn("FAIL: TODO row: added.js", r.stdout)

    def test_area_pages_hold_rows_and_links(self):
        """codemap wiki: a row in codemap/<area>.md counts, fix renames it in place, map checks links and double rows"""
        self._write("CODEMAP.md", "# CODEMAP\n\n- [web](codemap/web.md)\n\n## New files\n| path | owns | open when you touch |\n|---|---|---|\n")
        self._write("codemap/web.md", "# web\n[up](../CODEMAP.md)\n\n| path | owns | open when you touch |\n|---|---|---|\n"
                    "| `new.js` | the old file. | old work |\n| `added.js` | added. | add |\n| `aaa.mjs` | a. | a |\n| `dir/` | dir. | dir |\n")
        r = run(self.repo, sys.executable, CODEMAP_PY, "map")
        self.assertEqual((r.returncode, r.stdout.strip()), (0, "PASS"), r.stdout)
        run(self.repo, "git", "mv", "new.js", "newer.js")
        run(self.repo, "git", "commit", "-qm", "again")
        r = run(self.repo, sys.executable, CODEMAP_PY, "fix", "--base", "HEAD~1")
        self.assertEqual(r.stdout.splitlines(), ["rename: new.js -> newer.js"])
        with open(os.path.join(self.repo, "codemap", "web.md"), encoding="utf-8") as f:
            self.assertIn("| `newer.js` | the old file. |", f.read())
        self._write("codemap/web.md", open(os.path.join(self.repo, "codemap", "web.md"), encoding="utf-8").read()
                    + "| `dir/` | twice. | dir |\n[gone](nope.md)\n")
        r = run(self.repo, sys.executable, CODEMAP_PY, "map")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("FAIL: two rows for one path: dir/", r.stdout)
        self.assertIn("FAIL: dead link in codemap/web.md: nope.md", r.stdout)


class CodemapGateTest(unittest.TestCase):
    def setUp(self): self.tmp = tempfile.TemporaryDirectory(); self.dir = self.tmp.name
    def tearDown(self): self.tmp.cleanup()

    def comment_case(self, kind, old, new, want="PASS"):
        op = write(self.dir, "old." + kind, sheet(kind, old)); np = write(self.dir, "new." + kind, sheet(kind, new))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", op, np, kind)
        self.assertEqual(r.returncode, 1 if want == "FAIL" else 0, r.stdout + r.stderr); self.assertIn(want, r.stdout)
        return r

    def test_js_template_line_fault(self):
        self.comment_case("js", "export const t = `a\nb`;\n", "export const t = `a\n// x\nb`;\n", "FAIL")

    def test_css_nested_comment_fault(self):
        self.comment_case("css", ".btn { display: block; }\n/* tail */\n", "/*\n.btn { display: block; }\n/* tail */\n", "FAIL")

    def test_comments_proofs(self):
        cases = [
            ("py comment", "py", "x = 1\n", "# c\nx = 1\n", "PASS"),
            ("js comment", "js", "export const x = 1;\n", "// c\nexport const x = 1;\n", "PASS"),
            ("css comment", "css", ".a { color: red; }\n", "/* c */\n.a { color: red; }\n", "PASS"),
            ("js changed comment", "js", "// old\nexport const x = 1;\n", "// new\nexport const x = 1;\n", "PASS"),
            ("js return split", "js", "export function f() {\n  return 1;\n}\n", "export function f() {\n  return\n  // c\n  1;\n}\n", "FAIL"),
            ("py return split", "py", "def f():\n    return 1\n", "def f():\n    return\n    # c\n    1\n", "FAIL"),
            ("css legal bang", "css", ".a { color: red; }\n", "/*! keep */\n.a { color: red; }\n", "PASS"),
            ("css string /*", "css", '.a::before { content: "/*"; }\n.b { color: red; }\n', '.a::before { content: "/*"; }\n/* c */\n.b { color: red; }\n', "PASS"),
            ("js string /*", "js", 'export const s = "/*";\nexport const y = 1;\n', 'export const s = "/*";\n// c\nexport const y = 1;\n', "PASS"),
            ("js tool comment", "js", "export const x = 1;\n", "//# sourceURL=x.js\nexport const x = 1;\n", "FAIL"),
            ("css rule moved", "css", ".a { color: red; }\n.b { color: blue; }\n", ".b { color: blue; }\n.a { color: red; }\n", "FAIL"),
        ]
        for name, kind, old, new, want in cases:
            with self.subTest(name): self.comment_case(kind, old, new, want)

    def test_comments_encoding_line_change(self):
        old = write(self.dir, "o.py", "# -*- coding: utf-8 -*-\n" + sheet("py", "x = 1\n")); new = write(self.dir, "n.py", "# -*- coding: latin-1 -*-\n" + sheet("py", "x = 1\n"))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", old, new, "py"); self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("FAIL", r.stdout); self.assertIn("encoding", r.stdout)

    def test_comments_shebang_change(self):
        old = write(self.dir, "o.py", "#!/usr/bin/env python3\n" + sheet("py", "x = 1\n")); new = write(self.dir, "n.py", "#!/bin/sh\n" + sheet("py", "x = 1\n"))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", old, new, "py"); self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("FAIL", r.stdout); self.assertIn("shebang", r.stdout)

    def test_comments_same_shebang_comment_change(self):
        old = write(self.dir, "o.py", "#!/usr/bin/env python3\n" + sheet("py", "# old\nx = 1\n")); new = write(self.dir, "n.py", "#!/usr/bin/env python3\n" + sheet("py", "# new\nx = 1\n"))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", old, new, "py"); self.assertEqual((r.returncode, r.stdout.strip()), (0, "PASS"), r.stdout + r.stderr)

    def test_bad_py_is_fail_line(self):
        old = write(self.dir, "old.py", sheet("py", "x = (\n")); new = write(self.dir, "new.py", sheet("py", "# c\nx = (\n"))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", old, new, "py")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("FAIL:", r.stdout); self.assertNotIn("Traceback", r.stdout + r.stderr)

    def test_missing_package_and_node(self):
        tool = os.path.join(self.dir, "tools", "repo_checks"); os.makedirs(tool)
        shutil.copy(CODEMAP_PY, tool)
        src = os.path.join(HERE, "..", "tools", "repo_checks", "same-code.mjs")
        self.assertTrue(os.path.exists(src), "same-code.mjs missing"); shutil.copy(src, tool)
        cm = os.path.join(tool, "codemap.py")
        for kind, pkg, body, add in [("js", "espree", "export const x = 1;\n", "// c\n"), ("css", "esbuild", ".a { color: red; }\n", "/* c */\n")]:
            old = write(self.dir, "old." + kind, sheet(kind, body)); new = write(self.dir, "new." + kind, sheet(kind, add + body))
            r = run(self.dir, sys.executable, cm, "comments", old, new, kind)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("FAIL: %s is not installed: cd tests && npm ci. No proof possible." % pkg, r.stdout)
        old = write(self.dir, "o.js", sheet("js", "export const x = 1;\n")); new = write(self.dir, "n.js", sheet("js", "// c\nexport const x = 1;\n"))
        env = dict(os.environ, PATH=os.path.join(self.dir, "nopath"))
        r = subprocess.run([sys.executable, CODEMAP_PY, "comments", old, new, "js"], cwd=self.dir, capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("FAIL: node is not installed: cd tests && npm ci. No proof possible.", r.stdout)

    def test_moved_css(self):
        def go(old, new):
            return run(self.dir, sys.executable, CODEMAP_PY, "moved", write(self.dir, "a.css", old), write(self.dir, "b.css", new))
        r = go(".a { color: red; }\n.b { color: blue; }\n", ".b { color: blue; }\n.a { color: red; }\n")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("MOVED", r.stdout); self.assertIn("PASS", r.stdout); self.assertIn("NOTE:", r.stdout)
        fails = [
            ("out of media", "@media (min-width: 1px) {\n  .a { color: red; }\n}\n", ".a { color: red; }\n"),
            ("layer swap", "@layer a { .x { color: red; } }\n@layer b { .y { color: blue; } }\n", "@layer a { .y { color: blue; } }\n@layer b { .x { color: red; } }\n"),
            ("duplicate deleted", ".x { color: red; }\n.x { color: red; }\n", ".x { color: red; }\n"),
            ("statement order", '@import "a.css";\n@import "b.css";\n.x{color:red}\n', '@import "b.css";\n@import "a.css";\n.x{color:red}\n'),
            ("unbalanced", ".a { color: red;\n", ".a { color: red;\n"),
            ("open comment", ".a { /* x\n", ".a { /* x\n"),
            ("open string", '.a { content: "x; }\n', '.a { content: "x; }\n'),
        ]
        for name, old, new in fails:
            with self.subTest(name):
                r = go(old, new); self.assertEqual(r.returncode, 1, name + "\n" + r.stdout); self.assertIn("FAIL", r.stdout)
        ok = go('.a { content: "} /*"; background: url("a)b"); }\n.b { color: blue; }\n', '.b { color: blue; }\n.a { content: "} /*"; background: url("a)b"); }\n')
        self.assertEqual(ok.returncode, 0, ok.stdout)
        txt = write(self.dir, "a.txt", "x")
        self.assertEqual(run(self.dir, sys.executable, CODEMAP_PY, "moved", txt, txt).returncode, 1)

    def test_moved_stray_text(self):
        def go(old, new):
            return run(self.dir, sys.executable, CODEMAP_PY, "moved", write(self.dir, "a.css", old), write(self.dir, "b.css", new))
        base = ".a { color: red; }\n.b { color: blue; }\n"
        for new in ("junk;\n" + base, ";\n" + base, "@media screen {\n  color: red;\n}\n" + base, base + "junk"):
            with self.subTest(new=new):
                r = go(base, new)
                self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
                self.assertIn("stray text outside a rule", r.stdout)

    def test_moved_comment_separator(self):
        def go(old, new):
            return run(self.dir, sys.executable, CODEMAP_PY, "moved", write(self.dir, "a.css", old), write(self.dir, "b.css", new))
        r = go(".a { margin: 1/**/2; }\n", ".a { margin: 12; }\n")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        same = [
            (".a { margin: 1; }\n/* tail */\n", ".a { margin: 1; }\n"),
            ("/* head */\n.a { margin: 1; }\n", ".a { margin: 1; }\n"),
            (".a { margin: 1 2; }\n", ".a { margin: 1/**/ 2; }\n"),
            (".a { margin: 1 2; }\n", ".a { margin: 1 /**/2; }\n"),
            (".a { margin: 1; }\n", ".a { margin: 1/**/; }\n"),
            (".a{ margin: 1; }\n", ".a/**/{ margin: 1; }\n"),
            (".a { color: red}\n", ".a { color: red/**/}\n"),
        ]
        for old, new in same:
            with self.subTest(new=new):
                r = go(old, new); self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_comments_open_header_is_no_block(self):
        body = "/* see CODEMAP HEADER */\n.a { --x: 1%s2; }\n"
        self.comment_case("css", body % "  ", body % " ", "FAIL")

    def test_moved_css_string_spaces(self):
        def go(old, new):
            return run(self.dir, sys.executable, CODEMAP_PY, "moved", write(self.dir, "a.css", old), write(self.dir, "b.css", new))
        cases = [
            ('.a{content:"x\\\n  y"}\n', '.a{content:"x\\\ny"}\n'),
            ('@container style(--x:"a  b"){ .a{color:red} }\n', '@container style(--x:"a b"){ .a{color:red} }\n'),
            ('@container style(--x:url("a  b")){ .a{color:red} }\n', '@container style(--x:url("a b")){ .a{color:red} }\n'),
            ('@import "a\\\n  b.css";\n', '@import "a\\\nb.css";\n'),
        ]
        for old, new in cases:
            with self.subTest(old=old):
                r = go(old, new); self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("FAIL", r.stdout)

    def test_js_module_fallback_only_when_old_is_script(self):
        r = self.comment_case("js", "const x = 1;\n", "/* */ <!--\nconst x = 1;\n", "FAIL")
        self.assertIn("parse error:", r.stdout)

    def test_py_ast_recursion_is_fail_line(self):
        expr = "x = " + "+".join(["1"] * 2000) + "\n"
        old = write(self.dir, "old.py", sheet("py", expr)); new = write(self.dir, "new.py", sheet("py", "# c\n" + expr))
        r = run(self.dir, sys.executable, CODEMAP_PY, "comments", old, new, "py")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("FAIL", r.stdout); self.assertNotIn("Traceback", r.stdout + r.stderr)

    def test_sizes_raw_bytes_crlf(self):
        d = tempfile.mkdtemp(dir=self.dir); git = lambda *a: run(d, "git", *a)
        git("init", "-q"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false")
        anchor = "/* == §s == */\n"
        lf = (anchor + "x" * (15320 - len(anchor.encode()) - 99) + "\n" * 99).encode()
        with open(os.path.join(d, "a.css"), "wb") as f: f.write(lf)
        git("add", "-A"); git("commit", "-qm", "base"); base = git("rev-parse", "HEAD").stdout.strip()
        with open(os.path.join(d, "a.css"), "wb") as f: f.write(lf.replace(b"\n", b"\r\n"))
        git("add", "-A"); git("commit", "-qm", "now")
        r = run(d, sys.executable, CODEMAP_PY, "sizes", "--base", base)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("FAIL a.css §s 15320 -> 15420", r.stdout)

    def test_sizes_non_utf8_byte_counted(self):
        d = tempfile.mkdtemp(dir=self.dir); git = lambda *a: run(d, "git", *a)
        git("init", "-q"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false")
        git("commit", "--allow-empty", "-qm", "base"); base = git("rev-parse", "HEAD").stdout.strip()
        raw = "/* == §s == */\n".encode() + b"abc\xff"
        with open(os.path.join(d, "a.css"), "wb") as f: f.write(raw)
        git("add", "-A"); git("commit", "-qm", "now")
        r = run(d, sys.executable, CODEMAP_PY, "sizes", "--base", base)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("a.css §s new -> %d" % len(raw), r.stdout); self.assertNotIn("Traceback", r.stdout + r.stderr)

    def test_sizes_rules(self):
        def css_size(n, name="s"):
            line = "/* == §%s == */\n" % name
            return line + "x" * (n - len(line.encode()))
        def check(old, new, args=(), want=0, must=()):
            d = tempfile.mkdtemp(dir=self.dir); git = lambda *a: run(d, "git", *a)
            git("init", "-q"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false")
            for rel, t in old.items(): write(d, rel, t)
            git("add", "-A"); git("commit", "-qm", "base"); base = git("rev-parse", "HEAD").stdout.strip()
            for rel, t in new.items(): write(d, rel, t)
            git("add", "-A"); git("commit", "-qm", "now")
            r = run(d, sys.executable, CODEMAP_PY, "sizes", "--base", base, *args)
            self.assertEqual(r.returncode, want, r.stdout + r.stderr)
            for s in must: self.assertIn(s, r.stdout)
            return r
        check({"a.css": css_size(15360)}, {"a.css": css_size(15360)}, must=("1 sections, 0 over 15360, PASS",))
        check({"a.css": css_size(15360)}, {"a.css": css_size(15361)}, want=1, must=("FAIL a.css §s 15360 -> 15361",))
        check({"a.css": css_size(15360)}, {"a.css": css_size(16384)}, args=("--reason", "cut moved"), must=("cut moved",))
        check({"a.css": css_size(15360)}, {"a.css": css_size(16385)}, args=("--reason", "cut moved"), want=1)
        check({"a.css": css_size(100)}, {"a.css": css_size(100), "b.css": css_size(15361)}, want=1, must=("renamed or moved? use --move",))
        check({"a.css": css_size(16000, "s")}, {"a.css": css_size(16000, "t")}, want=1, must=("renamed or moved? use --move",))
        check({"a.css": css_size(16000, "s")}, {"a.css": css_size(16000, "t")}, args=("--move",), must=("PASS",))
        r = run(self.dir, sys.executable, CODEMAP_PY, "sizes", "--base", "nope")
        self.assertEqual(r.returncode, 1, r.stdout); self.assertIn("FAIL", r.stdout)

    def test_sizes_missing_worktree_file_is_gone(self):
        d = tempfile.mkdtemp(dir=self.dir); git = lambda *a: run(d, "git", *a)
        git("init", "-q"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t"); git("config", "commit.gpgsign", "false")
        line = "/* == §s == */\n"
        write(d, "a.css", line + "x" * (15361 - len(line)))
        git("add", "-A"); git("commit", "-qm", "base"); base = git("rev-parse", "HEAD").stdout.strip()
        os.remove(os.path.join(d, "a.css"))
        r = run(d, sys.executable, CODEMAP_PY, "sizes", "--base", base)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("gone", r.stdout); self.assertIn("PASS", r.stdout); self.assertNotIn("Traceback", r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
