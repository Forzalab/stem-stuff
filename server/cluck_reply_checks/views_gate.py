"""P4.1 server gate for Cluck's ```openui fences (render plan v2; sprint-render-v2 P4.1, spec H): one figure per reply in OpenUI Lang 1.0,
profile "stem", next to livefig's ```fig. Gate = parse -> schema -> checker -> leak -> stage per statement (oui.py, views/registry.json);
a failing statement is dropped, its siblings stay (a part we do not know refuses the whole drawing, its plain words stay); the root failing (or nothing left to draw) drops the whole fence, the text still streams.
Numbers a student reads (labels, text) must be givens and never the answer to 3 sig figs: livefig's Ctx / nums / _eq / _sig3, imported.
Fence: livefig.Fence with an ```openui branch, so the hold-until-closed streaming and the visual count (fig + openui, livefig.FIGS_MAX) are shared.
Kill switch CLUCK_VIEWS (default on): 0 / off / false strips every ```openui fence.
FIG_DIAGRAM (default off): 1 / on / true / yes enables Step.fig (a figure nested in one step) and a per-reply cap of 6 figure instances."""
import json
import math
import os
import re
import sys

from cluck_reply_checks import diagram
from cluck_reply_checks import livefig
from cluck_reply_checks import oui

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # the repo root (this file lives in server/<package>/)
# What a chat figure may hold: drawings and their captions, and a stepper (todo 113: a step ladder or a loop trace the student clicks
# through, Back / Next only, no server call); never a Predict (it needs an item and the server's /predict)
CHAT = {"View", "Geometry", "Graph", "Legend", "Table", "Head", "Text", "Callout", "Steps", "Step", "Tug", "Doodle", "Diagram"}   # Doodle: a Steps anchor (stepper, Nov 8)
GEO_CAPS = {"pts": 16, "marks": 16, "labels": 16}   # 16 (stepper iteration 2): a cube = 7 corners + its force arrows
GEO_MARKS = {"seg": 2, "circle": 2, "right": 3, "dim": 2, "angle": 3, "arrow": 2, "label": 1, "rect": 2, "poly": 3}   # poly: at least 3; rect / poly: the leading point names, then an optional label, then fill   # name -> point / number args before the text
GEO_TEXT = {"dim", "angle", "arrow", "label", "rect", "poly"}
PT_RE = re.compile(r"^\s*([A-Za-z][A-Za-z0-9']{0,3})\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")
MARK_RE = re.compile(r"^\s*([a-z]+)\s*\((.*)\)\s*$")
TONES = {"ink", "muted", "c1", "c2", "c3", "ok", "bad", "mark", "sky", "amber", "orange", "violet", "pink", "cyan"}     # the figure palette (app.css --fig-<hue>-1..3); views.js TONES
EMPH_RE = re.compile(r"^(layer|tone)\s*=\s*(\w+)$", re.I)
FIG_KINDS = {"Graph", "Geometry", "Doodle", "Diagram"}   # figure elements a reply draws
FIGS_CAP = 6                                  # figure instances per reply under FIG_DIAGRAM (A8 plan §6 / wiki 13)
OPENUI_FENCE_MAX = 64 * 1024                  # under FIG_DIAGRAM: an openui fence may hold 6 diagrams near the source cap
DIAGRAM_JSON_MAX = 8000
DIAGRAM_KINDS = {"flowchart", "state", "sequence", "pie", "timeline", "mindmap"}; DIAGRAM_DIRS = {"TB", "BT", "LR", "RL"}
DIAGRAM_SHAPES = {"rect", "round", "diamond", "circle", "stadium", "other"}; DIAGRAM_STYLES = {"solid", "dotted", "thick"}
DIAGRAM_STATE_TYPES = {"start", "end", "plain"}; DIAGRAM_MSG_TYPES = {"solid", "dotted"}
WORDS = {"Text", "Callout", "Head"}             # plain words: what a drawing refused for an unknown part leaves behind
HUE_RE = re.compile(r"^(?:tone|colou?r)\s*=\s*([\w# -]+)$", re.I)          # a mark's last argument that names a colour
EDGE_RE = re.compile(r"^\s*(\w+)\s*[->]\s*(\w+)\s*$")                    # views.js graphModel: any other edge is not drawn
VALUE_WHY = ("leak:", "not-given:", "number", "stage:")                    # refused for a value: the words stay, nobody asks
NO_ASK = ("off", "fig-off", "diagram:internal")           # switched off, or our parser is away: asking the model again cannot help
_c = {}


