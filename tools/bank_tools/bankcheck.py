#!/usr/bin/env python3
"""bankcheck: will a bank file load on the server, and does it follow SCHEMA.md? docs/design/BANKCHECK.md.

  python3 tools/bank_tools/bankcheck.py <bank.json | dir>... [--today YYYY-MM-DD] [--load-only] [--codes]
  python3 tools/bank_tools/bankcheck.py --base <rev> [--ack CODE[:LABEL]]...   (key-diff mode, run at the repo root; no paths)

Every rule comes from server/http_server/serve.py or from the SCHEMA.md "problems" block; nothing is copied here.
Exit 0 = no FAIL (warnings allowed), 1 = any FAIL. On a FAIL the last line is `Agents: read docs/design/BANKCHECK.md#<CODE>`.
"""
import argparse
import copy
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "server" / "http_server"), str(ROOT / "server")]
serve = None  # lazy (F1): serve.py imports sympy, absent on the bare `plan` runner; loaded only by the check paths below


def _load_serve():
    """Import serve once, on first check-path use. Key-diff (--base) and --codes never reach here:
    run_diff/_compare_* use no serve symbols (grep `serve.` when in doubt)."""
    global serve
    if serve is None:
        import serve  # noqa: E402  (no side effects when imported: serve.py MAIN is False)
    return serve

try:
    import jsonschema
except ImportError:  # reported as B-DEPS, never a silent skip
    jsonschema = None

# server give-up order (= the pointer's precedence); B-DEPS is a tool failure, listed first
CODES = ["B-DEPS", "B-NAME", "B-JSON", "B-VER", "B-EMPTY", "B-HIDDEN", "B-SCHEMA", "B-ASK", "B-TICK", "B-TWIN", "B-DUP", "B-PREFIX", "B-DIFF"]
LOAD_CODES = {"B-NAME", "B-JSON", "B-VER", "B-EMPTY", "B-HIDDEN"}
TWIN_V = 20261207  # SCHEMA.md "Twins": the `twin` key on every problem, family cap, twin_topic, same-key rule
ASK_V = 20261118   # SCHEMA.md Version table: from this v every problem has an `ask` (the question) apart from `body` (the situation)
# B-ASK heuristics (docs/design/BANKCHECK.md#B-ASK): a setup paragraph that starts like a question, an ask that has no question in it
SETUP_Q = re.compile(r"^\W*(compute|calculate|find|determine|what|which|using|how|why|tick|prove|show|solve|evaluate|derive|explain)\b", re.I)
ASK_OK = re.compile(r"(\?|(^|[.!:]\s+)\W*(compute|calculate|find|determine|what|which|using|how|why|is|are|does|do|can|tick|select|choose|pick|prove|show|solve|evaluate|derive|explain|give|state|list|name|identify|decide|predict|trace|write|simplify|estimate|describe|type|order|count|fill|complete|use|given)\b)", re.I)
PREFIX = re.compile(r"^([A-Z][A-Z0-9]*)_")


def schema():
    """the SCHEMA.md problems block, read the way tests/schemas.mjs reads it."""
    text = (ROOT / "SCHEMA.md").read_text(encoding="utf-8")
    m = re.search(r"<!-- schema: problems -->\s*```json\n([\s\S]*?)\n```", text)
    return json.loads(m[1])


def _hidden(p, mode):
    _load_serve()
    try:
        return serve.hidden(p, mode)
    except Exception:  # a malformed item is the schema's to report, not a crash here
        return False


# B-TICK (Tony Nov 17, docs/design/BANKCHECK.md#B-TICK): from ASK_V no bank text tells the student how to tick; the page's grey `how`
# line (or the app default GRID_HOW) says it. Imperative sentence starts only, so the noun ("per-tick labels") passes.
TICK_META = re.compile(r"(^|[.!?:]\s+)\W*(tick|untick|tap a row|check (all|each|every|the boxes?)|select (all|each|every)|choose (all|each|every)|pick (all|each|every)|mark (all|each|every))\b", re.I)


def tick_problems(p):
    """B-TICK messages for one problem: a tick/choose-all instruction sentence in `ask` or a body text block."""
    texts = [("ask", p.get("ask") or "")]
    for bi, b in enumerate(p.get("body") or []):
        if isinstance(b, dict) and b.get("type") == "text":
            md = b.get("md")
            texts.append((f"body[{bi}]", "\n\n".join(md) if isinstance(md, list) else str(md or "")))
    out = []
    for where, t in texts:
        m = TICK_META.search(re.sub(r"```[\s\S]*?```", "", t))
        if m:
            out.append(f"{where} tells how to tick ('{t[m.start():m.start() + 40].strip()}...'): drop it, the grey how line says it")
    return out


