"""tools/bank_tools/bankcheck.py: smoke and sanity tests (docs/design/BANKCHECK.md). One table of temp banks; no regression suite.
  python3 -m unittest tests.test_bankcheck            every code fires and points
  python3 -m unittest tests.test_bankcheck.Parity     the verdict matches the server (serve.banks, bank_notice, bank_payload)
"""
import datetime
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout

# serve fixes its tries file at import: a temp file, never the repo's tries.json
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.tool("bank_tools"))
import bankcheck  # noqa: E402
import serve  # noqa: E402

BANKCHECK = os.path.join(paths.tool("bank_tools"), "bankcheck.py")
CUTOFF = datetime.date(serve.CUTOFF // 10000, serve.CUTOFF // 100 % 100, serve.CUTOFF % 100)   # the Version table's newest row
BEFORE = (CUTOFF - datetime.timedelta(days=1)).isoformat()
# a problem the schema accepts: code shape PREFIX_XXXX, a num with an answer
GOOD = {"code": "PSY6_A001", "type": "num", "answer": "4", "body": [{"type": "text", "md": "2 + 2"}]}


def _p(**kw):
    return {**GOOD, **kw}


# name, file name, file text, --today, expected: ("fail", [codes]) | ("warn", [codes]) | ("ok", [])
ROWS = [
    ("bad name", "BANK_PSY6TOOLONG.json", {"v": 20261022, "problems": [GOOD]}, None, ("fail", ["B-NAME"])),
    ("broken json", "BANK_PSY6.json", "{ not json", None, ("fail", ["B-JSON"])),
    ("v1 at cutoff", "BANK_PSY6.json", {"v": 1, "problems": [GOOD]}, CUTOFF.isoformat(), ("fail", ["B-VER"])),
    ("v1 one day before", "BANK_PSY6.json", {"v": 1, "problems": [GOOD]}, BEFORE, ("fail", ["B-VER"])),
    ("empty", "BANK_PSY6.json", {"v": 20261022, "problems": []}, None, ("fail", ["B-EMPTY"])),
    ("all hidden", "BANK_PSY6.json", {"v": 20261022, "problems": [_p(saccharine={"hide": True})]}, None, ("fail", ["B-HIDDEN"])),
    ("num without answer", "BANK_PSY6.json", {"v": 20261022, "problems": [{k: v for k, v in GOOD.items() if k != "answer"}]}, None,
     ("fail", ["B-SCHEMA"])),
    ("unknown profile format", "BANK_PSY6.json", {"v": 20261022, "profile": {"format": "poetry"}, "problems": [GOOD]}, None,
     ("fail", ["B-SCHEMA"])),
    ("prose profile ok", "BANK_PSY6.json", {"v": 20261022, "profile": {"format": "prose"}, "problems": [GOOD]}, None, ("ok", [])),
    ("wrong prefix", "BANK_PSY6.json", {"v": 20261022, "problems": [_p(code="CALC1_A001")]}, None, ("warn", ["B-PREFIX"])),
    ("two faults", "BANK_ab.json", {"v": 20261022, "problems": [{k: v for k, v in GOOD.items() if k != "answer"}]}, None,
     ("fail", ["B-NAME", "B-SCHEMA"])),
    # B-ASK (v >= 20261118): a clean situation + ask passes; no ask, a question in the setup, an ask that is setup all fail
    ("ask clean", "BANK_PSY6.json", {"v": 20261118, "problems": [_p(ask="Compute 2 + 2.", body=[{"type": "text", "md": ["A sum of two twos.", "", "It is small."]}])]}, None, ("ok", [])),
    ("ask missing", "BANK_PSY6.json", {"v": 20261118, "problems": [GOOD]}, None, ("fail", ["B-ASK"])),
    ("question in setup", "BANK_PSY6.json", {"v": 20261118, "problems": [_p(ask="Find the sum.", body=[{"type": "text", "md": ["Using the Master Theorem, compute the running time:", "", "It calls itself 3 times"]}])]}, None, ("fail", ["B-ASK"])),
    ("ask is setup", "BANK_PSY6.json", {"v": 20261118, "problems": [_p(ask="At each level it does O(N) work.")]}, None, ("fail", ["B-ASK"])),
    # B-TICK (v >= 20261118, Tony Nov 17): a tick instruction in ask/body fails; the noun "tick" passes
    ("tick in ask", "BANK_PSY6.json", {"v": 20261118, "problems": [_p(ask="Which parts are bad? Tick each one.")]}, None, ("fail", ["B-TICK"])),
    ("noun tick ok", "BANK_PSY6.json", {"v": 20261118, "problems": [_p(ask="Which filter drops a frame on every tick?")]}, None, ("ok", [])),
    ("old v not asked", "BANK_PSY6.json", {"v": 20261022, "problems": [GOOD]}, None, ("ok", [])),
]


# B-TWIN (v >= 20261207, SCHEMA.md "Twins"): the good fixture passes; one tiny mutation per violation fails
TWIN_FX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "BANK_TWN1.json"), encoding="utf-8"))


