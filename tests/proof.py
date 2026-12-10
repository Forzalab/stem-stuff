"""TQ-66D1CA proof: the non-STEM (prose bank) leak gate is a typed decision call.
Run: PYTHONPATH=<pylibs with sympy> python3 tests/proof.py
Shows: (1) a paraphrase leak reply (no option word in it — the string guard sees nothing) is replaced by the nudge because the
decision call said leak; (2) a decision timeout also ends in the nudge (fail closed); (3) a clean reply the decision clears passes.
The decision call is stubbed here (no network, no key): serve.decide_leak / serve.v4_visible are the real code under test."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
from http_server import serve  # noqa: E402

PROSE = {"code": "T_PROSE", "type": "mc", "body": [{"type": "text", "md": "Why do people favour their own group when judging others?"}],
         "choices": [{"id": "a", "md": "the contact hypothesis"}, {"id": "b", "md": "basking in reflected glory"}, {"id": "c", "md": "social loafing"}],
         "correct": "b"}
FACTS = serve.leak_facts(PROSE)
PARAPHRASE = "Quack! Think about soaking up the shine of the group you belong to — that warm glow is the idea here.\n"
CLEAN = "Quack! Look at what each idea claims about groups, then test them one by one against the question.\n"


def run(reply, call, label):
    decide = lambda text: serve.decide_leak(text, serve.leak_answers(PROSE), call=call)  # noqa: E731
    out = "".join(serve.v4_visible(iter([reply]), False, FACTS, "T_PROSE", decide=decide))
    print(f"{label}: string_guard_leak={serve.leak_kind(reply, FACTS)} student_sees={out!r}")
    return out


out1 = run(PARAPHRASE, lambda _s: True, "1 paraphrase leak, decision says leak")
assert out1 == serve.CLUCK_NUDGE, out1


def boom(_s):
    raise TimeoutError("decision call timed out")


out2 = run(PARAPHRASE, boom, "2 paraphrase leak, decision times out")
assert out2 == serve.CLUCK_NUDGE, out2

out3 = run(CLEAN, lambda _s: False, "3 clean reply, decision clears it")
assert out3 == CLEAN, out3
print("PROOF OK: paraphrase leak -> nudge (decision), timeout -> nudge (fail closed), clean -> unchanged")