def on():
    """CLUCK_VIEWS: default on; 0 / off / false / no strips every ```openui fence"""
    return os.environ.get("CLUCK_VIEWS", "1").strip().lower() not in ("0", "off", "false", "no")


def diagram_on():
    """FIG_DIAGRAM: default off; only 1 / on / true / yes (case-insens) turn on Step.fig and the figure instance cap"""
    return os.environ.get("FIG_DIAGRAM", "").strip().lower() in ("1", "on", "true", "yes")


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


def _diagram_texts(d):
    """(field, text) for every student-readable string of a parsed Mermaid diagram."""
    k, out = d.get("kind"), []
    if k in ("flowchart", "state"):
        out = [("label", n.get("label", "")) for n in d.get("nodes") or []] + [("edge", e.get("label", "")) for e in d.get("edges") or []]
    elif k == "sequence":
        out = [("label", a.get("label", "")) for a in d.get("actors") or []] + [("message", m.get("text", "")) for m in d.get("messages") or []]
    elif k == "pie":
        out = [("title", d.get("title", ""))] + [x for s in d.get("slices") or [] for x in (("label", s.get("label", "")), ("value", str(s.get("value", ""))))]
    elif k == "timeline":
        out = [("title", d.get("title", ""))] + [x for p in d.get("periods") or [] for x in [("label", p.get("label", ""))] + [("event", e) for e in p.get("events") or []]]
    elif k == "mindmap":
        st = [d.get("root") or {}]
        while st:
            n = st.pop(); out.append(("label", n.get("label", ""))); st.extend(n.get("children") or [])
    return out
YEAR_LABEL = re.compile(r"\s*(?:c\.?\s*)?([0-9]{1,4})\s*(BC)?\s*", re.I)   # kind-time.js yearOf; its between() and picked() are in _time_gaps
def _time_gaps(d, emph):
    """the "N years" the timeline drawing writes by itself: the gaps outside the two picked stops, then their span; [] when it tells none"""
    labels = [p["label"] for p in d["periods"]]
    def year(s, beside):
        m = YEAR_LABEL.fullmatch(s)
        return None if not m or not (m[2] or beside or len(m[1]) >= 3) else -int(m[1]) if m[2] else int(m[1])
    beside = any((year(s, False) or 0) < 0 for s in labels)
    ys = [year(s, beside) for s in labels]
    if len(ys) >= 9 or None in ys or ys != sorted(ys): return []
    between = lambda a, b: b - a - (a < 0 < b)          # there is no year 0
    picks = list(dict.fromkeys(emph or []))
    lo, hi = sorted(map(labels.index, picks)) if len(picks) == 2 else (0, 0)
    out = [between(ys[i], ys[i + 1]) for i in range(len(ys) - 1) if not lo <= i < hi]
    return out + ([between(ys[lo], ys[hi])] if hi > lo else [])
# the word guard (TQ-4EF6FA): while the answer is hidden a diagram may not write its words
WORD_STOP = frozenset("a an the of to in on at for and or is are was were be been it its this that these those by with as from into than then their his her they he she them you your not no yes if".split())
def _cut(w):
    if len(w) > 3 and w.endswith("ies"): return w[:-3] + "y"
    if len(w) > 4 and w.endswith("ing"): w = w[:-3]
    elif len(w) > 4 and w.endswith("ed"): w = w[:-2]
    elif len(w) > 3 and w.endswith("s") and not w.endswith(("ss", "is", "us")): w = w[:-1]
    return w[:-1] if len(w) > 3 and w.endswith("e") else w
