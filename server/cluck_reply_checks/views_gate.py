"""P4.1 server gate for Cluck's ```openui fences (render plan v2; sprint-render-v2 P4.1, spec H): one figure per reply in OpenUI Lang 1.0,
profile "stem", next to livefig's ```fig. Gate = parse -> schema -> checker -> leak -> stage per statement (oui.py, views/registry.json);
a failing statement is dropped, its siblings stay (a part we do not know refuses the whole drawing, its plain words stay); the root failing (or nothing left to draw) drops the whole fence, the text still streams.
Numbers a student reads (labels, text) must be givens and never the answer to 3 sig figs: livefig's Ctx / nums / _eq / _sig3, imported.
Fence: livefig.Fence with an ```openui branch, so the hold-until-closed streaming and the visual count (fig + openui, livefig.FIGS_MAX) are shared.
Kill switch CLUCK_VIEWS (default on): 0 / off / false strips every ```openui fence."""
import json
import math
import os
import re
import sys

from cluck_reply_checks import livefig
from cluck_reply_checks import oui

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # the repo root (this file lives in server/<package>/)
# What a chat figure may hold: drawings and their captions, and a stepper (todo 113: a step ladder or a loop trace the student clicks
# through, Back / Next only, no server call); never a Predict (it needs an item and the server's /predict)
CHAT = {"View", "Geometry", "Graph", "Legend", "Table", "Head", "Text", "Callout", "Steps", "Step", "Tug", "Doodle"}   # Doodle: a Steps anchor (stepper, Nov 8)
GEO_CAPS = {"pts": 16, "marks": 16, "labels": 16}   # 16 (stepper iteration 2): a cube = 7 corners + its force arrows
GEO_MARKS = {"seg": 2, "circle": 2, "right": 3, "dim": 2, "angle": 3, "arrow": 2, "label": 1, "rect": 2, "poly": 3}   # poly: at least 3; rect / poly: the leading point names, then an optional label, then fill   # name -> point / number args before the text
GEO_TEXT = {"dim", "angle", "arrow", "label", "rect", "poly"}
PT_RE = re.compile(r"^\s*([A-Za-z][A-Za-z0-9']{0,3})\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")
MARK_RE = re.compile(r"^\s*([a-z]+)\s*\((.*)\)\s*$")
TONES = {"ink", "muted", "c1", "c2", "c3", "ok", "bad", "mark", "sky", "amber", "orange", "violet", "pink", "cyan"}     # the figure palette (app.css --fig-<hue>-1..3); views.js TONES
EMPH_RE = re.compile(r"^(layer|tone)\s*=\s*(\w+)$", re.I)
WORDS = {"Text", "Callout", "Head"}             # plain words: what a drawing refused for an unknown part leaves behind
HUE_RE = re.compile(r"^(?:tone|colou?r)\s*=\s*([\w# -]+)$", re.I)          # a mark's last argument that names a colour
EDGE_RE = re.compile(r"^\s*(\w+)\s*[->]\s*(\w+)\s*$")                    # views.js graphModel: any other edge is not drawn
VALUE_WHY = ("leak:", "not-given:", "number", "stage:")                    # refused for a value: the words stay, nobody asks
_c = {}


def on():
    """CLUCK_VIEWS: default on; 0 / off / false / no strips every ```openui fence"""
    return os.environ.get("CLUCK_VIEWS", "1").strip().lower() not in ("0", "off", "false", "no")


def registry():
    if "reg" not in _c:
        with open(os.path.join(ROOT, "shared", "openui", "registry.json"), encoding="utf-8") as f:
            _c["reg"] = json.load(f)
        with open(os.path.join(ROOT, "shared", "openui", "library.json"), encoding="utf-8") as f:
            _c["cat"] = oui.compile_schema(json.load(f)["schema"])
    return _c["reg"]


def catalog():
    registry()
    return _c["cat"]


def _elements(node, out):
    """every element in the tree, with the statement it came from"""
    if isinstance(node, dict) and node.get("type") == "element":
        out.append(node)
        for v in (node.get("props") or {}).values():
            _elements(v, out)
    elif isinstance(node, list):
        for x in node:
            _elements(x, out)
    return out


