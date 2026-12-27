#!/usr/bin/env python3
"""The error finder's bench (row TQ-C911CE; spec sections G6, G8, E8, F5): 80 made-up answers, 2 models, 588 calls.
The groups are the table of H2.
  python3 tools/benchmarks/finder_bench.py                  DRY RUN: a fake model, no key, no network, nothing spent
  python3 tools/benchmarks/finder_bench.py --really-spend   the paid run (needs OPENROUTER_API_KEY and CLAUDE_API); hard stop at $1.00
480 finder calls (80 answers x 3 runs x 2 models) + 72 with no `secret` field (12 of the 18 missing-idea answers) + 36 grader (the 12 "right by
another way" answers through proof_judge). The planned cost is printed before the first call; a price the repo does not name = it refuses."""
import argparse
import io
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "server"))
from http_server import serve  # noqa: E402
from answer_grading import finder  # noqa: E402

MODELS = ("deepseek/deepseek-v4.1-flash", "claude-haiku-5-5")
STOP_USD = 1.00
TIMEOUT = 20                                   # s; the table says how many replies came within 4 s
_OR_POST = serve._or_post                      # the real one, kept: the grader arm replaces serve._or_post while it runs


class BudgetStop(BaseException):
    """not an Exception: proof_judge's own `except Exception` must not swallow it"""


def load():
    with open(os.path.join(HERE, "finder_answers.json"), encoding="utf-8") as f:
        return json.load(f)


def counts(data):
    out = {}
    for a in data["answers"]:
        out[a["kind"]] = out.get(a["kind"], 0) + 1
    return out


def groups(data):
    """{line of the H2 table: how many answers}; "clean" holds the right-by-another-way ones too"""
    of = [(a["kind"], len(a["expect"])) for a in data["answers"]]
    return {"clean (right by another way + right)": sum(k in ("clean", "other_way") for k, _ in of),
            "only missing an idea": sum(k == "missing" for k, _ in of),
            **{f"{n} false piece{'s' * (n > 1)}": of.count(("wrong", n)) for n in (1, 2, 4)},
            "orders inside": sum(k == "order" for k, _ in of)}


def item(data, a):
    q = data["questions"][a["q"]]
    return {"type": "proof", "code": "FINDER_" + a["q"], "body": [{"type": "text", "md": q["question"]}],
            "proof": {"reference": q["reference"], "must": q["must"]}}


def _line(path, pattern):
    """(line number, match) of the first line of a repo file that matches"""
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        for n, text in enumerate(f, 1):
            m = re.search(pattern, text)
            if m:
                return n, m
    return 0, None


def repo_prices():
    """{model: ($ per MTok in, out, where it is written)} or None where the repo names no price"""
    out = dict.fromkeys(MODELS)
    path = "tools/operations/blast-scour.mjs"
    n, m = _line(path, r"^const PRICE = \{ miss: ([\d.]+), hit: [\d.]+, out: ([\d.]+) \}")
    if m:      # DeepSeek's own list price, doubled for its peak hours: the OpenRouter hosts' price is in no file, so take the high one
        out[MODELS[0]] = (2 * float(m[1]), 2 * float(m[2]), f"{path}:{n} (DeepSeek list price, x2 peak)")
    path = "server/http_server/serve.py"
    n, m = _line(path, r'^CLAUDE_PRICES = .*"%s"' % re.escape(MODELS[1]))
    if m:
        out[MODELS[1]] = (*serve.CLAUDE_PRICES[MODELS[1]], f"{path}:{n} CLAUDE_PRICES")
    return out


def shaped(vendor, text, tokens_in, tokens_out):
    """a reply in the vendor's own shape"""
    if vendor == "claude":
        return {"content": [{"type": "text", "text": text}], "usage": {"input_tokens": tokens_in, "output_tokens": tokens_out}}
    return {"choices": [{"message": {"content": text}}], "usage": {"prompt_tokens": tokens_in, "completion_tokens": tokens_out}}