def ask_problems(p):
    """B-ASK messages for one problem: a clear situation (body) + question (ask) entry, nothing bunched either way."""
    ask = p.get("ask")
    if not isinstance(ask, str) or not ask.strip():
        return ["no `ask`: put the question in `ask` and keep only the situation in `body`"]
    bad = []
    for bi, b in enumerate(p.get("body") or []):
        if not isinstance(b, dict) or b.get("type") != "text":
            continue
        md = b.get("md")
        text = "\n\n".join(md) if isinstance(md, list) else str(md or "")
        text = re.sub(r"```[\s\S]*?```", "", text)   # code is setup, never judged
        for para in re.split(r"\n\s*\n", text):
            para = para.strip()
            if para and (para.endswith("?") or SETUP_Q.match(para)):
                bad.append(f"body[{bi}] has a question ('{para[:40]}...'): move it to `ask`")
                break
    if "```" in ask or "\n\n" in ask or len(ask) > 300:
        bad.append("`ask` looks like setup (code block, several paragraphs or over 300 chars): move it to `body`")
    elif not ASK_OK.search(ask):
        bad.append("`ask` has no question or imperative (no '?', no Compute/Find/What/...): is it setup?")
    return bad


def twin_problems(problems):
    """B-TWIN faults of a bank with v >= TWIN_V (SCHEMA.md "Twins"), as messages. `problems` = the top-level items."""
    out, by = [], {p["code"]: p for p in problems}
    fam = lambda p: p.get("parent_template") if p.get("twin") else p["code"]
    kids, topics = {}, {}
    for p in problems:
        c = p["code"]
        if "twin" not in p:
            out.append(f"{c}: no `twin` key (\"a\", \"b\" or null)")
        if not p.get("twin"):
            continue
        t = p.get("parent_template")
        if t not in by:
            out.append(f"{c}: parent_template {t!r} is not in this bank")
            continue
        if by[t].get("twin"):
            out.append(f"{c}: parent_template {t} is itself a twin")
        kids.setdefault(t, []).append(c)
        tt = p.get("twin_topic")
        if not (isinstance(tt, str) and 1 <= len(tt) <= 40):
            out.append(f"{c}: twin needs twin_topic, 1 to 40 chars")
        elif topics.setdefault((t, p["twin"]), tt) != tt:
            out.append(f"{c}: twin_topic {tt!r} differs from {topics[(t, p['twin'])]!r}, the other {p['twin']} twin of {t}")
    for t, cs in kids.items():
        if len(cs) > 3:
            out.append(f"{t}: {len(cs)} twins ({', '.join(cs)}), at most 3 per template")
    keys = {}
    for p in problems:
        ch, cor = p.get("choices"), p.get("correct")
        if p.get("type") != "mc" or not isinstance(ch, list) or len(ch) < 3 or isinstance(cor, list) or cor is None:
            continue
        md = next((c.get("md") for c in ch if isinstance(c, dict) and c.get("id") == cor), None)
        if isinstance(md, str):
            keys.setdefault(md.strip().lower(), []).append(p)
    for k, ps in keys.items():
        for i, a in enumerate(ps):
            for b in ps[i + 1:]:
                if fam(a) != fam(b):
                    out.append(f"{a['code']} and {b['code']}: same correct choice {k[:30]!r} and not linked as twins")
    return out