def _caps(v, s, path):
    """registry caps (maxLength on the filled text; a whole "$t.<id>" slot is capped by views.js), maxItems, enum"""
    if v is None or not isinstance(s, dict):
        return None
    if isinstance(v, str):
        if s.get("maxLength") and len(v) > s["maxLength"] and not oui.slot_id(v):
            return f"too-long:{path}"
    if isinstance(v, list):
        if s.get("maxItems") and len(v) > s["maxItems"]:
            return f"too-long:{path}"
        for i, x in enumerate(v):
            if not (isinstance(x, dict) and x.get("type") == "element"):
                why = _caps(x, s.get("items"), f"{path}/{i}")
                if why:
                    return why
    return None


def graph_emph(props):
    """None when a Graph's layer ("A:2 B-C:3") and tone ("A:c2 B-C:bad") props hold only 1|2|3 / palette hues, else the reason (W157)"""
    for key, ok in (("layer", lambda v: v in ("1", "2", "3")), ("tone", lambda v: v.lower() in TONES)):
        for tok in re.split(r"[\s,]+", str(props.get(key) or "").strip()):
            if tok and (":" not in tok or not ok(tok.rsplit(":", 1)[1])):
                return f"graph-{key}"
    return None


def geometry(props):
    """(None, label texts) when a Geometry's pts / marks parse within the caps, else (reason, [])"""
    pts = {}
    for t in str(props.get("pts", "")).split(";"):
        m = PT_RE.match(t)
        if m:
            x, y = float(m.group(2)), float(m.group(3))
            if not (math.isfinite(x) and math.isfinite(y) and abs(x) <= livefig.GEOM_MAX and abs(y) <= livefig.GEOM_MAX):
                return "number", []
            pts[m.group(1)] = (x, y)
        elif t.strip():
            return "geo-point", []
    if not pts:
        return "geo-point", []
    if len(pts) > GEO_CAPS["pts"]:
        return "too-long:pts", []
    marks = props.get("marks") or []
    if len(marks) > GEO_CAPS["marks"]:
        return "too-long:marks", []
    texts = []
    for s in marks:
        m = MARK_RE.match(str(s))
        if not m or m.group(1) not in GEO_MARKS:
            return "geo-mark", []
        k, args = m.group(1), [a.strip() for a in m.group(2).split(",")]
        while len(args) > 1 and (t := EMPH_RE.match(args[-1])):      # trailing layer=N / tone=hue (W157): figure emphasis, either order
            if (t.group(1).lower() == "layer" and t.group(2) not in ("1", "2", "3")) or (t.group(1).lower() == "tone" and t.group(2).lower() not in TONES):
                return "geo-emph", []
            args.pop()
        n = GEO_MARKS[k]
        if k in ("rect", "poly"):
            if len(args) > n and args[-1].lower() == "fill":
                args.pop()
            m_ = 0
            while m_ < len(args) and (k == "poly" or m_ < 2) and args[m_] in pts:
                m_ += 1
            if m_ < n:
                return "geo-mark", []
            n = m_
        if len(args) < n:
            return "geo-mark", []
        names = args[:1] if k == "circle" else args[:n]
        if any(a not in pts for a in names):
            return "geo-point", []
        if k == "circle":
            try:
                r = float(args[1])
            except ValueError:
                return "geo-mark", []
            if not (0 < r <= livefig.GEOM_MAX):
                return "number", []
        if k in GEO_TEXT:
            rest = args[n:]
            if k == "dim" and len(rest) > 1 and rest[-1].lower() in ("left", "right"):
                rest = rest[:-1]
            text = ", ".join(rest).strip()
            if k == "label" and not text:
                return "geo-mark", []
            if text:
                texts.append(text)
        elif len(args) > n:
            return "geo-mark", []
    if len(texts) > GEO_CAPS["labels"]:
        return "labels", []
    return None, texts


def _leak(text, ctx, where):
    """livefig's rule for a number a student reads: from the givens, never the answer (3 sig figs)"""
    if oui.slot_id(text):
        return None
    text = re.sub(r"_\{[^}]*\}|_\w", "", text)          # a subscript names a quantity (R_1, v_{0}), never a number the student reads
    for x in livefig.nums(text):
        if not math.isfinite(x) or abs(x) > livefig.GEOM_MAX:
            return "number"
        if any(livefig._sig3(abs(x), a) for a in ctx.answers):
            return f"leak:{where}={x:g}"
        if not any(livefig._eq(abs(x), g) for g in ctx.givens) and not (ctx.spec == "heat" and any(livefig._eq(abs(x), g) for g in livefig.HEAT_CONST)):
            return f"not-given:{where}={x:g}"            # a heat stepper (spec "heat") may also show the sheet's constants, 0 and 100 C first; the leak check above stays first
    return None


