/* Jev J1 + J2 (brain SPRINT §Render track P5; PATH.md §4): the event-line log + the homebrew rule counters, client only.
   🔒 Tony Oct 18: states F flow / S2 impasse / S5 guess-spam / S7 help abuse only; the rest are parked. J5 (🔒 Tony 18:5x) adds S6 + Q.
   🔒 ON FOR ALL (Tony Oct 19, constitution art. 11: log + J5 nudges + J6 seen, no visible flag). Off only with stem-t-off / DNT / GPC
   (exactly as telemetry.js) or ?jev=0 (this device: localStorage stem-jev=0; ?jev=1 clears it). Counters + the memory ring stay on device;
   each item's lines go to PostHog as one "jev_item" { sid, i, code, lines } through window.stemT (telemetry.js: same gates, err= / fam=
   stripped) when the next item opens, or on tab hide / pagehide (the lines so far; the rest go with the next q_open). Never typed text.
   Off = this file defines window.__stemJev (pure, for tests/intent.test.mjs) and does nothing else.
   On  = wraps window.stemT (app.js hook lines, telemetry.js keeps working) + 4 passive input listeners; window.stemJev reads the state.
   Line = "+SS.s  kind  args", seconds since q_open, no typed text. Rules (SPRINT §Jev rules; "ours" = J3 bench start values):
     F   item right, no wrong pick, < 80 s, no Cluck opened by hand → flow run +1; anything else on the item ends the run
     S2  no input for longer than p75 of this item's past steps (q_open or pick → next pick) (< 4 samples: 45 s, ours; W96 80→45); depth = gap / p75
     S5  a fast pick (< 5 s after q_open or < 8 s after a wrong pick) that repeats a choice, or 2 fast picks in a row
     S7  Cluck opened by hand < 5 s after q_open AND before any try (q.wrong === 0, J8)
     S6  ≥ 1 wrong pick on the item (W96: was ≥ 2), Cluck not opened by hand on it nor on the last 3 items, skill not high (first-try right rate over the
         last 8 items ≤ 0.75, or < 4 items yet; ours). High skill retrying alone = fine (Aleven 2006) → none
     Q   (first item of this visit, no pick, no help, depth ≥ 1: the "refusal" shape, Botelho 2019) OR (left this item unsolved before on
         this device AND depth ≥ 2; Karumbaiah 2018). Past leaves live in localStorage stem-jev-q (code → count), nothing else
   J6 streak signals (log lines only, never sent): "away <s>s via=hide|blur" (back after >= 5 s), "copy stem" (a copy inside the question stem),
   "xmark <choice>" (the student's own X in prove mode), "kept n=<n>" / "kepttap <choice>" (sugar kept rows), q_open's " w=<stem words> ch=<choices>". telemetry.js drops the "_"-names they ride on.
   An open away episode (window blur or tab hide) pauses S2; back after >= 5 s = a fresh step (a shorter blur only paused), back after
   >= AWAY_STALL_S (30 s, W96 / Tony #40 b) = the away time COUNTS toward S2 depth, checked at the return (before any input resets it).
   J5 Cluck nudge, Tier 0 (brain cluck-nudge.md): S2 at depth ≥ 2, S6 and Q may each pick `cluck_say` carrying one line from
   copy/nudge-lines.js. Output (jevOut below): JEV_TOAST on (default true, Tony Dec 9) -> the existing toast (window.stemToast,
   plain bar:false info line); off (?jevtoast=0, stored stem-jev-toast=0) -> the old say seat (o.say). On-device only, no LLM.
     budget  one shared budget: P_ONE = the fire chance when one trigger is on; with k of the 3 on, each live state rolls p_k once per
             item so that P(any | all k fire) = P_ONE × share(k); share(3) = SHARE_ALL = 0.85 (ours, J3 tunes), share(1) = 1, linear between
     caps    max 1 per item · ≥ GAP_S (90 s; W96 180→90) since the last one · never in F flow (a run alive, no wrong pick on this item) · never while
             typing (a key < TYPING_S ago) · never < MISS_S (5 s) after a wrong pick (the page raises its own miss duck then) · never while hidden · the peek must be free (one duck). A dismiss (the peek put away
             without a tap) doubles the gap (art. 7: a wrong nag costs more than a missed cue). S8 freeze has no detector (SPRINT): none
    J2 toast outcomes: a shown toast arms a SEEN_TOAST_MS (1500) seen clock ("jev  nudge seen"); nudgeEnd(kind) logs exactly one of tap (Cluck opened while up), dismiss (toast X), away (other input after seen), unseen (other input before seen), none (expired); only dismiss doubles the gap and joins the ND list.
    J11 decision log v2: every roll/fire writes one "dec  a=.. via=.. p=.. roll=.. elig=.." line; at item end (done()) one "out  a=.. seen=.. end=.. pick120=.. right=.." per fired action; take() adds n_dec/n_seen/n_pick120 per shipped item.
    J15 session state: snap() (clocks as seconds-ago) / o.restore carry items/nds/firsts/helps/gaps/seen/fams/recs across a reload (the page wiring stores it in sessionStorage stem-jev-s, < 30 min).
   JB (batch 3b): student buckets c1/c2/c3 (bucket(), CLASSES; BARNUM=1 kill switch -> 0 = old pools only) pick the toast line pool for a cluck_say and ride the dec line + take() as cls; shadow rush + near decs (JB5, log-only); first-item invite `first` (J7, replaces Q's first-item branch); a gated bank (no `wish` on its bank entry, JB6) gets no help-inviting toast.
   Spot gate (SLIP_TIE): a wrong /check reply may carry `spot` (points at a place in the formula) beside `hint`; app.js record() asks
   stemJev.spot() once → spotOk (pure, the `spot` seat, SPOT consts) + one "jev  spot=ok|hold ..." line. Off = no stemJev = the plain hint.
   J6 "seen", moments earned / trap_beaten (copy/seen-lines.js): on a correct pick, tree(state) → candidates {moment, fam, why}
   (the decision tree below; its wrong-pick and item-end branches are log only; trap_beaten reads the `families` the server sends with a right pick); the fire path below only consumes them: same caps as J5 (1 per item, shared 3 min gap, not in flow / typing /
   hidden) + MAX per session, a QUIET roll (silence is a valid pick; W96 / Tony #40 a: a COMEBACK, a right pick after >= 1 miss on the
   item, skips it and the typing, item and gap caps, keeps 1 per item + MAX; Cluck asked on it = a nod, no words: comeback()), a kind (nod = the duck rises, no words · short · full), a line by the
   error family of the last wrong pick. ev("pick") returns { kind, line, delay } for the page to show; nothing shows it now (duck removed).
   Ladder lane 4, held pick (🔒 Tony Oct 21, brain feedback-specs-2026-10-21 B): a choice selected, not checked, no input for 1×p75 of this
   item's steps (< 4 samples: HOLD.FALLBACK_S) → one hold nudge = the next ladder piece (app.js window.stemLadder.step()) + one breadcrumb
   line (copy/nudge-lines.js hold_mid | hold_arrow | hold_end: what the ladder just did, never right vs wrong; the page can't tell). HOLD.CAP
   per item, a 4th never fires. Each one waits another p75. Not while hidden, away, typing or with Cluck's sheet open. Stalling = normal
   idling (🔒 Tony Oct 23): no farm rule, no freeze, no XP cost. state().hold = { code, n }. S2's own nudge keeps 2×p75 / 90 s.
   Off: stem-seen-off = "1" (permanent) or sessionStorage stem-seen-s = "1" (this session). A "felt hollow" tap sets the session off; 2 of
   those in the first HOLLOW_OF fires set the permanent one. Lines go to a memory ring (stemJev.dump() → JSONL for tools/benchmarks/bench_seen.mjs) only. */
