"""Live figures (livefig.py + serve._cluck_stream / fig_ctx): one checked SCHEMA graph block per Claude reply, data only.
urllib is mocked: no network."""
import io
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.SERVER_DIR)
# serve keeps no tries file: the suite runs on the in-memory backend
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
from cluck_reply_checks import livefig  # noqa: E402
from http_server import serve  # noqa: E402

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "livefig.json")
with open(FIXTURE, encoding="utf-8") as f:
    FIX = json.load(f)
P = FIX["problem"]                    # a ramp-and-spring question shaped like BANK_P2X PHYS_MQC; the answer is k = 375
MSGS = [{"role": "system", "content": "BASE"}, {"role": "user", "content": "Q"}]


def ctx():
    return livefig.context(P["code"], P["body"][0]["md"], P["saccharine"]["key"], [375.0], subject="physics.mechanics")


def net_ctx(subject=None):
    n = FIX["network"]
    return livefig.context("CEQ", n["body"][0]["md"], "", [3.0], subject=subject or n["subject"], verts=livefig.vertices(n["body"]))


def fence(g):
    return "```fig\n" + json.dumps(g) + "\n```"


def colons(g):
    return ":::fig\n" + json.dumps(g) + "\n:::"         # Opus, Oct 18: the figure fenced with ::: instead of ```


DUCKS = ["Cluck", "Ann", "Bo", "Cy", "Dot", "Ed", "Flo", "Gus", "Hal", "Ivy"]    # the CEQ_PND coloring question: 10 ducks, its own figure
DUCK_EDGES = [("Ann", "Dot"), ("Ann", "Ed"), ("Ann", "Ivy"), ("Bo", "Cy"), ("Bo", "Dot"), ("Bo", "Hal"), ("Cluck", "Flo"), ("Cluck", "Hal"),
              ("Cluck", "Ivy"), ("Cy", "Gus"), ("Cy", "Ivy"), ("Dot", "Flo"), ("Ed", "Gus"), ("Ed", "Hal"), ("Flo", "Gus")]


def duck_net(nodes, alt="Some ducks."):
    return {"type": "graph", "kind": "network", "alt": alt, "nodes": nodes,
            "edges": [{"from": a, "to": b} for a, b in DUCK_EDGES if a in nodes and b in nodes]}


def serve_ctx_drawn(p):
    """what serve.fig_ctx tells the gate about the question's own graph (drawn)"""
    return serve.fig_ctx(p, "3").drawn


def duck_ctx():
    body = [{"type": "text", "md": "Every duck gets one snack flavor; feuding ducks differ."}, duck_net(DUCKS, "Ten ducks and their feuds.")]
    return livefig.context("CEQ_PND", body[0]["md"], "", [3.0], subject="cs", verts=livefig.vertices(body), drawn=True)


def sse_claude(pieces):
    ev = [{"type": "message_start", "message": {"usage": {"input_tokens": 10, "output_tokens": 1}}}]
    ev += [{"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": p}} for p in pieces]
    ev += [{"type": "message_delta", "usage": {"output_tokens": 5}}, {"type": "message_stop"}]
    return b"".join(f"data: {json.dumps(e)}\n\n".encode() for e in ev)


def sse_or(pieces):
    return b"".join(f"data: {json.dumps({'choices': [{'delta': {'content': p}}]})}\n\n".encode() for p in pieces) + b"data: [DONE]\n\n"


class Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