def _words(el, reg):
    """(prop, text) for every student-facing string of one element (not_words props carry data, never words)"""
    data = set(reg["slot"]["not_words"])
    out = []
    for k, v in (el.get("props") or {}).items():
        if f"{el['typeName']}.{k}" in data:
            continue
        for x in (v if isinstance(v, list) else [v]):
            for y in (x if isinstance(x, list) else [x]):
                if isinstance(y, str):
                    out.append((k, y))
    return out


SIZE_RE = re.compile(r"\|\s*(up|down|same)\s+[1-9]\b", re.I)
TUG_ROW = re.compile(r"^\s*[^|]{1,10}\|[^|]{0,24}\|\s*(?:up|down|same)(?:\s+[1-9])?\s*(?:\|[^|]{1,60})?$", re.I)   # label | move | up|down|same [size] [| why]: tug.mjs parseRow


def tug_flip(el):
    """Tug rows (TUG-VIEW.md): a Tug row off the grammar -> tug:row, a Tug net -> stage:Tug.net (net is the end knot's answer: post only, and a Cluck
    reply is never post). A bad statement is dropped; the caps (6 rows) are _caps'. Flip is gone (Nov 26): not in CHAT, so the gate drops it."""
    p = el.get("props") or {}
    if el.get("typeName") == "Tug":
        if p.get("net"):
            return "stage:Tug.net"
        if not all(isinstance(r, str) and TUG_ROW.match(r) for r in p.get("rows") or []):
            return "tug:row"
    return None


def check_element(el, ctx):
    """None when one statement's element may be drawn in a Cluck reply, else the reason (a short code, logged; never shown)"""
    reg = registry()
    name = el.get("typeName")
    comp = reg["components"].get(name)
    if comp is None or comp.get("ships") == "planned":
        return f"unknown:{name}"
    if name not in CHAT:
        return f"chat:{name}"
    for k in el.get("props") or {}:
        if k in reg["banned_props"] or k not in comp["props"]:
            return f"schema:{name}.{k}"
    for k, v in (el.get("props") or {}).items():
        why = _caps(v, comp["props"].get(k), f"{name}.{k}")
        if why:
            return why
    why = tug_flip(el)
    if why:
        return why
    key_ref = re.compile(reg["key_ref"])
    texts = _words(el, reg)
    if name == "Tug":                                 # the pull size ("up 3") is a bar length, not a number the student reads: not a leak, not "not-given"
        texts = [(k, SIZE_RE.sub(r"| \1", t)) if k == "rows" else (k, t) for k, t in texts]
    if name == "Graph":
        why = graph_emph(el["props"])
        if why:
            return why
    if name == "Geometry":
        why, labels = geometry(el["props"])
        if why:
            return why
        texts += [("label", t) for t in labels]
    if ctx.spec == "heat" and name == "Step":         # a heating-curve stepper names its node temperatures in tags (and its edge chunks in labels): numbers a student reads
        texts += [("tags", str(p)) for p in [(el.get("props") or {}).get("tags")] if p] + [("labels", x) for x in (el.get("props") or {}).get("labels") or []]
    if name == "Step":                                # Step.tex is TeX (not words: a v^2 or a 1/2 is no given), but it never holds the answer
        tex = str((el.get("props") or {}).get("tex") or "")
        if key_ref.match(tex.strip()):
            return f"stage:{name}.tex"
        if any(livefig._sig3(abs(x), a) for x in livefig.nums(tex) for a in ctx.answers):
            return f"leak:{name}.tex"
    for k, t in texts:
        if key_ref.match(t.strip()):
            return f"stage:{name}.{k}"                  # a key ref is post-only; a Cluck reply is never post
        why = _leak(t, ctx, f"{name}.{k}")
        if why:
            return why
    return None