def check_file(path, load_only):
    """(findings, survivors) for one file. findings = [(level, code, msg)] in check order; survivors = the unfolded problems the
    server would keep (None when the JSON does not load)."""
    _load_serve()
    out = []
    name = os.path.basename(path)
    stem = name[:-5] if name.endswith(".json") else name
    builtin = name == "problems.json"   # the built-in file, not a bank: never dropped (serve.py:256)
    if not builtin and not serve.BANK_CODE.match(stem):
        out.append(("FAIL", "B-NAME", f"'{stem}' is not BANK_ + 3-6 of A-Z0-9 (serve.py BANK_CODE): the server skips it"))
    try:
        with open(path, encoding="utf-8") as f:
            doc = json.load(f)
        if not isinstance(doc, dict) or not isinstance(doc.get("problems"), list):
            raise ValueError("want an object with a problems list")
    except (OSError, ValueError) as e:
        out.append(("FAIL", "B-JSON", f"does not load as a bank: {e}"))
        return out, None
    # SPEC errors are computed on the raw doc (inherit_tol below adds keys the schema would refuse)
    errs = [] if load_only or jsonschema is None else list(jsonschema.Draft202012Validator(schema()).iter_errors(doc))
    if not builtin:
        v = doc.get("v", 1)
        v = v if isinstance(v, int) and not isinstance(v, bool) else 1   # serve.py:232-236: a bad v counts as 1
        note, dropped = serve.bank_notice(stem, v)
        if dropped:
            out.append(("FAIL", "B-VER", f"{note}: the server drops it (v {v} < {serve.CUTOFF})"))
        elif note:
            out.append(("WARN", "B-VER", f"{note}: update the bank before then"))
    d = copy.deepcopy(doc)
    serve.inherit_tol(d)
    keep, ps = [], []
    skipped = []
    for i, p in enumerate(d["problems"]):
        if isinstance(p, dict) and isinstance(p.get("code"), str):
            keep.append(p)
            ps += serve.unfold(p)
        else:
            skipped.append(f"problems[{i}] is {'not an object' if not isinstance(p, dict) else 'missing a string code'}")
    if not ps:
        out.append(("FAIL", "B-EMPTY", "no problem survives the loader's filter: " + ("; ".join(skipped) or "the list is empty")))
    elif skipped:
        out.append(("WARN", "B-EMPTY", "skipped by the loader: " + "; ".join(skipped)))
    if ps and all(_hidden(q, "sugar") for q in ps):
        out.append(("FAIL", "B-HIDDEN", f"all {len(ps)} problems are hidden in sugar mode (the default): the bank opens empty"))
    elif ps and all(_hidden(q, "diet") for q in ps):
        out.append(("WARN", "B-HIDDEN", "all problems are hidden in diet mode"))
    prof = doc.get("profile")
    fmt = prof.get("format") if isinstance(prof, dict) else None
    if not load_only and fmt is not None and fmt not in ("math", "prose"):   # SCHEMA.md profile.format: math (default) | prose
        out.append(("FAIL", "B-SCHEMA", f"profile/format: {fmt!r} is not \"math\" or \"prose\""))
        errs = [e for e in errs if list(e.absolute_path) != ["profile", "format"]]   # one message, not the schema's enum one too
    if not load_only and jsonschema is None:
        out.append(("FAIL", "B-DEPS", "jsonschema is not installed: pip install jsonschema (requirements.txt)"))
    elif errs:
        for e in sorted(errs, key=lambda e: list(e.absolute_path))[:3]:
            where = "/".join(str(x) for x in e.absolute_path) or "(root)"
            # the instance is not printed (answers live in the bank): only the key name or the failed keyword
            detail = e.message if e.validator in ("required", "additionalProperties") else f"fails {e.validator}"
            out.append(("FAIL", "B-SCHEMA", f"{where}: {detail}"))
        if len(errs) > 3:
            out.append(("FAIL", "B-SCHEMA", f"+{len(errs) - 3} more"))
    if not load_only and not builtin and isinstance(doc.get("v"), int) and doc["v"] >= ASK_V:
        for q in ps:
            for m in ask_problems(q):
                out.append(("FAIL", "B-ASK", f"{q['code']}: {m}"))
            for m in tick_problems(q):
                out.append(("FAIL", "B-TICK", f"{q['code']}: {m}"))
    if not load_only and not builtin and isinstance(doc.get("v"), int) and doc["v"] >= TWIN_V:
        for m in twin_problems(keep):
            out.append(("FAIL", "B-TWIN", m))
    if not load_only and not builtin:
        seen, reported = {}, set()
        for q in ps:
            c = q["code"]
            if c in seen and seen[c] != q and c not in reported:
                reported.add(c)
                out.append(("FAIL", "B-DUP", f"code {c} appears twice in this file with different content: the first copy wins"))
            seen.setdefault(c, q)
        flag = doc.get("bank")
        if not (isinstance(flag, str) and serve.BANK_CODE.match(flag)):   # no valid "bank" flag: the prefix must be the stem's
            want = stem.removeprefix("BANK_")
            bad = [q["code"] for q in ps if (m := PREFIX.match(q["code"])) and m[1] != want]
            if bad:
                out.append(("WARN", "B-PREFIX", f"{len(bad)} code(s) do not start with {want}_ (e.g. {bad[0]}): "
                                                 f"a custom prefix needs \"bank\": \"BANK_<prefix>\" (docs/design/BANK.md)"))
    return out, ps


def expand(paths):
    _load_serve()
    files = []
    for a in paths:
        p = Path(a)
        if p.is_dir():
            files += sorted(str(x) for x in p.glob("*.json") if x.name != serve.SHEET_NAME)
        else:
            files.append(str(p))
    return files


