#!/usr/bin/env python3
"""tools/repo_checks/codemap.py: the two CODEMAP checks in ONE repo file (Tony Nov 7 23:15). apply_codemap.py stays brain-only.
  codemap.py comments <old-file> <new-file> [py|js|css]   PASS only if the new file differs by added comment lines only
        (nothing removed or changed), header names = '== §name ==' anchors (each once), syntax same (py AST / node --check / css braces).
  codemap.py comments --lint <file>...                    header/anchor consistency only
  codemap.py map [CODEMAP.md]                             run from the repo root: every row path exists, every tracked code file
        (js mjs py css html sh) has a row or sits under a folder row (path ends with '/'), the big files have a CODEMAP HEADER,
        no row has TODO in its owns or open-when cell, no path has two rows, every relative [x](y.md) link resolves.
  codemap.py fix [--base REF]                             run from the repo root: follow `git diff -M --name-status REF HEAD`
        (REF default = git merge-base HEAD origin/main): renamed rows follow the new path, deleted rows are dropped, every
        tracked code file with no row and no folder row gets a `TODO | TODO` stub row. Prints one line per change.
Pages (codemap wiki, Dec 1): rows live in CODEMAP.md (L0) AND codemap/**/*.md (area pages); map and fix read them all,
fix edits a renamed / deleted row in the page that holds it and puts new stubs after the last table line of CODEMAP.md.
Prints PASS or FAIL lines; exit 0 / 1."""
import ast, difflib, glob, os, re, subprocess, sys, tempfile
BIG = "aiw.py oui.py graph.js nav.js client/answer/drill_core/app.js client/cluck/cluck.js client/shell/shell.js client/answer/drill_core/app.css".split()   # files that carry a header today; add a name when a split PR gives a file one


def comments(argv):
    if argv[0] == "--lint":
        rc = 0
        for fp in argv[1:]:
            t = open(fp, encoding="utf-8").read()
            h = re.search(r"CODEMAP HEADER.*?END CODEMAP HEADER", t, re.S)
            if not h:
                print("FAIL: %s no header" % fp); rc = 1; continue
            inh = re.findall(r"^\S*\s*  §(\S+)", h.group(0), re.M)
            ank = re.findall(r"^\s*(?://|#|/\*)\s*== §(\S+) ==", t, re.M)
            if sorted(inh) != sorted(ank) or len(set(ank)) != len(ank):
                print("FAIL: %s header/anchor mismatch %s" % (fp, sorted(set(inh) ^ set(ank)))); rc = 1
            else:
                print("PASS: " + fp)
        return rc
    old_p, new_p = argv[0], argv[1]
    kind = argv[2] if len(argv) > 2 else {"py": "py", "js": "js", "mjs": "js", "css": "css"}[new_p.rsplit(".", 1)[-1]]
    old = open(old_p, encoding="utf-8").read().split("\n")
    new = open(new_p, encoding="utf-8").read().split("\n")
    bad = []
    cm = re.compile(r"^\s*(//|#|/\*)")
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op in ("replace", "delete"):
            bad.append("changed or removed old lines %d-%d" % (a1 + 1, a2))
        if op in ("replace", "insert"):
            for j in range(b1, b2):
                if not cm.match(new[j]):
                    bad.append("added non-comment line %d: %s" % (j + 1, new[j][:60]))
    txt = "\n".join(new)
    hdr = re.search(r"CODEMAP HEADER.*?END CODEMAP HEADER", txt, re.S)
    if not hdr:
        bad.append("no header block")
    else:
        inh = re.findall(r"^\S*\s*  §(\S+)", hdr.group(0), re.M)
        ank = re.findall(r"^\s*(?://|#|/\*)\s*== §(\S+) ==", txt, re.M)
        if sorted(inh) != sorted(ank):
            bad.append("header names vs anchors differ: %s" % sorted(set(inh) ^ set(ank)))
        if len(set(ank)) != len(ank):
            bad.append("duplicate anchor")
    if kind == "py":
        if ast.dump(ast.parse("\n".join(old))) != ast.dump(ast.parse(txt)):
            bad.append("AST differs")
    elif kind == "js":
        d = tempfile.mkdtemp(); p = os.path.join(d, "x.mjs"); open(p, "w").write(txt)
        if subprocess.run(["node", "--check", p], capture_output=True).returncode:
            bad.append("node --check failed")
    else:
        f = lambda s: (s.count("{"), s.count("}"))
        if f("\n".join(old)) != f(txt):
            bad.append("brace count differs")
    print("\n".join("FAIL: " + b for b in bad) if bad else "PASS")
    return 1 if bad else 0


ROW = re.compile(r"^\| `([^`]+)` \|", re.M)
LINK = re.compile(r"\]\(([^)\s#]+\.md)(?:#[^)]*)?\)")