def _unknown_names(body, stmts):
    """(statement id, name) for each bare name (outside quotes) that is no component call and no statement of this program, and each line that is
    no statement. oui.py skips all of these without an error"""
    ids, raws = {sid for sid, _, _ in stmts}, {raw for _, _, raw in stmts}
    for line in oui._split_source(oui.trim(oui.strip_comments(body))):
        toks = oui.tokenize(line)
        if line not in raws and any(t in ("ident", "type") for t, _ in toks):
            yield "line", line.split("(")[0]
    for sid, _, raw in stmts:
        toks = oui.tokenize(raw)[2:]                       # after "id ="
        for i, (t, v) in enumerate(toks[:-1]):
            nxt = toks[i + 1][0]
            # name=value, {key: value}, a.field: the parser's own errors; key.x, given.x: refs, the stage rule judges them
            if t not in ("ident", "type") or v in ids or nxt in ("=", ":") or (i and toks[i - 1][0] == ".") or (nxt == "." and v in registry()["refs"]):
                continue
            if nxt != "(" or v not in catalog():
                head = re.match(r"[^=]*=\s*([A-Za-z][\w -]*)\(", raw)
                yield sid, head.group(1) if head and v in head.group(1) else v
                break


def _unknown_in(el):
    """(what, name) of the first name in one element's own strings that the pen does not know, else None"""
    name, p, states = el.get("typeName"), el.get("props") or {}, registry()["marks"]
    pairs = lambda s: [x.rsplit(":", 1) for x in re.split(r"[\s,]+", str(s or "")) if ":" in x]   # noqa: E731
    if name == "Geometry":
        for s in p.get("marks") or []:
            head = re.split(r"[(:,]", str(s))[0].strip()
            if head and head not in GEO_MARKS:
                return "Geometry mark", head
            args = [a.strip() for a in str(s).strip().rstrip(")").split(",")[1:]]
            while args and (EMPH_RE.match(args[-1]) or HUE_RE.match(args[-1])):
                m = HUE_RE.match(args.pop())
                if m and m.group(1).lower() not in TONES:
                    return "tone", m.group(1)
    elif name == "Graph":
        nodes = {x.split()[0] for x in str(p.get("nodes") or "").split(",") if x.strip()}
        for e in str(p.get("edges") or "").split(","):
            m = EDGE_RE.match(e)
            if e.strip() and not (m and {m.group(1), m.group(2)} <= nodes):
                return "Graph edge", e
        for _, v in pairs(p.get("tone")):
            if v.lower() not in TONES:
                return "tone", v
    items = pairs(p.get("marks")) if name == "Graph" else pairs(p.get("nodes")) + pairs(p.get("edges")) if name == "Step" else \
        [[None, (str(x).split() or [""])[0]] for x in p.get("items") or []] if name == "Legend" else []
    return next((("state", v) for _, v in items if v not in states), None)


def unknown_parts(body, stmts, root, errors):
    """{statement id: "<what>=<name>"} for each part we do not know (first one per statement). Known names pass, every other name in a drawing is
    unknown; words in quotes (labels, captions) are never names"""
    out = {}
    for sid, name in _unknown_names(body, stmts):
        out.setdefault(sid, "component=" + livefig.part_name(name))
    for e in errors:
        if e.get("component") == "Doodle" and e.get("path") == "/kind" and (m := re.search(r'but got "(.*)"$', e.get("message") or "")):
            out.setdefault(e.get("statementId"), "Doodle kind=" + livefig.part_name(m.group(1)))
    for el in _elements(root, []):
        part = _unknown_in(el)
        if part:
            out.setdefault(el.get("statementId"), part[0] + "=" + livefig.part_name(part[1]))
    return out


def drawing_lost(log, raw):
    """True when a drawing was refused (gate's log codes) and not for a value (VALUE_WHY)"""
    codes = [c.split(":", 1) for c in log if ":" in c and ":trim:" not in c]
    head = lambda sid: (re.match(r"[^=]*=\s*(\w+)", raw.get(sid, "")) or [None, ""])[1]   # noqa: E731
    return not any(why.startswith(VALUE_WHY) for _, why in codes) and any(head(sid) in CHAT - WORDS - {"View"} for sid, _ in codes)


def words_only(fence):
    """True when a checked ```openui fence draws nothing: plain words only (WORDS)"""
    res = oui.parse(re.sub(r"^\s*```openui\n|\n```\s*$", "", fence), catalog(), "View")
    return all(el.get("typeName") in WORDS | {"View"} for el in _elements(res.get("root"), []))