(function () {
  "use strict";
  var W = window;
  var FLOW_S = 80, S2_FALLBACK_S = 45, S2_MIN_N = 4, FAST_OPEN_S = 5, FAST_ERR_S = 8, HELP_S = 5, PAUSE_S = 5, AWAY_S = 5, CAP = 40, HIST_CAP = 20;
  /* W96 (Tony #40 b): an away this long counts toward S2 on return (shorter: a fresh step, as before). 30 s: a glance at another tab or a
     calculator stays "working"; 11 of the 12 aways in Tony's s9l8ji6 dump were >= 34 s and he called them chatting / daydreaming */
  var AWAY_STALL_S = 30;
  /* J3: after a >= AWAY_STALL_S return, block() stays quiet this long (block() -> "back"): no nudge at the instant of return */
  var BACK_QUIET_S = 8;
  var ACT = { F: "none", S2: "hint_offer", S5: "slow_cue", S6: "cluck_say", S7: "predict_first", Q: "cluck_say" };   // J5 draws cluck_say (S2 from depth 2 too); the rest wait for J4
  var S6_WRONG = 1, S6_HELP_N = 3, SKILL_N = 8, SKILL_MIN_N = 4, SKILL_HIGH = 0.75;
  /* J5 nudge constants, all "ours" (J3 bench start values) */
  /* J6 seen constants, all "ours" (J3 bench start values) */
  var SEEN = { QUIET: 0.3, KIND: { nod: 0.3, short: 0.55, full: 0.15 }, JIT_MS: [600, 1800], MAX: 3, HOLLOW_N: 2, HOLLOW_OF: 5 };
  var RING_CAP = 2000, TITLE_WORDS = 8;
  var HOLD = { FALLBACK_S: 20, CAP: 3, KINDS: ["hold_mid", "hold_arrow", "hold_end"] };
  /* the spot gate (Tony Oct 24, SLIP_TIE): /check's `spot` (a hint that points at a place in the formula) instead of the plain `hint`, only
     when the student is (a) genuinely improving AND (b) nearly there. All "ours" (J3 bench start values) */
  var SPOT = { MIN_N: 4, WIN: 3, IMP: 0, WRONG: 1, FAST_S: FAST_ERR_S };
  /* HELP_MODAL (Tony Nov 5, lockhelp.js "Let me help you with that!"): the action `help_modal`, drawn at the same J5 seam beside cluck_say. LIBERAL on purpose
     (Tony: "easily triggered ... VERY high probability bcs our userbase is low"; this overrides art. 7 for this action). Triggers: lock = the 2nd wrong on a 2-try
     item, s5, s6, s2 (depth >= S2_DEPTH), q. One roll per item, only while a scenario is live (HELP_SCN below), p by the scenario. Caps (checked BEFORE the roll; a
     cap holds, spends nothing, and the next live trigger re-checks): sugar + a 2-try typed / single mc / choose-all item (reason mode) · not hidden · not
     typing (a lock skips this: the pick itself ends the typing) · >= the gap since the last show (HELP_GAP_S; "No thanks" doubles it up to HELP_GAP_MAX_S, "Open
     help panel" resets it). Only an rng fail or a show spends the item (max 1 per item). Setting HELP_P_BOTH and HELP_P_ONE to 0 turns it off; ?jev=0 = no Jev at all */
  var HELP_P_BOTH = 0.95, HELP_P_ONE = 0.8, HELP_GAP_S = 60, HELP_GAP_MAX_S = 600, HELP_DELAY_MS = 600;
  /* W2 v2 (Tony Nov 5: "define a threshold/scenario (Jev prompable) that is considered help avoidance + nag dismiss -> applies that, instead of blind .9"): a
     trigger may roll ONLY while a scenario is live; none live = held reason=scn. Every number of both scenarios lives in this one block.
       HA help avoidance: >= HA_WRONG wrong SUBMITS over the last HA_ITEMS items (this one counts), and on none of those items Cluck was opened by hand
          (a strip / hint chip tap opens Cluck, so it is the same event) -> a lock (2 wrong on one item) is HA by itself unless help was taken
       ND nag dismiss: >= ND_N J5 nudges (cluck_say peeks) this session ended without a tap (dismiss / ignore), none followed by a Cluck open within ND_AFTER_S s
     p: both live HELP_P_BOTH · exactly one HELP_P_ONE · a lock with either HELP_P_BOTH. Both P at 0 turns it off */
  var HELP_SCN = { HA_WRONG: 2, HA_ITEMS: 3, ND_N: 2, ND_AFTER_S: 120 };
  var HELP_VIA = ["lock", "s5", "s6", "s2", "q"];
  var NUDGE = { ACT: "cluck_say", STATES: ["S2", "S6", "Q"], P_ONE: 0.7, SHARE_ALL: 0.85, GAP_S: 90, TAKE_S: 2, TYPING_S: 3, S2_DEPTH: 2, Q_DEPTH: 2, MISS_S: 5 };
  var SEEN_TOAST_MS = 1500;   // J2: a toast still up this long counts as seen ("jev  nudge seen")
  /* JB1 student buckets ("ours" thresholds, J3-tunable): c1 fast+successful+persisting, c2 slow/struggling+persisting,
     c3 lock-then-leave. BARNUM is the kill switch: 1 = bucket pools + the first invite live, 0 = old pools only (o.barnum overrides per session). */
  var CLASSES = { MIN_ANSWERED: 2, FAST_S: 30, RATE: 0.6, SLOW_S: 30, SLOW_PICKS: 3, SLOW_PICK_S: 60, LEAVE_S: 60 };
  var BARNUM = 1, FIRST_S = 45, FIRST_QUIET_S = 5;
  /* JB5 near (shadow, log-only): a wrong pick is "near" when it is the right idea with a small slip (error family sign / unit / rounding)
     OR the second wrong try in a row, ONLY while a try is left (tries_left > 0). No line shows. */
  var NEAR_FAMS = { sign: 1, unit: 1, units: 1, rounding: 1 };
  /* JEV-OUT (Tony Dec 9): the output stage. Default TRUE (on in prod); ?jevtoast=0 stores stem-jev-toast=0 in localStorage
     (like ?jev=0 -> stem-jev) and the old say seat runs instead; ?jevtoast=1 clears it. Parsed in the on/off section below. */
  var JEV_TOAST = true;
  /* J12: the one precedence list (the registry row is parked, so this const is it for now). Pure arbiter: cands = [{ action, via, p }]
     live on this event; ui = { hidden, typing, duckUp, modalUp, sheetOpen, sinceMissS, flow, quiet } (quiet has no source today:
     SEEN.QUIET is a roll, not a ui state, so it is accepted and ignored — see REPORT.md). Returns { winner, held: [{ action, reason }] }:
     the first candidate in prec order that passes the existing caps for its action wins; candidates behind it are held reason=prec,
     a cap-blocked leader keeps its own cap reason, and nobody passing = no winner. The per-gate caps not in ui (the nudge budget/gap,
     the help mode/scn/gap/item) stay inside nudges()/helpGate() — settle() only arbitrates when both gates are pre-roll runnable. */
  var PREC = ["help_modal", "cluck_say"];
  function arbCap(c, ui) {
    if (!c || !ui) return "";
    if (ui.hidden) return "hidden";
    if (c.action === "help_modal") {
      if (ui.modalUp) return "modal";
      if (ui.sheetOpen) return "sheet";
      if (ui.duckUp) return "duck";
      if (ui.typing && c.via !== "lock") return "typing";   // a lock skips the typing cap, as helpGate does
    } else if (c.action === "cluck_say") {
      if (ui.duckUp) return "duck";
      if (ui.sheetOpen) return "sheet";
      if (ui.flow) return "flow";
      if (ui.typing) return "typing";
      if (ui.sinceMissS != null && ui.sinceMissS < NUDGE.MISS_S) return "miss";
    }
    return "";
  }
  function arbitrate(cands, ui, prec) {
    var list = prec && prec.length ? prec : PREC, xs = (cands || []).map(function (c, i) { return { c: c, i: i, r: list.indexOf(c && c.action) }; });
    xs.sort(function (a, b) { return ((a.r < 0 ? list.length : a.r) - (b.r < 0 ? list.length : b.r)) || a.i - b.i; });
    var winner = null, wi = -1;
    for (var k = 0; k < xs.length; k++) if (!arbCap(xs[k].c, ui)) { winner = xs[k].c; wi = k; break; }
    var held = [];
    xs.forEach(function (x, i) {
      if (x.c === winner) return;
      held.push({ action: x.c && x.c.action, reason: wi >= 0 && i > wi ? "prec" : arbCap(x.c, ui) || "prec" });
    });
    return { winner: winner, held: held };
  }

  /* the share of P_ONE left when k of the n nudge states are on: 1 for one, SHARE_ALL for all, linear between */
  function share(k, n) { n = n || NUDGE.STATES.length; return k <= 1 ? 1 : 1 - (1 - NUDGE.SHARE_ALL) * (k - 1) / (n - 1); }
  /* each live state's roll, once per item, so that 1 − (1 − p)^k = P_ONE × share(k) */
  function chance(k, pOne) {
    pOne = pOne == null ? NUDGE.P_ONE : pOne;
    return k <= 1 ? pOne : 1 - Math.pow(1 - pOne * share(k), 1 / k);
  }

  function median(xs) {
    if (!xs || !xs.length) return 0;
    var s = xs.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  /* JB1: the student bucket for this session. Pure. qs = { answering, leaveS (s from the last wrong pick to a skip/bail/away/
     no_thanks, null = none), leaveCluck }; hist = answered items [{ gap (median pick s), ok (first-try right), slow? (# picks > 60 s) }].
     c3 (lock-then-leave) is event-shaped, so it is checked before the rate gate; c1/c2 need >= MIN_ANSWERED answered items and
     still answering. c2 wins over c1 when the median is slow or >= SLOW_PICKS picks ran over SLOW_PICK_S. */
  function bucket(qs, histArr) {
    var xs = (histArr || []).filter(function (x) { return x && typeof x.gap === "number"; });
    qs = qs || {};
    if (qs.leaveS != null && qs.leaveS <= CLASSES.LEAVE_S && !qs.leaveCluck) return "c3";
    if (qs.answering === false || xs.length < CLASSES.MIN_ANSWERED) return "";
    var med = median(xs.map(function (x) { return x.gap; })), slow = 0;
    xs.forEach(function (x) { slow += x.slow | 0; });
    if (med > CLASSES.SLOW_S || slow >= CLASSES.SLOW_PICKS) return "c2";
    var ok = xs.filter(function (x) { return x.ok; }).length / xs.length;
    return med < CLASSES.FAST_S && ok >= CLASSES.RATE ? "c1" : "";
  }
  /* The J6 decision tree, homebrew: answers the `credit` (earned | lucky) and `error` (slip | misconception) seats; Jev answers the same
     seats with the same shape later, via the one seam (art. 8). Pure. st.node "pick" (default) | "end".
     pick, correct (st.solved): veto → [] on help, s5, or lucky (this pick < FAST_ERR_S after a wrong). Else trap_beaten = solved first try
       and the item has a distractor family (st.traps: /check's `families` on a right pick) the student fell for on an earlier item (st.fams); else earned = wrong >= 1 or deep >= 2.
       Surface candidates { moment: "trap_beaten" | "earned", fam, why }; fam = the beaten family, or the last wrong pick's ("any" when none).
     pick, wrong (st.verdict): log only { moment: "wrong", why: "wrong d=<n> read=slip|misconception fam=<f>" } (misconception = that family
       was wrong on an earlier item). end (st.items [{ ok: first-try right, gap }]): log only { moment: "fatigue" | "harder", why: "end <moment>" }. */
  function tree(st) {
    if (!st) return [];
    if (st.node === "end") {
      var xs = st.items || [], a = xs.slice(0, 3), b = xs.slice(-3), mf = median(a.map(gap));
      if (xs.length >= 6 && mf > 0 && median(b.map(gap)) >= 3 * mf && rate(b) < rate(a)) return [{ moment: "fatigue", fam: "any", why: "end fatigue" }];
      return xs.length >= 4 && xs.slice(-4).every(function (x) { return x.ok && x.gap < FAST_OPEN_S * 2; }) ? [{ moment: "harder", fam: "any", why: "end harder" }] : [];
    }
    var fams = st.fams || [], errs = st.errs || [];
    if (st.verdict === "wrong") {
      var f = st.fam || "any";
      return [{ moment: "wrong", fam: f, why: "wrong d=" + st.wrong + " read=" + (fams.indexOf(f) >= 0 ? "misconception" : "slip") + " fam=" + f }];
    }
    if (!st.solved || st.help || st.s5 || (st.since != null && st.since < FAST_ERR_S)) return [];
    var gp = st.gaps && st.gaps.length ? st.gaps[st.gaps.length - 1].toFixed(1) : "-", hit = "";
    if (!st.wrong) (st.traps || []).forEach(function (t) { if (!hit && fams.indexOf(t) >= 0) hit = t; });
    if (hit) return [{ moment: "trap_beaten", fam: hit, why: "credit=trap_beaten fam=" + hit }];
    if (st.wrong >= 1 || st.deep >= 2) return [{ moment: "earned", fam: errs.length ? errs[errs.length - 1] : "any", why: "credit=earned wrong=" + st.wrong + " deep=" + st.deep + " gap=" + gp }];
    return [];
    function gap(x) { return x.gap; }
    function rate(l) { return l.filter(function (x) { return x.ok; }).length / l.length; }
  }

  /* The spot gate, homebrew: answers the `spot` seat (art. 8; a Jev model answers the same seat with the same shape later). Pure.
     st = { items: [{ ok: first-try right, gap }] per finished item this session (tree()'s "end" data), wrong: wrong picks on this item
     (after this pick), left: tries left, s5, help: this item, since: seconds from q_open / the last wrong to this pick, off: Jev off }.
     ok = (a) improving: >= SPOT.MIN_N items finished, first-try rate of the last WIN beats the first WIN's by > IMP, no S5, no help on
     this item, AND (b) nearly there: the item's first wrong (wrong === WRONG) with a try left, the pick not fast (since >= FAST_S).
     why: "spot=ok imp=<d>><IMP> n=<items> d=<wrong>" | "spot=hold why=<off|cold|flat|s5|help|try|last|fast> ...". Never a family or text. */
  function spotOk(st) {
    var no = function (w, x) { return { ok: false, why: "spot=hold why=" + w + (x ? " " + x : "") }; };
    if (!st || st.off) return no("off");
    var xs = st.items || [], n = xs.length, d = st.wrong | 0;
    if (n < SPOT.MIN_N) return no("cold", "n=" + n);
    var rt = function (l) { return l.filter(function (x) { return x && x.ok; }).length / l.length; };
    var imp = rt(xs.slice(-SPOT.WIN)) - rt(xs.slice(0, SPOT.WIN)), is = "imp=" + imp.toFixed(2) + (imp > SPOT.IMP ? ">" : "<=") + SPOT.IMP.toFixed(2);
    if (!(imp > SPOT.IMP)) return no("flat", is + " n=" + n);
    if (st.s5) return no("s5", "n=" + n);
    if (st.help) return no("help", "n=" + n);
    if (d !== SPOT.WRONG) return no("try", "n=" + n + " d=" + d);
    if (!(st.left > 0)) return no("last", "n=" + n + " d=" + d);
    if (!(st.since >= SPOT.FAST_S)) return no("fast", "n=" + n + " since=" + (st.since == null ? "-" : (+st.since).toFixed(1)));
    return { ok: true, why: "spot=ok " + is + " n=" + n + " d=" + d };
  }

  /* W96 (d): the words a student reads in the stem: every text block's md (a string, or an array of lines: the P2X / P3X banks store
     it that way, so the old string-only count gave w=0) + a multi's part prompts (same format). Graph alt text is not the stem. Pure */
  function stemWords(p) {
    var w = 0, n = function (md) { (Array.isArray(md) ? md : [md]).forEach(function (x) { if (typeof x === "string") w += x.split(/\s+/).filter(Boolean).length; }); };
    if (!p) return 0;
    (p.body || []).forEach(function (x) { if (x && x.type === "text") n(x.md); });
    (Array.isArray(p.parts) ? p.parts : []).forEach(function (x) { if (x && x.prompt != null) n(x.prompt); });
    return w;
  }
  /* W96 (a): a comeback the tree vetoes only for help (Cluck asked on the item): a nod, never a credit line (overjustification: the
     words stay for help-free credit). S5 and a lucky fix (< FAST_ERR_S after the miss) stay silent. Pure, same shape as tree */
  function comeback(st) {
    if (!st || !st.solved || !(st.wrong >= 1) || !st.help || st.s5 || (st.since != null && st.since < FAST_ERR_S)) return [];
    return [{ moment: "comeback", fam: "any", nod: true, why: "credit=comeback help wrong=" + st.wrong }];
  }

  function p75(xs, fallback) {
    if (!xs || xs.length < S2_MIN_N) return fallback || S2_FALLBACK_S;
    var s = xs.slice().sort(function (a, b) { return a - b; });
    return s[Math.ceil(s.length * 0.75) - 1];
  }

  /* one learner session. now() = ms; hist = { code: [step seconds] } (the caller stores it).
     o (lane 4, optional): step() → "mid" | "arrow" | "" (the ladder piece it showed; "" = none left / no ladder)
     o (J5, all optional): say(line, state) → true when the peek showed it · lines = { S2: [...], S6, Q } · on = the nudge states turned on
     (default all 3) · rand() in [0, 1) · quits = { code: times left unsolved } (the caller stores it)
     o (J6 streak signals, optional): size(code) → { w: stem words, ch: choices } for the q_open line (missing → no field)
     o (J6, optional; without seenLines the seen moments are inert): seenLines = { fam: { <family>: [{ id, text, kind }] }, any: [...] } · seenOff() → true
     when the student turned it off · title(code) → the item's title for {title} · sid = this session's id in the dump.
   J12 one arbiter: on an event with both a nudge trigger and a help trigger live, settle() collects the candidates,
   arbitrate() (pure, above) picks at most one winner by PREC, and only it runs; the losers log one held line each. */
  function create(now, hist, o) {
    hist = hist || {}; o = o || {};
    var q = null, lines = [], last = null, flowRun = 0, hidden = false, items = 0, keyAt = -Infinity, firsts = [], helps = [];
    var counts = { F: 0, S2: 0, S5: 0, S6: 0, S7: 0, Q: 0 };
    var on = (o.on || NUDGE.STATES).filter(function (s) { return NUDGE.STATES.indexOf(s) >= 0; });
    var pk = chance(on.length), rand = o.rand || Math.random, pool = o.lines || {}, quits = o.quits || {};
    var nz = { n: 0, at: -Infinity, gap: NUDGE.GAP_S, dismissed: 0, taps: 0, last: null, prev: {}, up: false, awayAt: -Infinity, upAt: -Infinity, seen: false, timer: null, cur: null, seat: null };
    var hl = { n: 0, at: -Infinity, gap: HELP_GAP_S, up: false, cur: null }, itemsWH = [], nds = [];   // itemsWH: [{ w, h }] wrong submits + a hand Cluck open per finished item (HA) · nds: [{ at, rescued }] nudges that ended with no tap (ND)      // help_modal: shows, the last show's clock, the current gap
    var sz = { n: 0, used: {}, last: null }, ring = [], sid = o.sid || (o.restore && typeof o.restore.sid === "string" && o.restore.sid) || "s", itemNo = 0, aw = null;   // aw: the away episode { at, via }
    var fams = {}, recs = [], out = [];
    var barnum = o.barnum != null ? !!o.barnum : !!BARNUM, leaveRec = null;   // JB1/JB6: leaveRec = { dt, code } of the last lock-then-leave (c3)
    function gated() { try { return !!(o.cluckGated && o.cluckGated(q && q.code)); } catch (e) { return false; } }   // JB6: no help-inviting toast on a gated bank
    function curCls() { return bucket({ answering: !!(q && !q.solved), leaveS: leaveRec ? leaveRec.dt : null }, recs); }
    function noteLeave() {   // JB1 c3: a skip/bail/away/no_thanks within LEAVE_S of a wrong pick (or lock), with no Cluck opened on the item
      if (!q || q.help || q.solved || !q.errAt) return;
      var dt = (now() - q.errAt) / 1000;
      if (dt <= CLASSES.LEAVE_S) leaveRec = { dt: dt, code: q.code };
    }
    /* J15 restore: o.restore = a snap() (see snap below); clocks come back as now() - agoS. Junk fields are skipped one by one. */
    (function () {
      var r = o.restore;
      if (!r || r.v !== 1) return;
      var t0 = now(), num = function (x, d) { return typeof x === "number" && isFinite(x) ? x : d; }, ago = function (x) { return x == null ? -Infinity : t0 - Math.max(0, num(x, 0)) * 1000; };
      try { if (Array.isArray(r.items)) itemsWH = r.items.slice(-HELP_SCN.HA_ITEMS).map(function (x) { return { w: num(x && x.w, 0), h: !!(x && x.h) }; }); } catch (e) { /* keep defaults */ }
      try { if (Array.isArray(r.nds)) nds = r.nds.map(function (x) { return { at: ago(x && x.agoS), rescued: !!(x && x.rescued) }; }); } catch (e) { /* keep defaults */ }
      try { if (Array.isArray(r.firsts)) firsts = r.firsts.slice(-SKILL_N).map(Boolean); } catch (e) { /* keep defaults */ }
      try { if (Array.isArray(r.helps)) helps = r.helps.slice(-S6_HELP_N).map(Boolean); } catch (e) { /* keep defaults */ }
      try { if (r.nudge) { nz.gap = num(r.nudge.gap, nz.gap); nz.n = Math.max(0, num(r.nudge.n, 0)); nz.at = ago(r.nudge.agoS); } } catch (e) { /* keep defaults */ }
      try { if (r.help) { hl.gap = num(r.help.gap, hl.gap); hl.n = Math.max(0, num(r.help.n, 0)); hl.at = ago(r.help.agoS); } } catch (e) { /* keep defaults */ }
      try { sz.n = Math.max(0, num(r.seenN, 0)); } catch (e) { /* keep defaults */ }
      try { if (r.fams && typeof r.fams === "object") Object.keys(r.fams).forEach(function (k) { if (r.fams[k]) fams[k] = 1; }); } catch (e) { /* keep defaults */ }
      try { if (Array.isArray(r.recs)) recs = r.recs.slice(-20).map(function (x) { return { ok: !!(x && x.ok), gap: num(x && x.gap, 0), slow: Math.max(0, num(x && x.slow, 0) | 0) }; }); } catch (e) { /* keep defaults */ }
    })();
    // J6 tree, this session: families wrong on earlier items · [{ ok: first-try right, gap }] per item · out: lines not shipped yet, [{ i, c, l }] per item (take)
    function sec(t) { return (t - q.open) / 1000; }
    function log(kind, args) {
      if (!q) return;
      var l = "+" + sec(now()).toFixed(1) + "  " + kind + (args ? "  " + args : "");
      lines.push(l);
      if (lines.length > CAP) lines.shift();
      ring.push({ s: sid, i: itemNo, c: q.code, l: l });                  // J6: the session ring, memory only
      if (ring.length > RING_CAP) ring.shift();
      var g = out[out.length - 1];
      if (!g || g.i !== itemNo) { out.push(g = { i: itemNo, c: q.code, l: [], n_dec: 0, n_seen: 0, n_pick120: 0, cls: "-" }); if (out.length > 20) out.shift(); }
      if (g.l.length < 200) g.l.push(l);                                // one event stays small
    }
    /* J11 counters ride on the open item's out group (bump), so a partial (hide) ship keeps its fragment's counts */
    function bump(field, n) { var g = out[out.length - 1]; if (g && g.i === itemNo) g[field] = (g[field] || 0) + (n || 1); }
    function decLog(a, via, p, roll, elig) {
      var fmt = function (x) { return Math.round(x * 100) / 100; }, cls = curCls() || "-";
      log("dec", "a=" + a + " via=" + via + " p=" + fmt(p) + " roll=" + (roll == null ? "-" : fmt(roll)) + " elig=" + elig + " cls=" + cls);
      bump("n_dec");
      var g = out[out.length - 1]; if (g && g.i === itemNo) g.cls = cls;   // JB3: the item's flat cls rides take()
    }
    function fireRec(a, via) { var r = { a: a, via: via, at: now(), seen: a === "help_modal" ? 1 : 0, end: null, pick120: 0, atPick: q.gaps.length }; q.fired.push(r); return r; }
    function notePick(t) {   // the pick just pushed onto q.pickTimes: a fired action gets pick120 if it is within 120 s after it
      var idx = q.pickTimes.length - 1, hits = 0;
      q.fired.forEach(function (r) { if (!r.pick120 && idx >= r.atPick && t >= r.at && t - r.at <= 120000) { r.pick120 = 1; hits++; } });
      if (hits) bump("n_pick120", hits);
    }
    /* J2 seen clock: lazy (pinned clocks call markSeen when due) and by the toast timer (armSeen, forced) */
    function markSeen(force) {
      if (!nz.up || nz.seen) return false;
      if (!force && (now() - nz.upAt) < SEEN_TOAST_MS) return false;
      nz.seen = true;
      var counted = !!(nz.cur && !nz.cur.seen);
      if (nz.cur) nz.cur.seen = 1;
      log("jev", "nudge seen");
      if (counted) bump("n_seen");
      return true;
    }
    function disarmSeen() { var id = nz.timer; if (id == null) return; nz.timer = null; try { if (o.clearTimeout) o.clearTimeout(id); else if (W.clearTimeout) W.clearTimeout(id); } catch (e) { /* ignore */ } }
    function armSeen() {
      disarmSeen();
      var go = function () { nz.timer = null; markSeen(true); };
      try { if (o.setTimeout) nz.timer = o.setTimeout(go, SEEN_TOAST_MS); else if (W.setTimeout) nz.timer = W.setTimeout(go, SEEN_TOAST_MS); } catch (e) { nz.timer = null; }
    }
    /* the lines to ship: the ended items' (all = the open one's so far too, for a tab hide / pagehide); each taken once */
    function take(all) {
      var n = all ? out.length : out.filter(function (g) { return g.i < itemNo; }).length;
      var gs = out.splice(0, n);
      gs.forEach(function (g) { g.n_dec = g.n_dec || 0; g.n_seen = g.n_seen || 0; g.n_pick120 = g.n_pick120 || 0; g.cls = g.cls || "-"; });
      return gs;
    }
    function hit(st, why) {
      counts[st]++; if (st === "S5") q.s5 = true; last = { state: st, action: ACT[st], src: "home", why: why };
      log("jev", st + " " + why);
      if (st === "S5") mark("s5"); else if (st === "S6") mark("s6"); else if (st === "Q") mark("q"); else if (st === "S2" && q.depth >= NUDGE.S2_DEPTH) mark("s2");
    }
    function input(kind, e) {
      var t = now();
      if (kind === "keydown" || kind === "input") keyAt = t;
      if (aw && aw.via === "blur") away("blur", false);                 // fail-safe: input on the page = it has focus again, even if the focus event was missed (never ends a hide)
      if (!q || hidden) return;
      var onX = false;                                                    // J2: a tap on the toast's own X is the dismiss (onend), and a Cluck-open tap is the tap — neither is other input
      try { onX = !!(e && e.target && e.target.closest && e.target.closest(".stoast-x, #cluckBtn, .cl-cta, .wchip")); } catch (x) { onX = false; }
      if (nz.up && !onX) nudgeOtherInput();
      if (t - q.step >= PAUSE_S * 1000) log("pause", Math.round((t - q.step) / 1000) + "s");
      q.step = t; q.depth = 0;
    }
    function ev(name, p) {
      p = p || {};
      var t = now();
      if (name === "q_open") {
        if (q && q.code === p.code) return;                              // a re-render of the same item
        if (q) { flowRun = q.ok && !q.bad ? flowRun + 1 : 0; done(); }  // the item before it ends here
        items++;
        q = { code: p.code, open: t, from: t, step: t, depth: 0, ok: false, bad: false, help: false, picks: [], fast: 0, errAt: 0,
          wrong: 0, ferrAt: 0, first: null, solved: false, firstItem: items === 1, nudged: false, rolled: {}, s6: false, q: false, fired: [], pickTimes: [],
          errs: [], gaps: [], deep: 0, s5: false, mode: p.mode, tries: p.tries, type: p.type, hl: {}, hnew: 0, hdone: false, hheld: {}, aheld: {}, hold: { on: false, n: 0, at: -Infinity }, sheet: false, backAt: -Infinity, pend: false };
        itemNo++;
        lines = []; log("q_open", (p.code || "?") + " " + (p.type || "?") + dims(p.code));
        if (flowRun) hit("F", "run=" + flowRun);
        return;
      }
      if (!q) return;
      if (name === "pick") {
        if (p.verdict !== "correct" && p.verdict !== "wrong") return;
        if (nz.up) nudgeOtherInput();   // J2: an answer is other input to a showing toast (the pointerdown already ended it on the page)
        if (p.verdict === "correct" && Array.isArray(p.families)) q.traps = p.families.filter(function (f) { return typeof f === "string"; });   // the server sends the item's distractor families with a right answer only
        var ds = (t - q.from) / 1000, ch = p.choice == null ? "" : String(p.choice);
        (hist[q.code] = hist[q.code] || []).push(Math.round(ds));
        if (hist[q.code].length > HIST_CAP) hist[q.code].shift();
        log("pick", (ch || "-") + " " + p.verdict + (p.tries_left != null ? " tries_left=" + p.tries_left : "") + (p.error ? " err=" + p.error : ""));
        q.gaps.push(Math.round(ds * 10) / 10); q.pickTimes.push(t); notePick(t);
        q.since = (t - (q.errAt || q.open)) / 1000; q.left = p.tries_left;   // the spot gate: this pick's distance from q_open / the last wrong
        var fast = sec(t) < FAST_OPEN_S || (q.errAt && (t - q.errAt) / 1000 < FAST_ERR_S);
        var again = ch && q.picks.indexOf(ch) >= 0;
        q.fast = fast ? q.fast + 1 : 0;
        if (fast && (again || q.fast >= 2)) hit("S5", again ? "repeat " + ch : "fast x" + q.fast);
        if (ch) q.picks.push(ch);
        if (q.first == null) q.first = p.verdict === "correct";
        if (p.verdict === "wrong") {
          q.bad = true; q.errAt = t; q.wrong++; if (p.error) q.errs.push(String(p.error));
          if (q.wrong === 1) q.ferrAt = t; else if (q.wrong === 2 && (t - q.ferrAt) < 8000) decLog("none", "rush", 0, null, "-");   // JB5 shadow rush: log-only, fires nothing
          if (typeof p.tries_left === "number" && p.tries_left > 0 && (NEAR_FAMS[String(p.error || "").toLowerCase()] || q.wrong === 2)) log("dec", "a=none via=near p=0 roll=- elig=- cls=" + (curCls() || "-"));   // JB5 shadow near: same dec shape as rush, log-only, fires nothing
          tlog(tree({ verdict: "wrong", wrong: q.wrong, fam: p.error ? String(p.error) : "", fams: Object.keys(fams) }));
        }
        else { q.solved = true; leaveRec = null; if (!q.bad && !q.help && sec(t) < FLOW_S) q.ok = true; }   // JB1: answering again ends a c3 leave
        q.from = q.step = t; q.depth = 0; q.hold.on = false; q.pend = false;   // checked: the held pick is gone; a real verdict ends any pending check (J17)
        if (!q.s6 && s6()) { q.s6 = true; hit("S6", "wrong=" + q.wrong); }
        if (p.verdict === "wrong" && typeof p.tries_left === "number" && p.tries_left <= 0 && q.tries === 2) { log("jev", "lock"); mark("lock"); }
        settle();
        return p.verdict === "correct" ? seen() : undefined;
      }
      if (name === "cluck_open") {
        if (p.auto) return;                                              // the desktop opens it by itself: not a help request
        q.help = true; q.ok = false; q.sheet = true;
        nds.forEach(function (d) { if (!d.rescued && t >= d.at && (t - d.at) / 1000 <= HELP_SCN.ND_AFTER_S) d.rescued = true; });   // ND: Cluck opened soon after a swatted nudge
        if (nz.up) nudgeEnd("tap");                                      // Cluck opened with the nudge still up: it worked (J2 tap)
        else if ((t - nz.awayAt) / 1000 < NUDGE.TAKE_S) {                // the tap that opened Cluck put the nudge away first (Tony's dump, Oct 19): taken, not a dismiss
          nz.awayAt = -Infinity; nz.gap /= 2; nz.dismissed--; nz.taps++; if (nz.cur) nz.cur.end = "tap"; log("jev", "nudge took cluck gap=" + nz.gap + "s");
        }
        log("cluck", "open " + (p.tab || ""));
        if (sec(t) < HELP_S && q.wrong === 0) hit("S7", "cluck at " + sec(t).toFixed(1) + "s");   // J8: help before any try only
        return;
      }
      if (name === "cluck_reply") {
        if (p.ok === true && p.auto !== true) { q.help = true; q.ok = false; log("cluck", "text"); }   // J6: a visible reply counts as help taken; an auto background wish (p.auto, like cluck_open's) was never seen, so it does not (ok=false: nothing changes)
      }
      if (name === "_ladder") log("ladder", p.ok ? "right" : "wrong");        // J8: repair.js's judged step (on-device only; telemetry drops "_")
      if (name === "_pend") { q.pend = true; log("pend"); }                          // J17: the grader never answered (app.js feedback paths); not "no answer"
      if (name === "cluck_dwell") { q.sheet = false; log("cluck", "close"); }
      if (name === "_hold") {                                            // lane 4: the selected choice ("" = none), from the page's own aria-checked
        var hc = p.choice == null ? "" : String(p.choice), was = q.hold.on;
        q.hold.on = !!hc && !q.solved;
        if (q.hold.on !== was || hc) log("hold", hc || "-");
      }
      if (name === "cluck_more") log("cluck", "more " + (p.act || "?"));    // the sheet's scroll-down hint: shown / tap / bottom (app.js clMore), log only
      if (name === "_xmark") log("xmark", p.choice == null ? "-" : String(p.choice));   // the student's own X (prove mode); never the auto strike
      if (name === "_kept") log("kept", "n=" + (p.n | 0));              // sugar kept rows after a miss (app.js keep()); a count only, log only
      if (name === "_kepttap") log("kepttap", p.choice == null ? "-" : String(p.choice));   // a tap on a kept row (only the first toasts)
      if (name === "_ob") log("ob", String(p.beat || "-") + " " + (p.n || 1));   // an onboarding note shown (app.js rwTip: right, three, miss, redo); log only
      if (name === "_copy") log("copy", "stem");                          // a copy inside the question stem (the wrapper checks where); never the text
      if (name === "next" || name === "skip" || name === "bail") noteLeave();   // JB1 c3: left the item right after a wrong pick
    }
    /* J6 streak signals, log only: q_open's " w=<stem words> ch=<choices>" (a field with no value is left out; d=<difficulty> appends here when a bank carries one) */
    function dims(code) {
      var z = null; try { z = o.size && o.size(code); } catch (e) { /* ignore */ }
      return z ? (z.w != null ? " w=" + z.w : "") + (z.ch != null ? " ch=" + z.ch : "") : "";
    }
    /* away from the item: "hide" (tab hidden) or "blur" (window lost focus, still visible); on = leaving. One episode from the first leave to
       the return; a blur followed by a hide is one (via=hide wins). Back after >= AWAY_S: "away <s>s via=..". Shorter: no line */
    function away(kind, on) {
      var t = now();
      if (on) { if (!aw) aw = { at: t, via: kind }; else if (kind === "hide") aw.via = "hide"; return; }
      if (!aw || (kind === "blur" && aw.via === "hide")) return;          // a focus while still hidden is not the return: the show is
      var s = (t - aw.at) / 1000, via = aw.via; aw = null;
      if (s >= AWAY_S) log("away", Math.round(s) + "s via=" + via);
      if (!q) return false;
      if (s >= AWAY_S) noteLeave();   // JB1 c3: went away within LEAVE_S of a wrong pick
      if (s >= AWAY_STALL_S) { q.backAt = t; if (!hidden) stall(); return true; }       // W96: a long away counts toward S2, checked now (the first input back resets it); J3: the nudge itself waits out BACK_QUIET_S
      if (s >= AWAY_S) { q.step = t; q.depth = 0; }                     // back from a real away: a fresh step (a short blur only paused S2)
      return false;
    }
    /* called on a timer: S2 fires once per depth step; Q once per item; then a nudge may go */
    function tick() {
      if (!q || hidden) return;
      stall();
      held();
    }
    function stall() {
      var lim = p75(hist[q.code]), d = Math.floor((now() - q.step) / 1000 / lim);
      if (d > q.depth && !aw) {                                          // an open away episode (blur or hide) pauses S2
        q.depth = d; if (d > q.deep) q.deep = d; hit("S2", "depth=" + d + " p75=" + lim + "s");
      }
      if (!q.q && !q.pend && barnum && pool.first && pool.first.length && q.firstItem && q.first == null && !q.picks.length && sec(now()) >= FIRST_S && (now() - q.step) >= FIRST_QUIET_S * 1000) {
        if (firstFire(pool.first)) q.q = true;   // J7: the first invite replaces Q's first-item branch; it retries on later ticks until it fires (or the item ends)
      } else if (!q.q && !q.pend && qRule()) { q.q = true; hit("Q", q.firstItem && !q.picks.length ? "first item, no pick" : "left before x" + quits[q.code]); }   // J17: a pending check is not "no answer"
      settle();
    }
    /* lane 4: the held-pick nudge (see the head comment). The clock = the later of the last input and the last hold nudge */
    function held() {
      var h = q.hold, t = now();
      if (!h.on || h.n >= HOLD.CAP || q.solved || q.sheet || q.pend || aw || (t - keyAt) / 1000 < NUDGE.TYPING_S) return;   // J17: no hold nudge while a check is pending
      var lim = p75(hist[q.code], HOLD.FALLBACK_S);
      if ((t - Math.max(q.step, h.at)) / 1000 < lim) return;
      var k = "";
      try { k = o.step ? o.step() || "" : ""; } catch (e) { k = ""; }
      var kind = "hold_" + (k || "end"), line = pick(kind), shown = jevOut("hold", line, { state: kind });
      h.at = t;
      if (!k && !shown) { log("jev", "hold busy"); return; }
      h.n++;
      last = { state: "hold", action: "ladder", src: "home", why: "hold n=" + h.n, line: shown ? line : "" };
      log("jev", "hold n=" + h.n + " p75=" + lim + "s ladder=" + (k || "none") + " " + (shown ? "say" : "quiet"));
    }
    function vis(isHidden) {
      if (!q || hidden === isHidden) return;
      hidden = isHidden;
      if (!away("hide", isHidden) && !isHidden) { q.step = now(); q.depth = 0; }   // back from a short away: a fresh step (a long one counts: away())
    }
    function tlog(cs) { cs.forEach(function (c) { if (c.moment !== "earned" && c.moment !== "trap_beaten") log("tree", c.why); }); }   // the log-only branches
    /* the item ends (next item): skill + help history for S6 */
    function done() {
      noteLeave();   // JB1 c3: the item ended (skipped) within LEAVE_S of its last wrong pick
      q.errs.forEach(function (f) { fams[f] = 1; });
      if (q.gaps.length && recs.length < 1000) recs.push({ ok: q.first === true, gap: median(q.gaps), slow: q.gaps.filter(function (g) { return g > CLASSES.SLOW_PICK_S; }).length });
      tlog(tree({ node: "end", items: recs }));
      if (nz.up) { markSeen(); disarmSeen(); nz.up = false; }   // J11: a still-up toast ends as none on the out line below (no extra line)
      (q.fired || []).forEach(function (r) { log("out", "a=" + r.a + " seen=" + (r.seen ? 1 : 0) + " end=" + (r.end || "none") + " pick120=" + (r.pick120 ? 1 : 0) + " right=" + (q.solved ? 1 : 0)); });
      if (q.first != null) { firsts.push(q.first); if (firsts.length > SKILL_N) firsts.shift(); }
      helps.push(q.help); if (helps.length > S6_HELP_N) helps.shift();
      itemsWH.push({ w: q.wrong, h: q.help }); if (itemsWH.length > HELP_SCN.HA_ITEMS) itemsWH.shift();
    }
    function s6() {
      if (q.wrong < S6_WRONG || q.help || q.solved || helps.indexOf(true) >= 0) return false;
      if (firsts.length < SKILL_MIN_N) return true;
      return firsts.filter(Boolean).length / firsts.length <= SKILL_HIGH;
    }
    function qRule() {
      if (q.help || q.solved) return false;
      return (q.firstItem && !q.picks.length && q.depth >= 1 && !(barnum && pool.first && pool.first.length)) || ((quits[q.code] || 0) >= 1 && q.depth >= NUDGE.Q_DEPTH);   // J7: with BARNUM on and a `first` pool, the first-item branch is the invite's, not Q's
    }

    /* ---- help_modal: the gate (see HELP_SCN). mark() = a trigger went live; helpGate() runs once per event that marked one ---- */
    function mark(v) { if (!q.hl[v]) { q.hl[v] = 1; q.hnew++; } }
    function helpRand() { return (o.helpRand || rand)(); }
    function hprops(via, p, roll, why, scn) {
      return { code: q.code, item: q.code, via: via, scn: scn, p: p, roll: roll, reason: why || undefined, gap_s: hl.gap, tries_used: q.gaps.length, after_wrong: q.wrong };
    }
    function helpHeld(via, p, roll, why, scn) {                              // one held line + event per (item, reason): a blocked trigger does not spam
      if (q.hheld[why]) return;
      q.hheld[why] = 1;
      log("jev", "help p=" + p + " via=" + via + " scn=" + scn + " held reason=" + why);
      if (o.helpTel) o.helpTel("held", hprops(via, p, roll, why, scn));
    }
    /* the live scenarios now: "ha" · "nd" · "ha+nd" · "none" */
    function scenario() {
      var hist3 = itemsWH.slice(-(HELP_SCN.HA_ITEMS - 1)).concat([{ w: q.wrong, h: q.help }]), w = 0, h = false;
      hist3.forEach(function (r) { w += r.w; if (r.h) h = true; });
      var ha = w >= HELP_SCN.HA_WRONG && !h, nd = nds.filter(function (d) { return !d.rescued; }).length >= HELP_SCN.ND_N;
      return ha && nd ? "ha+nd" : ha ? "ha" : nd ? "nd" : "none";
    }
    /* the help caps before the roll (J12: settle() asks the same question to collect its candidates) */
    function helpWhy(via, scn, t) {
      if (q.mode !== "sugar" || q.tries !== 2 || q.type === "proof" || q.type === "multi" || (o.helpBlock && o.helpBlock(via))) return "mode";
      if (q.hdone) return "item";
      if (hidden) return "hidden";
      if (via !== "lock" && (t - keyAt) / 1000 < NUDGE.TYPING_S) return "typing";
      if ((t - hl.at) / 1000 < hl.gap) return "gap";
      if (scn === "none") return "scn";                              // no scenario live: nothing to offer yet (spends nothing; a later trigger re-checks)
      return "";
    }
    function helpGate() {
      if (!o.helpShow || !q || !q.hnew || q.mode == null) return;   // no mode on q_open = a caller that does not know it (old tests): silent
      q.hnew = 0;
      var live = HELP_VIA.filter(function (v) { return q.hl[v]; }), via = live[0], t = now();
      var scn = scenario(), p = scn === "none" ? 0 : scn === "ha+nd" || via === "lock" ? HELP_P_BOTH : HELP_P_ONE, why = "";
      if (!(HELP_P_BOTH > 0 || HELP_P_ONE > 0)) return;                  // every P at 0 = switched off
      why = helpWhy(via, scn, t);
      if (why) { helpHeld(via, p, null, why, scn); return; }
      var roll = Math.round(helpRand() * 100) / 100;
      decLog("help_modal", via, p, roll, live.join(","));   // J11: one dec line whether it fires or rolls rng
      q.hdone = true;                                                    // an rng fail or a show spends the item
      if (roll >= p) { log("jev", "help p=" + p + " via=" + via + " scn=" + scn + " held reason=rng"); if (o.helpTel) o.helpTel("held", hprops(via, p, roll, "rng", scn)); return; }
      hl.n++; hl.at = t; hl.up = true; hl.cur = fireRec("help_modal", via); q.nudged = true;
      log("jev", "help p=" + p + " via=" + via + " scn=" + scn + " fired");
      var info = hprops(via, p, roll, "", scn);
      info.delay = via === "s2" || via === "q" ? 0 : HELP_DELAY_MS;
      last = { state: via, action: "help_modal", src: "home", why: "help via=" + via };
      o.helpShow(info);
    }
    /* the modal's outcome (lockhelp.js): No thanks doubles the gap (max HELP_GAP_MAX_S), Open help panel resets it */
    function helpEnd(kind) {
      if (kind === "no_thanks") { hl.gap = Math.min(hl.gap * 2, HELP_GAP_MAX_S); noteLeave(); } else if (kind === "open_help") hl.gap = HELP_GAP_S;   // JB1 c3: "No thanks" within LEAVE_S of a wrong
      if (hl.cur && !hl.cur.end) hl.cur.end = kind;   // J11 out end=open_help|no_thanks (the first end sticks)
      hl.up = false;
      log("jev", "help " + kind + " gap=" + hl.gap + "s");
    }
    /* ---- J5: the nudge gate. The live states in table order; each rolls once per item; the caps hold a roll for later ---- */
    function live() {
      if (q.help || q.solved || gated()) return [];   // JB6: a gated bank gets no help-inviting nudge (the seen path does not use live())
      return on.filter(function (st) { return st === "S2" ? q.depth >= NUDGE.S2_DEPTH : st === "S6" ? q.s6 : q.q; });
    }
    function block(t) {
      if (q.nudged) return "item";
      if (hidden) return "hidden";
      if ((t - q.backAt) / 1000 < BACK_QUIET_S) return "back";   // J3: no nudge at the instant of a long-away return
      if (flowRun > 0 && !q.bad) return "flow";
      if ((t - keyAt) / 1000 < NUDGE.TYPING_S) return "typing";
      if (q.errAt && (t - q.errAt) / 1000 < NUDGE.MISS_S) return "miss";   // W96 r2: the page's own miss duck (Cluck's reply) rises then; a nudge on the miss raced it (cluck-rise 393x659)
      if ((t - nz.at) / 1000 < nz.gap) return "gap";
      return "";
    }
    function nudges() {
      var sts = live(), t = now();
      if (!sts.length || block(t)) return;
      for (var i = 0; i < sts.length; i++) {
        var st = sts[i];
        if (q.rolled[st]) continue;
        q.rolled[st] = 1;
        var roll = rand();
        decLog(NUDGE.ACT, st, pk, roll, sts.join(","));   // J11: one dec line per roll (fire, pass or busy)
        if (roll >= pk) { log("jev", "nudge " + st + " pass"); continue; }
        var cls = barnum ? curCls() : "", pk2 = cls && pool[cls] && pool[cls].length ? cls : st, line = pickFrom(pool[pk2] || [], pk2);   // JB2: the bucket pool (never the same line twice in a row), else the state's own pool
        if (!line || !jevOut(NUDGE.ACT, line, { state: st })) { log("jev", "nudge " + st + " busy"); continue; }
        q.nudged = true; nz.n++; nz.at = t; nz.up = true; nz.upAt = t; nz.seen = false; nz.cur = fireRec(NUDGE.ACT, st); nz.prev[pk2] = line;
        nz.last = { state: st, line: line, code: q.code };
        last = { state: st, action: NUDGE.ACT, src: "home", why: "nudge", line: line };
        log("jev", "nudge " + st + " say");
        return;
      }
    }
    /* J12: collect -> arbitrate -> run the winner. Only when BOTH a nudge trigger (unrolled) and a pre-roll-runnable help
       trigger are live does the arbiter decide — a loser held here spends nothing (the nudge keeps its roll, the help keeps
       q.hnew), so a later event on the same item can still fire it. With fewer than two candidates the legacy back-to-back
       order runs unchanged (each gate keeps its own cap-held / pass / busy logging). ui.quiet has no source today (skipped). */
    function settle() {
      if (!q) return;
      var t = now(), sts = live().filter(function (st) { return !q.rolled[st]; }), cands = [], hScn = "none";
      if (sts.length) cands.push({ action: "cluck_say", via: sts[0], p: pk });
      if (o.helpShow && q.hnew && q.mode != null && (HELP_P_BOTH > 0 || HELP_P_ONE > 0)) {
        var lv = HELP_VIA.filter(function (v) { return q.hl[v]; });
        if (lv.length) {
          hScn = scenario();
          var hp = hScn === "none" ? 0 : hScn === "ha+nd" || lv[0] === "lock" ? HELP_P_BOTH : HELP_P_ONE;
          if (!helpWhy(lv[0], hScn, t)) cands.push({ action: "help_modal", via: lv[0], p: hp });
        }
      }
      if (cands.length < 2) { nudges(); helpGate(); return; }
      var ui = { hidden: hidden, typing: (t - keyAt) / 1000 < NUDGE.TYPING_S, duckUp: nz.up, modalUp: hl.up, sheetOpen: q.sheet,
        sinceMissS: q.errAt ? (t - q.errAt) / 1000 : null, flow: flowRun > 0 && !q.bad };
      var r = arbitrate(cands, ui, PREC);
      for (var i = 0; i < r.held.length; i++) {
        var cand = null;
        for (var j = 0; j < cands.length; j++) if (cands[j].action === r.held[i].action) cand = cands[j];
        if (!cand) continue;
        if (cand.action === "help_modal") helpHeld(cand.via, cand.p, null, r.held[i].reason, hScn);
        else if (!q.aheld[cand.action + ":" + r.held[i].reason]) { q.aheld[cand.action + ":" + r.held[i].reason] = 1; log("jev", "nudge " + cand.via + " held reason=" + r.held[i].reason); }
      }
      if (!r.winner) return;   // both held: neither gate runs, both triggers stay live for the next event
      if (r.winner.action === "help_modal") helpGate(); else nudges();
    }
    function pickFrom(all, key) {
      var xs = (all || []).filter(function (l) { return l !== nz.prev[key]; });   // never the same line twice in a row
      if (!xs.length) xs = all || [];
      return xs[Math.floor(rand() * xs.length)] || "";
    }
    function pick(st) { return pickFrom(pool[st] || [], st); }
    /* J7 first-item invite: first item of the visit, no answer yet, FIRST_S since q_open, no input for FIRST_QUIET_S (the caller,
       stall(), checked those). Deterministic (the spec's coin flip is parked): same caps as a nudge via block(), through jevOut.
       Returns true when this item's slot is spent (fired, or the seat was busy), false to retry on a later tick. */
    function firstFire(firstPool) {
      var t = now();
      mark("q");   // the Q help trigger goes live exactly as hit("Q") would have marked it
      if (o.helpShow && q.mode != null && !helpWhy("q", scenario(), t)) return false;   // a help trigger is pre-roll live: settle() arbitrates this event (J12), the invite retries next tick
      if (block(t) || gated()) return false;   // JB6: no invite toast on a gated bank
      decLog(NUDGE.ACT, "first", 1, 0, "first");
      var line = pickFrom(firstPool, "first");
      if (!line || !jevOut(NUDGE.ACT, line, { state: "first" })) { log("jev", "first busy"); return true; }
      q.nudged = true; nz.n++; nz.at = t; nz.up = true; nz.upAt = t; nz.seen = false; nz.cur = fireRec(NUDGE.ACT, "first"); nz.prev.first = line;
      nz.last = { state: "first", line: line, code: q.code };
      last = { state: "first", action: NUDGE.ACT, src: "home", why: "first invite", line: line };
      log("jev", "first say");
      return true;
    }
    /* JEV-OUT: the one output adapter every Jev line goes through. cluck_say + JEV_TOAST on -> the EXISTING toast system
       (window.stemToast.show, the plain bar:false info line, same no-cover placement rules as every toast; help_modal is
       NOT routed here). Anything else (flag off, no toast seat, other actions) -> the old say seat o.say(line, state).
       One extra log line ("out toast ...") when a toast shows; every other jev line is unchanged. A dismissed toast is a
       nudge dismiss (nudgeEnd(false)); an expired one just frees the seat. */
    function toastAnchor() {
      if (o.at) { try { var a = typeof o.at === "function" ? o.at() : o.at; if (a) return a; } catch (e) { /* fall through */ } }
      try { var d = W.document; return d && d.querySelector ? d.querySelector("#q") || d.querySelector("#problem") : null; } catch (e) { return null; }
    }
    function jevOut(action, line, meta) {
      if (!line) return false;
      meta = meta || {};
      var on = o.jevToast != null ? !!o.jevToast : JEV_TOAST;
      if (action === "cluck_say" && on) {
        var T = o.toast || W.stemToast, show = typeof T === "function" ? T : T && T.show;
        nz.seat = null;
        if (show) {
          try {
            show.call(T, { text: line, bar: false, at: function () { return toastAnchor(); }, until: Date.now() + 15000,
              onend: function (why) { if (why === "dismissed") nudgeEnd("dismiss"); else nudgeEnd("none"); } });   // J2: X = dismiss, expiry = none
            nz.up = true; nz.upAt = now(); nz.seen = false; nz.seat = T; armSeen();   // J2 seen clock starts when the toast shows
            log("out", "toast " + action + (meta.state ? " " + meta.state : ""));
            return true;
          } catch (e) { /* fall through to the old seat */ }
        }
      }
      return !!(o.say && o.say(line, meta.state));
    }
    /* J2: the showing nudge ended. kind = tap | dismiss | away | unseen | none (legacy true = tap, false = dismiss; omitted = by the clock).
       Exactly one jev nudge <kind> line. Only dismiss doubles the gap and joins the ND list (nds). */
    function nudgeEnd(kind) {
      if (!nz.up) return;
      if (kind === true) kind = "tap"; else if (kind === false) kind = "dismiss";
      if (!kind) kind = (now() - nz.upAt) >= SEEN_TOAST_MS ? "away" : "unseen";
      if (kind !== "unseen") markSeen();   // a due seen is logged before the end it precedes (none at expiry included)
      disarmSeen();
      nz.up = false;
      if (nz.cur && !nz.cur.end) nz.cur.end = kind;
      if (kind === "tap") { nz.taps++; log("jev", "nudge tap"); }
      else if (kind === "dismiss") { nz.dismissed++; nz.gap *= 2; nz.awayAt = now(); nds.push({ at: now(), rescued: false }); log("jev", "nudge dismiss"); }   // undone if Cluck opens within TAKE_S (cluck_open)
      else log("jev", "nudge " + kind);   // away | unseen | none: gap and nds untouched
    }
    function nudgeOtherInput() {   // J2: other input to a showing toast, by the seen clock
      if (!nz.up) return;
      var due = (now() - nz.upAt) >= SEEN_TOAST_MS;
      if (due) markSeen();
      nudgeEnd(due ? "away" : "unseen");
      try { var S = nz.seat; if (S && typeof S.hide === "function") S.hide(); } catch (e) { /* the toast seat is gone; Jev's end already landed */ }
    }
    /* ---- J6: the seen fire path. Consumes tree's candidates; never looks at the rule's internals ---- */
    function words(x) { return x.split(/\s+/).filter(Boolean).length; }
    function fill(text, title) {                                        // "" = unusable: no title, or the filled line runs past 8 words
      if (text.indexOf("{title}") < 0) return text;
      if (!title) return "";
      var f = text.replace(/\{title\}/g, title);
      return words(f) > TITLE_WORDS ? "" : f;
    }
    function tpls(fam, kind, title) {                                   // unused templates of this kind, usable now: the family's, else the any pool
      var P = o.seenLines;
      return [(P.fam || {})[fam] || [], P.any || []].map(function (xs) {
        return xs.filter(function (t) { return t.kind === kind && !sz.used[t.id] && fill(t.text, title); });
      });
    }
    function seen() {
      var cs = tree({ solved: q.solved, wrong: q.wrong, deep: q.deep, help: q.help, s5: q.s5, gaps: q.gaps, errs: q.errs, traps: q.traps || [], fams: Object.keys(fams),
        since: q.errAt ? (now() - q.errAt) / 1000 : null }), t = now();
      var cb = q.solved && q.wrong >= 1;                                 // W96 (a): a comeback, right after >= 1 miss on this item
      if (!cs.length && cb) cs = comeback({ solved: q.solved, wrong: q.wrong, help: q.help, s5: q.s5, since: q.errAt ? (t - q.errAt) / 1000 : null });
      var bl = block(t);
      if (cb && (bl === "item" || bl === "gap" || bl === "typing")) bl = "";   // a comeback skips these (the pick itself ends the typing); hidden / flow still hold
      if (!cs.length || !o.seenLines || (o.seenOff && o.seenOff()) || q.rolled.seen || sz.n >= SEEN.MAX || bl) return null;
      q.rolled.seen = 1;                                                 // one roll per item: a quiet pick is the item's pick
      if (rand() < SEEN.QUIET && !cb) { log("seen", cs[0].moment + " quiet"); return null; }   // the roll is still drawn for a comeback (same seeded sequence), never obeyed
      var K = SEEN.KIND, r = rand(), kind = cs[0].nod ? "nod" : r < K.nod ? "nod" : r < K.nod + K.short ? "short" : "full", line = "", id = "";
      if (kind !== "nod") {
        var title = o.title ? String(o.title(q.code) || "").trim().replace(/\s+/g, " ") : "", c = tpls(cs[0].fam, kind, title);
        var xs = c[0].length ? c[0] : c[1], tp = xs[Math.floor(rand() * xs.length)];
        if (!tp && !cb) { log("seen", cs[0].moment + " none"); return null; }
        if (tp) { line = fill(tp.text, title); id = tp.id; sz.used[id] = 1; } else kind = "nod";   // a comeback with no free line still nods
      }
      sz.n++; nz.at = t; q.nudged = true;                               // the shared gap + 1 per item
      sz.last = { kind: kind, line: line, id: id, fam: cs[0].fam, code: q.code, why: cs[0].why };
      log("seen", cs[0].moment + " " + kind + (id ? " " + id : ""));
      return { kind: kind, line: line, delay: SEEN.JIT_MS[0] + Math.floor(rand() * (SEEN.JIT_MS[1] - SEEN.JIT_MS[0] + 1)), fam: cs[0].fam, id: id };
    }
    /* the spot gate for the current item, after its pick: the page asks once per wrong reply that carries `spot`; one "jev  spot=..." line */
    function spot() {
      var r = spotOk(q ? { items: recs, wrong: q.wrong, left: q.left, s5: q.s5, help: q.help, since: q.since } : { items: recs });
      log("jev", r.why);
      return { ok: r.ok, why: r.why };
    }
    /* J15: the session state as a storable snap (clocks as seconds-ago; recs last 20). A still-open item with a wrong/help
       rides along as the last items entry, so a reload mid-item keeps its HA weight (a fresh open item adds nothing). */
    function snap() {
      var t = now(), ago = function (at) { return at == null || !isFinite(at) ? null : Math.max(0, (t - at) / 1000); };
      var its = itemsWH.map(function (x) { return { w: x.w, h: x.h }; });
      if (q && (q.wrong > 0 || q.help)) its.push({ w: q.wrong, h: q.help });
      return { v: 1, sid: sid, items: its.slice(-HELP_SCN.HA_ITEMS), nds: nds.map(function (x) { return { agoS: ago(x.at), rescued: !!x.rescued }; }),
        firsts: firsts.slice(), helps: helps.slice(), nudge: { gap: nz.gap, n: nz.n, agoS: ago(nz.at) }, help: { gap: hl.gap, n: hl.n, agoS: ago(hl.at) },
        seenN: sz.n, fams: Object.assign({}, fams), recs: recs.slice(-20).map(function (x) { return { ok: x.ok, gap: x.gap, slow: x.slow | 0 }; }) };
    }
    /* the page goes with this item open and unsolved: one "left before" for Q next time */
    function leave() {
      if (!q || q.solved) return false;
      quits[q.code] = (quits[q.code] || 0) + 1;
      return true;
    }
    return {
      helpEnd: helpEnd, helpNoHelp: function (info) { if (hl.cur) hl.cur.seen = 0; helpHeld(info.via, info.p, info.roll, "nohelp", info.scn); },   // J1: the host found no visible chip, so the modal never showed (its fired action was never seen)
      ev: ev, input: input, tick: tick, vis: vis, away: away, nudgeEnd: nudgeEnd, leave: leave, take: take, spot: spot, jevOut: jevOut, snap: snap,
      dump: function () { return ring.map(function (e) { return JSON.stringify(e); }).join("\n"); },     // JSONL, for tools/benchmarks/bench_seen.mjs
      state: function () {
        return { last: last, counts: Object.assign({}, counts), flowRun: flowRun, lines: lines.slice(), code: q && q.code,
          nudge: { n: nz.n, gap: nz.gap, dismissed: nz.dismissed, taps: nz.taps, last: nz.last, p: pk, on: on.slice() },
          seen: { n: sz.n, used: Object.keys(sz.used), last: sz.last },
          help: { n: hl.n, gap: hl.gap, up: hl.up },
          hold: q ? { code: q.code, n: q.hold.n } : null };
      }
    };
  }
  W.__stemJev = { create: create, p75: p75, stemWords: stemWords, comeback: comeback, S6_WRONG: S6_WRONG, AWAY_STALL_S: AWAY_STALL_S, BACK_QUIET_S: BACK_QUIET_S, ACT: ACT, HELP_P_BOTH: HELP_P_BOTH, HELP_P_ONE: HELP_P_ONE, HELP_SCN: HELP_SCN, HELP_GAP_S: HELP_GAP_S, HELP_GAP_MAX_S: HELP_GAP_MAX_S, NUDGE: NUDGE, HOLD: HOLD, share: share, chance: chance, tree: tree, SEEN: SEEN, SPOT: SPOT, spotOk: spotOk, PREC: PREC, arbitrate: arbitrate, SEEN_TOAST_MS: SEEN_TOAST_MS, CLASSES: CLASSES, BARNUM: BARNUM, FIRST_S: FIRST_S, bucket: bucket, get JEV_TOAST() { return JEV_TOAST; } };

  /* ---- on for all (art. 11); ?jev=0 = off on this device, ?jev=1 = back on ---- */
  var on = false;
  try {
    var sp = new URLSearchParams(location.search), f = sp.get("jev"), tf = sp.get("jevtoast");
    if (f === "0") localStorage.setItem("stem-jev", "0");
    if (f === "1") localStorage.removeItem("stem-jev");
    if (tf === "0") localStorage.setItem("stem-jev-toast", "0");   // JEV-OUT kill switch, stored like ?jev=0 above
    if (tf === "1") localStorage.removeItem("stem-jev-toast");
    JEV_TOAST = localStorage.getItem("stem-jev-toast") !== "0";
    var tm = W.__stemTelemetry;
    on = localStorage.getItem("stem-jev") !== "0" && !(tm && (tm.optedOut(navigator, W) || tm.userOff(localStorage)));
  } catch (e) { on = false; }
  if (!on) return;

  var HK = "stem-jev-h", QK = "stem-jev-q";
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full / blocked */ } }
  var hist = get(HK), quits = get(QK);
  /* J6 off switches: stem-seen-off (permanent, localStorage) and stem-seen-s (this session, sessionStorage; memory when blocked) */
  var SOFF = "stem-seen-off", SSES = "stem-seen-s", SH = "stem-seen-h", sessOff = false;
  function seenOff() {
    try { return sessOff || localStorage.getItem(SOFF) === "1" || sessionStorage.getItem(SSES) === "1"; } catch (e) { return sessOff; }
  }
  /* JEV-DET 2 ONE DICE SEAM: every Jev roll reads dice(). A spec pins one roll (__stemJevRand / __stemHelpRand, read lazily) or seeds the
     whole scenario (__stemDice, tests/pw-browser.mjs jev: <seed>); else Math.random */
  var dice = function (pin) { var f = typeof W[pin] === "function" ? W[pin] : typeof W.__stemDice === "function" ? W.__stemDice : Math.random; return f(); };
  var save = function () { put(HK, hist); }, sid = "s" + Math.random().toString(36).slice(2, 8);
  /* J5/J6 nudge lines: the duck that showed them is gone (Tony Nov 23). JEV-OUT: cluck_say lines now show through jevOut ->
     the toast (JEV_TOAST on, default); the page still gives Jev no `say`, so with ?jevtoast=0 they stay unshown as before.
     Seen peeks stay unshown (ev returns them to the page). Help modal still works, not routed. */
  /* J15: restore the last snap from sessionStorage when it is under 30 min old ({ at, snap } wrapper; a bare snap is taken as fresh) */
  var restore = null;
  try {
    var rawSnap = sessionStorage.getItem("stem-jev-s");
    if (rawSnap) { var wSnap = JSON.parse(rawSnap); if (wSnap && wSnap.snap && typeof wSnap.at === "number") { if (Date.now() - wSnap.at >= 0 && Date.now() - wSnap.at < 30 * 60 * 1000) restore = wSnap.snap; } else if (wSnap && wSnap.v === 1) restore = wSnap; }
  } catch (e) { restore = null; }
  var jev = null;
  function snapSave() { try { if (jev && jev.snap) sessionStorage.setItem("stem-jev-s", JSON.stringify({ at: Date.now(), snap: jev.snap() })); } catch (e) { /* storage blocked */ } }
  jev = create(function () { return performance.now(); }, hist, {
    lines: W.__stemNudgeLines, quits: quits, seenLines: W.__stemSeenLines, seenOff: seenOff, sid: sid, restore: restore,
    title: function (code) { var b = W.stemBank, p = b && b.get && b.get(code); return p && typeof p.title === "string" ? p.title : ""; },
    cluckGated: function (code) {   // JB6: the bank entry exists and carries no `wish` (serve.py view() sets wish:true only with a Cluck key; the page shows CL_COPY.nokey then, cluck.js clIdleSync). Diet mode's served problems also lack `wish`, so only sugar reads gated (the stem-mode cookie is mode.mjs's truth).
      try {
        var b = W.stemBank, p = b && b.get && b.get(code);
        if (!p) return false;
        var ck = String((W.document && W.document.cookie) || "");
        var diet = /(?:^|;\s*)stem-mode=(?:diet|hard)(?:;|$)/.test(ck) && /(?:^|;\s*)stem-mode-v=2(?:;|$)/.test(ck);
        return !diet && !p.wish;
      } catch (e) { return false; }
    },
    size: function (code) {                                          // J6: the item's stem words + choice count (bank items; an upload has no bank entry → none)
      var b = W.stemBank, p = b && b.get && b.get(code);
      if (!p) return null;
      return { w: stemWords(p), ch: Array.isArray(p.choices) ? p.choices.length : null };
    },
    step: function () {                                                // lane 4: the next ladder piece; which kind = the mid count before vs after
      var L = W.stemLadder, mids = function () { return document.querySelectorAll ? document.querySelectorAll("#fcard li.mid:not([hidden])").length : 0; };
      if (!L || !L.step) return "";
      var m = mids();
      return L.step() ? (mids() > m ? "mid" : "arrow") : "";
    },
    rand: function () { return dice("__stemJevRand"); },            // JEV-DET 2: ONE dice seam (dice below); the app never sets any of these
    helpRand: function () { return dice("__stemHelpRand"); },
    helpBlock: function (via) {                                      // "mode": another overlay is up, or the item is already closed (a restored locked item; the lock itself is the one trigger that sees it open)
      var L = W.stemLockHelp, d = W.__drill && W.__drill.state;
      return !L || L.up || (via !== "lock" && !!(d && d.finished));
    },
    helpTel: function (phase, props) {                              // out of this stemT call (jev.ev runs inside it), through the full chain: telemetry.js + the flight recorder
      setTimeout(function () { try { W.stemT("lockhelp", Object.assign({ phase: phase }, props)); } catch (e) { /* never break the app */ } }, 0);
    },
    helpShow: function (info) {                                      // after the verdict UI settles (the strip chip has drawn; 3 s at most) for lock / s5 / s6, at once for s2 / q
      var code = info.code, t0 = Date.now();
      function chipEl() {                                            // the entry that starts a reply today: the wish chip / peek CTA, else the v7 Ask Cluck button (ready only)
        if (!document.querySelectorAll) return null;
        var xs = document.querySelectorAll(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta, #cluckBtn:not([aria-disabled=\"true\"])");
        for (var i = 0; i < xs.length; i++) if (xs[i].getClientRects && xs[i].getClientRects().length) return xs[i];
        return null;
      }
      function go() {
        try {
          if (jev.state().code !== code || document.hidden) return;
          if (!chipEl()) {
            if (Date.now() - t0 < 3000) { setTimeout(go, 150); return; }   // J1: no visible chip to start a reply -> never a blank modal
            jev.helpNoHelp && jev.helpNoHelp(info); return;                 // held reason=nohelp (the item stays spent: the roll already ran)
          }
          if (W.stemLockHelp) W.stemLockHelp.show(info);
        } catch (e) { /* never break the app */ }
      }
      info.delay ? setTimeout(go, info.delay) : go();
    }
  });
  var old = W.stemT, heldId = "";
  /* the lines to PostHog: one "jev_item" per taken item, through telemetry.js's stemT (its gates + strip rules; a no-op without a key) */
  function ship(all) {
    try { jev.take(all).forEach(function (g) { if (old) old("jev_item", { sid: sid, i: g.i, code: g.c, lines: g.l, n_dec: g.n_dec || 0, n_seen: g.n_seen || 0, n_pick120: g.n_pick120 || 0, cls: g.cls }); }); } catch (e) { /* never break the app */ }
  }
  W.stemT = function (name, props) {
    try {
      var r = jev.ev(name, props);
      if (name === "q_open") { ship(false); heldId = ""; }               // the item before it ended; a new item holds nothing yet
      if (name === "pick") { save(); snapSave(); }   // J15: persist the session state on every pick
    } catch (e) { /* never break the app */ }
    return old && old(name, props);
  };
  ["pointerdown", "keydown", "input", "wheel"].forEach(function (k) {
    document.addEventListener(k, function (e) { try { jev.input(k, e); } catch (e) { /* ignore */ } }, { capture: true, passive: true });
  });
  document.addEventListener("visibilitychange", function () { jev.vis(document.hidden); if (document.hidden) ship(true); });   // after telemetry.js's tab_away / bail
  /* J6: a copy inside the question stem (#blocks: not the choices, not Cluck). Where only, never the copied text */
  document.addEventListener("copy", function (e) {
    try {
      var s = W.getSelection && W.getSelection(), b = document.getElementById("blocks"), t = e && e.target;
      if (s && s.rangeCount && b && b.contains(s.getRangeAt(0).commonAncestorContainer) && !(t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable))) jev.ev("_copy");
    } catch (x) { /* ignore */ }
  }, { capture: true, passive: true });
  if (W.addEventListener) {                                           // blur / focus: a desktop window switch keeps the tab visible, so only they see it (jev.away times it)
    W.addEventListener("pagehide", function () { if (jev.leave()) put(QK, quits); snapSave(); ship(true); });   // J15: the last save before the page goes
    W.addEventListener("blur", function () { jev.away("blur", true); });
    W.addEventListener("focus", function () { jev.away("blur", false); });
  }
  /* lane 4: the held pick = the choice the page marks aria-checked inside #q (MC: one; pick all: any ticked) */
  function holdNow() {
    var x = document.querySelector && document.querySelector("#q .opt[aria-checked=true]");
    return x ? x.getAttribute("data-id") || "?" : "";
  }
  if (W.MutationObserver && document.documentElement) {
    new W.MutationObserver(function () {
      try { var c = holdNow(); if (c !== heldId) { heldId = c; jev.ev("_hold", { choice: c }); } } catch (e) { /* never break the app */ }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["aria-checked"] });
  }
  setInterval(jev.tick, 5000);
  W.stemJev = jev.state; W.stemJev.dump = jev.dump; W.stemJev.snap = function () { try { return jev.snap(); } catch (e) { return null; } };
  W.stemJev.helpEnd = function (kind) { try { jev.helpEnd(kind); } catch (e) { /* ignore */ } };   // lockhelp.js tells how the modal went
  W.stemJev.spot = function () { try { return jev.spot(); } catch (e) { return { ok: false, why: "spot=hold why=error" }; } };   // app.js asks (record); off = no stemJev = the plain hint
})();
