#!/usr/bin/env python3
"""tools/repo_checks/codemap.py: the two CODEMAP checks in ONE repo file (Tony Nov 7 23:15). apply_codemap.py stays brain-only.
  codemap.py comments <old-file> <new-file> [py|js|css]   PASS only if comments changed: py AST / espree JS tree / esbuild CSS output,
        header names = '== §name ==' anchors (each once); changed comment lines allowed, tool comments refused.
  codemap.py comments --lint <file>...                    header/anchor consistency only
  codemap.py moved <old.css> <new.css>                    PASS only if sorted whole CSS rules with at-rule context match.
  codemap.py sizes --base REF [--reason TEXT] [--move]    section sizes vs base; no section over 15 KB may grow (1 KB with reason).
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
from collections import Counter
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

    def special(lines):
        sh = lines[0] if lines[0].startswith("#!") else None
        enc = None
        if kind == "py":
            for ln in lines[:2]:
                m = re.match(r"^[ \t\f]*#.*?coding[:=][ \t]*([-\w.]+)", ln)
                if m: enc = m.group(1); break
        return sh, enc
    (osh, oe), (nsh, ne) = special(old), special(new)
    if kind in ("py", "js") and osh != nsh: bad.append("shebang line differs: %r -> %r" % (osh, nsh))
    if kind == "py" and oe != ne: bad.append("encoding line differs: %r -> %r" % (oe, ne))

    def hdr_blocks(lines):
        txt = "\n".join(lines); m = re.search(r"CODEMAP HEADER.*?END CODEMAP HEADER", txt, re.S)
        return [] if not m else [(txt.count("\n", 0, m.start()), txt.count("\n", 0, m.end()))]

    def cmt(lines, i, blocks):
        s = lines[i].lstrip()
        if any(a <= i <= b for a, b in blocks) or not s: return True
        if kind == "js" and i == 0 and lines[i].startswith("#!"): return True
        if kind == "py": return s.startswith("#")
        return s.startswith("/*") or (kind == "js" and s.startswith("//"))

    ob, nb = hdr_blocks(old), hdr_blocks(new)
    tool = ("__PURE__", "sourceMappingURL", "sourceURL") if kind == "js" else ()
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op in ("replace", "delete"):
            for i in range(a1, a2):
                if not cmt(old, i, ob): bad.append("changed or removed non-comment line %d: %s" % (i + 1, old[i][:60]))
                if tool and any(t in old[i] for t in tool): bad.append("tool comment line %d: %s" % (i + 1, old[i][:60]))
        if op in ("replace", "insert"):
            for j in range(b1, b2):
                if not cmt(new, j, nb): bad.append("added non-comment line %d: %s" % (j + 1, new[j][:60]))
                if tool and any(t in new[j] for t in tool): bad.append("tool comment line %d: %s" % (j + 1, new[j][:60]))
    txt = "\n".join(new)
    hdr = re.search(r"CODEMAP HEADER.*?END CODEMAP HEADER", txt, re.S)
    if not hdr: bad.append("no header block")
    else:
        inh = re.findall(r"^\S*\s*  §(\S+)", hdr.group(0), re.M)
        ank = re.findall(r"^\s*(?://|#|/\*)\s*== §(\S+) ==", txt, re.M)
        if sorted(inh) != sorted(ank): bad.append("header names vs anchors differ: %s" % sorted(set(inh) ^ set(ank)))
        if len(set(ank)) != len(ank): bad.append("duplicate anchor")
    if kind == "py":
        try:
            if ast.dump(ast.parse("\n".join(old))) != ast.dump(ast.parse(txt)): bad.append("AST differs")
        except (SyntaxError, ValueError, RecursionError) as e: bad.append("parse error: %s" % e)
    elif not (kind == "js" and osh != nsh):
        same = os.path.join(os.path.dirname(os.path.abspath(__file__)), "same-code.mjs")
        try:
            r = subprocess.run(["node", same, kind, old_p, new_p], capture_output=True, text=True)
            out = (r.stdout + r.stderr).strip()
            if r.returncode or out != "PASS":
                bad.extend([ln[6:] if ln.startswith("FAIL: ") else ln for ln in out.splitlines() if ln.strip()] or ["same-code.mjs failed"])
        except FileNotFoundError: bad.append("node is not installed: cd tests && npm ci. No proof possible.")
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


def _atom(s, i):
    c = s[i]
    if c in "'\"":
        j = i + 1
        while j < len(s) and s[j] != c: j += 2 if s[j] == "\\" else 1
        if j >= len(s): raise ValueError("open string")
        return j + 1
    if c == "\\":
        if i + 1 >= len(s): raise ValueError("dangling escape")
        return i + 2
    if s[i:i+4].lower() == "url(" and (i == 0 or not (s[i-1].isalnum() or s[i-1] in "-_")):
        j = i + 4
        while j < len(s) and s[j] != ")": j = _atom(s, j) if s[j] in "'\"\\" else j + 1
        if j >= len(s): raise ValueError("unclosed url(")
        return j + 1
    return i + 1


def _prot(s): return "".join(chr(0xF0000 + ord(c)) if c.isspace() else c for c in s)
def _show(s): return "".join(chr(ord(c) - 0xF0000) if ord(c) >= 0xF0000 and chr(ord(c) - 0xF0000).isspace() else c for c in s)


def _strip_css(s):
    out, i = [], 0
    while i < len(s):
        if s.startswith("/*", i):
            j = s.find("*/", i + 2)
            if j < 0: raise ValueError("open comment")
            if i and j + 2 < len(s) and all(c not in ";{}" and not c.isspace() for c in (s[i-1], s[j+2])): out.append("\0")
            i = j + 2
        else:
            j = _atom(s, i); a = s[i:j]
            out.append(_prot(a) if a[0] in "'\"" or a[:4].lower() == "url(" else a); i = j
    return "".join(out)


def _parse_css(s):
    t = _strip_css(s); rules, stmts = [], []
    norm = lambda x: "\n".join(y.strip() for y in x.splitlines() if y.strip())
    def walk(i, end, ctx):
        while i < end:
            while i < end and t[i].isspace(): i += 1
            if i >= end: break
            if t[i] == "}": raise ValueError("unbalanced braces")
            if t[i] == ";": raise ValueError("stray text outside a rule")
            j = i
            while j < end:
                c = t[j]
                if c in "'\"\\" or t[j:j+4].lower() == "url(": j = _atom(t, j); continue
                if c in "{;}": break
                j += 1
            if j >= end: raise ValueError("stray text outside a rule")
            if t[j] == "}": raise ValueError("unbalanced braces")
            if t[j] == ";":
                pre = norm(t[i:j])
                if not pre.startswith("@"): raise ValueError("stray text outside a rule")
                stmts.append(norm(t[i:j+1])); i = j + 1; continue
            depth, k = 0, j
            while k < end:
                c = t[k]
                if c in "'\"\\" or t[k:k+4].lower() == "url(": k = _atom(t, k); continue
                if c == "{": depth += 1
                elif c == "}":
                    depth -= 1
                    if depth == 0: break
                k += 1
            if k >= end or depth: raise ValueError("unbalanced braces")
            pre = norm(t[i:j]); pre1 = re.sub(r"\s+", " ", pre).strip()
            m = re.match(r"@([-\w]+)", pre1)
            if m and m.group(1).lower() in ("media", "supports", "layer", "container"):
                walk(j + 1, k, ctx + (pre1,))
            else: rules.append((ctx, norm(t[i:k+1]), pre1))
            i = k + 1
    walk(0, len(t), ())
    return rules, stmts


def moved(argv):
    if len(argv) != 2: print("FAIL: usage: codemap.py moved <old.css> <new.css>"); return 1
    old_p, new_p = argv
    if not old_p.endswith(".css") or not new_p.endswith(".css"): print("FAIL: moved is css only"); return 1
    try:
        orules, ostmts = _parse_css(open(old_p, encoding="utf-8").read())
        nrules, nstmts = _parse_css(open(new_p, encoding="utf-8").read())
    except (OSError, ValueError) as e: print("FAIL: %s" % e); return 1
    if ostmts != nstmts: print("FAIL: statement at-rules differ or reordered"); return 1
    ctext = lambda ctx: _show(" > ".join(ctx)) or "(top)"
    okeys = [(r[0], r[1]) for r in orules]; nkeys = [(r[0], r[1]) for r in nrules]
    if Counter(okeys) != Counter(nkeys):
        co, cn = Counter(okeys), Counter(nkeys); shown = 0
        for tag, items in (("old", list((co - cn).elements())), ("new", list((cn - co).elements()))):
            for ctx, text in items:
                if shown >= 20: print("..."); return 1
                print("FAIL: only %s: %s | %s" % (tag, ctext(ctx), _show(text).replace("\n", " ")[:300])); shown += 1
        return 1
    matched_o, matched_n = set(), set()
    for a, b, size in difflib.SequenceMatcher(None, okeys, nkeys, autojunk=False).get_matching_blocks():
        for t in range(size): matched_o.add(a + t); matched_n.add(b + t)
    queues = {}
    for idx, key in enumerate(nkeys):
        if idx not in matched_n: queues.setdefault(key, []).append(idx)
    for i, key in enumerate(okeys):
        if i not in matched_o and queues.get(key):
            j = queues[key].pop(0)
            print("MOVED %s | %s: place %d -> %d" % (ctext(key[0]), _show(nrules[j][2]), i + 1, j + 1))
    print("PASS")
    print("NOTE: same rules, not same look. Order can change who wins: prove it on the real page.")
    return 0


def _sections(txt):
    marks, pos = [], 0
    for ln in txt.splitlines(keepends=True):
        m = re.match(r"^\s*(?://|#|/\*)\s*== §(\S+) ==", ln)
        if m: marks.append((m.group(1), pos))
        pos += len(ln.encode("utf-8", "surrogateescape"))
    sizes = {}
    for k, (name, start) in enumerate(marks):
        end = marks[k + 1][1] if k + 1 < len(marks) else pos
        sizes[name] = sizes.get(name, 0) + end - start
    return sizes, pos


def sizes(argv):
    base = reason = None; move, i = False, 0
    while i < len(argv):
        if argv[i] == "--base" and i + 1 < len(argv): base, i = argv[i + 1], i + 2
        elif argv[i] == "--reason" and i + 1 < len(argv): reason, i = argv[i + 1], i + 2
        elif argv[i] == "--move": move, i = True, i + 1
        else: print("FAIL: usage: codemap.py sizes --base <ref> [--reason <text>] [--move]"); return 1
    if not base: print("FAIL: usage: codemap.py sizes --base <ref> [--reason <text>] [--move]"); return 1
    git = lambda *a: subprocess.run(["git", *a], capture_output=True, text=True)
    now_ls = git("ls-files")
    if now_ls.returncode: print("FAIL: git ls-files: " + now_ls.stderr.strip()); return 1
    base_ls = git("ls-tree", "-r", "--name-only", base)
    if base_ls.returncode: print("FAIL: git ls-tree %s: %s" % (base, base_ls.stderr.strip())); return 1
    ext = r"\.(py|js|mjs|css)$"
    now_set = {p for p in now_ls.stdout.splitlines() if re.search(ext, p)}
    base_set = {p for p in base_ls.stdout.splitlines() if re.search(ext, p)}
    sb, sn, totals = {}, {}, {}
    for p in sorted(now_set | base_set):
        btxt = ""
        if p in base_set:
            g = subprocess.run(["git", "show", "%s:%s" % (base, p)], capture_output=True)
            if g.returncode: print("FAIL: git show %s:%s" % (base, p)); return 1
            btxt = g.stdout.decode("utf-8", "surrogateescape")
        ntxt = open(p, "rb").read().decode("utf-8", "surrogateescape") if p in now_set and os.path.exists(p) else ""
        for name, sz in _sections(btxt)[0].items(): sb[(p, name)] = sz
        for name, sz in _sections(ntxt)[0].items(): sn[(p, name)] = sz
        totals[p] = (len(btxt.encode("utf-8", "surrogateescape")), len(ntxt.encode("utf-8", "surrogateescape")))
    LIMIT = 15360; reason_ok = bool(reason and reason.strip())
    def verdict(B, N):
        if N <= LIMIT: return True, False
        allowed = max(B, LIMIT)
        if N <= allowed: return True, False
        if reason_ok and N <= allowed + 1024: return True, True
        return False, False
    file_v = {}
    if move:
        for p in {p for p, _ in sb} | {p for p, _ in sn}:
            if any(q == p and sz > LIMIT for (q, _), sz in list(sb.items()) + list(sn.items())):
                file_v[p] = verdict(*totals[p])
    keys = sorted(set(sb) | set(sn)); fail, nover = False, 0
    for p, name in keys:
        B, N = sb.get((p, name), 0), sn.get((p, name), 0)
        is_b, is_n = (p, name) in sb, (p, name) in sn
        over = B > LIMIT or N > LIMIT
        if not (over or not is_b or not is_n): continue
        if over: nover += 1
        ok, used = file_v[p] if move and p in file_v else verdict(B, N)
        bpart = "new" if not is_b else str(B); npart = "gone" if not is_n else str(N)
        delta = ("+%d" % N) if not is_b else ("-%d" % B) if not is_n else ("%+d" % (N - B))
        line = "%s %s §%s %s -> %s (%s)" % ("PASS" if ok else "FAIL", p, name, bpart, npart, delta)
        if used: line += " reason: " + reason.strip()
        if not ok and not is_b: line += " (renamed or moved? use --move)"
        if not ok: fail = True
        print(line)
    print("%d sections, %d over 15360, %s" % (len(keys), nover, "FAIL" if fail else "PASS"))
    return 1 if fail else 0


if __name__ == "__main__":
    cmd, rest = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 2 or (len(sys.argv) == 2 and sys.argv[1] in ("map", "fix", "sizes")) else ("", [])
    sys.exit(comments(rest) if cmd == "comments" else map_check(rest) if cmd == "map" else fix(rest) if cmd == "fix" else moved(rest) if cmd == "moved" else sizes(rest) if cmd == "sizes" else print(__doc__) or 2)
