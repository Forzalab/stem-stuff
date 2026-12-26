"""diagram.py + views_gate Diagram (TQ-STFIG): AC2 samples, AC3 leaks/hidden comment, AC4 clean fast failures, AC5 server-only data; cache/budget/caps/HTTP."""
import copy, http.server, json, os, re, sys, tempfile, threading, time, unittest
from unittest import mock
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paths
sys.path.insert(0, paths.SERVER_DIR)
from cluck_reply_checks import diagram, livefig, oui, views_gate  # noqa: E402
from http_server import serve  # noqa: E402
CTX = livefig.context("T1", "A 2 m pole and a 3 m pole. How long in total?", "", [5.0])
CAP = 'cap = Text("The legs are 3 m and 4 m.")'
CAPROOT = "root = View([cap])\n" + CAP
SAMPLES = {
    "flowchart": ("flowchart TD\n  A[Start] --> B[End]\n", "Start to End."),
    "state": ("stateDiagram-v2\n  [*] --> Idle\n  Idle --> Running: start\n  Running --> [*]\n", "Idle to Running."),
    "sequence": ("sequenceDiagram\n  participant A as Alice\n  participant B as Bob\n  A->>B: Hello\n  B-->>A: Hi\n", "Alice and Bob."),
    "pie": ('pie title Pets\n  "Cats" : 2\n  "Dogs" : 3\n', "Cats and dogs."),
    "timeline": ("timeline\n  title History\n  First : Alpha\n  Second : Beta\n", "Two steps."),
    "mindmap": ("mindmap\n  root((Root))\n    Branch A\n      Leaf B\n    Branch B\n", "A small map."),
}
FLOW_SRC, FLOW_ALT = SAMPLES["flowchart"]
def reply(src, alt, extra=""):
    return f"root = View([d, cap])\nd = Diagram({json.dumps(src)}, {json.dumps(alt)}{extra})\n" + CAP
def diagram_el(prog):
    return next(e for e in views_gate._elements(oui.parse(prog, views_gate.catalog(), "View")["root"], []) if e["typeName"] == "Diagram")