class Gate(unittest.TestCase):
    def test_every_valid_fixture_passes(self):
        for g in FIX["valid"]:
            self.assertEqual(livefig.check(g, ctx()), "subject" if g["kind"] == "bars" else None, g["kind"])   # bars: off in replies (Tony Nov 13)

    def test_every_bad_fixture_is_dropped_with_its_reason(self):
        for case in FIX["invalid"]:
            self.assertEqual((livefig.check(case["fig"], ctx()) or "").split(":")[0], case["why"], case["name"])

    def test_the_validator_reads_schema_md(self):
        s = livefig.schema()
        self.assertIn("kind_scene", s["$defs"])
        bad = dict(FIX["valid"][0], color="#ff0000")
        self.assertEqual(livefig.check(bad, ctx()), "schema")         # additionalProperties: false, from SCHEMA.md

    def test_missing_schema_fails_closed(self):
        with mock.patch.dict(livefig._schema, {"s": None}):
            self.assertEqual(livefig.check(FIX["valid"][0], ctx()), "no-schema")

    def test_the_unknown_in_another_unit_is_a_leak(self):
        c = livefig.context("X", "Run the sun for 2.0 us.", "bill = $2.33 \\times 10^{13}$ dollars = $\\boxed{23.3}$ trillion", [23.3])
        c.kinds = ("scene", "cartesian", "bars")                           # the leak rule itself (bars are off by default since Nov 13)
        bars = {"type": "graph", "kind": "bars", "alt": "Where the bill comes from.", "groups": [{"label": "bill", "bars": [{"label": "$", "value": 2.33}]}]}
        self.assertEqual(livefig.check(bars, c), "leak:value=2.33")     # live Haiku, Oct 17: the answer's mantissa as a bar

    def test_the_figure_matches_the_subject(self):
        net = next(c["fig"] for c in FIX["invalid"] if c["why"] == "subject")
        self.assertEqual(livefig.check(net, ctx()), "subject")                       # physics + network: dropped
        self.assertIsNone(livefig.check(FIX["valid"][0], ctx()))                     # physics + FBD: kept
        self.assertEqual(livefig.check(FIX["valid"][0], net_ctx("cs")), "subject")   # graph theory + scene: dropped
        self.assertIsNone(livefig.check(FIX["network"]["valid"], net_ctx()))
        self.assertEqual(livefig.check(FIX["network"]["wrong_labels"], net_ctx()), "vertex")   # not the question's A-D: dropped
        self.assertEqual(livefig.check(FIX["network"]["valid"], livefig.context("X", "", "", [])), "subject")   # no subject: no network

    def test_vertices_from_the_bank_figure_or_the_text(self):
        self.assertEqual(livefig.vertices(FIX["network"]["body"]), {"A", "B", "C", "D"})
        self.assertEqual(livefig.vertices([{"type": "graph", "kind": "network", "nodes": ["a", {"id": "b", "label": "$q$"}]}]), {"a", "b", "q"})

    def test_rule_names_the_allowed_kinds_with_an_example_each(self):
        r = livefig.rule(ctx())
        self.assertIn("ONLY these kinds: scene, cartesian.", r)
        self.assertNotIn('"kind":"network","alt"', r)
        r = livefig.rule(net_ctx())
        self.assertIn("ONLY these kinds: network.", r)
        self.assertIn("(A, B, C, D)", r)
        for k, ex in livefig.EXAMPLE.items():    # every example passes its own gate
            c = net_ctx() if k == "network" else livefig.context("X", "", "", [])
            c.verts = {"A", "B", "C"} if k == "network" else c.verts
            if k == "bars": c.kinds = ("scene", "cartesian", "bars")   # off by default (Nov 13); the example itself stays valid
            self.assertIsNone(livefig.check(json.loads(ex), c), k)

    def test_network_is_the_key_subgraph_only(self):
        c = duck_ctx()
        self.assertEqual(livefig.check(duck_net(DUCKS), c), "copy")                    # the whole 10-duck graph again: dropped
        self.assertEqual(livefig.check(duck_net(DUCKS[:7]), c), "big")                 # 7 nodes: more than the key part
        cycle = duck_net(["Ann", "Ed", "Gus", "Flo", "Dot"], "An odd cycle of five ducks.")   # Ann-Ed-Gus-Flo-Dot-Ann
        self.assertEqual(len(cycle["edges"]), 5)
        self.assertIsNone(livefig.check(cycle, c))                                      # the question's own labels, 5 nodes: kept
        self.assertIsNone(livefig.check(FIX["network"]["valid"], net_ctx()))            # no bank figure (verts from the text): all of them is fine

    def test_spanning_subgraph_is_not_a_copy(self):
        # W113: CEQ_P7K's MST (every vertex, 5 of the question's edges) was dropped as "copy"; drawn now carries the question graph's
        # edge count: every vertex with FEWER edges is a subgraph and goes out; the whole graph again is still a copy
        n = FIX["network"]
        body = n["body"] + [dict(n["valid"], alt="The bank's own cycle.")]
        c = livefig.context("CEQ", n["body"][0]["md"], "", [3.0], subject="discrete", verts=livefig.vertices(body), drawn=4)
        self.assertEqual(livefig.check(n["valid"], c), "copy")                          # all 4 edges: the same graph again
        tree = dict(n["valid"], alt="A spanning tree: three of the four edges.", edges=n["valid"]["edges"][:3])
        self.assertIsNone(livefig.check(tree, c))
        self.assertEqual(livefig.check(tree, livefig.context("CEQ", n["body"][0]["md"], "", [3.0], subject="discrete", verts=livefig.vertices(body), drawn=True)),
                         "copy", "drawn=True (no edge count) keeps the old rule")
        sp = {"code": "CEQ_T1", "type": "num", "body": body, "answer": "3", "saccharine": {"key": "3"}}
        self.assertEqual(serve_ctx_drawn(sp), 4, "serve passes the question graph's edge count")
        self.assertIsNone(livefig.check(FIX["valid"][0], ctx()))                        # physics untouched

    def test_rule_asks_for_the_key_subgraph(self):
        self.assertIn("never redraw it", livefig.rule(duck_ctx()))
        self.assertIn("Pick the few vertices that matter (an odd cycle, a path)", livefig.rule(duck_ctx()))
        self.assertNotIn("Pick the few", livefig.rule(net_ctx()))                        # 4 vertices: nothing to pick

    def test_given_answer_numbers(self):
        c = ctx()
        self.assertIn(375.0, c.answers)
        self.assertIn(2.5, c.givens)


class Geom(unittest.TestCase):
    """the geometry marks (right, dim, angle, circle): whitelisted in cartesian AND scene, checked like any mark"""
    def test_each_geometry_mark_passes_in_both_kinds(self):
        for g in FIX["geom"]["valid"]:
            self.assertEqual({m["mark"] for m in g["marks"]} >= set(livefig.GEOM), True, g["kind"])
            self.assertIsNone(livefig.check(g, ctx()), g["kind"])
        for k in ("cartesian", "scene"):
            self.assertTrue(set(livefig.GEOM) <= livefig.KINDS[k], k)

    def test_bad_geometry_marks_fail_with_their_reason(self):
        # DGATE1: canon drops a mark that still lacks its required label (e.g. the angle mark in real L1/run1/projectile);
        # the rest of this fixture stays valid and drawn. Every other bad geometry fixture keeps its original drop code.
        repaired = {"angle without its label": None}
        for case in FIX["geom"]["invalid"]:
            why = livefig.check(case["fig"], ctx())
            want = repaired.get(case["name"], case["why"])
            self.assertEqual(why.split(":")[0] if why and want is not None else why, want, case["name"])

    def test_the_heat_label_cap_is_gone_with_the_fig_curve(self):
        self.assertFalse(hasattr(livefig, "HEAT_LABELS"), "the stepper replaced the fig curve: no heat-only label cap")
        g = FIX["geom"]["valid"][0]
        heat = livefig.context("H1", "Ice warms to steam.", "", [999.0], subject="physics.mechanics", spec="heat")
        self.assertEqual(livefig.check(g, heat), livefig.check(g, livefig.context("H1", "Ice warms to steam.", "", [999.0], subject="physics.mechanics")))

    def test_geometry_labels_count_toward_the_cap(self):
        g = FIX["geom"]["valid"][0]
        self.assertEqual(livefig._labels(g), 2)                          # the angle and the dim label
        seven = next(c["fig"] for c in FIX["geom"]["invalid"] if c["why"] == "labels")
        self.assertEqual(livefig._labels(seven), 7)

    def test_dim_label_leak_names_the_field(self):
        leak = next(c["fig"] for c in FIX["geom"]["invalid"] if c["why"] == "leak")
        self.assertEqual(livefig.check(leak, ctx()), "leak:label=375")

    def test_rule_lists_the_geometry_marks(self):
        for m in ('right {"at"', 'dim {"from"', 'angle {"at"', 'circle {"c"'):
            self.assertIn(m, livefig.RULE)