def words(s):
    return [_cut(w) for w in re.findall(r"[a-z0-9]+", re.sub(r"['’]s\b", "", str(s).lower())) if w not in WORD_STOP]
def answer_words(answers, question):
    """the key words of each hidden answer the question does not already show"""
    body, out = words(question), []
    for a in map(str, answers):
        for part in (a, a.partition(" because ")[2]):
            k = words(re.split(r",| because |;|:| \(", part.strip())[0])
            if k: break
        shown = set(k) <= set(body) if len(k) > 3 else any(body[i:i + len(k)] == k for i in range(len(body)))
        if any(len(w) > 1 and not w.isdigit() for w in k) and not (shown or set(k) <= set(body)):
            out.append(k)
    return out
def words_leak(texts, keys):
    every = {w for t in texts for w in words(t)}
    return any(len(set(k) & every) >= (1 if len(k) <= 3 else .75) * len(set(k)) for k in keys)
def _bad_unicode(x):
    if isinstance(x, str): return any(0xD800 <= ord(c) <= 0xDFFF for c in x)
    if isinstance(x, dict): return any(_bad_unicode(k) or _bad_unicode(v) for k, v in x.items())
    return any(_bad_unicode(v) for v in x) if isinstance(x, (list, tuple)) else False
def _diagram_clean(res, emphasis):
    """Copy parsed data with ids n0, n1... and resolved emphasis to our ids/checked labels; None on a bad shape."""
    if not isinstance(res, dict) or res.get("ok") is not True or res.get("v") != 1 or res.get("kind") not in DIAGRAM_KINDS:
        return None, None
    k, ids, elig = res["kind"], {}, []
    def sid(raw):
        if not isinstance(raw, str): return None
        if raw not in ids: ids[raw] = f"n{len(ids)}"
        return ids[raw]
    def pick(v, allowed, default): return v if isinstance(v, str) and v in allowed else default
    def label(v): return v if isinstance(v, str) else None
    def rows(raw, make):
        if not isinstance(raw, list): return None
        out = [make(x) for x in raw if isinstance(x, dict)]
        return out if len(out) == len(raw) and all(x is not None for x in out) else None
    if k in ("flowchart", "state"):
        def node(n):
            nid, text = sid(n.get("id")), label(n.get("label"))
            if nid is None or text is None: return None
            elig.append((n.get("id"), text, nid))
            if k == "flowchart": return {"id": nid, "label": text, "shape": pick(n.get("shape"), DIAGRAM_SHAPES, "other")}
            return {"id": nid, "label": text, "type": pick(n.get("type"), DIAGRAM_STATE_TYPES, "plain")}
        def edge(e):
            fr, to, text = sid(e.get("from")), sid(e.get("to")), label(e.get("label"))
            if fr is None or to is None or text is None: return None
            if k == "state": return {"from": fr, "to": to, "label": text}
            arrow = e.get("arrow")
            return {"from": fr, "to": to, "label": text, "style": pick(e.get("style"), DIAGRAM_STYLES, "solid"),
                    "arrow": arrow if isinstance(arrow, bool) else True}
        nodes, edges = rows(res.get("nodes"), node), rows(res.get("edges"), edge)
        if nodes is None or edges is None: return None, None
        data = ({"ok": True, "v": 1, "kind": k, "dir": pick(res.get("dir"), DIAGRAM_DIRS, "TB"), "nodes": nodes, "edges": edges}
                if k == "flowchart" else {"ok": True, "v": 1, "kind": k, "nodes": nodes, "edges": edges})
    elif k == "sequence":
        def actor(a):
            aid, text = sid(a.get("id")), label(a.get("label"))
            if aid is None or text is None: return None
            elig.append((a.get("id"), text, aid))
            return {"id": aid, "label": text}
        def msg(m):
            fr, to, text = sid(m.get("from")), sid(m.get("to")), label(m.get("text"))
            if fr is None or to is None or text is None: return None
            return {"from": fr, "to": to, "text": text, "type": pick(m.get("type"), DIAGRAM_MSG_TYPES, "solid")}
        actors, msgs = rows(res.get("actors"), actor), rows(res.get("messages"), msg)
        if actors is None or msgs is None: return None, None
        data = {"ok": True, "v": 1, "kind": k, "actors": actors, "messages": msgs}
    elif k == "pie":
        title, raw = label(res.get("title")), res.get("slices")
        if title is None or not isinstance(raw, list): return None, None
        def slice_(s):
            text, val = label(s.get("label")), s.get("value")
            if text is None or isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val): return None
            elig.append((None, text, text))
            return {"label": text, "value": val}
        slices = rows(raw, slice_)
        if slices is None: return None, None
        data = {"ok": True, "v": 1, "kind": k, "title": title, "slices": slices}
    elif k == "timeline":
        title, raw = label(res.get("title")), res.get("periods")
        if title is None or not isinstance(raw, list): return None, None
        def period(p):
            text, evs = label(p.get("label")), p.get("events")
            if text is None or not isinstance(evs, list) or not all(isinstance(e, str) for e in evs): return None
            elig.append((None, text, text))
            return {"label": text, "events": evs}
        periods = rows(raw, period)
        if periods is None: return None, None
        data = {"ok": True, "v": 1, "kind": k, "title": title, "periods": periods}
    else:
        def node(n):
            text, kids = label(n.get("label")), n.get("children")
            if text is None or not isinstance(kids, list): return None
            elig.append((None, text, text))
            children = rows(kids, node)
            return None if children is None else {"label": text, "children": children}
        root = rows([res.get("root")], node)
        if root is None: return None, None
        data = {"ok": True, "v": 1, "kind": k, "root": root[0]}
    raw_em = emphasis if isinstance(emphasis, list) else [emphasis] if isinstance(emphasis, str) else []
    out = []
    for tok in raw_em:
        if not isinstance(tok, str): continue
        hits = [x for x in elig if x[0] is not None and x[0] == tok] or [x for x in elig if x[1] == tok]
        if len(hits) == 1: out.append(hits[0][2])
    return data, out or None