class Words(unittest.TestCase):
    def check(self, ans, leaky, twin, question="Which one is it?", accept=()):
        p = {"code": "T_W", "type": "text", "answer": ans, "accept": list(accept), "body": [{"type": "text", "md": question}]}
        hidden, shown = serve.fig_ctx(p, "zzz"), serve.fig_ctx(p, "zzz", reveal=True)
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for src, ctx, want in [(leaky, hidden, ["d:leak:Diagram.words", "no-drawing"]), (leaky, shown, ["ok"]), (twin, hidden, ["ok"])]:
                with self.subTest(ans=ans, src=src, want=want):
                    self.assertEqual(views_gate.gate(reply(src, "Two boxes."), ctx)[1], want)
    def test_hidden_answer_words_are_refused(self):
        box = lambda a, b="End": f'flowchart TD\n  A["{a}"] --> B["{b}"]\n'
        self.check("priming", box("Priming"), box("Framing"))
        self.check("framing effect", box("framing", "effect"), box("framing", "story"))
        self.check("the group put harmony ahead of hard questions", box("Harmony put ahead", "Hard questions for the group"), box("The group", "A bad plan goes forward"))
        self.check("stereotype", box("stereotypes"), box("prejudice"))
        self.check("the group's harmony", box("Group harmony"), box("The group"))   # a possessive leaves no key word "s"
        self.check("elaboration likelihood model", box("The ELM"), box("Two routes"), accept=["ELM"])
        self.check("No, because the result was unforeseeable", box("Unforeseeable result"), box("A free choice"))
    def test_yes_and_if_alone_guard_nothing(self):   # both stand in ordinary flowcharts
        for ans in ("Yes", "`if (A && B)`"):
            self.assertEqual(serve.fig_ctx({"code": "T_Y", "type": "text", "answer": ans, "body": []}, "").words, [], ans)
    def test_letter_keys_are_dropped(self):
        ctx = serve.fig_ctx({"code": "T_TF", "type": "multi", "body": [], "parts": [{"type": "text", "answer": "T"}, {"type": "text", "answer": "F"}]}, "")
        self.assertEqual(ctx.words, [])
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            self.assertEqual(views_gate.gate(reply('flowchart TD\n  A["T or F?"] --> B[End]\n', "One box."), ctx)[1], ["ok"])
class Gate(unittest.TestCase):
    def test_editor_pass_keeps_our_fence_and_refuses_any_other_data(self):
        import http_server.serve as serve
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            first = views_gate.Fence(CTX)
            draft = "Look." + first.feed("\n```openui\n" + reply(FLOW_SRC, FLOW_ALT) + "\n```\n") + first.end()
            def edited(out):
                with mock.patch.object(serve, "_claude_one", lambda *a, **k: iter([out])):
                    return serve._edit(draft, CTX, 500, first.sent)
            self.assertTrue(edited("So, look." + draft[5:]).startswith("So, look."))
            self.assertEqual(edited(draft.replace("Start", "Stars")), draft)     # one character off: full gate, data refused
            self.assertEqual(edited("So." + draft[5:] * 2).count("Diagram("), 1)   # one use each
    def test_ac2_one_good_sample_per_kind(self):
        def renamed(raw):
            d, ids = copy.deepcopy(raw), {}
            for key in ("nodes", "actors"):
                for row in d.get(key, []):
                    ids[row["id"]] = f"n{len(ids)}"; row["id"] = ids[row["id"]]
            for row in d.get("edges", []) + d.get("messages", []):
                for key in ("from", "to"): row[key] = ids[row[key]]
            return d
        for kind, (src, alt) in SAMPLES.items():
            with self.subTest(kind=kind), mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}), \
                    mock.patch.object(views_gate.diagram, "parse", wraps=diagram.parse) as p:
                prog, log = views_gate.gate(reply(src, alt), CTX)
                el = diagram_el(prog)
                self.assertEqual((log, p.call_count, src in prog), (["ok"], 1, False), kind)
                raw = diagram.parse(src)
                want = renamed(raw) if kind in ("flowchart", "state", "sequence") else raw
                self.assertEqual((el["props"]["source"], el["props"]["alt"], el["props"]["data"]), ("", alt, want))
                self.assertEqual((el["props"]["data"]["kind"], el["props"]["data"]["ok"]), (kind, True))
    def test_ids_are_server_made(self):
        ctx = livefig.context("T1", "A diagram.", "", [12.5])
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for src, alt in [("flowchart TD\n 12.5[start] --> B[End]\n", "Start to End."), ('stateDiagram-v2\n  state "Start" as 12.5\n', "One state.")]:
                prog, log = views_gate.gate(reply(src, alt), ctx); self.assertEqual(log, ["ok"])
                data = diagram_el(prog)["props"]["data"]; dump = json.dumps(data)
                self.assertEqual(data["nodes"][0]["id"], "n0"); self.assertNotIn("12.5", dump)
                if data.get("edges"):
                    self.assertEqual(([n["id"] for n in data["nodes"]], data["edges"][0]["from"], data["edges"][0]["to"]), (["n0", "n1"], "n0", "n1")); self.assertNotIn('"B"', dump)
    def test_emphasis_resolves_to_our_ids_or_checked_labels(self):
        seq_src, seq_alt = SAMPLES["sequence"]; pie_src, pie_alt = SAMPLES["pie"]
        line_src, line_alt = SAMPLES["timeline"]; mind_src, mind_alt = SAMPLES["mindmap"]
        cases = [
            (FLOW_SRC, FLOW_ALT, ["A"], ["n0"]), (FLOW_SRC, FLOW_ALT, ["End"], ["n1"]),
            ("flowchart TD\n  A[One] --> B[A]\n", "Two nodes.", ["A"], ["n0"]),
            ("flowchart TD\n  A[Same] --> B[Same]\n", "Two same.", ["Same"], None),
            (FLOW_SRC, FLOW_ALT, ["term", "other"], None),
            (seq_src, seq_alt, ["A"], ["n0"]), (seq_src, seq_alt, ["Alice"], ["n0"]), (seq_src, seq_alt, ["Hello"], None),
            (pie_src, pie_alt, ["Cats", "Dogs"], ["Cats", "Dogs"]), (pie_src, pie_alt, ["Pets"], None),
            (line_src, line_alt, ["First"], ["First"]), (line_src, line_alt, ["Alpha"], None), (line_src, line_alt, ["History"], None),
            ("timeline\n  Same : A\n  Same : B\n", "Same periods.", ["Same"], None),
            (mind_src, mind_alt, ["Branch A", "Root"], ["Branch A", "Root"]),
            ("mindmap\n  root((Root))\n    Same\n    Same\n", "Same nodes.", ["Same"], None),
        ]
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for src, alt, items, want in cases:
                prog, log = views_gate.gate(reply(src, alt, ", " + json.dumps(items)), CTX)
                self.assertEqual((log, diagram_el(prog)["props"]["emphasis"]), (["ok"], want), (src, items))
    def test_raw_emphasis_is_never_answer_checked(self):
        six = "flowchart TD\n  s0[a]\n  s1[b]\n  s2[c]\n  s3[d]\n  s4[e]\n  s5[f]\n"
        ans125 = livefig.context("T1", "A diagram.", "", [12.5])
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for src, alt, emph, ctx, want in [(six, "Six nodes.", ["s5"], CTX, ["n5"]),
                                              (FLOW_SRC, FLOW_ALT, ["12.5"], ans125, None),
                                              ("flowchart TD\n  12.5[Start] --> B[End]\n", "One node.", ["12.5"], ans125, ["n0"])]:
                prog, log = views_gate.gate(reply(src, alt, ", " + json.dumps(emph)), ctx)
                self.assertEqual((log, diagram_el(prog)["props"]["emphasis"]), (["ok"], want), (src, emph))
                self.assertNotIn("s5", prog); self.assertNotIn("12.5", prog)
    def test_timeline_gap_the_drawing_writes_is_never_the_answer(self):
        cases = [   # (stop labels, answer, emphasis, the gap refused or None)
            (["1824", "1850"], 26, [], 26), (["1824", "1850"], 7, [], None), (["c. 1824", "1850"], 26, [], 26),
            (["5 BC", "5"], 9, [], 9), (["5 BC", "5"], 10, [], None), (["5 BC", "AD 5"], 9, [], None),
            (["1800", "1810", "1850"], 40, [], 40), (["1800", "1810", "1850"], 50, [], None),
            (["1800", "1810", "1850"], 50, ["1800", "1850"], 50), (["1800", "1810", "1850"], 40, ["1800", "1850"], None),
            (["1800", "1810", "1850"], 40, ["1800", "1810"], 40),
            (["Velt 1824", "Velt 1850"], 26, [], None), (["1850", "1824"], 26, [], None), (["24", "50"], 26, [], None),
        ]
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for labels, answer, emph, gap in cases:
                with self.subTest(labels=labels, answer=answer, emph=emph):
                    ctx = livefig.context("T1", "Zorbs dated " + " and ".join(labels) + ". How long?", "", [float(answer)])
                    src = "timeline\n" + "".join(f"  {x} : Zorb\n" for x in labels)
                    prog = reply(src, "Zorb dates.", ", " + json.dumps(emph)).replace(CAP, 'cap = Text("Zorbs.")')   # CAP's 3 and 4 would leak
                    log = views_gate.gate(prog, ctx)[1]
                    self.assertEqual(log, ["ok"] if gap is None else [f"d:leak:Diagram.gap={gap}", "no-drawing"])   # TQ-5E2DA5: the caption left alone asks once more
    def test_ac1_ac4_unicode_cuts_and_lone_surrogate_drop(self):
        cases = [("emoji", "😀" * 41), ("family", "👨‍👩‍👧‍👦" * 10), ("flag", "🇺🇸" * 10), ("combining", "e\u0301" * 41), ("rtl", "مرحبا بالعالم שלום")]
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for name, label in cases:
                prog, log = views_gate.gate(reply(f'flowchart TD\n  A["{label}"] --> B[End]\n', "Label test."), CTX)
                self.assertEqual(log, ["ok"], name); prog.encode("utf-8")
                out = diagram_el(prog)["props"]["data"]["nodes"][0]["label"]
                if name == "emoji": self.assertEqual(out, label)
                self.assertNotIn("\ufffd", out)
            bad = "bad\ud800text"
            parsed = {"ok": True, "v": 1, "kind": "flowchart", "dir": "TB", "nodes": [{"id": "A", "label": bad, "shape": "rect"}], "edges": []}
            with mock.patch.object(views_gate.diagram, "parse", return_value=parsed):
                prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX)
            bad_alt = 'root = View([d, cap])\nd = Diagram(' + json.dumps(FLOW_SRC) + ', ' + json.dumps(bad, ensure_ascii=False) + ')\n' + CAP
            prog2, log2 = views_gate.gate(bad_alt, CTX)
            for p, lg in ((prog, log), (prog2, log2)):
                self.assertEqual(p, CAPROOT); self.assertTrue(any("diagram:unicode" in x for x in lg), lg)
    def test_ac2_walk_all_strings_fixed_or_checked_and_planted_unknown_red(self):
        fixed = set("flowchart state sequence pie timeline mindmap TB BT LR RL rect round diamond circle stadium other solid dotted thick start end plain".split())
        id_re = re.compile(r"^n\d+$")
        def walk(x, checked):
            if isinstance(x, str): return [] if x in checked or x in fixed or id_re.match(x) else [x]
            if isinstance(x, dict): return [s for v in x.values() for s in walk(v, checked)]
            return [s for v in x for s in walk(v, checked)] if isinstance(x, list) else []
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for kind, (src, alt) in SAMPLES.items():
                prog, log = views_gate.gate(reply(src, alt), CTX); self.assertEqual(log, ["ok"], kind)
                data = diagram_el(prog)["props"]["data"]; checked = {t for _, t in views_gate._diagram_texts(data)}
                self.assertEqual(walk(data, checked), [], kind)
                if kind == "flowchart":
                    planted = copy.deepcopy(data); planted["nodes"][0]["shape"] = "zigzag"; self.assertEqual(walk(planted, checked), ["zigzag"], "planted unknown")
            bad = {"ok": True, "v": 1, "kind": "flowchart", "dir": "TB", "nodes": [{"id": "A", "label": "Start", "shape": "zigzag"}], "edges": [], "evil": "UNCHECKED"}
            with mock.patch.object(views_gate.diagram, "parse", return_value=bad):
                prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX)
            self.assertEqual(log, ["ok"]); self.assertNotIn("UNCHECKED", prog); self.assertNotIn("zigzag", prog)
    def test_emphasis_kept_and_leaks_drop_statement_only(self):
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT, ', ["A", "End"]'), CTX)
            self.assertEqual((log, diagram_el(prog)["props"]["emphasis"]), (["ok"], ["n0", "n1"]))
            prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT, ', ["5 m"]'), CTX)
            self.assertEqual((log, diagram_el(prog)["props"]["emphasis"]), (["ok"], None))
            self.assertNotIn("5 m", prog)
            cases = [("flowchart TD\n  A[5 m] --> B[End]\n", "Start.", ""),
                     ("flowchart TD\n  A[Start] -->|5 m| B[End]\n", "Start.", ""), ('pie title Pets\n  "Cats" : 5\n  "Dogs" : 2\n', "Pets.", ""),
                     (FLOW_SRC, "The answer is 5 m.", ""), ("flowchart TD\n  A[$t.a5] --> B[End]\n", "Start.", "")]
            for src, alt, extra in cases:
                with self.subTest(alt=alt, extra=extra):
                    prog, log = views_gate.gate(reply(src, alt, extra), CTX)
                    self.assertEqual(prog, CAPROOT)
                    self.assertTrue(log[0].startswith("d:leak:"), log)
            src = "flowchart TD\n  %% answer 5\n  A[Start] --> B[End]\n"
            prog, log = views_gate.gate(reply(src, "Start to End."), CTX)
            self.assertEqual(log, ["ok"])
            self.assertIn('d = Diagram("", "Start to End.", null,', prog)
            self.assertFalse(any(x in prog for x in ("%%", "answer", "5")))
    def test_ac5_model_data_flag_off_and_json_cap(self):
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}), mock.patch.object(views_gate.diagram, "parse", side_effect=AssertionError("no parse")):
            r = views_gate.gate('root = View([d, cap])\nd = Diagram("flowchart TD\\n A-->B", "alt", null, {"ok": true})\n' + CAP, CTX)
            self.assertEqual(r, (CAPROOT, ["d:diagram:data", "no-drawing"]))
            big = {"ok": True, "v": 1, "kind": "flowchart", "dir": "TB", "nodes": [{"id": "A", "label": "x" * 8100, "shape": "rect"}], "edges": []}
            with mock.patch.object(views_gate.diagram, "parse", return_value=big):
                prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX)
            self.assertEqual((prog, "d:diagram:size" in log), (CAPROOT, True))
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": ""}, clear=False), mock.patch.object(views_gate.diagram, "parse", side_effect=AssertionError("no parse")):
            self.assertEqual(views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX), (CAPROOT, ["d:fig-off"]))
    def test_cache_failures_budget_and_six_parse_cap(self):
        ok = {"ok": True, "v": 1, "kind": "flowchart", "dir": "TB", "nodes": [], "edges": []}
        two = 'root = View([d1, d2, cap])\nd1 = Diagram("same", "A")\nd2 = Diagram("same", "B")\n' + CAP
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            with mock.patch.object(views_gate.diagram, "parse", return_value=ok) as p:
                prog, log = views_gate.gate(two, CTX)
            self.assertEqual((p.call_count, log, prog.count("Diagram(")), (1, ["ok"], 2))
            with mock.patch.object(views_gate.diagram, "parse", return_value={"ok": False, "code": "syntax", "message": "x"}) as p:
                views_gate.gate(two, CTX); self.assertEqual(p.call_count, 1)
            with mock.patch.object(views_gate.diagram, "parse", return_value={"ok": False, "code": "internal", "message": "x"}) as p:
                views_gate.gate(two, CTX); self.assertEqual(p.call_count, 2)
        ids = [f"d{i}" for i in range(6)]
        first = "```openui\nroot = View([" + ", ".join(ids) + "])\n" + "\n".join(f'{i} = Diagram("src-{i}", "A")' for i in ids) + "\n```\n"
        second = '```openui\nroot = View([d6, cap])\nd6 = Diagram("src-6", "A")\n' + CAP + "\n```\n"
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}), mock.patch.object(views_gate.diagram, "parse", return_value=ok) as p:
            f = views_gate.Fence(CTX); out = f.feed(first + second) + f.end()
        self.assertEqual((p.call_count, "d6:diagram:cap" in out + " ".join(f.log), CAP in out, "d6 = Diagram" in out), (6, True, True, False))
    def test_long_non_english_source_fits_the_api_body_cap(self):
        src, sent = "flowchart TD\n  A[" + "\u71b1" * 1570 + "]", []
        def opened(req, timeout=None): sent.append(len(req.data)); raise OSError("captured")
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM_URL": "http://127.0.0.1:1/api/mermaid", "VERCEL": "1"}), \
                mock.patch.object(diagram.urllib.request, "build_opener", lambda *a: mock.Mock(open=opened)):
            diagram.parse(src)
        self.assertLess(sent[0], 8192)
    def test_ac4_node_missing_and_hanging_parser(self):
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1", "PATH": "", "VERCEL": ""}, clear=False):
            os.environ.pop("FIG_DIAGRAM_URL", None)
            t = time.monotonic(); r = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX); dt = time.monotonic() - t
        self.assertEqual((r[0], dt < 2.5, "d:diagram:internal" in r[1]), (CAPROOT, True, True))
        os.makedirs(os.path.join(ROOT, ".scratch"), exist_ok=True)
        with tempfile.TemporaryDirectory(dir=os.path.join(ROOT, ".scratch")) as td:
            node = os.path.join(td, "node")
            with open(node, "w") as f: f.write(f"#!{sys.executable}\nimport time\ntime.sleep(5)\n")
            os.chmod(node, 0o755)
            with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1", "PATH": td, "VERCEL": ""}, clear=False):
                os.environ.pop("FIG_DIAGRAM_URL", None)
                t = time.monotonic(); r = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX); dt = time.monotonic() - t
        self.assertEqual((r[0], dt < 2.5, "d:diagram:internal" in r[1]), (CAPROOT, True, True))
    def test_three_diagrams_near_source_limit_in_one_fence(self):
        base = "flowchart TD\n A[Start] --> B[End]\n%% "
        src = base + "x" * (1590 - len(base))
        body = "\n".join(["root = View([d0, d1, d2, cap])"] + [f'd{i} = Diagram({json.dumps(src)}, "Near the limit.")' for i in range(3)] + [CAP])
        self.assertGreater(len(body), 4000)
        fence = "```openui\n" + body + "\n```\n"
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            f = views_gate.Fence(CTX)
            out = "".join(f.feed(fence[i:i + 700]) for i in range(0, len(fence), 700)) + f.end()
            self.assertEqual(f.log, ["oui:ok"])
        self.assertEqual((out.count("```openui"), out.count("Diagram("), CAP in out), (1, 3, True))