class Stream(unittest.TestCase):
    def run_fence(self, pieces, c):
        g = livefig.Fence(c)
        out = "".join(g.feed(p) for p in pieces) + g.end()
        return out, g.log

    def test_fence_held_until_closed_and_sent_in_one_piece(self):
        text = "Gut idea.\n" + fence(FIX["valid"][0]) + "\nThen the math."
        pieces = [text[i:i + 7] for i in range(0, len(text), 7)]         # chunk edges everywhere, inside the backticks too
        g, seen = livefig.Fence(ctx()), []
        for p in pieces:
            seen.append(g.feed(p))
        seen.append(g.end())
        for s in seen:
            self.assertTrue("```fig" not in s or s.count("```") == 2, s)  # a fig only ever goes out whole
            self.assertNotIn('{"type"', s.replace(s[s.find("```fig"):s.rfind("```") + 3], "") if "```fig" in s else s)
        out = "".join(seen)
        self.assertIn("Gut idea.", out)
        self.assertIn("Then the math.", out)
        self.assertEqual(json.loads(out.split("```fig\n")[1].split("\n```")[0]), FIX["valid"][0])

    def test_invalid_dropped_text_kept(self):
        out, log = self.run_fence(["A.\n", fence(FIX["invalid"][0]["fig"]), "\nB."], ctx())
        self.assertNotIn("```", out)
        self.assertIn("A.", out)
        self.assertIn("B.", out)
        self.assertEqual([x.split(":")[0] for x in log], [FIX["invalid"][0]["why"]])

    def test_leak_dropped(self):
        leak = next(c for c in FIX["invalid"] if c["why"] == "leak")
        out, log = self.run_fence([fence(leak["fig"])], ctx())
        self.assertNotIn("375", out)
        self.assertEqual(log, ["leak:text=375"])

    def test_two_figures_at_most(self):
        # todo 113 (Tony Oct 28: "may mix 2"): two visuals per reply; a third is dropped
        ok = [g for g in FIX["valid"] if g["kind"] in ("scene", "cartesian")]
        out, log = self.run_fence([fence(ok[0]), "x", fence(ok[1]), "y", fence(ok[0])], ctx())
        self.assertEqual(out.count("```fig"), 2)
        self.assertEqual(log, ["ok", "ok", "second"])
        self.assertEqual(livefig.FIGS_MAX, 2)

    def test_answer_rescaled_to_a_given_is_not_hidden(self):
        # W113: CPA's answer 10 was also hidden as 1.0 (the power-of-ten form), so a loop-trace table that wrote the code's own
        # "i = 1" was dropped as a leak; a rescaled value the question shows is not the answer. 10 itself stays hidden.
        c = livefig.context("CPA", "for (int i = 1; i < n; i++) { s += i; } What does sumTo(5) return?", "", [10.0])
        self.assertIn(10.0, c.answers)
        self.assertNotIn(1.0, c.answers)
        c = livefig.context("X", "A rod hangs from two strings.", "", [23.3])
        self.assertIn(2.33, [round(a, 2) for a in c.answers], "a rescale the question does not show stays hidden")

    def test_unclosed_fence_never_shows(self):
        out, log = self.run_fence(["Hi.\n```fig\n{\"type\": \"graph\", \"kind\""], ctx())
        self.assertEqual(out.strip(), "Hi.")
        self.assertEqual(log, ["unclosed"])

    def test_off_strips(self):
        out, log = self.run_fence(["A ", fence(FIX["valid"][0]), " B"], None)
        self.assertNotIn("```", out)
        self.assertEqual(log, ["off"])

    def test_colon_fence_is_a_fence(self):
        text = "Forces:\n" + colons(FIX["valid"][0]) + "\nThen the math."
        for n in (1, 2, 3, 7, len(text)):                              # chunk edges inside the ::: too
            out, log = self.run_fence([text[i:i + n] for i in range(0, len(text), n)], ctx())
            self.assertEqual(log, ["ok"], n)
            self.assertNotIn(":::", out)
            self.assertEqual(out.count("```fig\n"), 1)
            self.assertEqual(json.loads(out.split("```fig\n")[1].split("\n```")[0]), FIX["valid"][0])
            self.assertIn("Forces:", out)
            self.assertIn("Then the math.", out)

    def test_bad_colon_fence_dropped_no_raw_json(self):
        for body in (colons(FIX["invalid"][0]["fig"]), ":::json\n{\"type\": \"graph\"\n:::", ":::\n" + json.dumps(FIX["valid"][0])):
            out, log = self.run_fence(["A.\n", body[:5], body[5:], "\nB."], ctx())
            self.assertNotIn('"type"', out)
            self.assertNotIn(":::", out)
            self.assertIn("A.", out)
            self.assertTrue(log and log[0] != "ok", log)

    def test_colons_mid_line_pass(self):
        out, log = self.run_fence(["ratio a:", ":", "::b\n", "\n:", ": x"], ctx())
        self.assertEqual(out, "ratio a::::b\n\n:: x")
        self.assertEqual(log, [])

    def test_lone_backticks_pass(self):
        out, _ = self.run_fence(["a `b", "` c", "``"], ctx())
        self.assertEqual(out, "a `b` c``")