def _diagram_el(el, ctx, diag):
    """(why, (data, data_json)) for one Diagram statement: lengths, cached parse, data cap, leaks."""
    props = el.get("props") or {}; src, alt = props.get("source"), props.get("alt")
    if props.get("data") is not None: return "diagram:data", None
    if not isinstance(src, str) or not isinstance(alt, str) or not (1 <= len(alt) <= 160): return "diagram:alt", None
    if _bad_unicode(alt): return "diagram:unicode", None
    if len(src) > 1600: return "too-long:Diagram.source", None
    diag = diag if diag is not None else {"cache": {}, "n": 0}; cache = diag.setdefault("cache", {})
    if src in cache: res = cache[src]
    elif diag.get("n", 0) >= 6: return "diagram:cap", None
    else:
        diag["n"] = diag.get("n", 0) + 1; res = diagram.parse(src)
        if not (isinstance(res, dict) and res.get("ok") is False and res.get("code") == "internal"): cache[src] = res
    if not isinstance(res, dict) or res.get("ok") is not True:
        return f"diagram:{res.get('code') if isinstance(res, dict) and isinstance(res.get('code'), str) else 'internal'}", None
    clean, emph = _diagram_clean(res, props.get("emphasis"))
    if clean is None: return "diagram:shape", None
    if _bad_unicode(clean) or _bad_unicode(emph): return "diagram:unicode", None
    data_json = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
    if len(data_json) > DIAGRAM_JSON_MAX: return "diagram:size", None
    key_ref = re.compile(registry()["key_ref"])
    for k, t in _diagram_texts(clean):
        t = str(t)
        if key_ref.match(t.strip()): return f"stage:Diagram.{k}", None
        why = _leak(t, ctx, f"Diagram.{k}", slots=False)      # slots in parsed labels are plain text
        if why: return why, None
    for g in _time_gaps(clean, emph) if clean["kind"] == "timeline" else []:       # answers only: a gap need not be a given
        if any(livefig._sig3(g, a) for a in ctx.answers): return f"leak:Diagram.gap={g}", None
    if words_leak([str(t) for _, t in _diagram_texts(clean)] + [alt], ctx.words): return "leak:Diagram.words", None
    props["emphasis"] = emph
    return None, (clean, data_json)