def ask_reason(why):
    """the re-ask's reason for a dropped ```openui fence (gate's log codes): "steps-nofig", or "openui:" + the first code, without its numbers"""
    for w in why:
        if ":unknown-part:" in w:
            what, _, name = w.split(":unknown-part:")[1].partition("=")
            return "openui:" + livefig.ask_unknown(what, name, {"component": CHAT, "Geometry mark": GEO_MARKS, "tone": TONES, "state": registry()["marks"],
                                                                 "Graph edge": ("A-B", "A>B with named nodes"), "Doodle kind": registry()["doodles"]}[what])
    if any(w.endswith(":steps-nofig") for w in why):
        return "steps-nofig"
    codes = [w for w in why if ":trim:" not in w]
    return "openui:" + (codes[0].split(":")[1] if ":" in codes[0] else codes[0]) if codes else "openui"


def _source(stmts, root_kids):
    return "\n".join([f"root = View([{', '.join(root_kids)}])"] + [raw for sid, raw in stmts])


def bare_steps(el):
    """W340 (Tony, Oct 29 17:3x: a stepper needs a real picture per step): a Steps with neither a figure nor a table is dropped
    ("steps-nofig"); the reply re-asks once for the figure, in place, else shows its captions as plain numbered lines (steps_plain)"""
    p = (el.get("props") or {}) if el.get("typeName") == "Steps" else None
    return "steps-nofig" if p is not None and not p.get("fig") and not p.get("head") else None


def steps_plain(body):
    """the captions of a dropped figure-less Steps as plain numbered lines ("" when there is none): the stepper's words, no chrome"""
    try:
        res = oui.parse(body, catalog(), "View")
    except Exception:  # noqa: BLE001
        return ""
    for k in (res.get("root") or {}).get("props", {}).get("children") or []:
        if isinstance(k, dict) and bare_steps(k):
            caps = [str((s.get("props") or {}).get("cap") or "").strip() for s in k["props"].get("steps") or [] if isinstance(s, dict)]
            caps = [c for c in caps if c]
            if caps:
                return "\n" + "\n".join(f"**{i}.** {c}" for i, c in enumerate(caps, 1)) + "\n"   # bold "1.": a plain line, not the app's step widget (it would take in the lines after it)
    return ""


def fix_tug_row(r):
    """the model's usual slip (bench Nov 4): the pull size as its own cell, `V | box | same | 1 | why`; folded into `same 1`, the why kept"""
    p = [x.strip() for x in r.split("|")]
    if len(p) >= 4 and re.fullmatch(r"(?i)up|down|same", p[2]) and re.fullmatch(r"[1-9]", p[3]):
        p[2:4] = [p[2] + " " + p[3]]
        return " | ".join(p)
    return r


def trim_tug(el, raw):
    """a Tug with a bad row or a net is trimmed, not dropped (bench Nov 4: 3 of 44 replies lost their Tug to one bad row / a net): the bad rows go
    (the Tug stays when >= 2 good rows remain), the net line goes. Rewrites the element's props and raw[statementId]; returns the log codes.
    Caps and schema errors (a 7th row, a long string) are not trimmed: those drop the statement, as before. A leak is checked after the trim, on what is left."""
    p, sid = el.get("props") or {}, el.get("statementId")
    rows = p.get("rows")
    if not isinstance(rows, list) or not sid or sid not in raw:
        return []
    fixed = [fix_tug_row(r) if isinstance(r, str) else r for r in rows]
    good = [r for r in fixed if isinstance(r, str) and TUG_ROW.match(r)]
    codes = []
    if len(good) != len(rows) or fixed != rows:
        if len(good) == len(rows):
            codes.append(f"{sid}:trim:Tug.size")
    if len(good) != len(rows):
        if len(good) < 2:
            return []                                   # too little left: tug_flip drops it (tug:row)
        codes.append(f"{sid}:trim:Tug.row")
    if p.get("net"):
        codes.append(f"{sid}:trim:Tug.net")
    if not codes:
        return []
    p["rows"] = good
    p.pop("net", None)
    q = lambda s: json.dumps(s, ensure_ascii=False)     # noqa: E731
    args = [q(good)] + ([q(p["of"])] if p.get("of") else ["null"] if p.get("alt") else []) + ([q(p["alt"])] if p.get("alt") else [])
    raw[sid] = f"{sid} = Tug({', '.join(args)})"
    return codes