_MISSING = object()   # a key field absent on one side of the diff


def _is_bank_rel(p):
    return p == "server/data/problems.json" or (os.path.basename(p).startswith("BANK_") and p.endswith(".json"))


def _fmt(v):
    if v is _MISSING:
        return "<missing>"
    if isinstance(v, list):
        try:
            return repr(sorted(v))
        except TypeError:
            return repr(v)
    return repr(v)


def _key_changed(field, old, new):
    if field == "correct" and (isinstance(old, list) or isinstance(new, list)):
        o = set(old) if isinstance(old, list) else {old}
        n = set(new) if isinstance(new, list) else {new}
        return o != n
    return old != new


def _key_fields(b, w):
    return [f for f in ("correct", "answer") if f in b or f in w]   # SCHEMA.md key fields; sets[].choices overlays carry neither


def _match_by(parts, pb, i, idkey):
    pid = pb.get(idkey)
    if isinstance(pid, str) and pid:
        for pw in parts:
            if isinstance(pw, dict) and pw.get(idkey) == pid:
                return pw
    return parts[i] if i < len(parts) and isinstance(parts[i], dict) else None


def _compare_keys(code, where, b, w, acked, out):
    for f in _key_fields(b, w):
        old, new = b.get(f, _MISSING), w.get(f, _MISSING)
        if old is not _MISSING and new is not _MISSING and not _key_changed(f, old, new):
            continue
        if old is _MISSING and new is _MISSING:
            continue
        if not acked:
            out.append(f"{code} {where}{f} changed: {_fmt(old)} -> {_fmt(new)}" if where else f"{code} {f} changed: {_fmt(old)} -> {_fmt(new)}")


def _compare_item(code, b, w, acks, out):
    _compare_keys(code, "", b, w, code in acks, out)   # a bare CODE ack lets a top-level key fix through
    bp = b.get("parts") if isinstance(b.get("parts"), list) else []
    wp = w.get("parts") if isinstance(w.get("parts"), list) else []
    for i, pb in enumerate(bp):
        if not isinstance(pb, dict):
            continue
        pw = _match_by(wp, pb, i, "label")
        if pw is None:
            continue
        label = pb.get("label") or pw.get("label")
        where = f"parts[{i}]" + (f" ({label}) " if label else " ")
        acked = f"{code}:parts[{i}]" in acks or (bool(label) and f"{code}:{label}" in acks)
        _compare_keys(code, where, pb, pw, acked, out)   # a multi part needs CODE:label (or CODE:parts[i]); a bare CODE ack does not cover it
    for rows_b, rows_w in ((_sac_rows(b), _sac_rows(w)),):
        for i, rb in enumerate(rows_b):
            if not isinstance(rb, dict):
                continue
            rw = _match_by(rows_w, rb, i, "sub") or _match_by(rows_w, rb, i, "code")
            if rw is None:
                continue
            sid = rb.get("sub") or rb.get("code") or f"split[{i}]"
            _compare_keys(code, f"saccharine[{sid}] ", rb, rw, code in acks or f"{code}:{sid}" in acks, out)


def _sac_rows(item):
    s = item.get("saccharine")
    if isinstance(s, dict) and isinstance(s.get("split"), list):
        return s["split"]
    return s if isinstance(s, list) else []


def _problems_by_code(doc):
    out = {}
    if isinstance(doc, dict):
        for p in doc.get("problems") or []:
            if isinstance(p, dict) and isinstance(p.get("code"), str):
                out.setdefault(p["code"], p)
    return out