def _twin(edit, **top):
    d = json.loads(json.dumps(TWIN_FX))
    edit(d["problems"])
    return {**d, **top}


def _extra_twins(ps):   # 4 twins of T001 (cap is 3)
    for i in range(3):
        q = json.loads(json.dumps(ps[1]))
        q.update(code=f"TWN1_X00{i}", title="Twin fixture extra")
        q["choices"][0]["md"] = f"extra {i}"
        ps.append(q)


def _two_choices(ps):
    ps[3].update(choices=ps[3]["choices"][:2], wrong=ps[3]["wrong"][:1])
    ps[3]["choices"][0]["md"] = "alpha"


ROWS += [
    ("twin fixture ok", "BANK_TWN1.json", TWIN_FX, None, ("ok", [])),
    ("twin key missing", "BANK_TWN1.json", _twin(lambda ps: ps[3].pop("twin")), None, ("fail", ["B-TWIN"])),
    ("twin cap 3", "BANK_TWN1.json", _twin(_extra_twins), None, ("fail", ["B-TWIN"])),
    ("twin dangling parent", "BANK_TWN1.json", _twin(lambda ps: ps[1].update(parent_template="TWN1_NOPE")), None, ("fail", ["B-TWIN"])),
    ("twin_topic missing", "BANK_TWN1.json", _twin(lambda ps: ps[1].pop("twin_topic")), None, ("fail", ["B-TWIN"])),
    ("twin_topic differs in a kind", "BANK_TWN1.json", _twin(lambda ps: (ps[2].update(twin="a"), ps[2].update(twin_topic="Other"))), None, ("fail", ["B-TWIN"])),
    ("same key, no link", "BANK_TWN1.json", _twin(lambda ps: ps[3]["choices"][0].update(md=" ALPHA ")), None, ("fail", ["B-TWIN"])),
    ("same key, 2 choices not scanned", "BANK_TWN1.json", _twin(_two_choices), None, ("ok", [])),
    ("old v: no twin key is fine", "BANK_TWN1.json", _twin(lambda ps: ps[3].pop("twin"), v=20261123), None, ("ok", [])),
]


def _write(d, name, text):
    path = os.path.join(d, name)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text if isinstance(text, str) else json.dumps(text))
    return path


def run_cli(path, today):
    cmd = [sys.executable, BANKCHECK, path] + (["--today", today] if today else [])
    return subprocess.run(cmd, capture_output=True, text=True)