class Pipe(unittest.TestCase):
    def setUp(self):
        self.reply = ["POOF.\n", "Gut.\n", fence(FIX["valid"][0]), "\nDone."]
        self.sent = []
        self.env = mock.patch.dict(os.environ, {"CLAUDE_API": "test-key"})
        self.env.start()
        os.environ.pop("CLUCK_LIVE_FIGS", None)
        for p in (mock.patch.object(serve, "KV", (None, None)), mock.patch("urllib.request.urlopen", side_effect=self.fake)):
            p.start()
            self.addCleanup(p.stop)
        serve._claude_spent.clear()
        serve._last_err.clear()                 # a billing error in an earlier test would start the Claude cooldown

    def tearDown(self):
        self.env.stop()

    def fake(self, req, timeout=None):
        body = json.loads(req.data)
        self.sent.append((req.full_url, body))
        if "anthropic" in req.full_url:
            return Resp(sse_claude(self.reply))
        return Resp(sse_or(self.reply))

    def test_claude_path_gets_the_rule_and_shows_the_figure(self):
        out = "".join(serve._cluck_stream(MSGS, "k", 450, ctx()))
        self.assertIn("FIGURE (", json.dumps(self.sent[0][1]["system"]))
        self.assertEqual(self.sent[0][1]["max_tokens"], serve.claude_params(serve.CLAUDE_MODEL, 450 + serve.FIG_TOKENS)["max_tokens"])   # the model's own room (same fix as #164)
        self.assertEqual(out.count("```fig\n"), 1)

    def test_kill_switch(self):
        os.environ["CLUCK_LIVE_FIGS"] = "0"
        out = "".join(serve._cluck_stream(MSGS, "k", 450, ctx()))
        self.assertNotIn("FIGURE", json.dumps(self.sent[0][1]["system"]))
        self.assertNotIn("```", out)
        self.assertIsNone(serve.fig_ctx(P, "a"))

    def test_openrouter_path_has_no_rule_and_strips(self):
        os.environ.pop("CLAUDE_API")
        out = "".join(serve._cluck_stream(MSGS, "k", 450, ctx()))
        self.assertTrue(all("anthropic" not in u for u, _ in self.sent))
        self.assertTrue(all("FIGURE" not in json.dumps(b) for _, b in self.sent))
        self.assertNotIn("```", out)
        self.assertIn("Done.", out)

    def test_fig_ctx_from_a_problem(self):
        c = serve.fig_ctx(P, "b")
        self.assertIn(375.0, c.answers)                               # the correct choice's value: the hidden unknown
        self.assertIn(0.35, c.givens)

    def test_chat_history_drops_the_figure(self):
        self.assertEqual(livefig.strip("A.\n" + fence(FIX["valid"][0]) + "\nB."), "A.\nB.")
        self.assertEqual(livefig.strip("A.\n" + colons(FIX["valid"][0]) + "\nB."), "A.\nB.")


class Contact(unittest.TestCase):
    """I-INC-1/2, I-FORCE-1/2/3 (fable audit 2026-10-29 U1): livefig.fix is graph.js fix() in Python; check() reports its findings as
    warnings (contact / anchor / direction) and the figure goes out fixed, never dropped for them"""
    CASES = FIX["contact"]["cases"]

    def close(self, a, b, at):
        if isinstance(b, (int, float)) and not isinstance(b, bool):
            self.assertLessEqual(abs(a - b), 1e-6, at)
        elif isinstance(b, dict):
            self.assertEqual(sorted(a), sorted(b), at)
            for k in b:
                self.close(a[k], b[k], f"{at}.{k}")
        elif isinstance(b, list):
            self.assertEqual(len(a), len(b), at)
            for i, (x, y) in enumerate(zip(a, b)):
                self.close(x, y, f"{at}[{i}]")
        else:
            self.assertEqual(a, b, at)

    def test_same_numbers_as_graph_js(self):
        for c in self.CASES:                      # want = graph.js Graph.fix output (tests/livefig.test.mjs checks JS against it too)
            marks, codes = livefig.fix(c["fig"]["marks"])
            self.close(marks, c["want"], c["name"])
            self.assertEqual(codes, c["codes"], c["name"])

    def test_planted_cases_report_contact_and_anchor(self):
        for c in self.CASES:
            warn = []
            self.assertIsNone(livefig.check(c["fig"], ctx(), warn), c["name"])     # never dropped for what the renderer fixes
            self.assertEqual(warn, c["codes"], c["name"])
        sunk = self.CASES[0]["fig"]
        self.assertEqual(sunk["marks"][1]["at"], [0, 0.9], "check() leaves the caller's figure alone")
        self.assertIn("anchor", next(c["codes"] for c in self.CASES if "anchor" in c["codes"]))

    def test_the_resting_fixtures_and_the_prompt_example_have_no_finding(self):
        ex = json.loads(livefig.EXAMPLE["scene"])
        for g in (FIX["valid"][0], FIX["geom"]["valid"][1], ex):
            self.assertEqual(livefig.fix(g["marks"])[1], [], g["alt"])
        self.assertEqual(ex["marks"][1]["at"], [0, 1.443])
        for c in FIX["invalid"]:                  # the 8 clones of valid[0] rest too
            if isinstance(c["fig"], dict) and c["fig"].get("kind") == "scene":
                self.assertNotIn([0, 0.9], [m.get("at") for m in c["fig"].get("marks", []) if isinstance(m, dict)], c["name"])

    def test_friction_repair_never_turns_against_the_named_direction(self):
        # BUG-FRIC: friction drawn at 150 deg on a ramp rising to the right (up-ramp = 30 deg) while the
        # text says friction acts up the ramp; the old nearest-axis snap turned it to 210 deg (down-ramp)
        marks = [
            {"mark": "incline", "at": [-2, -0.3], "base": 4, "angle": 30},
            {"mark": "body", "at": [0, 1.143], "shape": "box", "w": 0.8, "h": 0.5, "angle": 30},
            {"mark": "force", "at": [0, 1.143], "angle": 270, "len": 1.4, "label": "$mg$"},
            {"mark": "force", "at": [0, 1.143], "angle": 120, "len": 1.2, "label": "$F_N$"},
            {"mark": "force", "at": [0, 1.143], "angle": 150, "len": 0.8, "label": "$f_k$"},
        ]
        def dir_of(ms, label):
            m = next(x for x in ms if x.get("label") == label)
            return (m["angle"] + m.get("frame", 0)) % 360
        g = {"type": "graph", "kind": "scene",
             "alt": "Box on a ramp rising to the right at 30 degrees. Kinetic friction points up the ramp.",
             "marks": json.loads(json.dumps(marks))}
        fixed = livefig.fixed(g)["marks"]
        self.assertAlmostEqual(dir_of(fixed, "$f_k$"), 30, msg="friction turned down the ramp against the alt text")
        self.assertAlmostEqual(dir_of(fixed, "$mg$"), 270)
        self.assertAlmostEqual(dir_of(fixed, "$F_N$"), 120)
        g2 = dict(g, alt="Forces on the block.")       # neutral alt: only the streamed prose names the direction
        out = livefig.Fence(ctx()).feed("Friction acts up the ramp.\n" + fence(g2))
        sent = json.loads(out.split("```fig\n")[1].split("\n```")[0])
        self.assertAlmostEqual(dir_of(sent["marks"], "$f_k$"), 30, msg="friction turned down the ramp against the reply text")
        up, _ = livefig.fix(json.loads(json.dumps(marks)), "Friction acts up the ramp.")
        self.assertAlmostEqual(dir_of(up, "$f_k$"), 30)
        down, _ = livefig.fix(json.loads(json.dumps(marks)), "Friction acts down the ramp.")
        self.assertAlmostEqual(dir_of(down, "$f_k$"), 210)
        plain, _ = livefig.fix(json.loads(json.dumps(marks)))
        self.assertAlmostEqual(dir_of(plain, "$f_k$"), 210, msg="no text named a direction: nearest-axis snap (graph.js conformance)")

    def test_fence_sends_the_fixed_figure_and_logs_the_codes(self):
        sunk = self.CASES[0]
        g = livefig.Fence(ctx())
        out = g.feed("Forces on the block:\n" + fence(sunk["fig"]) + "\nTry once more.") + g.end()
        self.assertEqual(g.log, ["ok:contact"])
        sent = json.loads(out.split("```fig\n")[1].split("\n```")[0])
        self.close(sent["marks"], sunk["want"], "sent")
        self.assertEqual(livefig.fix(sent["marks"])[1], [], "what goes out has no finding left")