def run_diff(base, acks):
    """Key-diff mode (--base REV): compare every changed bank file in the worktree against `git show <rev>:<path>`.
    New, removed and non-key edits pass; a changed correct/answer key (incl. multi parts and saccharine rows) fails
    with code, part (if any) and old+new values. When no bank/base can be read: pass with a BANKCHECK SKIP note."""
    ackset = set(acks or [])

    def git(*a, cwd=None):
        try:
            return subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True)
        except OSError:
            return None

    top_r = git("rev-parse", "--show-toplevel")
    if top_r is None or top_r.returncode != 0:
        print("BANKCHECK SKIP no base revision to compare (not in a git worktree)")
        return 0
    top = top_r.stdout.strip()
    ver = git("rev-parse", "--verify", "--quiet", f"{base}^{{commit}}", cwd=top)  # nomutate: rev resolution is cwd-independent inside the repo
    if ver is None or ver.returncode != 0:
        print(f"BANKCHECK SKIP no base revision {base} to compare")
        return 0
    changed, seen = [], set()
    for r in (git("diff", "--name-only", base, cwd=top), git("ls-files", "--others", "--exclude-standard", cwd=top)):  # nomutate: cwd=top is the spec'd run-at-root cwd; diff names are root-relative
        for p in (r.stdout.splitlines() if r is not None and r.returncode == 0 else []):  # nomutate: r None / rc!=0 here are unreachable (same git binary passed the checks above)
            if p not in seen and _is_bank_rel(p):
                seen.add(p)  # nomutate: git diff and ls-files --others list disjoint path sets, so dedup cannot fire
                changed.append(p)
    if not changed:
        print(f"BANKCHECK SKIP no bank file changed vs {base}")
        return 0
    fails = []
    for rel in changed:
        show = git("show", f"{base}:{rel}", cwd=top)  # nomutate: HEAD:path is root-relative, cwd-independent
        if show is None or show.returncode != 0:  # nomutate: show None needs a missing git binary (guarded above); rc!=0 stdout="" lands in the ValueError SKIP below either way
            print(f"BANKCHECK SKIP {rel} no base revision to compare (not in {base})")
            continue
        work = os.path.join(top, rel)
        if not os.path.isfile(work):
            print(f"BANKCHECK SKIP {rel} removed in worktree, nothing to compare")
            continue
        try:
            with open(work, encoding="utf-8") as fh:
                wdoc = json.load(fh)
            bdoc = json.loads(show.stdout)
        except ValueError as e:
            print(f"BANKCHECK SKIP {rel} no base revision to compare ({e})")   # rel is always a bank path here (filtered above)
            continue
        bmap = _problems_by_code(bdoc)
        for code, pw in _problems_by_code(wdoc).items():
            if code in bmap:   # AC2 new / AC3 removed items never reach the comparison
                msgs = []
                _compare_item(code, bmap[code], pw, ackset, msgs)
                fails += [f"BANKCHECK FAIL {rel} B-DIFF: {m}" for m in msgs]
    for l in fails:
        print(l)
    if fails:
        print("Agents: read docs/design/BANKCHECK.md#B-DIFF")
        return 1
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="Check bank files against the server and SCHEMA.md (docs/design/BANKCHECK.md).")
    ap.add_argument("paths", nargs="*", help="bank .json files or directories of them")
    ap.add_argument("--today", help="pin the date (YYYY-MM-DD) for the version check; default serve.today()")
    ap.add_argument("--load-only", action="store_true", help="skip the SPEC checks (throwaway fixtures)")
    ap.add_argument("--codes", action="store_true", help="print the codes in order and exit")
    ap.add_argument("--base", help="diff changed bank keys against this git revision (run at the repo root, no paths)")  # nomutate: help prose only, no behaviour
    ap.add_argument("--ack", action="append", default=[], metavar="CODE[:LABEL]",
                    help="let one deliberate key change through: CODE, or CODE:LABEL / CODE:parts[i] for a multi part; repeatable")
    a = ap.parse_args(argv)
    if a.codes:
        print("\n".join(CODES))
        return 0
    if a.base:
        return run_diff(a.base, a.ack)
    if not a.paths:
        ap.error("give a bank file or a directory")
    if a.today:
        try:
            os.environ["STEM_TODAY"] = datetime.date.fromisoformat(a.today).isoformat()
        except ValueError:
            ap.error("--today wants YYYY-MM-DD")
    results = []   # [path, findings, survivors]
    for f in expand(a.paths):
        findings, ps = check_file(f, a.load_only)
        results.append([f, findings, ps])
    if not a.load_only:   # cross-file duplicates: the server's order is problems.json first, then banks A-Z; first copy wins
        won = {}
        for r in sorted(results, key=lambda r: (os.path.basename(r[0]) != "problems.json", os.path.basename(r[0]))):
            for q in r[2] or []:
                c = q["code"]
                if c not in won:
                    won[c] = (r[0], q)
                elif won[c][1] != q and won[c][0] != r[0]:
                    r[1].append(("WARN", "B-DUP", f"code {c} is also in {won[c][0]} with different content: that copy wins"))
    fails = []
    for path, findings, ps in results:
        for level, code, msg in findings:
            print(f"BANKCHECK {level} {path} {code}: {msg}")
            if level == "FAIL":
                fails.append(code)
        if ps is not None and not any(level == "FAIL" for level, _, _ in findings):
            print(f"BANKCHECK OK {path} ({len(ps)} problems)")
    if fails:
        print(f"Agents: read docs/design/BANKCHECK.md#{min(fails, key=CODES.index)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