def _diagram_stmt(sid, props, data_json):
    """The outgoing statement: empty source, alt, resolved emphasis (never model words), parsed JSON in data (comments never leave)."""
    e = json.dumps(props.get("emphasis"), ensure_ascii=False, separators=(",", ":")) if props.get("emphasis") is not None else "null"
    return f'{sid} = Diagram("", {json.dumps(props.get("alt") or "", ensure_ascii=False)}, {e}, {data_json})'


def _leak(text, ctx, where, slots=True):
    """livefig's rule for a number a student reads: from the givens, never the answer (3 sig figs)"""
    if slots and oui.slot_id(text):
        return None
    text = re.sub(r"_\{[^}]*\}|_\w", "", text)          # a subscript names a quantity (R_1, v_{0}), never a number the student reads
    for x in livefig.word_nums(text):                   # words are only tested against the answer, never "not-given"
        if any(livefig._sig3(x, a) for a in ctx.answers):
            return f"leak:{where}={x:g}"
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
    if el.get("typeName") == "Diagram": data.add("Diagram.emphasis")   # resolved: our id or a checked label, else null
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


def check_element(el, ctx, diag=None):
    """None when one statement's element may be drawn in a Cluck reply, else the reason (a short code, logged; never shown)"""
    reg = registry()
    name = el.get("typeName")
    comp = reg["components"].get(name)
    if comp is None or comp.get("ships") == "planned":
        return f"unknown:{name}"
    if name not in CHAT:
        return f"chat:{name}"
    if name == "Diagram" and not diagram_on():
        return "fig-off"                              # Diagram is behind FIG_DIAGRAM: dropped before any parse
    for k in el.get("props") or {}:
        if k in reg["banned_props"] or k not in comp["props"]:
            return f"schema:{name}.{k}"
    for k, v in (el.get("props") or {}).items():
        why = _caps(v, comp["props"].get(k), f"{name}.{k}")
        if why:
            return why
    if name == "Diagram":
        why, got = _diagram_el(el, ctx, diag)
        if why: return why
        el["_diagram"] = got
    if name == "Step" and not diagram_on() and (el.get("props") or {}).get("fig") is not None:
        return "fig-off"                              # Step.fig is behind FIG_DIAGRAM: the whole statement drops when off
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
        if any(livefig._sig3(abs(x), a) for x in livefig.nums(tex) + livefig.word_nums(tex) for a in ctx.answers):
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
    """True when a drawing was refused (gate's log codes): not for a value (VALUE_WHY; a Diagram's leak is no such value: the reply needs another form, TQ-5E2DA5), and not only by NO_ASK"""
    codes = [c.split(":", 1) for c in log if ":" in c and ":trim:" not in c]
    codes = [(sid, why) for sid, why in codes if why not in NO_ASK]
    head = lambda sid: (re.match(r"[^=]*=\s*(\w+)", raw.get(sid, "")) or [None, ""])[1]   # noqa: E731
    return not any(why.startswith(VALUE_WHY) and not why.startswith("leak:Diagram.") for _, why in codes) and any(
        head(sid) not in WORDS | {"View", None, ""} or (sid, why) == ("diagram", "inline") for sid, why in codes)   # "diagram:inline": a root child, no id