class CanonSamples(unittest.TestCase):
    """DGATE1 stage 1: one hand-made sample per schema-reject shape in rejects.tsv (FACT 2)."""
    def net(self, verts, answers=()):
        return livefig.Ctx("CEQ", set(range(0, 11)), list(answers), kinds=("network",), verts=set(verts))

    def test_edge_display_text_is_repaired_to_ids(self):
        g = {"type": "graph", "kind": "network", "alt": "A path between two labelled vertices.",
             "nodes": [{"id": "n1", "label": "Node 1"}, {"id": "n2", "label": "Node 2"}],
             "edges": [{"from": "Node 1", "to": "Node 2"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("id", notes)
        self.assertEqual(g2["edges"], [{"from": "n1", "to": "n2"}])
        self.assertIsNone(livefig.check(g, self.net({"Node 1", "Node 2"})))

    def test_empty_axis_labels_are_removed(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A line on the axes.",
             "x": {"min": 0, "max": 2, "label": ""}, "y": {"min": 0, "max": 2, "label": ""},
             "marks": [{"mark": "fn", "y": "x"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("text", notes)
        self.assertNotIn("label", g2["x"])
        self.assertNotIn("label", g2["y"])
        self.assertIsNone(livefig.check(g, ctx()))

    def test_bad_node_ids_become_safe_ids_with_labels(self):
        g = {"type": "graph", "kind": "network", "alt": "Two labelled vertices.",
             "nodes": [{"id": "Node(1)", "label": "Node(1)"}, {"id": 2, "label": "Node 2"}],
             "edges": [{"from": "Node(1)", "to": 2}]}
        g2, notes = livefig.canon(g)
        self.assertIn("id", notes)
        self.assertEqual([x["id"] for x in g2["nodes"]], ["Node_1", "n2"])
        self.assertEqual([x["label"] for x in g2["nodes"]], ["Node(1)", "Node 2"])
        self.assertEqual(g2["edges"], [{"from": "Node_1", "to": "n2"}])
        self.assertIsNone(livefig.check(g, self.net({"Node(1)", "Node 2"})))

    def test_marks_without_from_take_one_stored_vector_form(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "Two vectors drawn from the origin.",
             "x": {"min": -1, "max": 3}, "y": {"min": -1, "max": 3},
             "marks": [{"mark": "seg", "at": [0, 0], "to": [2, 0]},
                       {"mark": "arrow", "at": [0, 0], "angle": 90, "len": 2}]}
        g2, notes = livefig.canon(g)
        self.assertIn("vector", notes)
        self.assertEqual(g2["marks"][0]["from"], [0, 0])
        self.assertEqual(g2["marks"][0]["to"], [2, 0])
        self.assertEqual(g2["marks"][1]["from"], [0, 0])
        self.assertAlmostEqual(g2["marks"][1]["to"][0], 0, places=9)
        self.assertAlmostEqual(g2["marks"][1]["to"][1], 2, places=9)
        self.assertIsNone(livefig.check(g, ctx()))

    def test_missing_edges_means_empty_list(self):
        g = {"type": "graph", "kind": "network", "alt": "Two vertices with no edges.", "nodes": ["A", "B"]}
        g2, notes = livefig.canon(g)
        self.assertIn("list", notes)
        self.assertEqual(g2["edges"], [])
        self.assertIsNone(livefig.check(g, self.net({"A", "B"})))

    def test_unknown_property_on_mark_is_dropped(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A diagonal segment.",
             "x": {"min": 0, "max": 2}, "y": {"min": 0, "max": 2},
             "marks": [{"mark": "seg", "from": [0, 0], "to": [1, 1], "tone": "c2"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("key", notes)
        self.assertNotIn("tone", g2["marks"][0])
        self.assertIsNone(livefig.check(g, ctx()))

    def test_missing_alt_gets_a_generic_description(self):
        g = {"type": "graph", "kind": "cartesian",
             "x": {"min": 0, "max": 1}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "point", "at": [0, 0]}]}
        g2, notes = livefig.canon(g)
        self.assertIn("alt", notes)
        self.assertIsInstance(g2["alt"], str)
        self.assertGreaterEqual(len(g2["alt"]), 10)
        self.assertIsNone(livefig.check(g, ctx()))

    def test_empty_edge_w_is_absent(self):
        g = {"type": "graph", "kind": "network", "alt": "A weighted edge with no weight.", "nodes": ["A", "B"],
             "edges": [{"from": "A", "to": "B", "w": ""}]}
        g2, notes = livefig.canon(g)
        self.assertIn("text", notes)
        self.assertNotIn("w", g2["edges"][0])
        self.assertIsNone(livefig.check(g, self.net({"A", "B"})))

    def test_control_character_is_read_back_as_backslash_letter(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A labelled point on the axes.",
             "x": {"min": 0, "max": 1, "label": "$\theta$"}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "point", "at": [0, 0]}]}
        g2, notes = livefig.canon(g)
        self.assertIn("control", notes)
        self.assertEqual(g2["x"]["label"], "$\\theta$")
        self.assertIsNone(livefig.check(g, ctx()))


class CanonReal(unittest.TestCase):
    """DGATE1 stage 1: the three real r2b replies from FACT 1 (fence bodies copied verbatim from raw-model.txt)."""
    ASK_PROJ = "A ball is launched at 20 m/s at 60 degrees. Draw the path, mark the max height and the range, and show the velocity components at launch and at the top."
    ASK_VEC = "Draw a 50 N force at 37 degrees above the +x axis and show its x and y components."
    L1_RUN1 = '{"type":"graph","kind":"cartesian","alt":"A ball\'s curved path from launch to landing, with the launch velocity split into a flat part and a tall part, and the sideways part kept at the top.","x":{"min":-1,"max":6,"label":"$x$"},"y":{"min":-1,"max":4,"label":"$y$"},"marks":[{"mark":"poly","pts":[[0,0],[1,1.5],[2,2],[3,1.5],[4,0]]},{"mark":"arrow","from":[0,0],"to":[1,1.732],"label":"$v_0 = 20$ m/s"},{"mark":"seg","from":[0,0],"to":[1,0],"dash":true,"label":"$v_x$"},{"mark":"seg","from":[1,0],"to":[1,1.732],"dash":true,"label":"$v_y$"},{"mark":"angle","at":[0,0],"from":[1,0],"to":[1,1.732]},{"mark":"arrow","from":[2,2],"to":[3,2],"label":"$v_x$"},{"mark":"dim","from":[0,0],"to":[4,0],"label":"$R = ?$"},{"mark":"dim","from":[2,0],"to":[2,2],"label":"$h = ?$"}]}'
    L1_RUN2 = '{"type":"graph","kind":"scene","alt":"A 50 N arrow starting at the origin, 37 degrees above the +x axis, with dashed horizontal and vertical component legs.","marks":[{"mark":"surface","from":[-1,0],"to":[4.5,0]},{"mark":"body","at":[0,0],"shape":"dot","r":0.1},{"mark":"force","at":[0,0],"angle":37,"len":4,"label":"$F = 50$ N"},{"mark":"seg","from":[0,0],"to":[3.194,0],"dash":true,"label":"$F_x$"},{"mark":"seg","from":[3.194,0],"to":[3.194,2.407],"dash":true,"label":"$F_y$","tone":"c2"},{"mark":"right","at":[3.194,0],"from":[0,0],"to":[3.194,2.407]},{"mark":"angle","at":[0,0],"from":[1,0],"to":[3.194,2.407],"label":"$37^\\\\circ$"}]}'
    L2_RUN4 = '{"type":"graph","kind":"cartesian","alt":"A ball\'s curved path from launch to landing, with the launch velocity split into a sideways part and an up part.","x":{"min":0,"max":5.5,"label":"$x$"},"y":{"min":0,"max":2.6,"label":"$y$"},"marks":[{"mark":"poly","pts":[[0,0],[0.6,1.0],[1.3,1.6],[2.0,1.9],[2.5,2.0],[3.0,1.9],[3.7,1.6],[4.4,1.0],[5,0]],"color":"c1"},{"mark":"arrow","from":[0,0],"to":[0.6,1.04],"label":"$v$ = 20 m/s","color":"c2"},{"mark":"arrow","from":[0,0],"to":[0.7,0],"label":"$v_x$","dash":true},{"mark":"arrow","from":[0,0],"to":[0,1.1],"label":"$v_y$","dash":true},{"mark":"angle","at":[0,0],"from":[5,0],"to":[0.6,1.04],"label":"$60^\\circ$"},{"mark":"point","at":[2.5,2.0],"label":"$h = ?$"},{"mark":"dim","from":[0,0],"to":[5,0],"label":"$R = ?$","side":"r"}]}'

    def ask_ctx(self, ask):
        return livefig.context("PHYS_DRW1", ask, "", [], subject="physics.mechanics")

    def test_l1_run1_projectile_schema_repaired_then_existing_labels_cap(self):
        g = json.loads(self.L1_RUN1)
        g2, notes = livefig.canon(g)
        self.assertIn("mark", notes)
        self.assertEqual(len(g2["marks"]), len(g["marks"]) - 1)
        self.assertEqual(livefig.check(g, self.ask_ctx(self.ASK_PROJ)), "labels")

    def test_l1_run2_vec_components_unknown_tone_dropped_and_shown(self):
        g = json.loads(self.L1_RUN2)
        g2, notes = livefig.canon(g)
        self.assertIn("key", notes)
        self.assertNotIn("tone", next(m for m in g2["marks"] if m.get("label") == "$F_y$"))
        self.assertIsNone(livefig.check(g, self.ask_ctx(self.ASK_VEC)))
        f = livefig.Fence(self.ask_ctx(self.ASK_VEC))
        out = f.feed("Components:\n" + fence(g) + "\nDone.") + f.end()
        self.assertEqual(out.count("```fig\n"), 1)
        sent = json.loads(out.split("```fig\n")[1].split("\n```")[0])
        self.assertNotIn("tone", next(m for m in sent["marks"] if m.get("label") == "$F_y$"))
        self.assertIn("canon:key", f.log)

    def test_l2_run4_projectile_one_bad_backslash_is_salvaged_then_labels(self):
        self.assertIsInstance(livefig.parse(self.L2_RUN4), dict)
        c = self.ask_ctx(self.ASK_PROJ)
        self.assertEqual(livefig.check(json.loads(self.L1_RUN1), c), "labels")
        f = livefig.Fence(c)
        out = f.feed("Path:\n```fig\n" + self.L2_RUN4 + "\n```\n") + f.end()
        self.assertNotIn("```fig", out)
        self.assertIn("canon:escape", f.log)
        self.assertEqual(f.log[-1], "labels")


class CanonHostile(unittest.TestCase):
    """DGATE1 stage 1: hostile samples stay dropped after canon, with a code."""
    def net(self, verts, answers):
        return livefig.Ctx("CEQ", set(range(0, 11)), list(answers), kinds=("network",), verts=set(verts))

    def test_hidden_answer_in_id_becomes_label_and_leaks(self):
        g = {"type": "graph", "kind": "network", "alt": "A single vertex.", "nodes": [375], "edges": []}
        g2, notes = livefig.canon(g)
        self.assertIn("id", notes)
        self.assertEqual(livefig.check(g, self.net({"375"}, [375.0])), "leak:label=375")

    def test_hidden_answer_in_axis_label_leaks(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A line with a labelled axis.",
             "x": {"min": 0, "max": 1, "label": "$k = 375$"}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "fn", "y": "x"}]}
        self.assertEqual(livefig.check(g, ctx()), "leak:label=375")

    def test_hidden_answer_in_unknown_field_is_not_laundered(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A line with a stray field.",
             "x": {"min": 0, "max": 1}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "fn", "y": "x", "secret": "k = 375"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("key", notes)
        self.assertEqual(livefig.check(g, ctx()), "leak:unknown=375")

    def test_hidden_answer_in_vector_start_angle_length_leaks(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "An arrow of the unknown length.",
             "x": {"min": 0, "max": 400}, "y": {"min": 0, "max": 400},
             "marks": [{"mark": "arrow", "at": [0, 0], "angle": 0, "len": 375, "label": "$v$"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("vector", notes)
        self.assertEqual(livefig.check(g, ctx()), "leak:len=375")

    def test_huge_number_is_dropped(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A point far outside the plot.",
             "x": {"min": 0, "max": 1}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "point", "at": [1e9, 0]}]}
        self.assertEqual(livefig.check(g, ctx()), "number")

    def test_two_ids_becoming_equal_are_dropped_not_merged(self):
        g = {"type": "graph", "kind": "network", "alt": "Two vertices that collide.",
             "nodes": ["Node 1", "Node-1"], "edges": [{"from": "Node 1", "to": "Node-1"}]}
        g2, notes = livefig.canon(g)
        self.assertEqual([x["id"] for x in g2["nodes"]], ["Node_1", "Node_1"])
        self.assertEqual(livefig.check(g, self.net({"Node 1", "Node-1"}, [])), "network")

    def test_bad_expression_is_dropped(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A dangerous expression on the axes.",
             "x": {"min": 0, "max": 1}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "fn", "y": "x; 1"}]}
        self.assertEqual(livefig.check(g, ctx()), "expr")


class CanonReview(unittest.TestCase):
    """DGATE1 review repairs: bad numbers are dropped as number (never exception), guard returns error, control chars only for known TeX."""
    def test_huge_number_in_dropped_field_is_number_without_exception(self):
        g = {"type": "graph", "kind": "network", "alt": "Two vertices joined by an edge.",
             "nodes": ["A", "B"], "edges": [{"from": "A", "to": "B", "x": 10 ** 400}]}
        c = livefig.Ctx("CEQ", set(range(0, 11)), [], kinds=("network",), verts={"A", "B"})
        self.assertEqual(livefig.check(g, c), "number")
        f = livefig.Fence(c)
        out = f.feed(fence(g)) + f.end()
        self.assertNotIn("```fig", out)
        self.assertEqual(f.log[-1], "number")
        with mock.patch.dict(os.environ, {"CLUCK_CANON": "0"}):
            self.assertEqual(livefig.check(g, c), "schema")

    def test_nonfinite_scene_number_is_number_before_prepass(self):
        c = livefig.Ctx("PHYS", set(range(0, 11)), [], kinds=("scene",))
        for bad in (float("inf"), float("nan")):
            g = {"type": "graph", "kind": "scene", "alt": "A body with an angle and one bad mark.",
                 "marks": [{"mark": "body", "at": [0, 0], "shape": "box", "w": 1, "h": 1, "angle": bad}, 7]}
            self.assertEqual(livefig.check(g, c), "number")
        raw = '{"type":"graph","kind":"scene","alt":"A body with an infinite angle.","marks":[{"mark":"body","at":[0,0],"shape":"box","w":1,"h":1,"angle":Infinity},7]}'
        f = livefig.Fence(c)
        out = f.feed("Body:\n```fig\n" + raw + "\n```\n") + f.end()
        self.assertNotIn("```fig", out)
        self.assertEqual(f.log[-1], "number")

    def test_exception_guard_drops_with_error_and_fence_never_raises(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "A point on the axes.",
             "x": {"min": 0, "max": 1}, "y": {"min": 0, "max": 1},
             "marks": [{"mark": "point", "at": [0, 0]}]}
        with mock.patch.object(livefig, "_check_canon", side_effect=RuntimeError("boom")):
            self.assertEqual(livefig.check(g, ctx()), "error")
            f = livefig.Fence(ctx())
            out = f.feed("Hi:\n" + fence(g) + "\nBye.") + f.end()
        self.assertNotIn("```fig", out)
        self.assertEqual(f.log[-1], "error")

    def test_control_character_only_becomes_known_tex_command(self):
        known = [("\t" + "heta", "\\theta"), ("\t" + "au", "\\tau"), ("\t" + "imes", "\\times"),
                 ("\t" + "ext", "\\text"), ("\t" + "o", "\\to"), ("\n" + "eq", "\\neq"),
                 ("\n" + "abla", "\\nabla"), ("\n" + "u", "\\nu"), ("\n" + "e", "\\ne"),
                 ("\x0c" + "rac", "\\frac"), ("\x0c" + "orall", "\\forall"),
                 ("\x08" + "eta", "\\beta"), ("\x08" + "ar", "\\bar"), ("\x08" + "inom", "\\binom"),
                 ("\r" + "ho", "\\rho"), ("\r" + "ight", "\\right"), ("\r" + "m", "\\rm")]
        unchanged = ["a\nb", "a\tb", "a\x01b"]
        for raw, want in known + [(x, x) for x in unchanged]:
            got, changed = livefig._ctrl_fix(raw)
            self.assertEqual(got, want, repr(raw))
            self.assertEqual(changed, got != raw, repr(raw))
        g = {"type": "graph", "kind": "cartesian",
             "alt": "Plain a\nb and a\tb line breaks stay byte-equal.",
             "x": {"min": 0, "max": 1, "label": "a\nb"},
             "y": {"min": 0, "max": 1, "label": "a\tb"},
             "marks": [{"mark": "point", "at": [0, 0], "label": "$" + "\t" + "heta$"}]}
        g2, notes = livefig.canon(g)
        self.assertIn("control", notes)
        self.assertEqual(g2["alt"], g["alt"])
        self.assertEqual(g2["x"]["label"], "a\nb")
        self.assertEqual(g2["y"]["label"], "a\tb")
        self.assertEqual(g2["marks"][0]["label"], "$\\theta$")
        self.assertIsNone(livefig.check(g, ctx()))


class CanonSwitch(unittest.TestCase):
    def test_one_switch_turns_repair_off_and_restores_old_gate(self):
        g = {"type": "graph", "kind": "network", "alt": "Two vertices with no edges.", "nodes": ["A", "B"]}
        c = livefig.Ctx("CEQ", set(range(0, 11)), [], kinds=("network",), verts={"A", "B"})
        self.assertIsNone(livefig.check(g, c))
        with mock.patch.dict(os.environ, {"CLUCK_CANON": "0"}):
            g2, notes = livefig.canon(g)
            self.assertEqual(notes, [])
            self.assertEqual(g2, g)
            self.assertEqual(livefig.check(g, c), "schema")
            self.assertIsNone(livefig.parse(CanonReal.L2_RUN4))
        with mock.patch.dict(os.environ, {"CLUCK_CANON": "1"}):
            self.assertIsNone(livefig.check(g, c))
            self.assertIsInstance(livefig.parse(CanonReal.L2_RUN4), dict)


class CanonFence(unittest.TestCase):
    def test_repaired_figure_is_shown_and_log_has_kinds_only(self):
        g = {"type": "graph", "kind": "cartesian", "alt": "An arrow with a start, angle and length.",
             "x": {"min": 0, "max": 3}, "y": {"min": 0, "max": 3},
             "marks": [{"mark": "arrow", "at": [0, 0], "angle": 0, "len": 2}]}
        f = livefig.Fence(ctx())
        out = f.feed("Vector:\n" + fence(g) + "\nDone.") + f.end()
        self.assertEqual(out.count("```fig\n"), 1)
        sent = json.loads(out.split("```fig\n")[1].split("\n```")[0])
        self.assertEqual(sent["marks"][0]["from"], [0, 0])
        self.assertAlmostEqual(sent["marks"][0]["to"][0], 2, places=9)
        self.assertAlmostEqual(sent["marks"][0]["to"][1], 0, places=9)
        self.assertEqual(f.log, ["canon:vector", "ok"])
        self.assertNotIn("angle", ",".join(f.log))
        self.assertNotIn("len", ",".join(f.log))

    def test_valid_fixtures_are_byte_equal_after_canon(self):
        figs = (FIX["valid"] + [c["fig"] for c in FIX["contact"]["cases"]] + FIX["geom"]["valid"]
                + [FIX["network"]["valid"]])
        for g in figs:
            before = json.dumps(g, ensure_ascii=False, separators=(",", ":"))
            g2, notes = livefig.canon(g)
            self.assertEqual(json.dumps(g2, ensure_ascii=False, separators=(",", ":")), before)
            self.assertEqual(notes, [])


class Bundle(unittest.TestCase):
    def test_vercel_function_carries_the_gate(self):
        inc = paths.bundle()
        self.assertIn("server/cluck_reply_checks/livefig.py", inc)
        with open(os.path.join(paths.REPO, "vercel.json"), encoding="utf-8") as f:
            raw = json.load(f)["functions"]["api/index.py"]["includeFiles"]
        self.assertLessEqual(len(raw), 256)   # Vercel rejects the deploy above 256 chars (ship run 107)
        self.assertIn("SCHEMA.md", inc)


if __name__ == "__main__":
    unittest.main()