class Smoke(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="bankcheck-")

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def test_real_banks_pass(self):
        r = subprocess.run([sys.executable, BANKCHECK, os.path.join(paths.SERVER_DIR, "data", "banks")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(r.stdout.count("BANKCHECK OK "), len([f for f in os.listdir(os.path.join(paths.SERVER_DIR, "data", "banks"))
                                                              if f.startswith("BANK_") and f.endswith(".json")]))

    def test_table(self):
        for name, fname, text, today, (kind, codes) in ROWS:
            with self.subTest(name):
                path = _write(self.d, fname, text)
                r = run_cli(path, today)
                lines = r.stdout.splitlines()
                if kind == "fail":
                    self.assertEqual(r.returncode, 1, r.stdout)
                    for c in codes:
                        self.assertTrue(any(l.startswith(f"BANKCHECK FAIL {path} {c}:") for l in lines), r.stdout)
                    self.assertEqual(lines[-1], f"Agents: read docs/design/BANKCHECK.md#{min(codes, key=bankcheck.CODES.index)}")
                else:
                    self.assertEqual(r.returncode, 0, r.stdout)
                    for c in codes:
                        self.assertTrue(any(l.startswith(f"BANKCHECK WARN {path} {c}:") for l in lines), r.stdout)
                    self.assertFalse(any(l.startswith("Agents:") for l in lines))
                    self.assertTrue(any(l.startswith(f"BANKCHECK OK {path}") for l in lines), r.stdout)

    def test_codes_listed(self):
        r = subprocess.run([sys.executable, BANKCHECK, "--codes"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.stdout.split(), bankcheck.CODES)


class Parity(unittest.TestCase):
    """For each row: "no LOAD failure" == the server lists the bank, bank_notice does not drop it, and bank_payload (sugar) has problems.
    banks() alone cannot see an all-hidden bank (serve.py:1043 hides them per request), so bank_payload stands in for that step."""

    def setUp(self):
        self.saved = (serve.BANKS, os.environ.get("STEM_TODAY"))

    def tearDown(self):
        serve.BANKS = self.saved[0]
        if self.saved[1] is None:
            os.environ.pop("STEM_TODAY", None)
        else:
            os.environ["STEM_TODAY"] = self.saved[1]

    def test_same_answer_as_server(self):
        for name, fname, text, today, _ in ROWS:
            with self.subTest(name):
                d = tempfile.mkdtemp(prefix="bankcheck-parity-")
                try:
                    path = _write(d, fname, text)
                    os.environ["STEM_TODAY"] = today or serve.today().isoformat()
                    serve.BANKS = d
                    serve._bank["sig"] = None   # the index cache keys on mtimes: a new row must rebuild
                    out = io.StringIO()
                    with redirect_stdout(out), redirect_stderr(io.StringIO()):   # serve logs each load to stderr
                        findings, _ = bankcheck.check_file(path, load_only=True)
                    bank_load_fail = any(level == "FAIL" and code in bankcheck.LOAD_CODES for level, code, _ in findings)
                    stem = fname[:-5]
                    with redirect_stderr(io.StringIO()):
                        listed = stem in serve.banks()
                        dropped = listed and serve.bank_notice(stem, serve._versions.get(path, 1))[1]
                        shown = listed and not dropped and bool(serve.bank_payload(stem, "parity", "sugar")["problems"])
                    self.assertEqual(not bank_load_fail, shown)
                finally:
                    shutil.rmtree(d, ignore_errors=True)


# E-HOOK-36 diff mode (pinned entry point, coder lane to satisfy): bankcheck.py --base <rev>
# [--ack CODE | --ack CODE:LABEL]..., run with cwd = repo root, no positional paths. It compares
# every changed bank file in the worktree (BANK_*.json or server/data/problems.json) against
# `git show <rev>:<path>`; a changed key is a FAIL naming code, part (if any) and old+new values.
def _bank(*ps):
    return {"v": 20261022, "problems": list(ps)}


CHOICES = [{"id": "optBee", "md": "bee"}, {"id": "optDee", "md": "dee"}, {"id": "optEx", "md": "ex"}]


def _mc(code, correct="optBee", **kw):
    return {"code": code, "type": "mc", "correct": correct, "choices": json.loads(json.dumps(CHOICES)),
            "body": [{"type": "text", "md": "synthetic stem"}], **kw}


def _num(code, answer="41", **kw):
    return {"code": code, "type": "num", "answer": answer,
            "body": [{"type": "text", "md": "synthetic stem"}], **kw}


def _multi(ans="41", corr="optBee"):
    return {"code": "ZZQ9_M001", "type": "multi", "parts": [
        {"label": "PartZed", "type": "num", "answer": ans},
        {"type": "mc", "choices": json.loads(json.dumps(CHOICES)), "correct": corr}]}


BANK_REL = "server/data/banks/BANK_ZZQ9.json"


class Diff(unittest.TestCase):
    def _git(self, d, *a):
        subprocess.run(["git", *a], cwd=d, check=True, capture_output=True, text=True)

    def _put(self, d, rel, text):
        p = os.path.join(d, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text if isinstance(text, str) else json.dumps(text))

    def _repo(self, base_files, work_files=None):
        root = os.environ.get("OC_SCRATCH_DIR") or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".scratch")
        os.makedirs(root, exist_ok=True)
        d = tempfile.mkdtemp(prefix="bankcheck-diff-", dir=root)
        self.addCleanup(shutil.rmtree, d, ignore_errors=True)
        self._git(d, "init", "-q")
        self._git(d, "config", "user.email", "t@t")
        self._git(d, "config", "user.name", "T")
        self._git(d, "config", "commit.gpgsign", "false")
        for rel, text in base_files.items():
            self._put(d, rel, text)
        self._git(d, "add", "-A")
        self._git(d, "commit", "-qm", "base")
        for rel, text in (work_files or {}).items():
            self._put(d, rel, text)
        return d

    def _diff(self, d, *acks, base="HEAD"):
        cmd = [sys.executable, BANKCHECK, "--base", base]
        for a in acks:
            cmd += ["--ack", a]
        return subprocess.run(cmd, cwd=d, capture_output=True, text=True)

    def _fails(self, r):
        return [l for l in r.stdout.splitlines() if l.startswith("BANKCHECK FAIL")]

    def test_changed_correct_is_red(self):  # AC1, AC9 (base from git), AC8 pointer line
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001"), _num("ZZQ9_A002"))},
                       {BANK_REL: _bank(_mc("ZZQ9_A001", correct="optDee"), _num("ZZQ9_A002"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_A001" in l and "optBee" in l and "optDee" in l for l in self._fails(r)), r.stdout)
        self.assertTrue(r.stdout.splitlines()[-1].startswith("Agents: read docs/design/BANKCHECK.md#"), r.stdout)

    def test_new_removed_and_nonkey_edits_pass(self):  # AC2, AC3, AC4 (must-not-catch)
        nonkey = _mc("ZZQ9_A001", ask="Synthetic ask?", nudge="synthetic nudge", tol=0.2, twin="a",
                     wrong=[{"id": "optDee", "say": "synthetic no"}], body=[{"type": "text", "md": "edited stem"}])
        nonkey["choices"][0]["md"] = "edited bee"
        raw_b = '{"v": 20261022, "problems": [{"code": "ZZQ9_A001", "type": "num", "answer": "41", "body": [{"type": "text", "md": "s"}]}]}'
        raw_w = '{"problems": [{"body": [{"md": "s", "type": "text"}], "answer": "41", "type": "num", "code": "ZZQ9_A001"}], "v": 20261022}'
        cases = [
            ("new item", _bank(_mc("ZZQ9_A001")), _bank(_mc("ZZQ9_A001"), _num("ZZQ9_A009", answer="99"))),
            ("removed item", _bank(_mc("ZZQ9_A001"), _num("ZZQ9_A002")), _bank(_mc("ZZQ9_A001"))),
            ("non-key edits", _bank(_mc("ZZQ9_A001")), _bank(nonkey)),
            ("json key reorder", raw_b, raw_w),
        ]
        for name, base, work in cases:
            with self.subTest(name):
                r = self._diff(self._repo({BANK_REL: base}, {BANK_REL: work}))
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                self.assertEqual(self._fails(r), [], r.stdout)

    def test_pick_all_compared_as_set(self):  # AC5
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001", correct=["optBee", "optDee"], pick="all"))},
                       {BANK_REL: _bank(_mc("ZZQ9_A001", correct=["optDee", "optBee"], pick="all"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self._fails(r), [], r.stdout)
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001", correct=["optBee", "optDee"], pick="all"))},
                       {BANK_REL: _bank(_mc("ZZQ9_A001", correct=["optBee", "optEx"], pick="all"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_A001" in l and "optDee" in l and "optEx" in l for l in self._fails(r)), r.stdout)

    def test_multi_part_keys_red(self):  # AC6: num part by label, mc part by index
        d = self._repo({BANK_REL: _bank(_multi())}, {BANK_REL: _bank(_multi(ans="97"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_M001" in l and "PartZed" in l and "41" in l and "97" in l for l in self._fails(r)), r.stdout)
        d = self._repo({BANK_REL: _bank(_multi())}, {BANK_REL: _bank(_multi(corr="optDee"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_M001" in l and "optBee" in l and "optDee" in l
                            and ("parts[1]" in l or "[1]" in l or "part 1" in l) for l in self._fails(r)), r.stdout)

    def test_saccharine_split_answer_red(self):  # AC field list: saccharine rows carry their own answer
        row = {"sub": "ZZQ9_S001A", "stem": "synthetic row", "answer": "41"}
        d = self._repo({BANK_REL: _bank(_num("ZZQ9_S001", saccharine={"split": [row]}))},
                       {BANK_REL: _bank(_num("ZZQ9_S001", saccharine={"split": [{**row, "answer": "97"}]}))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_S001" in l and "41" in l and "97" in l for l in self._fails(r)), r.stdout)

    def test_ack_is_per_code_and_part(self):  # AC7 (must-not-catch anchor: real edit + correct ack passes)
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001"))}, {BANK_REL: _bank(_mc("ZZQ9_A001", correct="optDee"))})
        r = self._diff(d, "ZZQ9_A001")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self._fails(r), [], r.stdout)
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001"), _mc("ZZQ9_A002"))},
                       {BANK_REL: _bank(_mc("ZZQ9_A001", correct="optDee"), _mc("ZZQ9_A002", correct="optDee"))})
        r = self._diff(d, "ZZQ9_A001")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_A002" in l for l in self._fails(r)), r.stdout)
        self.assertFalse(any("ZZQ9_A001" in l for l in self._fails(r)), r.stdout)
        d = self._repo({BANK_REL: _bank(_multi())}, {BANK_REL: _bank(_multi(ans="97"))})
        r = self._diff(d, "ZZQ9_M001")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_M001" in l and "PartZed" in l for l in self._fails(r)), r.stdout)
        r = self._diff(d, "ZZQ9_M001:PartZed")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self._fails(r), [], r.stdout)

    def test_no_bank_in_diff_is_skipped_not_passed(self):  # AC8 trimmed: own skip behaviour, no workflow files
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001")), "README.md": "base\n"}, {"README.md": "changed\n"})
        r = self._diff(d)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(any(l.startswith("BANKCHECK SKIP") for l in r.stdout.splitlines()), r.stdout)
        self.assertEqual(self._fails(r), [], r.stdout)

    def test_problems_json_key_change_red(self):  # AC8 first half: problems.json counts as a bank
        rel = "server/data/problems.json"
        d = self._repo({rel: _bank(_mc("ZZQ9_A001"))}, {rel: _bank(_mc("ZZQ9_A001", correct="optDee"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertTrue(any("ZZQ9_A001" in l and "optBee" in l and "optDee" in l for l in self._fails(r)), r.stdout)

    def test_no_base_revision_passes_with_note(self):  # watchdog extra: new bank file / unreadable base pass, printed
        d = self._repo({"README.md": "base\n"}, {BANK_REL: _bank(_mc("ZZQ9_A001"))})
        r = self._diff(d)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(any(l.startswith("BANKCHECK SKIP") and "base" in l.lower() for l in r.stdout.splitlines()), r.stdout)
        d = self._repo({BANK_REL: _bank(_mc("ZZQ9_A001"))}, {BANK_REL: _bank(_mc("ZZQ9_A001", correct="optDee"))})
        r = self._diff(d, base="no-such-rev-zzz")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(any(l.startswith("BANKCHECK SKIP") and "base" in l.lower() for l in r.stdout.splitlines()), r.stdout)


if __name__ == "__main__":
    unittest.main()