def switched_off(why):
    """True when a dropped fence's log codes are all NO_ASK ones: nothing the model could write better"""
    codes = [c for c in why if c != "empty" and ":trim:" not in c]
    return bool(codes) and all(c in NO_ASK or c.partition(":")[2] in NO_ASK for c in codes)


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
    if any(":leak:Diagram." in w for w in why):
        return "openui:diagram-leak"
    if any(w.endswith(":steps-nofig") for w in why):
        return "steps-nofig"
    codes = [w for w in why if ":trim:" not in w]
    return "openui:" + (codes[0].split(":")[1] if ":" in codes[0] else codes[0]) if codes else "openui"


def _source(stmts, root_kids):
    return "\n".join([f"root = View([{', '.join(root_kids)}])"] + [raw for sid, raw in stmts])


def bare_steps(el):
    """W340 (Tony, Oct 29 17:3x: a stepper needs a real picture per step): a Steps with neither a figure nor a table is dropped
    ("steps-nofig"); the reply re-asks once for the figure, in place, else shows its captions as plain numbered lines (steps_plain).
    Under FIG_DIAGRAM a Steps with no anchor but a Step.fig still carries figures and is allowed (0 anchor + step figures)."""
    p = (el.get("props") or {}) if el.get("typeName") == "Steps" else None
    if p is None or p.get("fig") or p.get("head"):
        return None
    if diagram_on() and any(isinstance(s, dict) and (s.get("props") or {}).get("fig") is not None for s in p.get("steps") or []):
        return None
    return "steps-nofig"


# a caption written out as plain text must open no fence: cluck.js:306/310 (WFIG, WOUI) match ``` anywhere in a line, not only at its start
CAP_TICKS = re.compile(r"`{3,}")
CAP_MARKS = re.compile(r"(?<![^\r\n])(?:[^\S\r\n]*(?:~{3,}|:{3,}))+")       # ~~~ and ::: at a line start


def steps_plain(body):
    """the captions of a dropped figure-less Steps as plain numbered lines ("" when there is none): the stepper's words, no chrome"""
    try:
        res = oui.parse(body, catalog(), "View")
    except Exception:  # noqa: BLE001
        return ""
    for k in (res.get("root") or {}).get("props", {}).get("children") or []:
        if isinstance(k, dict) and bare_steps(k):
            caps = [CAP_MARKS.sub("", CAP_TICKS.sub("", str((s.get("props") or {}).get("cap") or ""))).strip() for s in k["props"].get("steps") or [] if isinstance(s, dict)]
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