class Remote(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.hits = []
        outer = cls
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_POST(self):
                self.rfile.read(int(self.headers.get("content-length") or 0)); outer.hits.append(self.path)
                if self.path == "/good":
                    return self.send(200, {"ok": True, "v": 1, "kind": "flowchart", "dir": "TB", "nodes": [{"id": "A", "label": "Start", "shape": "rect"}],
                                           "edges": [{"from": "A", "to": "A", "label": "", "style": "solid", "arrow": True}]})
                if self.path == "/422": return self.send(422, {"ok": False, "code": "syntax", "message": "The diagram syntax is not valid."})
                if self.path == "/413": return self.send(413, {"ok": False, "code": "too_large", "message": "The request body is too large."})
                if self.path == "/redir":
                    self.send_response(302); self.send_header("Location", f"http://127.0.0.1:{outer.port}/good"); self.end_headers(); return
                return self.send(503, {"ok": False, "code": "disabled", "message": "Diagram parsing is disabled."})
            def send(self, code, obj):
                data = json.dumps(obj).encode(); self.send_response(code)
                self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data)))
                self.end_headers(); self.wfile.write(data)
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close()
    def call(self, path):
        env = {"FIG_DIAGRAM": "1", "VERCEL": "1", "FIG_DIAGRAM_URL": f"http://127.0.0.1:{self.port}{path}"}
        with mock.patch.dict(os.environ, env, clear=False):
            t = time.monotonic(); r = views_gate.gate(reply("flowchart TD\n A-->B\n", "A to B."), CTX); return r + (time.monotonic() - t,)
    def test_ac4_http_failures_redirect_good_and_host_rules(self):
        for path, code in (("/503", "d:diagram:internal"), ("/redir", "d:diagram:internal"), ("/422", "d:diagram:syntax"), ("/413", "d:diagram:too_large")):
            with self.subTest(path=path):
                self.hits.clear(); prog, log, dt = self.call(path)
                self.assertEqual((prog, dt < 2.5, code in log, "/good" in self.hits), (CAPROOT, True, True, False))
        prog, log, dt = self.call("/good")
        self.assertEqual((log, 'd = Diagram("", "A to B.", null,' in prog, dt < 2.5), (["ok"], True, True))
        for env, pop in (({"FIG_DIAGRAM": "1", "VERCEL": "1", "VERCEL_PROJECT_PRODUCTION_URL": "bad_host!"}, "FIG_DIAGRAM_URL"),
                         ({"FIG_DIAGRAM": "1", "VERCEL": "1", "FIG_DIAGRAM_URL": "http://example.com/api/mermaid"}, "VERCEL_PROJECT_PRODUCTION_URL")):
            with mock.patch.dict(os.environ, env, clear=False):
                os.environ.pop(pop, None)
                prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX)
                self.assertEqual((prog, "d:diagram:internal" in log), (CAPROOT, True))