def gate(body, ctx):
    """(program text, log codes) for one closed ```openui fence body; program None = the whole fence is dropped.
    A part we do not know (unknown_parts) refuses the whole drawing (Tony, mock 13: a wrong picture is worse than none): the program is then
    only the fence's plain words (WORDS), and Fence asks once more."""
    if ctx is None:
        return None, ["off"]
    if len(body) > livefig.FENCE_MAX:
        return None, ["size"]
    try:
        cat = catalog()
        stmts = oui._statements(oui.strip_comments(body))
    except Exception as e:  # noqa: BLE001  (a parser crash on model text is a dropped fence, never a 500)
        print("views_gate: parse crash:", type(e).__name__, file=sys.stderr)
        return None, ["parse"]
    ids = [sid for sid, _, _ in stmts]
    if "root" not in ids or len(set(ids)) != len(ids):
        return None, ["root"]
    raw = {sid: r for sid, _, r in stmts}
    try:
        res = oui.parse(body, cat, "View")
    except Exception as e:  # noqa: BLE001
        print("views_gate: parse crash:", type(e).__name__, file=sys.stderr)
        return None, ["parse"]
    root = res.get("root")
    if not root or root.get("typeName") != "View" or res.get("stateDeclarations") or res.get("queryStatements") or res.get("mutationStatements"):
        return None, ["root"]                           # profile stem: no $state, Query, Mutation in a chat figure
    errs = {}
    for e in res["meta"]["errors"]:
        errs.setdefault(e.get("statementId"), e.get("code") or "schema")
    unknown = unknown_parts(body, stmts, root, res["meta"]["errors"])
    lost = [f"{sid}:unknown-part:{x}" for sid, x in unknown.items()]
    if "root" in errs:
        return None, lost or ["root"]
    kids = root["props"].get("children") or []
    if any(not isinstance(k, dict) or k.get("statementId") in (None, "root") for k in kids):
        return None, lost or ["root"]                   # the root lists statement refs only (one boundary each)
    log, keep = lost, []
    for k in kids:
        sid = k["statementId"]
        if unknown and k.get("typeName") not in WORDS:
            continue
        why = errs.get(sid)
        for el in _elements(k, []):
            if el.get("typeName") == "Tug" and not errs.get(el.get("statementId")):
                log += trim_tug(el, raw)
            why = why or errs.get(el.get("statementId")) or check_element(el, ctx)
        why = why or bare_steps(k)
        if why:
            log.append(f"{sid}:{why}")
        else:
            keep.append(sid)
    log += [f"{sid}:{code}" for sid, code in errs.items() if sid not in keep and not any(x.startswith(f"{sid}:") for x in log)]
    if not keep:
        return None, log + ["empty"]
    if not unknown and all(k.get("typeName") in WORDS for k in kids if k["statementId"] in keep) and drawing_lost(log, raw):
        log.append("no-drawing")                        # only words are left of a drawing: Fence asks once more
    used = {el.get("statementId") for k in kids if k["statementId"] in keep for el in _elements(k, [])}
    prog = _source([(sid, raw[sid]) for sid in ids if sid in used and sid != "root"], keep)
    again = oui.parse(prog, cat, "View")                # what goes out parses clean (proof the drop left nothing dangling)
    if again["meta"]["errors"] or again["meta"]["unresolved"] or not again.get("root"):
        return None, log + ["reparse"]
    return prog, log or ["ok"]


class Fence(livefig.Fence):
    """livefig.Fence plus the ```openui branch: same hold-until-closed stream, one figure per reply across ```fig and ```openui"""

    def _block(self, lang, body):
        if lang != "openui":
            return super()._block(lang, body)
        if self.ctx is None or not on():
            return self.log.append("views-off") or ""
        if self.shown >= livefig.FIGS_MAX:
            return self.log.append("second") or ""
        prog, why = gate(body, self.ctx)
        self.log.append("oui:" + ",".join(why))
        self.seen.append(("openui", body[:300], self.log[-1]))
        unknown = any(":unknown-part:" in w for w in why) or why[-1] == "no-drawing"
        if unknown or any(w.endswith(":steps-nofig") for w in why):   # a figure-less stepper: its captions wait as plain lines (livefig.Fence.plain)
            self.plain = steps_plain(body)
        if unknown and prog:                               # refused, only words are left: they wait the same way
            self.plain += "\n```openui\n" + prog + "\n```\n"
        if unknown or prog is None:
            self.ask_why = ask_reason(why)
            return ""
        self.shown += 1
        self.words += words_only(prog)
        return "\n```openui\n" + prog + "\n```\n"
