"""TQ-66D1CA: the non-STEM (prose bank) leak gate is a typed decision call, not a longer string filter. A paraphrase leak (the right
option said back in other words: no letter, no number for LeakGuard/pick_line to see) is replaced by CLUCK_NUDGE when the decision
call says leak, and a decision timeout (or any error / unreadable verdict) also ends in the nudge (fail closed). The call is stubbed:
no network. Env CLUCK_LEAK_DECIDE gates it (off by default, the subject pass's precedent); tests/test_leak_gate.py pins the string
guard, which still runs underneath."""
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.SERVER_DIR)
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
from http_server import serve  # noqa: E402

PROSE = {"code": "T_PROSE", "type": "mc", "body": [{"type": "text", "md": "Why do people favour their own group when judging others?"}],
         "choices": [{"id": "a", "md": "the contact hypothesis"}, {"id": "b", "md": "basking in reflected glory"}, {"id": "c", "md": "social loafing"}],
         "correct": "b"}
FACTS = serve.leak_facts(PROSE)
# a paraphrase of the right option ("basking in reflected glory") with no option word, letter or number in it
PARAPHRASE = "Quack! Think about soaking up the shine of the group you belong to — that warm glow is the idea here.\n"
CLEAN = "Quack! Look at what each idea claims about groups, then test them one by one against the question.\n"


def decide_with(call):
    return lambda text: serve.decide_leak(text, serve.leak_answers(PROSE), call=call)


def deliver(parts, decide=None, reveal=False):
    return "".join(serve.v4_visible(iter(parts), reveal, FACTS, "T_PROSE", decide=decide))


class DecideGate(unittest.TestCase):
    def test_paraphrase_leak_replaced_by_nudge(self):
        self.assertIsNone(serve.leak_kind(PARAPHRASE, FACTS))   # the string guard sees nothing: this is the hole the row names
        seen = []
        out = deliver([PARAPHRASE], decide_with(lambda s: seen.append(s) or True))
        self.assertEqual(out, serve.CLUCK_NUDGE)
        self.assertIn("basking in reflected glory", seen[0])    # the decision saw the private answer...
        self.assertIn("soaking up the shine", seen[0])          # ...and the reply

    def test_decision_timeout_ends_in_nudge(self):
        def boom(_s):
            raise TimeoutError("decision call timed out")
        self.assertEqual(deliver([PARAPHRASE], decide_with(boom)), serve.CLUCK_NUDGE)

    def test_clean_reply_passes_unchanged(self):
        self.assertEqual(deliver([CLEAN], decide_with(lambda _s: False)), CLEAN)

    def test_unreadable_verdict_fails_closed(self):
        self.assertEqual(deliver([CLEAN], decide_with(lambda _s: "banana")), serve.CLUCK_NUDGE)

    def test_reveal_yes_never_consults_the_decision(self):
        self.assertEqual(deliver([PARAPHRASE], decide_with(lambda _s: True), reveal=True), PARAPHRASE)

    def test_verdict_shapes(self):
        self.assertTrue(serve._leak_verdict({"answers": {"leak": True}}))
        self.assertFalse(serve._leak_verdict({"choices": [{"message": {"content": "false"}}]}))
        self.assertTrue(serve._leak_verdict('{"leak": true}'))
        self.assertTrue(serve._leak_verdict("yes"))
        self.assertFalse(serve._leak_verdict("clean"))
        for bad in ("banana", None, {}, []):
            with self.assertRaises(ValueError):
                serve._leak_verdict(bad)

    def test_gate_scope(self):
        prof = {"prof": {"T_PROSE": {"format": "prose"}}}
        with mock.patch.object(serve, "_index", return_value=prof):
            self.assertIsNone(serve._leak_decide(PROSE, "sk-or"))                       # env off by default
            with mock.patch.dict(os.environ, {"CLUCK_LEAK_DECIDE": "1"}):
                self.assertIsNone(serve._leak_decide(PROSE, ""))                        # no key: string guard alone
                self.assertIsNotNone(serve._leak_decide(PROSE, "sk-or"))
        with mock.patch.object(serve, "_index", return_value={"prof": {}}), mock.patch.dict(os.environ, {"CLUCK_LEAK_DECIDE": "1"}):
            self.assertIsNone(serve._leak_decide(PROSE, "sk-or"))                       # a math bank: string guard alone

    def test_leak_answers_are_the_right_options_words(self):
        self.assertEqual(serve.leak_answers(PROSE), ["basking in reflected glory"])


if __name__ == "__main__":
    unittest.main()