N = ", ".join(["null"] * 11)
DIAG = f"Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})"


def diagram_els(prog):
    return [e for e in views_gate._elements(oui.parse(prog, views_gate.catalog(), "View")["root"], []) if e["typeName"] == "Diagram"]


class Nested(unittest.TestCase):
    """8 nest.py cases: Diagram by own statement rewritten wherever used; inline dropped diagram:inline; unused gone; two uses."""
    def check_drawn(self, prog):
        els = diagram_els(prog)
        self.assertTrue(els)
        for e in els:
            self.assertEqual(e["props"]["source"], "")
            self.assertTrue(e["props"].get("data"))
        self.assertNotIn("flowchart TD", prog)

    def test_8_nest_cases(self):
        cases = [
            ("top", f'root = View([d, cap])\nd = Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})\n' + CAP, None, ["ok"], True),
            ("inline View", f'root = View([{DIAG}, cap])\n' + CAP, CAPROOT, ["diagram:inline", "no-drawing"], False),
            ("anchor by ref", f'root = View([s, cap])\ns = Steps(d, [a])\nd = Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})\na = Step("look")\n' + CAP, None, ["ok"], True),
            ("anchor inline", f'root = View([s, cap])\ns = Steps({DIAG}, [a])\na = Step("look")\n' + CAP, CAPROOT, ["s:diagram:inline", "no-drawing"], False),
            ("step.fig by ref", f'root = View([s, cap])\ns = Steps(null, [a])\na = Step("look", {N}, d)\nd = Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})\n' + CAP, None, ["ok"], True),
            ("step.fig inline", f'root = View([s, cap])\ns = Steps(null, [a])\na = Step("look", {N}, {DIAG})\n' + CAP, CAPROOT, ["s:diagram:inline", "no-drawing"], False),
            ("unused", f'root = View([cap])\nd = Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})\n' + CAP, CAPROOT, ["ok"], False),
            ("two uses", f'root = View([s, d, cap])\ns = Steps(d, [a])\na = Step("look", {N}, d)\nd = Diagram({json.dumps(FLOW_SRC)}, {json.dumps(FLOW_ALT)})\n' + CAP, None, ["ok"], True),
        ]
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for name, body, want_prog, want_log, drawn in cases:
                with self.subTest(case=name):
                    prog, log = views_gate.gate(body, CTX)
                    self.assertEqual(log, want_log, name)
                    self.assertNotIn("flowchart TD", prog or "", name)
                    if want_prog is not None:
                        self.assertEqual(prog, want_prog, name)
                    else:
                        self.assertTrue(prog, name)
                    if drawn:
                        self.check_drawn(prog)
                        if name == "two uses":
                            self.assertEqual(prog.count("d = Diagram("), 1, name)
                    else:
                        self.assertFalse(diagram_els(prog) if prog else [], name)

    def test_nested_leak_in_anchor_drops_it(self):
        leak = "flowchart TD\n  A[5 m] --> B[End]\n"
        body = f'root = View([s, cap])\ns = Steps(d, [a])\nd = Diagram({json.dumps(leak)}, "Start.")\na = Step("look")\n' + CAP
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            prog, log = views_gate.gate(body, CTX)
        self.assertEqual(prog, CAPROOT)
        self.assertTrue(log[0].startswith("s:leak:"), log)

    def test_final_guard_diagram_raw_planted_faults(self):
        faults = [
            lambda sid, props, dj: f'{sid} = Diagram("flowchart TD", "alt", null, {dj})',
            lambda sid, props, dj: f'{sid} = Diagram("", "alt")',
        ]
        with mock.patch.dict(os.environ, {"FIG_DIAGRAM": "1"}):
            for fault in faults:
                with mock.patch.object(views_gate, "_diagram_stmt", fault):
                    prog, log = views_gate.gate(reply(FLOW_SRC, FLOW_ALT), CTX)
                self.assertIsNone(prog)
                self.assertIn("diagram:raw", log)
if __name__ == "__main__": unittest.main()