def fake_post(vendor, payload):
    name = ((payload.get("response_format") or {}).get("json_schema") or {}).get("name")
    text = '{"verdict": "correct", "hint": ""}' if name == "proof" else '{"errors": []}'
    return shaped(vendor, text, len(json.dumps(payload)) // 4, 100)


def real_post(vendor, payload):
    if vendor == "claude":
        req = urllib.request.Request(serve.CLAUDE_BASE + "/v1/messages", data=json.dumps(payload).encode(), method="POST",
                                     headers={"x-api-key": os.environ["CLAUDE_API"], "anthropic-version": "2023-06-01", "content-type": "application/json"})
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.load(r)
    with _OR_POST(payload, os.environ["OPENROUTER_API_KEY"], TIMEOUT) as r:
        return json.load(r)


def _cost(price, tokens_in, tokens_out):
    return (tokens_in * price[0] + tokens_out * price[1]) / 1e6


def worst(price, payload):
    """an upper bound for one call: 2 letters per token in, all of max_tokens out"""
    return _cost(price, len(json.dumps(payload)) // 2, payload["max_tokens"])


def spent_by(price, vendor, reply, payload):
    """$ from the reply's own usage numbers; no usage = the upper bound"""
    u = reply.get("usage") or {}
    try:
        if vendor == "claude":
            tin = u["input_tokens"] + 1.25 * (u.get("cache_creation_input_tokens") or 0) + 0.1 * (u.get("cache_read_input_tokens") or 0)
            return _cost(price, tin, u["output_tokens"])
        usd = _cost(price, u["prompt_tokens"], u["completion_tokens"])
        return max(usd, u["cost"]) if isinstance(u.get("cost"), (int, float)) else usd   # OpenRouter's own figure when higher
    except (KeyError, TypeError):
        return worst(price, payload)


def plan(data, runs):
    """[(arm, model, answer, run)]: missing ideas first (E10), so a stop loses the least"""
    answers = sorted(data["answers"], key=lambda a: a["kind"] != "missing")
    out = [("finder", m, a, r) for r in range(runs) for a in answers for m in MODELS]
    out += [("no_secret", m, a, r) for r in range(runs) for a in [a for a in answers if a["kind"] == "missing"][:12] for m in MODELS]
    return out + [("grader", serve.OPENROUTER_PROOF_MODELS[0], a, r) for r in range(runs) for a in answers if a["kind"] == "other_way"]


def request(data, arm, model, a):
    """(vendor, payload) of one finder call"""
    secret = arm != "no_secret"
    system, user = finder.messages(item(data, a), a["answer"], serve, secret=secret)
    if model.startswith("claude"):
        return "claude", finder.claude_payload(model, system, user, serve, secret)
    return "openrouter", finder.or_payload(model, system, user, serve, secret)


def planned(data, calls, prices):
    """the upper bound in $ of the whole plan"""
    total = 0.0
    for arm, model, a, _ in calls:
        if arm == "grader":                    # proof_judge builds its own request: its size is the finder's, max 300 out
            payload = dict(request(data, "finder", model, a)[1], max_tokens=300)
        else:
            payload = request(data, arm, model, a)[1]
        total += worst(prices[model], payload)
    return total


def run(data, calls, prices, post, say):
    """-> (rows, $ spent, stopped)"""
    spent, rows = [0.0], []

    def paid(vendor, model, payload):
        need = worst(prices[model], payload)
        if spent[0] + need > STOP_USD:
            raise BudgetStop
        try:
            reply = post(vendor, payload)
        except Exception:
            spent[0] += need                   # a lost reply may still be billed
            raise
        spent[0] += spent_by(prices[model], vendor, reply, payload)
        return reply

    old = serve._or_post
    serve._or_post = lambda payload, key, timeout: io.BytesIO(json.dumps(paid("openrouter", payload["model"], payload)).encode())
    try:
        for arm, model, a, r in calls:
            row, t0, before = {"arm": arm, "model": model, "a": a, "run": r, "failed": False}, time.time(), spent[0]
            try:
                if arm == "grader":
                    row.update(serve.proof_judge(item(data, a), a["answer"], "dry"))
                else:
                    vendor, payload = request(data, arm, model, a)
                    reply = paid(vendor, model, payload)
                    if vendor == "claude":
                        text = "".join(b.get("text", "") for b in reply.get("content", []) if b.get("type") == "text")
                    else:
                        text = reply["choices"][0]["message"]["content"]
                    q = data["questions"][a["q"]]
                    row["res"] = finder.lint(text, a["answer"], q["question"], q["reference"], q["must"], serve)
                    row["failed"] = not row["res"]["ok"]
            except Exception as e:  # noqa: BLE001 - the type only
                row["failed"] = True
                say(f"call failed: {arm} {model} {a['id']} run {r + 1}: {type(e).__name__}")
            rows.append(dict(row, s=time.time() - t0, usd=spent[0] - before))
    except BudgetStop:
        say(f"HARD STOP at ${STOP_USD:.2f}: {len(rows)} of {len(calls)} calls done, the next one could pass the limit")
        return rows, spent[0], True
    finally:
        serve._or_post = old
    return rows, spent[0], False


def hidden_word(ask, question, answer, must):
    """H4: does the ask hold a word that stands in a MUST line but in no text the student sees? Such a drop is right, not a loss"""
    said, small = {w[:4] for w in finder._words(question) + finder._words(answer)}, finder._STOP | finder._FREE
    return any(w not in small and w[:4] not in said and w[:4] in {m[:4] for line in must for m in finder._words(line)} for w in finder._words(ask))


def good_asks(data):
    """[(answer id, idea, ask, why the linter drops it or None, holds a hidden word)]: 20 asks a person wrote to the prompt's rules"""
    out = []
    for g in data["good_asks"]:
        a = next(a for a in data["answers"] if a["id"] == g["id"])
        q, hole = data["questions"][a["q"]], next(e["hole"] for e in a["expect"] if e.get("idea") == g["idea"])
        entry = {"type": "missing_idea", "quote": "", "before": "", "idea": g["idea"], "secret": q["must"][g["idea"] - 1], "hole": hole, "ask": g["ask"]}
        drops = finder.lint(json.dumps({"errors": [entry]}), a["answer"], q["question"], q["reference"], q["must"], serve)["drops"]
        out.append((g["id"], g["idea"], g["ask"], drops[0] if drops else None, hidden_word(g["ask"], q["question"], a["answer"], q["must"])))
    return out


def _rate(hit, of):
    return f"{hit}/{of} {100 * hit / of:.0f}%" if of else "-"


def _marks(row):
    return [e["quote"] for e in row["res"]["errors"] if e["type"] != "missing_idea"] if "res" in row else []


GATES = (("single errors found", (1,), 80), ("pieces found in the 2 and 4 cases", (2, 4), 70))   # spec point 10: name, pieces, percent


def found(answer, want, errors, typed):
    """is this expected piece marked, at least half of the quote's letters? typed: by the same wrong_* type, else by any of the four (H5)"""
    at = answer.index(want["quote"])
    raw = answer.encode("utf-16-le")
    for e in errors:
        if e["type"] not in ((want["type"],) if typed else finder.WRONG):
            continue
        s, end = (len(raw[:2 * i].decode("utf-16-le")) for i in (e["s"], e["e"]))
        if 2 * finder._letters(answer[max(s, at):min(end, at + len(want["quote"]))]) >= finder._letters(want["quote"]):
            return True
    return False


def figures(rows):
    """{metric: value} for one model and arm"""
    done = [r for r in rows if "res" in r]
    out = {"calls (failed)": f"{len(rows)} ({sum(r['failed'] for r in rows)})"}
    pieces = [(r, e, [found(r["a"]["answer"], e, r["res"]["errors"], typed) for typed in (False, True)]) for r in done for e in r["a"]["expect"] if e["type"] in finder.WRONG]
    for kind in finder.WRONG:
        hits = [typed for _, e, (_, typed) in pieces if e["type"] == kind]
        out["found " + kind] = _rate(sum(hits), len(hits))
    for name, sizes, gate in GATES:
        hits = [hit for r, _, hit in pieces if r["a"]["kind"] == "wrong" and len(r["a"]["expect"]) in sizes]
        place, typed = map(sum, zip(*hits)) if hits else (0, 0)          # H5: the student never sees the wrong_* type, so the place alone passes
        out[f"{name} (gate {gate}%)"] = f"{_rate(place, len(hits))}, type right too {_rate(typed, len(hits))}: {'pass' if 100 * place >= gate * len(hits) else 'miss'}" if hits else "-"
    want = [(r, e) for r in done for e in r["a"]["expect"] if e["type"] == "missing_idea"]
    got = [(r, e, {n: h for n, h, _ in r["res"]["ideas"]}) for r, e in want]
    right = [(e, ideas) for _, e, ideas in got if e["idea"] in ideas]
    out["right MUST number"] = _rate(len(right), len(want))
    out["right hole"] = _rate(sum(ideas[e["idea"]] == e["hole"] for e, ideas in right), len(right))
    clean = [r for r in done if r["a"]["kind"] in ("clean", "other_way")]           # H2: both are clean
    out["wrong marks per clean answer"] = f"{sum(len(_marks(r)) for r in clean) / len(clean):.2f}" if clean else "-"
    out["bad clean runs"] = f"{sum(bool(r['res']['errors']) for r in clean)} of {len(clean)}" if clean else "-"
    other = [r for r in done if r["a"]["kind"] == "other_way"]
    out["entries on 'right by another way'"] = f"{sum(len(r['res']['errors']) for r in other)} in {len(other)} runs" if other else "-"
    received = sum(r["res"]["received"] for r in done)
    out["entries the linter dropped"] = _rate(sum(len(r["res"]["drops"]) for r in done), received)
    seen = {}
    for r in done:
        seen.setdefault(r["a"]["id"], []).append((tuple(_marks(r)), tuple(n for n, _, _ in r["res"]["ideas"])))
    out["same result in all runs"] = _rate(sum(len(set(v)) == 1 for v in seen.values()), len(seen))
    secs = sorted(r["s"] for r in rows)
    out["seconds mean / 9 of 10"] = f"{sum(secs) / len(secs):.2f} / {secs[int(0.9 * (len(secs) - 1))]:.2f}" if secs else "-"
    out["within 4 s"] = _rate(sum(s <= 4 for s in secs), len(secs))
    out["dollars"] = f"{sum(r['usd'] for r in rows):.4f}"
    return out


def report(data, rows, say):
    cols = [(arm, m) for arm in ("finder", "no_secret") for m in MODELS]
    figs = [figures([r for r in rows if (r["arm"], r["model"]) == c]) for c in cols]
    say("\n| what | " + " | ".join(f"{arm} {m.split('/')[-1]}" for arm, m in cols) + " |")
    say("|" + "---|" * (len(cols) + 1))
    for k in dict.fromkeys(k for f in figs for k in f):
        say(f"| {k} | " + " | ".join(f.get(k, "-") for f in figs) + " |")
    grader = [r for r in rows if r["arm"] == "grader"]
    say(f"\nGRADER HINT beside the finder's ideas ({len(grader)} grader calls, ${sum(r['usd'] for r in grader):.4f}); a person marks where they differ")
    for g in grader:
        ideas = [f"{r['model'].split('/')[-1]}: MUST {n} {h}" for r in rows if r["arm"] == "finder" and r["a"] is g["a"] and r["run"] == g["run"] and "res" in r
                 for n, h, _ in r["res"]["ideas"]]
        say(f"{g['a']['id']} run {g['run'] + 1}: grader {g.get('verdict', 'failed')} \"{g.get('hint', '')}\" | finder {'; '.join(ideas) or 'none'}")
    asks = dict.fromkeys((r["a"]["q"], r["a"]["answer"], ask) for r in rows if "res" in r for _, _, ask in r["res"]["ideas"])
    say(f"\nASKS TO READ ({len(asks)}): write what idea each one gives away, or 'none'. The private field is left out on purpose.")
    for i, (q, answer, ask) in enumerate(asks, 1):
        say(f"{i}. QUESTION: {data['questions'][q]['question']}\n   ANSWER: {answer}\n   ASK: {ask}")


def main(argv=None, post=None, prices=None):
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--really-spend", action="store_true", help="call the real models; without it a fake model answers")
    args.add_argument("--runs", type=int, default=3)
    args = args.parse_args(argv)
    say, data = print, load()
    prices = repo_prices() if prices is None else prices
    grader = serve.OPENROUTER_PROOF_MODELS[0]
    for m in dict.fromkeys((*MODELS, grader)):
        p = prices.get(m)
        say(f"price {m}: " + (f"${p[0]} in, ${p[1]} out per million tokens, from {p[2]}" if p else "UNKNOWN"))
    if not all(prices.get(m) for m in (*MODELS, grader)):
        say("refusing to run: a price is UNKNOWN")
        return 2
    say(f"answers: {len(data['answers'])}\n" + "\n".join(f"  {name}: {n}" for name, n in groups(data).items()))
    asks = good_asks(data)
    lost = [x for x in asks if x[3]]
    free = [x for x in lost if not x[4]]
    say(f"good asks dropped: {_rate(len(lost), len(asks))}; without a hidden word in the ask: {_rate(len(free), len(asks))} "
        f"(limit 10%: {'pass' if 10 * len(free) <= len(asks) else 'miss'})")
    for name, idea, ask, why, hidden in lost:
        say(f"  {name} idea {idea}: {why}{', holds a hidden word' if hidden else ''}: {ask}")
    runs = max(1, args.runs)
    while True:
        calls = plan(data, runs)
        cost = planned(data, calls, prices)
        if cost <= STOP_USD or runs == 1:
            break
        runs -= 1                              # G9: over the limit = fewer runs, not more money
    arms = {a: sum(c[0] == a for c in calls) for a in ("finder", "no_secret", "grader")}
    say(f"planned cost of the whole run: at most ${cost:.4f} for {len(calls)} calls ({arms}), {runs} runs; hard stop ${STOP_USD:.2f}")
    if not args.really_spend:
        say("DRY RUN: a fake model, nothing is spent; the dollars below are what the fake usage would cost")
        post = post or fake_post
    elif post is None:
        missing = [k for k in ("OPENROUTER_API_KEY", "CLAUDE_API") if not os.environ.get(k)]
        if missing:
            say("run pending: not set: " + ", ".join(missing))
            return 2
        post = real_post
    rows, spent, stopped = run(data, calls, prices, post, say)
    report(data, rows, say)
    say(f"\nspent ${spent:.4f} of ${STOP_USD:.2f}; {len(rows)} of {len(calls)} calls" + (" (stopped)" if stopped else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