def pages(top="CODEMAP.md"):
    """L0 first, then every area / file page under codemap/ (sorted, so output is stable)"""
    return [top] + sorted(glob.glob(os.path.join("codemap", "**", "*.md"), recursive=True))


def map_check(argv):
    files = argv[:1] if argv else pages()
    texts = {p: open(p, encoding="utf-8").read() for p in files}
    md = "\n".join(texts.values())
    paths = ROW.findall(md)
    tracked = subprocess.run(["git", "ls-files"], capture_output=True, text=True).stdout.split("\n")
    bad = ["row path missing on disk: " + q for q in paths if not os.path.exists(q)]
    bad += ["two rows for one path: " + q for q in sorted({q for q in paths if paths.count(q) > 1})]
    for p, t in texts.items():
        for ln in LINK.findall(t):
            if "://" not in ln and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(p), ln))):
                bad.append("dead link in %s: %s" % (p, ln))
    folders = [q for q in paths if q.endswith("/")]
    for t in tracked:
        if re.search(r"\.(js|mjs|py|css|html|sh)$", t) and t not in paths and not any(t.startswith(f) for f in folders):
            bad.append("code file not in CODEMAP: " + t)
    for t in BIG:
        for cand in [t] + [q for q in paths if q.endswith("/" + t)]:
            if os.path.exists(cand) and "CODEMAP HEADER" not in open(cand, encoding="utf-8").read():
                bad.append("no header: " + cand)
    for q, owns, opn in re.findall(r"^\| `([^`]+)` \| ([^|]*)\| ([^|]*)\|", md, re.M):
        if "TODO" in (owns.strip(), opn.strip()):
            bad.append("TODO row: " + q)
    print("\n".join("FAIL: " + b for b in bad) if bad else "PASS")
    return 1 if bad else 0


def fix(argv):
    base = None
    i = 0
    while i < len(argv):
        if argv[i] == "--base" and i + 1 < len(argv):
            base, i = argv[i + 1], i + 2
        else:
            print("usage: codemap.py fix [--base REF]")
            return 2
    if base is None:
        mb = subprocess.run(["git", "merge-base", "HEAD", "origin/main"], capture_output=True, text=True)
        if mb.returncode:
            print("FAIL: no merge-base with origin/main; pass --base REF")
            return 1
        base = mb.stdout.strip()
    diff = subprocess.run(["git", "diff", "-M", "--name-status", base, "HEAD"], capture_output=True, text=True)
    if diff.returncode:
        print("FAIL: git diff failed: " + diff.stderr.strip())
        return 1
    renames, drops = {}, []
    for line in diff.stdout.splitlines():
        parts = line.split("\t")
        if parts[0].startswith("R") and len(parts) == 3:
            renames[parts[1]] = parts[2]
        elif parts[0] == "D" and len(parts) == 2:
            drops.append(parts[1])
    changes, docs, paths = [], {}, []
    for p in pages():
        out = []
        for ln in open(p, encoding="utf-8").read().split("\n"):
            m = re.match(r"^\| `([^`]+)` \|", ln)
            if m and m.group(1) in renames:
                new = renames[m.group(1)]
                changes.append("rename: %s -> %s" % (m.group(1), new))
                ln = "| `%s` |" % new + ln[len(m.group(0)):]
            elif m and m.group(1) in drops:
                changes.append("drop: " + m.group(1))
                continue
            out.append(ln)
        docs[p] = out
        paths += [m.group(1) for m in (re.match(r"^\| `([^`]+)` \|", ln) for ln in out) if m]
    folders = [q for q in paths if q.endswith("/")]
    tracked = subprocess.run(["git", "ls-files"], capture_output=True, text=True).stdout.split("\n")
    stubs = sorted({t for t in tracked
                    if re.search(r"\.(js|mjs|py|css|html|sh)$", t) and t not in paths
                    and not any(t.startswith(f) for f in folders)})
    out = docs["CODEMAP.md"]
    last = max((k for k, ln in enumerate(out) if ln.startswith("|")), default=len(out) - 1)   # L0: the `## New files` table
    out[last + 1:last + 1] = ["| `%s` | TODO | TODO |" % t for t in stubs]
    changes += ["stub: " + t for t in stubs]
    for p, out in docs.items():
        tmp = p + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write("\n".join(out))
        os.replace(tmp, p)
    if changes:
        print("\n".join(changes))
    return 0


if __name__ == "__main__":
    cmd, rest = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 2 or (len(sys.argv) == 2 and sys.argv[1] in ("map", "fix")) else ("", [])
    sys.exit(comments(rest) if cmd == "comments" else map_check(rest) if cmd == "map" else fix(rest) if cmd == "fix" else print(__doc__) or 2)
