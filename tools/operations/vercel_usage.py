#!/usr/bin/env python3
"""Vercel usage watch (.github/workflows/vercel-usage.yml, hourly). Read-only.

One GET pair on api.vercel.com/v2/usage (day + hour buckets). It never calls a
*.vercel.app host, so it adds 0 CDN requests. Plan + numbers: brain
projects/calc/topics/vercel-cdn-plan-2026-12-06.md (row 5 WATCH).

Verdict (requests = request_hit_count + request_miss_count, UTC buckets):
  WARN     today >= 15,000          -> ::warning::, run stays green
  ESCALATE today >= 30,000          -> run red (GitHub mails the owner)
  BURST    an hour in the last 3 h >= 5,000 -> run red
  FETCH    no 200 after the retries -> ::warning::, run stays green
           (the API sometimes answers 403 "challenge"; a retry works)
Traps: hours with 0 requests are absent from the hour list, so "the last N
rows" is not "the last N hours": compare bucket times. Day totals grow a
little after the day ends (late events).

A second line, last7=<date>:<n>,...: the 7 full UTC days before today (a day
with no row = 0; under 8 rows in the day list = unknown, with the row count).

Env: VERCEL_TOKEN (secret, never printed), VERCEL_TEAM_ID.
Self-test (no network): python3 tools/operations/vercel_usage.py --selftest
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.request

WARN, ESCALATE, BURST, BURST_HOURS = 15_000, 30_000, 5_000, 3
API = "https://api.vercel.com/v2/usage"
ISO = "%Y-%m-%dT%H:00:00.000Z"


def count(row):
    return int(row.get("request_hit_count", 0) + row.get("request_miss_count", 0))


def judge(day_rows, hour_rows, now):
    """-> (facts dict, [alert strings]). Pure: the self-test runs it."""
    days = [(r["date"], count(r)) for r in day_rows]
    hours = [(r["date"], count(r)) for r in hour_rows]
    today_key = now.strftime("%Y-%m-%d")
    today = next((n for d, n in days if d[:10] == today_key), 0)
    cut = (now - dt.timedelta(hours=BURST_HOURS)).strftime("%Y-%m-%dT%H")
    recent = [h for h in hours if h[0][:13] >= cut]
    top = max(recent, key=lambda h: h[1]) if recent else ("none", 0)
    facts = {"day": today_key, "today": today, "top_hour": top[0], "top_hour_n": top[1],
             "sum_30d": sum(n for _, n in days[-30:])}
    alerts = []
    if today >= ESCALATE:
        alerts.append(f"ESCALATE day {today_key} = {today} >= {ESCALATE}")
    elif today >= WARN:
        alerts.append(f"WARN day {today_key} = {today} >= {WARN}")
    if top[1] >= BURST:
        alerts.append(f"BURST hour {top[0]} = {top[1]} >= {BURST}")
    return facts, alerts


def last7(day_rows, now):
    """the 7 full days before today, oldest first. Pure."""
    if len(day_rows) < 8:
        return f"last7=unknown (day list has {len(day_rows)} rows)"
    days = {r["date"][:10]: count(r) for r in day_rows}
    keys = [(now - dt.timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7, 0, -1)]
    return "last7=" + ",".join(f"{k}:{days.get(k, 0)}" for k in keys)


def fetch(gran, start, end, token, team, tries=8):
    url = f"{API}?type=requests&from={start}&to={end}&granularity={gran}&teamId={team}"
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {token}", "Accept": "application/json", "User-Agent": "usage-watch/1"})
    err = "no try"
    for i in range(1, tries + 1):
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                return json.load(res)["data"]
        except urllib.error.HTTPError as e:
            err = f"http {e.code}"
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
            err = type(e).__name__
        time.sleep(i * 15)
    raise RuntimeError(f"{gran}: {err} after {tries} tries")


def selftest():
    now = dt.datetime(2026, 12, 7, 12, 30, tzinfo=dt.timezone.utc)
    row = lambda d, hit, miss=0: {"date": d, "request_hit_count": hit, "request_miss_count": miss}
    days = [row("2026-12-05T00:00:00.000Z", 500_000, 1_096), row("2026-12-07T00:00:00.000Z", 600, 264)]
    old_burst = [row("2026-12-06T06:00:00.000Z", 24_236), row("2026-12-07T12:00:00.000Z", 217)]
    facts, alerts = judge(days, old_burst, now)
    assert facts["today"] == 864 and facts["sum_30d"] == 501_960, facts
    assert facts["top_hour_n"] == 217 and alerts == [], (facts, alerts)   # an old burst must not alert
    _, a = judge(days, [row("2026-12-07T11:00:00.000Z", 5_000)], now)
    assert a == ["BURST hour 2026-12-07T11:00:00.000Z = 5000 >= 5000"], a
    _, a = judge([row("2026-12-07T00:00:00.000Z", 15_000)], [], now)
    assert a and a[0].startswith("WARN"), a
    _, a = judge([row("2026-12-07T00:00:00.000Z", 29_000, 1_000)], [], now)
    assert a and a[0].startswith("ESCALATE"), a
    assert judge([], [], now)[1] == []
    week = [row(f"2026-11-{d}T00:00:00.000Z", d) for d in (29, 30)] + [row(f"2026-12-0{d}T00:00:00.000Z", d, 1) for d in (1, 2, 3, 4, 6, 7)]
    assert last7(week, now) == ("last7=2026-11-30:30,2026-12-01:2,2026-12-02:3,2026-12-03:4,2026-12-04:5,"
                                "2026-12-05:0,2026-12-06:7"), last7(week, now)   # today is left out
    assert last7(week[:7], now) == "last7=unknown (day list has 7 rows)"
    print("selftest ok")


def main():
    if "--selftest" in sys.argv:
        return selftest()
    token, team = os.environ.get("VERCEL_TOKEN", ""), os.environ.get("VERCEL_TEAM_ID", "")
    if not token or not team:
        print("::error::VERCEL_TOKEN or VERCEL_TEAM_ID is not set")
        return 1
    now = dt.datetime.now(dt.timezone.utc)
    end = (now + dt.timedelta(hours=1)).strftime(ISO)
    try:
        days = fetch("day", (now - dt.timedelta(days=31)).strftime("%Y-%m-%dT00:00:00.000Z"), end, token, team)
        hours = fetch("hour", (now - dt.timedelta(hours=48)).strftime(ISO), end, token, team)
    except RuntimeError as e:
        print(f"::warning::vercel usage: no data ({e})")
        return 0
    facts, alerts = judge(days, hours, now)
    line = (f"day={facts['day']}:{facts['today']} top_hour_{BURST_HOURS}h={facts['top_hour']}:{facts['top_hour_n']} "
            f"sum_30d={facts['sum_30d']}")
    print(line)
    week = last7(days, now)
    print(week)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"### Vercel usage (requests, UTC)\n\n`{line}`\n\n`{week}`\n\n" + "".join(f"- {a}\n" for a in alerts))
    red = False
    for a in alerts:
        hard = not a.startswith("WARN")
        red = red or hard
        print(f"::{'error' if hard else 'warning'}::vercel usage: {a}")
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