def gate(body, ctx, diag=None):
    """(program text, log codes) for one closed ```openui fence body; program None = the whole fence is dropped.
    diag = per-reply Diagram cache/count ({"cache": {}, "n": 0}); omitted = a fresh one for this call.
    A part we do not know (unknown_parts) refuses the whole drawing (Tony, mock 13: a wrong picture is worse than none): the program is then
    only the fence's plain words (WORDS), and Fence asks once more."""
    if ctx is None:
        return None, ["off"]
    if len(body) > (OPENUI_FENCE_MAX if diagram_on() else livefig.FENCE_MAX):
        return None, ["size"]
    diag = diag if diag is not None else {"cache": {}, "n": 0}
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
    if any(not isinstance(k, dict) or (k.get("statementId") in (None, "root")
                                      and not (diagram_on() and k.get("typeName") == "Diagram")) for k in kids):
        return None, lost or ["root"]                   # the root lists statement refs only (one boundary each; an inline Diagram is dropped below)
    if diagram_on():
        figs = sum(1 for k in kids for el in _elements(k, []) if el.get("typeName") in FIG_KINDS)
        if figs > FIGS_CAP:
            return None, ["figs"]                       # more than 6 figure instances in one reply: drop the whole fence
    log, keep, wrote = lost, [], set()
    for k in kids:
        sid = k.get("statementId")
        if sid in (None, "root"):                      # an inline Diagram direct child of root: drop it, siblings stay
            check_element(k, ctx, diag)
            log.append("diagram:inline")
            continue
        if unknown and k.get("typeName") not in WORDS:
            continue
        why = errs.get(sid)
        for el in _elements(k, []):
            if el.get("typeName") == "Tug" and not errs.get(el.get("statementId")):
                log += trim_tug(el, raw)
            why = why or errs.get(el.get("statementId")) or check_element(el, ctx, diag)
            if el.get("typeName") == "Diagram":
                did = el.get("statementId")
                if did in (None, "root"):
                    why = why or "diagram:inline"       # inline inside another call: drop that root statement
                elif not why and el.get("_diagram") is not None and did not in wrote:
                    raw[did] = _diagram_stmt(did, el.get("props") or {}, el["_diagram"][1])
                    wrote.add(did)
        why = why or bare_steps(k)
        if why:
            log.append(f"{sid}:{why}")
        else:
            keep.append(sid)
    log += [f"{sid}:{code}" for sid, code in errs.items() if sid not in keep and not any(x.startswith(f"{sid}:") for x in log)]
    if not keep:
        return None, log + ["empty"]
    if not unknown and all(k.get("typeName") in WORDS for k in kids if k.get("statementId") in keep) and drawing_lost(log, raw):
        log.append("no-drawing")                        # only words are left of a drawing: Fence asks once more
    used = {el.get("statementId") for k in kids if k.get("statementId") in keep for el in _elements(k, [])}
    prog = _source([(sid, raw[sid]) for sid in ids if sid in used and sid != "root"], keep)
    again = oui.parse(prog, cat, "View")                # what goes out parses clean (proof the drop left nothing dangling)
    if again["meta"]["errors"] or again["meta"]["unresolved"] or not again.get("root"):
        return None, log + ["reparse"]
    for el in _elements(again["root"], []):
        if el.get("typeName") == "Diagram":
            p = el.get("props") or {}
            if p.get("source") or not p.get("data"):
                return None, log + ["diagram:raw"]
    return prog, log or ["ok"]


class Fence(livefig.Fence):
    """livefig.Fence plus the ```openui branch: same hold-until-closed stream, one figure per reply across ```fig and ```openui.
    Diagram cache/budget is per Fence instance (= per reply); gate() called directly gets its own per call.
    sent = the openui fence bodies this instance let out. passed = an earlier instance's sent, same ctx (the editor pass): a byte-identical
    body goes out as it is, once each (its Diagram data is the server's own, which gate() refuses from anyone else)."""

    def __init__(self, ctx, slot=None, passed=()):
        super().__init__(ctx, slot)
        self.diag = {"cache": {}, "n": 0}
        self.passed, self.sent = list(passed), []
    def fence_max(self, lang=""):
        return OPENUI_FENCE_MAX if diagram_on() and lang == "openui" else livefig.FENCE_MAX

    def _block(self, lang, body):
        if lang != "openui":
            return super()._block(lang, body)
        if self.ctx is None or not on():
            self.quiet.add("views-off")
            return self.log.append("views-off") or ""
        if self.shown >= livefig.FIGS_MAX:
            return self.log.append("second") or ""
        if body in self.passed:
            self.passed.remove(body)
            prog, why = body, ["same"]
        else:
            prog, why = gate(body, self.ctx, self.diag)
        self.log.append("oui:" + ",".join(why))
        self.seen.append(("openui", body[:300], self.log[-1]))
        unknown = any(":unknown-part:" in w for w in why) or why[-1] == "no-drawing"
        if unknown or any(w.endswith(":steps-nofig") for w in why):   # a figure-less stepper: its captions wait as plain lines (livefig.Fence.plain)
            self.plain = steps_plain(body)
        if unknown and prog:                               # refused, only words are left: they wait the same way
            self.plain += "\n```openui\n" + prog + "\n```\n"
        if unknown or prog is None:
            self.ask_why = ask_reason(why)
            if switched_off(why):
                self.quiet.add(self.log[-1])
            return ""
        self.shown += 1
        self.sent.append(prog)
        self.words += words_only(prog)
        return "\n```openui\n" + prog + "\n```\n"
