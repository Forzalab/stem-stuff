// ===== CODEMAP HEADER (comment only, no logic). Map of all files: CODEMAP.md at the repo root. =====
// FILE: cluck.js
// WHAT: The Cluck genie, part 2 of 3 of the drill page (split-app.mjs): wish render, the reply stream and figures, Cluck's sheet, the ask field. Reaches app.js through bridge.
// START HERE: the reply stream or cache -> §genie; a figure in a reply -> §live-figs; the peek -> §peek; the sheet or its closes -> §sheet; the ask box -> §ask-field.
// FIND A SECTION: grep -n "== §<name> ==" cluck.js   (names below; line numbers are never kept)
// SECTIONS (in file order):
//   §genie           the Cluck genie (easy mode, after a wrong answer)
//   §live-figs       live figures and views in a reply
//   §peek            the peek: start of the steps
//   §sheet           Cluck's sheet: one home for what Cluck shows
//   §ask-field       the ask field
// RELATED:
//   app.js       part 1: owns the drill; bridge.<name> from there
//   shell.js     part 3
//   views.js     OpenUI Lang renderer
// ===== END CODEMAP HEADER =====
/* split-app.mjs (W152): part 2 of 3 of the drill page; index.html runs app.js, cluck.js, shell.js in that order. A name from an earlier part: import it. A name from a later part, or a write to another part's let: bridge.<name>, defined by its own part at its top; never declare a local named bridge. tests/split-gate.test.mjs lints it. */
import { traceparent } from "../pure_logic_modules/incident.mjs";
import { modeOf } from "../pure_logic_modules/mode.mjs";
import { quack } from "../pure_logic_modules/quack.mjs";
import { bodySwipe, clampPos, dimAt, firstStopTop, moreState, progress, radiusAt, sheetLift, sheetPin, snapV1 } from "../pure_logic_modules/sheet.mjs";
import { speakable } from "../pure_logic_modules/speak.mjs";
import { pipeHold, pipeTable, renumberSteps } from "../pure_logic_modules/steps.mjs";
import { drawIn } from "./figures/drawin.js";
import { $, S, bank, bridge, cueRight, esc, frReq, icon, incHTML, maxTries, mockHold, noteAt, painting, rboxSync, renderMath, reqInc, rpUnmount, say, toast, waitReduced, xInc } from "../answer/drill_core/app.js";
Object.defineProperties(bridge, {   // read (or set) from another part as bridge.<name> (split-app.mjs)
  cl: { get: () => cl, enumerable: true },   // let
  clClose: { get: () => clClose, enumerable: true },
  clUserClose: { get: () => clUserClose, enumerable: true },
  clOpen: { get: () => clOpen, enumerable: true },
  qSeen: { get: () => qSeen, enumerable: true },
  wish: { get: () => wish, enumerable: true },   // let
  wishDraw: { get: () => wishDraw, enumerable: true },
  wishEl: { get: () => wishEl, enumerable: true },
  wishFromCache: { get: () => wishFromCache, enumerable: true },
  wishNew: { get: () => wishNew, enumerable: true },
  wishOnWrong: { get: () => wishOnWrong, enumerable: true },
  wishPaint: { get: () => wishPaint, enumerable: true },
  wishReset: { get: () => wishReset, enumerable: true },
});
/* == §genie == */
/* ---------- Cluck the genie (docs/design/EASY.md Phase 4): easy mode, after a wrong answer ----------
   The first wrong answer of a question asks /explain in the background (at most WISH_AUTO questions an hour in this browser), so
   the solution is ready when the student looks. Past the cap nothing fires: "Ask Cluck" does it. The text is plain + $LaTeX$, read
   shown, never spoken (Tony, Oct 5: the voice is gone). A new question stops all of it. */
const WISH_AUTO = 5;
const wishLog = () => { try { return (JSON.parse(localStorage.getItem("stem-wish")) || []).filter(t => Date.now() - t < 3600e3); } catch { return []; } };
function wishLogAdd() { try { localStorage.setItem("stem-wish", JSON.stringify([...wishLog(), Date.now()])); } catch { /* blocked */ } }
const V7 = () => document.documentElement.classList.contains("ui-v7");   // html.ui-v7 (?ui=v7): the one Ask Cluck button (cluck_btn/cluckbtn.js) is the only entry; the old chips / drawer / verdict slot are not drawn
const ENTRY = "#cluckBtn, :is(#wish, .rbox) .wchip";                     // where focus returns when Cluck's sheet closes: the v7 button, else the chip
let wish = null;   // { code, text, started, done, open, failed, ctl, off }
/* a plain 503 from /explain (no X-Incident) = no AI key on this server (a preview deploy, Oct 26): Cluck is off for this page load. No more
   Cluck entries (wishOnWrong); a press that already asked (w.off) gets one line in the sheet, never silence */
let cluckOff = false;
const CLUCK_OFF = "Eggs-tra help currently unavailable.";              // COPY-PENDING
/* BIG PLAN V2 (Tony, Nov 2 23:01): every line of the permanent box that is not Cluck's own reply lives here. COPY-PENDING: Tony vets all of it (the no-key
   note is a calm line now, never a "404": Tony Dec 7). The three starters are app chrome (like .wchip): a tap sends its text through the ask field's pipe (clSend) */
const CL_COPY = {
  idle: "QUACKK QUACK QUACK. quack.",
  starters: ["What is this asking?", "Which formula fits?", "Check my setup"],
  nokey: "Cluck can't help on this one yet~",
  done: "Want my steps? Tap the duck chip under your answer.",
};
/* B7 (ii) (Tony, Oct 18): ONE decision whether a wrong answer streams Cluck's reply in the background, so it is there when the duck (or
   the hint card's CTA) opens him. Jev plugs in here later. Now: only the first PREFETCH_Q questions opened this session (distinct codes,
   sessionStorage "stem-seen-q"), only within the hourly auto budget (WISH_AUTO), never on a restore. No = the "Explain my mistake" chip
   asks when tapped, as past the cap */
const PREFETCH_Q = 2, SEEN = "stem-seen-q";
let seenMem = [];
const seenQ = () => { try { const a = JSON.parse(sessionStorage.getItem(SEEN)); return Array.isArray(a) ? a : seenMem; } catch { return seenMem; } };
function qSeen(code) {
  const a = seenQ(); if (a.length >= PREFETCH_Q || a.includes(code)) return;
  seenMem = [...a, code]; try { sessionStorage.setItem(SEEN, JSON.stringify(seenMem)); } catch { /* blocked: this page only */ }
}
const shouldPrefetch = code => !painting && wishLog().length < WISH_AUTO && seenQ().includes(code);
/* the reply cache (Tony, Oct 18): the finished /explain text, in this browser only (localStorage "stem-cluck"): key = code | sorted picks | build
   (a new deploy = new prompts = a fresh reply), value { text, t }; the last 30 kept, none older than 7 days. A revisit or a reload shows the
   text at once: no new call, no wait lines, no caret. Blocked or full storage = no cache, as before */
const CK = "stem-cluck", CK_MAX = 30, CK_TTL = 7 * 864e5;
/* one number for a try, live and after a reload: a check with no verdict ("pending": no net, a 5xx) is no try, and a "locked" one is not kept
   (app.js saveDone keeps right and wrong ones only). Never an index into S.tries: that one moves when a pending entry goes */
const triesOk = () => (S?.tries || []).filter(t => t.v === "correct" || t.v === "wrong");        // triesOk()[n - 1] = try n
const triesIn = () => (S?.tries || []).filter(t => t.v !== "pending");
const tryNo = t => { const i = S?.tries ? S.tries.indexOf(t) : -1; return i < 0 ? 0 : S.tries.slice(0, i).filter(x => x.v === "correct" || x.v === "wrong").length + (t.v === "pending" ? 0 : 1); };
const triesN = () => tryNo(triesIn().at(-1));
const ckKey = (code, t, n) => { const p = t ? (t.c ?? t.a ?? "") : ""; return "v2|" + code + "|" + (window.stemRedo?.has(code) ? window.stemRedo.get().n : "-") + "|" + (Number.isInteger(n) ? n : (S && S.code === code ? triesN() : 0)) + "|" + (t && Number.isInteger(t.part) ? t.part + ":" : "") + (Array.isArray(p) ? [...p].map(String).sort().join(",") : String(p)) + "|" + (document.querySelector('meta[name="stem-build"]')?.content || "dev"); };
/* F3 (desync): key = "v2|" code | round ("-" outside a redo round, the value check() sends) | tries used so far | sorted picks | build. The round and the
   tries decided the reply on the server (REVEAL, the pre-try rule), so they are part of the key. Old-shape keys (no "v2|") never match: they die by TTL / the cap.
   A reply the server marked closed / REVEAL yes (response header X-Cluck-Reveal: 1) is never put in: ckOk(r) is true only for an explicit "0" (no header = unknown = not cached) */
const ckOk = r => !!r && r.headers.get("X-Cluck-Reveal") === "0";
const ckAll = () => { try { const o = JSON.parse(localStorage.getItem(CK)); return o && typeof o === "object" ? Object.entries(o).filter(([, v]) => v && typeof v.text === "string" && Date.now() - v.t < CK_TTL) : []; } catch { return []; } };
const ckGet = key => ckAll().find(([k]) => k === key)?.[1].text || "";
function ckPut(key, text) {
  try { localStorage.setItem(CK, JSON.stringify(Object.fromEntries([...ckAll().filter(([k]) => k !== key), [key, { text, t: Date.now() }]].slice(-CK_MAX)))); } catch { /* blocked or full */ }
}
function wishFromCache(w) {                                                // a hit: the wish is finished already, shown whole (no fetch, no caret, no typing)
  // TQ-12C8AE rides the one thread store (§ask-field, stem-cluck-thread): wishNew/clThreadLoad already restored the chat turns, hit or miss here
  if (!S || S.code !== w.code || !S.tries.length) return false;
  /* TQ-12C8AE: the reply was stored under the try it explained, at the try count then; on a re-entry the last try may be a later one
     (a right pick after the miss), so probe every graded try under both keys: its index key (the count when it was the ask) and the
     legacy current-length key. The try Cluck would explain now (askTry, else the latest wrong) is probed first.
     But when that try IS a miss (askTry: the latest wrong, or the last try on a non-multi), it is the only candidate: probing
     older tries served the FIRST miss's reply after a 2nd wrong and no new /explain ever fired for the new value (cluck-v2). */
  const at = askTry(), wrong = [...S.tries].reverse().find(x => x.v === "wrong");
  const cands = [...new Set(at?.v === "wrong" ? [at] : [at, wrong, ...triesIn().reverse()].filter(Boolean))];
  for (const t of cands) {
    const i = tryNo(t), mine = rpList(w.code).find(e => !e.c && e.i === i && e.lost == null);
    if (mine) { const text = mine.text; Object.assign(w, { key: ckKey(w.code, t, i), n: i, tr: clTry(t), text, quack: mine.q, done: true, started: true, failed: 0, shown: text.length, pos: text.length, skip: true, at: 1 }); return true; }
    for (const key of [...new Set([ckKey(w.code, t, i), ckKey(w.code, t)])]) {
      if (w._thCmp?.text && key === w._thCmp.key) continue;
      const text = ckGet(key);
      if (!text) continue;
      Object.assign(w, { key, n: i, tr: clTry(t), text, done: true, started: true, failed: 0, shown: text.length, pos: text.length, skip: true, at: 1 });
      rpSave(w, i, text);
      return true;
    }
  }
  if (w._thCmp?.text && w._thCmp.key === ckKey(w.code, S.tries.at(-1))) { Object.assign(w, { key: w._thCmp.key, text: "", done: true, started: true, failed: 0, shown: 0, pos: 0, at: 1, skip: true, thought: true }); return true; }
  return false;
}
function wishEl() {
  let el = $("#wish");
  if (!el) { el = document.createElement("div"); el.id = "wish"; el.className = "wish"; el.hidden = true; $("#fb").after(el); }
  return el;
}
function wishReset() {
  if (wish && wish.ctl) wish.ctl.abort();
  wish = null;
  const el = $("#wish"); if (el) { el.innerHTML = ""; el.hidden = true; el.classList.remove("gone"); }
  document.querySelectorAll(".cl-peek, .cl-room").forEach(p => p.remove());
  clReset();
  window.stemCluckBtn?.sync();
}
function wishNew(ex) {                                                       // a real wish; the idle one it replaces hands over its spent questions (the server counts per question). prev: a second try keeps the chat, the Compare and a reply still on its way; an idle wish still answering its starter chip counts as prev too (TQ-0703A8)
  const prev = wish && wish.code === S.code && (!wish.idle || wish.busy) ? wish : null;
  const spent = wish && wish.idle && !prev && wish.code === S.code ? wish.chat.filter(t => t.role === "user").length + (wish.spent || 0) - (wish.free || 0) : 0;   // free: the starter chip's one ask is not counted (the server does not count it either)
  if (wish && wish.ctl && !(prev && prev.busy)) wish.ctl.abort();
  if (wish && wish.idle && cl) { if (!prev) clEmpty(); clBox().innerHTML = ""; cl.el.querySelector("#clTabEP .cl-quack")?.remove(); if (!cl.pin?.q?.matches(".vc-slot")) clPinReset(); }   // a card just placed keeps its place
  const w = (wish = Object.assign(newWish(), { spent }, ex));
  if (prev) Object.assign(w, { chat: prev.chat, cmp: prev.cmp, _thCmp: prev._thCmp, _thDone: prev._thDone || prev.idle, busy: !!prev.busy, spent: prev.spent ?? spent, free: prev.free || 0, out: !!prev.out });
  else clThreadLoad(w);   // TQ-5F5478: this question's saved thread (chat turns + Compare) rides along, so a reload / switch-back shows it again
  w.n = tryNo(askTry());
  if (prev && prev.n && prev.n !== w.n) clFreeze(prev);                    // a new try: the old reply stays, the live box moves on
  clFlow(w);
  return w;
}
const idleWish = () => Object.assign(newWish(), { text: CL_COPY.idle, done: true, started: true, shown: CL_COPY.idle.length, pos: CL_COPY.idle.length, skip: true, at: 1, said: true, idle: true, key: "idle|" + S.code });
/* TQ-EE2ECF: saved tries come back (a reload, a switch back) and this browser has no reply for them: the idle wish stays, as it does live after a multi's try.
   Dropping it, or an unstarted wish in its place, leaves the ask field off for good. Looks on a spare wish, so a miss clears nothing */
const idleStays = () => { if (!wish || !wish.idle || wish.code !== S.code) return false; const p = Object.assign(newWish(), { started: false }); clThreadLoad(p); return !wishFromCache(p); };
const newWish = () => ({ code: S.code, n: 0, text: "", started: true, done: false, open: false, failed: 0, shown: 0, at: 0, said: false, chat: [], busy: false, out: false });
/* One text source: the box always shows the live /explain stream (saccharine.narration is no longer read here). */
function wishOnWrong() {
  if (mockHold()) return;
  if (modeOf() !== "sugar" || !S || !S.prob.wish || cluckOff) return;       // only questions with a presolved key; no key on the server: no entry
  /* a later miss redrew the hint card: Cluck's peek goes back in. A NEW miss (another try than the one the text explains, e.g. a 2nd wrong
     number) restarts the stream with the latest try, so the box never keeps explaining the first one (C4a, "stream every miss") */
  if (wish && wish.code === S.code && !wish.idle && !(wish.started && wish.key && wish.key !== ckKey(wish.code, askTry()))) { wishPaint(); window.stemCluckBtn?.sheen("wrong"); return; }
  if (painting && V7() && idleStays()) return;
  if (!painting) rpForget(tryNo(askTry()));                  // a try just graded has no reply yet: a saved one is from a wiped record
  const w = wishNew();
  /* a wrong answer never opens Cluck by itself (B7 ii, Tony Oct 18):
     Desktop with the sheet already open (the free steps): it turns to Cluck's text, as before */
  const auto = () => { if (!cl || !cl.open || w.open) return; if (bridge.sideMQ.matches) clOpen("explain", ENTRY, true); else clTab("explain", false); };
  if (wishFromCache(w)) { wishPaint(); window.stemCluckBtn?.sheen("wrong"); clPinReply(w); auto(); return; }   // a reply we already have: no call
  if (!shouldPrefetch(w.code)) w.started = false;                         // no prefetch: the Ask Cluck button asks (no auto call)
  wishPaint();
  window.stemCluckBtn?.sheen("wrong");                                    // a wrong try unlocked Cluck: the one button sheens (v7)
  if (w.started) { wishStart(true); clPinReply(w); auto(); }                             // the reply streams now, in the background: one request, reused on open
}
const scratchTail = () => ($("#scratch")?.value || "").slice(-1500);      // the newest work: the NOTE reads the move (serve.py SCRATCH_MAX)
const askTry = () => (S.prob.type === "multi" && [...S.tries].reverse().find(x => x.v === "wrong")) || triesIn().at(-1) || S.tries.at(-1) || {};   // the try Cluck is asked about (/explain and /chat agree)
const wishRound = code => (window.stemRedo.has(code) ? { round: window.stemRedo.get().n } : {});   // app.js check()'s expression: a redo round's tries namespace
/* telemetry (cluck_ask / cluck_reply): where the student is when Cluck is asked. code = the bank, item = the question; telemetry.js scrubs the text */
const ckTel = () => ({ code: bank ? bank.code : null, item: S ? S.code : null, tries_left: S ? Math.max(0, maxTries(S.prob) - S.tries.length) : null, after_wrong: !!S && S.tries.some(x => x.v === "wrong") });
async function wishStart(auto) {
  const w = wish, t = askTry(), key = ckKey(w.code, t, tryNo(t));   // a multi: the part that was missed (the newest try may be a later right part: the drawer's Ask Cluck came after it); the count is the explained try's own index, so a re-entry probes back to it (TQ-12C8AE)
  w.n = tryNo(t); w.s = rpSig(t); clFlow(w);
  w.fresh = true;                                         // FIG-DRAW-IN: this reply is being streamed now (a cache hit never sets it: static)
  w.key = key; w.tr = clTry(t);                                                           // the try this text explains (Compare: a later right one needs its own)
  w.started = true; w.ctl = new AbortController();
  clFlushOpen();                                                             // a pending phone build lands before this stream needs the sheet
  clWait();                                                                  // T1: a new ask turns the sheet's wheel on at once (it may already be open on desktop)
  w.stg?.stop(); w.stg = Stages.make({ host: () => wishStgHost(w) });         // stages.js: the reply's real steps, shown in the sheet only while it is open
  window.stemT?.("_ask");   // telemetry: cluck_stream's first_token_ms starts here
  if (!auto) window.stemT?.("cluck_ask", { kind: "explain", ...ckTel(), item: w.code, text: "" });   // telemetry: an Explain press (the background ask is not the student's)
  if (auto) wishLogAdd();
  const t0 = Date.now(), tp = traceparent(), inc = x => reqInc("explain", "/explain", t0, { q: w.code, tp, ...x }), fr = frReq("explain", tp);
  let r = null, bytes = 0, err = null, ftok = null, cacheable = false;
  try {
    window.stemBrainrot?.fold?.();                                        // Tony, Nov 3: Cluck starts to generate: the brainrot folds (desktop)
    r = await fetch("explain", { method: "POST", headers: { "content-type": "application/json", traceparent: tp }, credentials: "same-origin",
      body: JSON.stringify({ code: w.code, answer: t.c ?? t.a ?? "", part: t.part, auto, scratch: scratchTail(), stages: true, ...wishRound(w.code) }), signal: w.ctl.signal });   // part: a multi's part (W110); the server grades the pick itself
    fr.h(r); cacheable = ckOk(r);                                          // F3: the server's reveal mark
    if (!r.ok || !r.body) {
      const sc = xInc(r)[0];                                               // a 503 with a server code (out of credit): a failure shown like any other;
      w.failed = r.status === 503 && sc ? 1 : r.status || 1;                // a plain 404/503 = no Cluck here (hidden), 429 = the cap: no incident
      if (![404, 429, 503].includes(r.status) || sc) w.inc = inc({ r, bytes: 0 });
      if (r.status === 503 && !sc) { cluckOff = true; w.off = !auto; }     // no key here: a press (not the background ask) says so in the sheet
    }
    else {
      const rd = r.body.getReader(), dec = new TextDecoder(), sp = { buf: "" };
      let swap = null;
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        bytes += value.length; fr.f();
        const c = Stages.feed(sp, dec.decode(value, { stream: true }));
        clFlushOpen();                                                       // stage rows + the wish area first (w.open): a pending phone build beats the first event/text
        for (const e of c.events) e.error ? (err = e) : typeof e.replace === "string" ? (swap = e.replace) : w.stg.event(e);       // an {"error": "S-XXXXX"} line: the server's in-band failure (status was 200 already); {"replace"}: the subject pass's fixed text
        w.text += c.text;
        window.stemT?.("_tok");   // telemetry: first chunk time
        if (ftok == null) ftok = Date.now() - t0;
        if (wish === w && w.open) wishText();
        if (wish === w) peekText();
      }
      fr.e(bytes);
      if (swap !== null && !err) wishSwap(w, swap);
      if (err && w.text) { w.text = cutClean(w.text); w.lost = true; }   // Tony 19:37 Nov 3: a reply that died mid-way keeps its whole lines, then one clean line
      if (err) { w.failed = 1; w.inc = inc({ why: err.why, server: err.error, status: err.why === "budget_cap" ? 503 : 502, phase: w.text ? "stream" : "headers", bytes }); }   // the in-band error = the unstaged 503/502 (X-Incident): the same incident, its reason and the server's code
      else if (!w.text && !w.ctl.signal.aborted) { w.failed = 1; w.inc = inc({ why: "empty", phase: "stream", bytes, status: r.status }); }   // 200 and then nothing
    }
  } catch (e) { fr.x(e); if (!w.ctl.signal.aborted) { w.failed = 1; w.inc = inc(r ? { e, phase: "stream", bytes, status: r.status } : { e }); } }   // r: the headers came, the stream broke
  clFlushOpen();                                                             // done/error line: the build lands before the tick paint and wishDraw below
  w.ctl.signal.aborted ? w.stg.stop() : w.stg.finish(!w.failed && !!w.text);   // the tick only for a whole reply
  w.done = true;
  if (!w.failed && w.text && !w.ctl.signal.aborted && cacheable) ckPut(key, w.text);
  if (!w.failed && !w.ctl.signal.aborted) rpSave(w, w.n, w.text);   // a whole reply only: not a failure, not one cut by leaving the question
  window.stemT?.("cluck_stream", { code: w.code, chars: w.text.length, figs: (w.text.match(WFIG) || []).length, failed: w.failed || 0, auto: !!auto });   // telemetry
  window.stemT?.("cluck_reply", { kind: auto ? "wish" : "explain", ...ckTel(), item: w.code, ok: !w.failed && !!w.text && !w.ctl.signal.aborted, error: w.ctl.signal.aborted ? "aborted" : w.failed ? (err ? String(err.why || err.error || "stream") : "status " + w.failed) : "", chars: w.text.length, first_token_ms: ftok, total_ms: Date.now() - t0, auto: !!auto, text: w.text });   // telemetry
  if (wish !== w) return;
  if (w.failed === 429) { w.started = false; w.failed = 0; w.capped = true; }   // the server's cap: the student can still ask
  wishPaint();
  if (!w.failed && w.text && !w.open) window.stemCluckBtn?.sheen("reply");   // the reply is ready and the sheet is closed: the button sheens (v7)
  if (w.open) wishDraw();                                                  // an open sheet shows the failure, not a caret forever (G2c row 23)
}
/* the subject pass (serve.py subject_pass, Tony Nov 3 19:26 "stream first, then FLASH the correct text back"): the streamed reply is
   swapped for the fixed one. Same lines (the server checks); a line that changed and holds no math, fence or table is re-drawn in place with
   a short fade (.wswap); figures, math and views keep their DOM. Still typing (or the sheet is closed): the next draw just uses the new text. */
function wishSwap(w, t) {
  const a = w.text.split("\n"), b = t.split("\n"), x = wish === w && w.open && w.ended ? clBox() : null;
  w.text = t;
  if (!x || a.length !== b.length) return;
  a.forEach((o, i) => {
    if (o === b[i] || /[$`|\u0001]/.test(o + b[i]) || !o.trim()) return;
    const want = o.replace(/\*\*/g, "").replace(/^\s*- /, "").trim();
    const el = [...x.querySelectorAll(".wl, li, p")].find(e => !e.querySelector(".fig, .katex, .wl, li") && e.textContent.trim() === want);
    if (!el) return;
    const tmp = document.createElement("div");
    tmp.innerHTML = wishHTML(b[i]);
    const n = el.tagName === "LI" ? tmp.querySelector("li") : tmp.firstElementChild;
    if (!n) return;
    n.classList.add("wswap");
    el.replaceWith(n);
  });
  w.shown = w.pos = w.drawn = t.length;                                   // drawn = shown: no full redraw, so the figures keep their nodes
}
/* a reply that died mid-way (an in-band error: 402, timeout, cut at max_tokens): drop the server's "stopped early" line, an unclosed fence,
   the half line at the end and a lead-in that promised a figure (ends with ":"), and the empty gaps a dropped figure left */
const LEADIN = /:\s*$/;   // a line that promised a figure; the one rule for cutClean, slotsResolve and figDrop
function cutClean(t) {
  let s = t.replace(/\n?\(Cluck stopped early\. Sorry!\)\s*$/, "");
  if ((s.match(/```/g) || []).length % 2) s = s.slice(0, s.lastIndexOf("```"));
  const lines = s.replace(/\s+$/, "").split("\n");
  if (lines.length && !/[.!?)\]$]\s*$|[^\x00-\x7f]\s*$/.test(lines.at(-1))) lines.pop();
  while (lines.length && (LEADIN.test(lines.at(-1)) || !lines.at(-1).trim())) lines.pop();
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}
function keepShown(t, n) {                                                 // no whole line yet (TQ-BD99C4): the typed text up to its last sentence, else word; never inside $..$ or **..**
  let s = t.slice(0, n), open = -1;
  if ((s.match(/```/g) || []).length % 2) s = s.slice(0, s.lastIndexOf("```"));
  let m = s.replace(/(\$\$)(?:[\s\S]*?\$\$)?|(\$)(?:[^$\n]*\$)?|(\*\*)(?:[\s\S]*?\*\*)?/g, (x, a, b, c, i) => { if (x === (a || b || c) && open < 0) open = i; return "x".repeat(x.length); });
  if (open >= 0) { s = s.slice(0, open); m = m.slice(0, open); }
  const end = [...m.matchAll(/(?<!^\s*\d+)[.!?](?=\s|$)/gm)].at(-1);
  if (end) return s.slice(0, end.index + 1);
  if (open < 0 && !/^\s/.test(t.slice(s.length))) m = m.replace(/\S+$/, "");   // the last word is still being typed
  const kept = s.slice(0, m.trimEnd().length);
  return /[\p{L}\p{N}]/u.test(kept) ? kept + " ..." : "";
}
function wishRetry(w) {                                                    // the chip and the sheet's "Try again": a fresh request
  Object.assign(w, { failed: 0, lost: false, capped: false, inc: null, stg: null, text: "", done: false, shown: 0, pos: 0, at: 0, tick: 0, skip: false, said: false, drawn: 0, ended: false });
  wishStart(false); clPinReply(w);
}
/* text: one line per line, the Mathy flow (design: brain topics/ai-tutor-ux.md): sentences with $..$ math and **bold** key numbers; "1. Title — subtitle" opens a step (Gemini's steps, alt's mock) that holds what
   follows until the next step or a "---" rule; "- " lines in a row make one short list (the ChatGPT break-up, Tony's ref); a line
   that is only math ($$..$$ or $..$) is display math, and display lines in a row share one tinted callout, one equation per line; a table row
   (2+ spaces between cells) in the mono face so its columns line up */
const WDISP = /^\s*\$\$?([^$]+)\$\$?\s*$/;
const wishMath = (x, d, m) => { try { return renderMath(x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), d); } catch { return m; } };
/* `code` in a reply (W113 vet: proof-b showed `lo = mid` with its backticks): the code span, never math or emphasis inside it.
   Inline emphasis (Tony Dec 8, fmt5 V2): *italic* / _italic_, **bold**, __underline__, ***both***; math is protected just like code.
   A marker needs a non-space inside and no word character on its outer side, so a*b, snake_case and x__init__y stay literal. */
const WORDC = /[0-9A-Za-z_\u00c0-\u024f]/;
const wRun = (s, i) => { const c = s[i]; let n = 1; while (s[i + n] === c) n++; return n; };
const wMark = (s, i) => {
  const c = s[i]; if (c !== "*" && c !== "_") return null;
  const run = wRun(s, i); if (run > 3 || (i > 0 && WORDC.test(s[i - 1]))) return null;
  const mark = (n, kind) => (run === n && s[i + n] !== undefined && !/\s/.test(s[i + n]) ? { c, n, kind } : null);
  return c === "*" ? (mark(3, "bi") || mark(2, "b") || mark(1, "i")) : (mark(2, "u") || mark(1, "i"));
};
const wClose = (s, i, n) => (i > 0 && !/\s/.test(s[i - 1]) && (s[i + n] === undefined || !WORDC.test(s[i + n])));
const wFind = (s, from, c, n) => {
  let depth = 0;
  for (let i = from; i < s.length;) {
    if (s[i] !== c) { i++; continue; }
    const run = wRun(s, i);
    if (run === n) {
      if (wClose(s, i, n)) { if (!depth) return i; depth--; }
      else if (i > 0 && !WORDC.test(s[i - 1]) && s[i + n] !== undefined && !/\s/.test(s[i + n])) depth++;
    }
    i += run;
  }
  return -1;
};
const WEMPH = { i: ["em"], b: ["b"], u: ["u"], bi: ["b", "em"] };
function wEmph(s) {
  let out = "", i = 0;
  while (i < s.length) {
    if (s[i] !== "*" && s[i] !== "_") { out += s[i++]; continue; }
    const m = wMark(s, i), run = wRun(s, i), close = m ? wFind(s, i + m.n, m.c, m.n) : -1;
    if (!m || close < 0) { out += s.slice(i, i + run); i += run; continue; }
    out += WEMPH[m.kind].reduceRight((h, tag) => `<${tag}>${h}</${tag}>`, wEmph(s.slice(i + m.n, close)));
    i = close + m.n;
  }
  return out;
}
const wishLine = l => esc(l).split(/`([^`\n]+)`/).map((s, i) => {
  if (i % 2) return `<code class="wcode">${s}</code>`;
  const maths = [];
  const prot = s.replace(/\$\$?[^$]+\$\$?/g, (m) => {
    maths.push(wishMath(m.startsWith("$$") ? m.slice(2, -2) : m.slice(1, -1), false, m));
    return `\u0003${maths.length - 1}\u0004`;
  });
  return wEmph(prot).replace(/\u0003(\d+)\u0004/g, (_, k) => maths[+k]);
}).join("") || "&nbsp;";
const WSTEP = /^\s*(\d{1,2})[.)]\s+(.+)$/;
/* == §live-figs == */
/* live figures (serve.py + livefig.py, Claude path only): the server sends at most one checked graph block per reply as
   "\n```fig\n<json>\n```\n". wishHTML puts a .wfig placeholder in its place (an unclosed fence shows nothing: never raw JSON);
   wishFigs draws it with Graph.render, the bank-figure path, once per figure (the drawn node is reused on every redraw). */
const figGone = new Set(), WFIG = /\n?```fig\n([^\n]*)\n```\n?/g, figJSON = [], figEl = [];
const figKey = j => { let k = figJSON.indexOf(j); if (k < 0) { k = figJSON.length; figJSON.push(j); } return k; };
/* a view (P4.1, views_gate.py): the server sends gated OpenUI Lang programs (with ```fig, at most two visuals a reply, todo 113) as "\n```openui\n<program>\n```\n", in the
   same one-figure slot; its key is the program behind a \u0002 mark. wishFigs draws it with views.js (loaded lazily); nothing drawn: its alt text. */
const WOUI = /\n?```openui\n([\s\S]*?)\n```\n?/g, OUI = "\u0002";
const ouiAlt = s => (/^\w+ = Geometry\(.*,\s*"((?:[^"\\]|\\.)*)"\)\s*$/m.exec(s) || [])[1] || "";
/* a figure the server is still drawing (serve.py v4_visible, Nov 3): the words stream on past a one-char anchor \u0005 where a dropped figure was; at the
   reply's end \u0006<fence or nothing>\u0007 follows. slotsResolve puts the fill AT the anchor, or removes the anchor and its blank line: while pending
   (and for good when nothing was drawn) the anchor leaves no DOM, so no gap and no empty box. Stripped of every control char, never shown. */
const SLOT_FILL = /\u0006([\s\S]*?)\u0007/;
function leadOut(a) {                                                    // text before a dropped figure: its ":" lead-in line goes, the blank line above it stays
  const x = a.replace(/\n+$/, ""), i = x.lastIndexOf("\n");
  return LEADIN.test(x.slice(i + 1)) ? x.slice(0, i + 1) : a.replace(/\n+$/, "\n");
}
function slotsResolve(t) {
  if (!/[\u0005-\u0007]/.test(t)) return t;
  const m = SLOT_FILL.exec(t), fill = m ? m[1] : "";
  t = m ? t.slice(0, m.index) + t.slice(m.index + m[0].length) : t.replace(/\u0006[\s\S]*$/, "");
  const i = t.indexOf("\u0005");
  if (i >= 0) {
    const a = t.slice(0, i), b = t.slice(i + 1);
    t = fill ? a + fill + b : leadOut(a) + b.replace(/^\n+/, "");   // pending or nothing drawn: the lead-in goes too (no status line stands in: Tony, Nov 4)
  }
  return t.replace(/[\u0005-\u0007]/g, "");
}
const stripFigs = t => slotsResolve(t).replace(WFIG, "\n").replace(WOUI, "\n").replace(/```[\s\S]*$/, "");
/* the static fallback (todo 113 spec, Tony Oct 28: "a STATIC IMAGE of the same visual, never an error box"): every view, once drawn, is drawn
   again off screen at STATIC_W px and kept as an image (SVG foreignObject, its computed look inlined). A phone too narrow for the view (the
   slot under TINY_W px, or the view wider than its slot) shows that image, scaled to fit; a later draw of the same program that fails shows it
   too. Nothing drawn and no image yet: the alt text, as before. */
const STATIC_W = 420, TINY_W = 300, staticImg = new Map();             // program -> data: URL of its image
const VIEW_DRAWN = ".vw-slot.on:not(.vw-fallback) > *";                // any drawn child (a Table-only view has no svg or p)
const LOOK = ["display", "box-sizing", "width", "height", "margin", "padding", "border", "border-collapse", "border-spacing", "font", "line-height",
  "letter-spacing", "text-align", "vertical-align", "white-space", "color", "background-color", "fill", "stroke", "stroke-width", "stroke-dasharray",
  "opacity", "text-anchor", "dominant-baseline", "font-variant-numeric", "flex-direction", "flex-wrap", "gap", "align-items", "justify-content"];
function inlineLook(src, dst) {
  if (src.nodeType !== 1) return;
  const cs = getComputedStyle(src);
  dst.setAttribute("style", LOOK.map(p => `${p}:${cs.getPropertyValue(p)}`).join(";"));
  dst.removeAttribute("class");
  for (let i = 0; i < src.children.length; i++) inlineLook(src.children[i], dst.children[i]);
}
function viewImage(V, src) {
  if (staticImg.has(src)) return staticImg.get(src);
  const host = document.createElement("div");
  host.className = "wtext";                                              // the reply's own cascade
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${STATIC_W}px;visibility:hidden;pointer-events:none`;
  const ph = document.createElement("div");
  ph.className = "fig wfig wview";
  host.append(ph); document.body.append(host);
  let url = null;
  try {
    V.render(src, ph, {});
    for (const b of ph.querySelectorAll(".vw-foot")) b.remove();           // a stepper's Back / Next: no buttons in a picture
    if (ph.querySelector(VIEW_DRAWN)) {
      const copy = ph.cloneNode(true);
      inlineLook(ph, copy);
      const w = STATIC_W, h = Math.ceil(ph.getBoundingClientRect().height) + 2;
      copy.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject width="100%" height="100%">${
        new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`;
      url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    }
  } catch (e) { console.error(e); }
  host.remove();
  if (url) staticImg.set(src, url);
  return url;
}
function showStatic(ph, url, alt) {
  const img = document.createElement("img");
  img.className = "vw-static"; img.src = url; img.alt = alt || "figure"; img.decoding = "async";
  ph.replaceChildren(img); ph.classList.add("wstatic");
}
const tooNarrow = ph => ph.clientWidth < TINY_W || [...ph.querySelectorAll(".vw-slot.on > *")].some(x => x.scrollWidth > ph.clientWidth + 1);
function figDrop(ph) {                                                   // a figure that drew nothing: its placeholder, the gaps around it and a ":" lead-in line right before it
  const gap = e => e && e.classList.contains("wgap");
  while (gap(ph.previousElementSibling)) ph.previousElementSibling.remove();
  while (gap(ph.nextElementSibling)) ph.nextElementSibling.remove();
  const p = ph.previousElementSibling;
  if (p && p.classList.contains("wl") && !p.classList.contains("wstep") && LEADIN.test(p.textContent)) p.remove();
  ph.remove();
}
/* the stepper's end cheer (Tony, Nov 8): the last step of a Cluck stepper, the first time -> the duck avatar rolls 360° fast, then a warm,
   slow, solid pastel confetti. Nothing under prefers-reduced-motion. views.js Steps sends "vw-steps-end" (bubbles). */
const CHEER_PASTEL = ["#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff", "#bdb2ff", "#ffc6ff"];
document.addEventListener("vw-steps-end", e => {
  if (waitReduced()) return;
  const av = [...document.querySelectorAll("#cluck .cl-av")].find(a => a.offsetParent !== null);
  const roll = av ? av.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 450, easing: "cubic-bezier(.4,0,.2,1)" }).finished.catch(() => {}) : Promise.resolve();
  /* iteration 2: the confetti falls inside the stepper (rewards/fx.js confettiIn: a canvas in that element), never over the input or a toast */
  const par = e.target instanceof Element ? e.target : null, f = par && window.FX && window.FX.confettiIn ? window.FX.confettiIn(par) : null;
  roll.then(() => {
    if (!f) return;
    Promise.resolve(f({ particleCount: 60, spread: 110, startVelocity: 14, gravity: .35, drift: 0, ticks: 360, scalar: 1, colors: CHEER_PASTEL,
      shapes: ["circle", "square"], flat: true, origin: { x: .5, y: .1 }, disableForReducedMotion: true })).finally(() => f.canvas.remove());
  });
});
function wishFigs(root) {
  for (const ph of root.querySelectorAll(".wfig[data-f]")) {
    const k = +ph.dataset.f, done = figEl[k];
    if (figGone.has(k)) { figDrop(ph); continue; }                      // drawn nothing before: it stays gone on every redraw
    if (done && !done.isConnected) { ph.replaceWith(done); continue; }
    ph.removeAttribute("data-f");
    if (figJSON[k].startsWith(OUI)) {                                     // an ```openui view: views.js draws it into the placeholder
      const src = figJSON[k].slice(1), alt = ouiAlt(src), off = () => { figGone.add(k); figDrop(ph); };   // nothing drawn, no image: nothing at all, not a box with the description (Nov 3 prod, PHYS_NYT)
      const fresh = !!(wish && wish.fresh);                                // FIG-DRAW-IN: read before the async import; wish may be another reply by .then
      ph.classList.add("wview"); ph.setAttribute("role", "figure"); ph.setAttribute("aria-label", alt || "figure");
      import("./openui_views/views.js").then(V => {
        let drawn = false;
        try { V.render(src, ph, {}); drawn = !!ph.querySelector(VIEW_DRAWN); } catch (e) { console.error(e); }
        const url = drawn || staticImg.has(src) ? viewImage(V, src) : null;   // pre-rendered once it drew (W113 static fallback)
        if (url && (!drawn || tooNarrow(ph))) showStatic(ph, url, alt);
        else if (!drawn) off();
        else drawIn(ph, { fresh });                                          // FIG-DRAW-IN: a fresh reply's figure draws in; the static image and a cached reply never do
      }).catch(e => { console.error(e); if (staticImg.has(src)) showStatic(ph, staticImg.get(src), alt); else off(); });
      if (!done) figEl[k] = ph;
      continue;
    }
    let b = null; try { b = JSON.parse(figJSON[k]); } catch { /* the server checked it; a parse is still never trusted */ }
    if (!b || b.type !== "graph") { figGone.add(k); figDrop(ph); continue; }
    ph._block = b; ph.setAttribute("role", "img"); ph.setAttribute("aria-label", b.alt || "figure");
    try { Graph.render(ph, b); } catch (e) { console.error(e); figGone.add(k); figDrop(ph); continue; }
    if (ph.querySelector("svg")) drawIn(ph, { fresh: !!(wish && wish.fresh) });   // FIG-DRAW-IN: only a reply streamed now draws its figure in
    if (!done) figEl[k] = ph;
  }
}                                // "1. Find the momentum before — only one cart moves"
function wishHTML(t, ended) {
  t = slotsResolve(t);
  let out = "", step = null, eqs = [], li = [];
  const put = h => { if (step === null) out += h; else step += h; };
  const flush = () => {
    if (eqs.length) put(`<div class="wl wmath${eqs.length === 1 && eqs[0].includes("boxed") ? " wans" : ""}">${eqs.join("")}</div>`);   // a lone boxed answer: no box around the box
    if (li.length) put(`<ul class="wl wlist">${li.join("")}</ul>`);
    eqs = []; li = [];
  };
  const close = () => { flush(); if (step !== null) { out += step + "</div></div>"; step = null; } };
  t = t.replace(WFIG, (m, j) => `\n\u0001FIG${figKey(j)}\n`).replace(WOUI, (m, p) => `\n\u0001FIG${figKey(OUI + p)}\n`).replace(/```[\s\S]*$/, "");   // a live figure: its placeholder; an open fence waits
  t = renumberSteps(t);                                                   // badges count 1, 2, 3 whatever digits the model typed ("1." every time is common)
  t = t.replace(/^\s*\$\$\s*\n([\s\S]*?)\n\s*\$\$\s*$/gm, (m, x) => "$$" + x.trim().replace(/\s*\n\s*/g, " ") + "$$");   // live models put $$ on lines of their own (Oct 5): one display line
  const lines = t.replace(/\s+$/, "").split("\n");                       // a trailing newline (text cut mid-stream after a line) is not a blank line: no gap at the end
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], fg = /^\u0001FIG(\d+)$/.exec(l);
    if (fg) { flush(); put(`<div class="fig wfig" data-f="${fg[1]}"></div>`); continue; }
    const s = WSTEP.exec(l), d = l.match(WDISP), b = /^\s*[-*] (.*)$/.exec(l);
    if (s) {                                                              // a step (Gemini's steps widget): number on a dotted line, title, small subtitle
      close();
      const [title, sub] = s[2].split(/\s+[—–]\s+/);
      step = `<div class="wl wstep"><span class="wnum" aria-hidden="true">${s[1]}</span><div class="wsbody"><div class="wstitle">${wishLine(title)}</div>${
        sub ? `<div class="wssub">${wishLine(sub)}</div>` : ""}`;
      continue;
    }
    if (/^\s*---+\s*$/.test(l)) { close(); out += '<hr class="wrule">'; continue; }   // the steps end: the answer comes after the rule
    if (d) { if (li.length) flush(); eqs.push(`<div class="weq">${wishMath(esc(d[1]), true, esc(l))}</div>`); continue; }
    if (b) { if (eqs.length) flush(); li.push(`<li>${wishLine(b[1])}</li>`); continue; }
    const tb = pipeTable(lines, i);                                       // a strict GFM pipe table (the model's habit): a table, not raw bars
    if (tb) {
      flush(); i = tb.next - 1;
      const row = (r, tag) => `<tr>${r.map(c => `<${tag}>${wishLine(c)}</${tag}>`).join("")}</tr>`;
      put(`<div class="wl wtbl"><table><thead>${row(tb.head, "th")}</thead><tbody>${tb.rows.map(r => row(r, "td")).join("")}</tbody></table></div>`);
      continue;
    }
    const hold = pipeHold(lines, i);                                      // a table still arriving (header, separator, a cut row): wait for it, no raw bars
    if (hold !== null) { flush(); i = hold - 1; continue; }
    flush();
    put(!l.trim() ? '<div class="wl wgap"></div>' : `<div class="${/\S {2,}\S/.test(l) ? "wl tbl" : "wl"}">${wishLine(l)}</div>`);   // a blank line: a short breath, not a full empty row
  }
  close();
  return out;
}
/* the ChatGPT feel (Tony, Oct 4: "bit delay feels gud"): ~900 ms of a lone blinking caret (STYLE.md bans pulsing dots), then the text
   types out at 120 chars/s (TQ-6033A8, any refresh rate) word by word, a $..$ always whole, the caret riding the end. A tap on the box skips to the end; reduced motion =
   no typing (the wait stays). */
const WISH_DOTS = 900, WISH_CPS = 120;
const WCARET = '<span class="wcaret" aria-hidden="true"></span>';
/* the caret follows the words (Tony, Nov 4): it sits inline at the end of the last line that has text, never on a line of its own; no text yet = no caret */
function wishBody(el, html, caret) {
  el.innerHTML = html;
  if (!caret || V7()) return;   // v7, phone and desktop: the stage/thinking line is the only wait sign (no caret; mock 8, Tony Dec 23)
  const hosts = [...el.querySelectorAll(".wl:not(.wgap):not(.wlist), li")].filter(e => !e.closest(".wfig, .wtbl") && e.textContent.trim());
  hosts.at(-1)?.insertAdjacentHTML("beforeend", WCARET);
}
/* TQ-29B85E (?ui=v7 only; reduced motion = no fade): one continuous gradient fade over the newest PLAIN-TEXT words while the text types.
   The ramp length is the --w-fade custom property (em/rem, default 4em, TQ-29B85E); it ends at the newest word at ~.25 opacity and rises
   linearly to 1. Every word span carries the exact alpha at its left and right edge, taken from that ONE shared ramp, so adjacent word
   edges meet (no hard 0/1 step at a word edge). Formulas, figures, tables and code are never wrapped, so they appear whole and unfaded. */
const WF_MIN = 0.25, WF_EXCL = ".katex, mjx-container, .wmath, .wfig, .wtbl, .wstatic, .vw-slot, pre, .wcaret, .cl-quack, .wgap";
function wishFade(el) {
  if (!el || !V7() || bridge.reduceMQ.matches) return;
  const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 16;
  const raw = (cs.getPropertyValue("--w-fade") || "").trim();
  const m = /^(-?[0-9.]+)(em|rem)?$/.exec(raw);
  const rootF = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const ramp = m ? Math.max(0, parseFloat(m[1]) * (m[2] === "rem" ? rootF : fs)) : 4 * fs;
  if (!(ramp > 0.5)) return;
  const flat = [], byNode = new Map();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const txt = n.nodeValue;
    if (!txt || !/\S/.test(txt)) continue;
    if (n.parentElement && n.parentElement.closest(WF_EXCL)) continue;
    const re = /\S+/g; let mm;
    while ((mm = re.exec(txt))) { const t = { n, start: mm.index, end: mm.index + mm[0].length, width: 0 }; flat.push(t); if (!byNode.has(n)) byNode.set(n, []); byNode.get(n).push(t); }
  }
  if (flat.length < 2) return;
  for (const t of flat) {
    const r = document.createRange(); r.setStart(t.n, t.start); r.setEnd(t.n, t.end);
    let w = 0; for (const q of r.getClientRects()) w += q.width;
    t.width = w > 0 ? w : (t.end - t.start) * fs * 0.55;
  }
  let need3 = 0; for (let i = flat.length - 1, n = 0; i >= 0 && n < 3; i--, n++) need3 += flat[i].width;
  const span = Math.max(ramp, need3);                                    // at least the CSS ramp, and always the newest 3 words (ACCEPT: falling over >=3 words)
  let acc = 0, first = flat.length;                                      // at least the ramp length and at least 3 newest words
  for (let i = flat.length - 1; i >= 0 && (acc < span || flat.length - i < 3); i--) { acc += flat[i].width; first = i; }
  const alpha = d => WF_MIN + (1 - WF_MIN) * Math.min(1, Math.max(0, d / span));
  let dist = 0;
  for (let i = flat.length - 1; i >= first; i--) {
    const t = flat[i], aR = alpha(dist), aL = alpha(dist + t.width);
    dist += t.width;
    if (aL < 0.9999 || aR < 0.9999) { t.aL = aL; t.aR = aR; }
  }
  for (const [node, toks] of byNode) {
    if (!toks.some(t => t.aL != null)) continue;
    const txt = node.nodeValue, frag = document.createDocumentFragment();
    let at = 0;
    for (const t of toks) {
      if (t.start > at) frag.append(txt.slice(at, t.start));
      if (t.aL != null) {
        const sp = document.createElement("span"); sp.className = "wsoft"; sp.textContent = txt.slice(t.start, t.end);
        sp.style.setProperty("--w0", t.aL.toFixed(4)); sp.style.setProperty("--w1", t.aR.toFixed(4));
        frag.append(sp);
      } else frag.append(txt.slice(t.start, t.end));
      at = t.end;
    }
    if (at < txt.length) frag.append(txt.slice(at));
    node.parentNode.replaceChild(frag, node);
  }
}
/* the wait: nothing on the page until the first word (Tony, Nov 4: no "Thinking…", no wait lines, no lone caret); the screen reader hears "Cluck is thinking." once */
function wishCut(t, n, done) {                                            // n chars, moved to a word end; a half-open $..$ or **..** waits
  n = Math.min(t.length, Math.ceil(n));
  while (n < t.length && /\S/.test(t[n])) n++;
  const fences = t.slice(0, n).split("```").length - 1;                   // inside a live figure's fence: the whole figure at once
  if (fences % 2) { const e = t.indexOf("```", n); n = e < 0 ? (done ? t.length : t.lastIndexOf("```", n - 1)) : e + 3; }
  if (done && n >= t.length) return n;                                    // the whole text: show it, even with a pair the model never closed
  const open = [...t.slice(0, n).matchAll(/\$\$?/g)];                      // $ and $$ each open or close one formula (a $$ pair may span lines)
  if (open.length % 2) { const c = /\$\$?/g; c.lastIndex = n; const e = c.exec(t); n = e ? e.index + e[0].length : open.at(-1).index; }
  if (t.slice(0, n).split("**").length % 2 === 0) { const e = t.indexOf("**", n); n = e < 0 ? Math.max(0, t.lastIndexOf("**", n - 1)) : e + 2; }
  return n;
}
/* a /chat reply types out the same way as the steps (a chunk may be a whole line): one word at a time, a formula whole; resolves when all is shown */
function wishType(el, s) {
  return new Promise(res => {
    let last = 0, drawn = -1;
    const f = now => {
      if (!el.isConnected || s.off) return res();
      const dt = last ? Math.max(0, now - last) : 0; last = now;
      s.pos = bridge.reduceMQ.matches ? s.text.length : (s.pos || 0) + dt * WISH_CPS / 1000;   // TQ-6033A8: monotonic time cursor at WISH_CPS, never clamped to the last shown word end (one word per frame was a refresh-rate bug)
      s.shown = Math.max(s.shown, wishCut(s.text, s.pos, s.done));
      const end = s.done && s.shown >= s.text.length;
      if (drawn !== s.shown || end) { wishBody(el, wishHTML(s.text.slice(0, s.shown), end), !end); wishFigs(el); if (!end) wishFade(el); clPinFit(); if (s.shown > 0) s.first?.(); drawn = s.shown; }
      end ? res() : requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}
let wishRaf = 0;
function wishText() { if (!wishRaf) wishRaf = requestAnimationFrame(wishFrame); }
function wishDraw() { cancelAnimationFrame(wishRaf); wishRaf = 0; wishFrame(performance.now()); }
function wishFrame(now) {
  wishRaf = 0;
  const x = clBox(), w = wish;
  if (!x || !w || !w.open) return;
  if (!w.at) w.at = now + (w.shown || V7() ? 0 : WISH_DOTS);              // v7: the first word starts when it arrives, no extra wait (mock 8)
  const t = w.text;
  if (w.stg?.seen) w.stg.paint(); else x.parentElement.querySelector(":scope > .stg")?.remove();   // a stale row list from another question never stays
  if (w.done && !t && (w.failed || w.capped)) {                           // nothing came: say so in the sheet (the chip sits under it on a phone)
    if (w.drawn !== -2) {
      if (w.off) $("#cluck .cl-ft").hidden = true;                          // no ask field: /chat has no key either
      x.innerHTML = w.off ? `<div class="wl">${CLUCK_OFF}</div>` : w.failed ? `<div class="wl">Couldn't load Cluck. <button type="button" class="wretry">Try again</button>${incHTML(w.inc)}</div>`
        : `<div class="wl">Oh duck, Cluck is tired! Come back later.</div>`;
      w.drawn = -2;
      x.querySelector(".wretry")?.addEventListener("click", e => { e.stopPropagation(); wishRetry(w); wishDraw(); });
      say(w.off ? CLUCK_OFF : w.failed ? "Couldn't load Cluck." : "Cluck is out of wishes for this hour.");
    }
    clWait();                                                             // T1: the error line is the sheet's content: the wheel goes
    x.classList.remove("wrun"); return;
  }
  if (now < w.at || !t) {
    if (w.drawn !== -1) {                                                 // before the first word: nothing on the page (no caret, no status line)
      x.innerHTML = "";
      if (!w.thought) { w.thought = true; say("Cluck is thinking."); }
      w.drawn = -1;
    }
    clWait();                                                             // T1: still waiting for the first word (or a retry after a failure)
    w.tick = now; x.classList.toggle("wrun", !w.done || now < w.at); if (!w.done || now < w.at) wishText(); return; }
  const dt = now - (w.tick || now); w.tick = now;
  w.pos = w.skip || bridge.reduceMQ.matches ? t.length : Math.min(t.length, (w.pos || 0) + dt * WISH_CPS / 1000);   // TQ-6033A8: monotonic time cursor (independent of refresh rate)
  w.shown = Math.max(w.shown, wishCut(t, w.pos, w.done));
  const end = w.done && w.shown >= t.length;
  if (w.drawn !== w.shown || end !== w.ended) {
    if (w.shown > 0 && !x.parentElement.querySelector(":scope > .cl-quack")) {   // D72: Cluck's message opens with a QUACK, as its first body line (not in the name row)
      if (!w.quack) { w.quack = bridge.lastQuack = quack(w.code + ":cluck", bridge.lastQuack); if (w.done && !w.failed) rpSave(w, w.n, w.text); }
      const msg = x.parentElement;   // the reply's first line, above the body (x itself is re-set on every draw, so the QUACK sits beside it)
      if (msg) { msg.querySelector(".cl-quack")?.remove(); x.insertAdjacentHTML("beforebegin", `<p class="cl-quack">${esc(w.quack)}</p>`); }
    }
    wishBody(x, wishHTML(t.slice(0, w.shown), end) + (!end ? "" : w.failed && w.lost ? `<div class="wl wlost">Cluck lost signal. <button type="button" class="wretry">Tap to retry.</button>${incHTML(w.inc)}</div>`
      : w.failed && w.inc ? `<div class="wl">${incHTML(w.inc).trim()}</div>` : ""), !end);   // the stream broke mid-reply: what came, then the clean line (+ its code)
    x.querySelector(".wlost .wretry")?.addEventListener("click", e => { e.stopPropagation(); wishRetry(w); wishDraw(); });
    wishFigs(x);
    if (!end) wishFade(x); clPinFit();
    if (V7() && w.shown > 0) w.stg?.quiet();                              // mock 8: the think line goes quiet in the frame of the first word
    w.drawn = w.shown; w.ended = end;
    clWait();                                                             // T1: first content painted: the wheel is done
  }
  x.classList.toggle("wrun", !end);                                       // the rim turns while Cluck thinks and types
  if (!end) { wishText(); return; }
  if (!w.said) { w.said = true; say("Cluck's steps are open."); clAsk(); }   // (the idle wish is born said: the box opening on load is not announced)   // no voice (Tony, Oct 5: "remove the voice option"): the screen reader hears this line
}
/* the stage rows' home: above the reply in the open sheet (null = closed: stages.js paints when asked again, so opening shows the state so far) */
function wishStgHost(w) {
  const x = wish === w && w.open && clBox(); if (!x) return null;
  const p = x.parentElement; let h = p.querySelector(":scope > .stg");
  if (!h) { h = document.createElement("div"); h.className = "stg"; h.setAttribute("aria-live", "off"); (p.querySelector(":scope > .cl-quack") || x).before(h); }
  return h;
}
const wishTyped = w => w.done && w.text && w.shown >= w.text.length;
/* == §peek == */
/* the peek: only the start of the steps (the rest is under the fade); wishCut never splits a $..$ */
const peekHTML = w => wishHTML(w.text.slice(0, wishCut(w.text, 600, w.done)));
let peekRaf = 0;
function peekText() {                                                       // the stream fills the peek, one draw a frame
  if (!peekRaf) peekRaf = requestAnimationFrame(() => {
    peekRaf = 0;
    const s = $(".cl-peek .cl-steps"); if (!s || !wish) return;
    const h = s.offsetHeight; s.innerHTML = peekHTML(wish);
    if (s.offsetHeight !== h) bridge.layoutFreeze();
  });
}
/* E1 LOCKED (Tony, Oct 13: T2, "okay, but how?", i20): the duck glyph + label + chevron that opens Cluck's sheet. One small piece:
   no fill at rest or pressed (NO NESTED BOX), pressed = the label turns --help and the duck tilts once. T35 may host it in an AI preview card */
const ctaHTML = (label, open) => `<button type="button" class="cl-cta" aria-expanded="${!!open}" aria-controls="cluck">${icon("i-duck")}<span>${esc(label)}</span>${icon("i-right")}</button>`;
function wishPaint(skipPhoneLayout = false) {
  const el = wishEl(), w = wish;
  const room = Math.max(0, ...[...document.querySelectorAll(".cl-peek, .cl-room")].map(p => p.getBoundingClientRect().height));   // the room the peek had (W129 L4)
  document.querySelectorAll(".cl-peek, .cl-room").forEach(p => p.remove());
  el.classList.remove("gone");
  if (!w || w.idle || [404, 503].includes(w.failed) && !clOld()) {                    // (the idle wish is the box's own opener: nothing on the page yet)
    el.hidden = true;
    if (w && cl && cl.open && cl.tab === "explain" && !w.off && !(V7() && w.idle)) { if (bridge.origEl) clTab("steps", false); else clClose(); }   // (v7: the idle wish on a phone sheet is the pre-try box: the opener, the starter chip, the locked strip; it stays) the auto-open found nothing to explain (a press: the sheet says Cluck is off)
    window.stemCluckBtn?.sync(); return;
  }
  const perm = clPerm();                                                   // V2: the permanent box is never "the way back": the chip stays (the strip tray's Ask Cluck, the verdict's See steps). NO-CLOSE: on desktop the chip never closes it either
  const off = perm ? false : bridge.sideMQ.matches ? w.open                       // desktop: while the sheet shows Cluck the chip is noise (Tony, Oct 5: variant a); NO-CLOSE: the sheet cannot close, so the chip is no way back
    : !!bridge.origEl && w.started && !w.failed;                                   // phone + a snack: one way in, the "Compare with a similar solution" card (Tony, Oct 5, TODO C); "Explain my mistake" / "Try again" stay
  el.hidden = off;
  el.toggleAttribute("data-box", perm && !!w.open);                          // V2: what hiding #wish did to the spent preview (app.css), for the permanent box
  if (V7()) {                                                              // CLUCK-BTN (Tony Nov 14): no chip, no drawer, no verdict slot: the one button at the card's top right (cluckbtn.js) is the entry
    el.hidden = true; el.innerHTML = ""; el.classList.remove("cue");
    if (!skipPhoneLayout) bridge.layoutFreeze();
    window.stemBrainrot?.sync(); window.stemCluckBtn?.sync();
    return;
  }
  const cue = !!S && S.finished && S.code === w.code;                       // T17b-1: the question is closed, the duck chip under the answer (r5/B R3 REC)
  if (cue ? el.previousElementSibling !== $("#q") : el.previousElementSibling !== $("#fb")) (cue ? $("#q") : $("#fb")).after(el);
  el.classList.toggle("cue", cue);
  if (cue) {
    const ok = cueRight(), nod = w.nod && !w.nodded, q = bridge.FXL().nod;         // the nod plays once, after Next has landed: fx.js queues it after the
    if (nod) w.nodded = true;                                               // answer step (one blink); no FX queue = app.css g-nod's own delay
    el.innerHTML = `<!-- KEEP AS IS: the Ask Cluck / See steps drawer is MEANT to cover the choice under it (Tony, Nov 13). Do not add space or move it to uncover a choice. Ask Tony before any behavior change. --><div class="wbar"><button type="button" class="wchip cue-chip${ok ? " cue-ok" : ""}" aria-expanded="${w.open}" aria-controls="cluck">${icon("i-duck", "dk ico" + (nod && !q ? " g-nod" : ""))}<span>${ok ? "See Cluck's steps" : "Ask Cluck"}</span></button></div>`;
    if (nod && q) { const mine = S; q(() => S === mine && wish === w ? $(":is(#wish, .rbox) .cue-chip .dk") : null); }
  /* GENMISS (Tony, Nov 3): the Q3 = C inline peek + "okay, but how?" card is gone: on every wrong try, matched or generic, on every layout, the only Cluck entry is the strip tray's "Ask Cluck" (the chip below) */
  } else {
    const label = !w.started ? "Explain my mistake" : w.failed ? "Oops, didn't load. Tap to try again." : "Ask Cluck";   // permanent box + a reply on its way: the chip (the tray's "Ask Cluck") takes the student to the box's ask field
    el.innerHTML = `<div class="wbar"><button type="button" class="wchip rw-skin rw-chip${w.tapped || (w.started && !w.failed) ? "" : " rw-shine"}" aria-expanded="${w.open}" aria-controls="cluck"><span class="rw-coin2" aria-hidden="true">${icon("i-duck")}</span><span>${label}${w.started ? incHTML(w.inc, false) : ""}</span></button></div>`;
  }
  rboxSync();
  const btn = document.querySelector("#wish .wchip, .cl-peek .cl-cta") || document.querySelector(".rbox .wchip");   // the chip painted just now: in #wish, or already docked (typed bar). Never an older chip that the strip drawer (a .rbox before #wish in the DOM) still holds: it is about to be replaced, and the new one would get no handler
  btn?.addEventListener("click", () => {
    w.tapped = true;                                                       // the ad shine stops for good on this question
    if (!w.started && wishFromCache(w)) { /* the reply is in this browser: finished, no call; the sheet draws it */ }
    else if (!w.started || w.failed) wishRetry(w);
    else if (btn.matches(".cue-ok") && w.key && w.key !== ckKey(w.code, S.tries.at(-1))) { clOpen("explain", ENTRY); clCompare(w); return; }   // right after a miss: the text explains the miss
    else if (perm && w.open) { clAskFocus(); return; }                      // the box is always open: the chip goes to its ask field
    else if (w.open) { if (bridge.sideMQ.matches) { clAskFocus(); return; } clClose(); return; }   // NO-CLOSE: a desktop chip never closes the sheet; it is not a way back (phones unchanged)
    clOpen("explain", btn.matches(".cl-cta") ? ".cl-peek .cl-cta" : ENTRY);
  });
  bridge.layoutFreeze();
  window.stemBrainrot?.sync();                                             // the corner steps off the chip / text
}
/* == §sheet == */
/* ---------- Cluck's sheet (Tony, Oct 5: alt's V1 side sheet; colours from his image 3): one home for everything Cluck shows ----------
   One scroll, no tabs (Tony, Oct 5: variant a of archive/design/mockups/cluck-merge.html): Cluck's explanation of your miss on top (the box
   text, then the follow-up chat, the ask field pinned at the bottom), and under it the original's worked solution in a fold, "See
   reference solution" (Tony's wording). The fold is open when there is no explanation, closed after a miss. Side by side it fills the notes column (the videos, hint card and pad step aside while it is open);
   on a phone it covers the screen under the orange head bar (Tony's image 1). On a phone the X or Escape closes it; desktop keeps it open
   (NO-CLOSE, Tony Nov 30). Focus goes back to its opener when it closes. */
const CHAT_TURNS = 5;                                                       // serve.py CHAT_TURNS: the server keeps the same count
let cl = null;   // { el, tab, open, from }
let clDimT = 0;  // the phone dim's fade-out timer (T2: it is hidden after the transition, never before)
function clEl() {
  if (cl) return cl.el;
  const el = document.createElement("aside");
  el.id = "cluck"; el.className = "cl ai-skin ai-box"; el.hidden = true; el.setAttribute("aria-label", "Explain");
  /* .cl-bd is the sheet's scroll region: tabindex=0 gives keyboard users a focus stop to scroll it; on desktop it is also the Tab stop before the ask field when there is no steps fold. */
  el.innerHTML = `<button type="button" class="cl-grab" aria-label="Expand Cluck to full screen"><i></i></button><div class="cl-bar"><span class="cl-avw" role="img" aria-label="Cluck, online"><span class="cl-av">${icon("i-duck")}</span><i class="cl-dot"></i></span><span class="cl-title">Cluck</span><span class="tag">TUTOR</span></div>
    <div class="cl-bd" tabindex="0"><p class="cl-note" hidden></p><div class="cl-pane" id="clTabEP"><div class="msg">${clWho(false)}<div class="wtext" aria-live="off"></div></div><div class="cl-starters" role="group" aria-label="Ask Cluck" hidden></div><div class="cl-thread" aria-live="polite"></div><div class="cl-pin-rs" aria-hidden="true"></div></div>
      <button type="button" class="cl-fold" id="clFold" aria-expanded="false" aria-controls="clTabSP"><span class="cl-fold-t">See reference solution</span><span class="cl-fold-n"></span>${icon("i-down")}</button>
      <div class="cl-pane" id="clTabSP"></div></div>
    <div class="cl-ft"><button type="button" class="cl-more" aria-label="Scroll down">${icon("i-down")}<span class="cl-more-n"></span></button><div class="cl-fi"></div><p class="cl-verify">verify b4 use lol</p></div>`;   // .cl-fi: the ask field / done row (clAsk); .cl-verify: static disclaimer under the ask bar (G2)
  cl = { el, tab: "explain", open: false, from: null, fold: false };
  const edge = end => {   // phone focus sentinel: visually hidden, tabindex toggled by clPlace (closed/desktop = -1)
    const s = document.createElement("span");
    s.className = "cl-edge"; s.tabIndex = -1; s.setAttribute("role", "presentation");
    s.style.cssText = "position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    s.addEventListener("focus", () => {
      if (!cl?.open || bridge.sideMQ.matches) return;
      const list = clFocusables(el), to = end ? list[0] : list.at(-1);
      to?.focus({ preventScroll: true });
    });
    return s;
  };
  cl.edges = [edge(false), edge(true)];
  el.prepend(cl.edges[0]); el.append(cl.edges[1]);
  window.CalcCoach?.chrome(el);                                                  // the Calc Coach link in Cluck's chrome, under his text (calc-coach.js)
  el.querySelector(".cl-fold").addEventListener("click", () => {
    if (!cl.fold && S && S.orig && !S.orig.open && S.orig.lvl === 3) bridge.origPeeked();   // folded away after a solve: looking again is a peek
    cl.fold = !cl.fold; clTab(cl.fold ? "steps" : cl.tab, false);
  });
  cl.dim = document.createElement("div"); cl.dim.className = "cl-dim"; cl.dim.addEventListener("click", () => clUserClose());   // K1: a tap above the sheet closes it; its opacity fades with the settle (app.css)
  document.body.append(cl.dim);
  clDrag(el);
  clMoreWatch(el, el.querySelector(".cl-bd"));
  clPinInit();
  el.querySelector(".cl-more").addEventListener("click", () => {
    window.stemT?.("cluck_more", { act: "tap" });   // Jev (on device: telemetry.js never sends it)
    const to = clScrollTarget(); if (!to) return;
    if (V7() && !bridge.sideMQ.matches) { clPinUser(); to.scrollTo({ top: to.scrollHeight, behavior: bridge.reduceMQ.matches ? "auto" : "smooth" }); }   // mock pill: the real end; the tap lets go of the pin, as in the mock
    else to.scrollBy({ top: to.clientHeight * 0.8, behavior: bridge.reduceMQ.matches ? "auto" : "smooth" });
  });
  el.querySelector(".wtext").addEventListener("click", () => { const w = wish; if (w && w.open && !w.skip && !wishTyped(w)) { w.skip = true; w.at = 1; wishDraw(); } });   // a tap skips the typing
  clPlace();
  return el;
}
/* Phone focus wrap (TQ-2135F0): the edge sentinels in clEl receive focus at the ends of the sheet's tab order
   and hand it to the opposite first/last real focusable. Desktop NO-CLOSE keeps the sheet as a non-modal side column,
   where clPlace leaves the sentinels at tabindex -1. */
function clFocusables(el) {
  const sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]';
  return [...el.querySelectorAll(sel)].filter(x => x.tabIndex >= 0 && !x.classList.contains("cl-edge") && !x.closest("[hidden], [inert]") && x.getClientRects().length && getComputedStyle(x).visibility !== "hidden");
}
/* NO-CLOSE (Tony Nov 30): the X is a phone control only. On desktop there is no close control in the DOM; the column stays. */
function clXSync() {
  if (!cl) return;
  const bar = cl.el.querySelector(".cl-bar"), has = bar.querySelector(".cl-x");
  if (bridge.sideMQ.matches) { has?.remove(); return; }
  if (has) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "cl-x"; b.setAttribute("aria-label", "Close"); b.innerHTML = icon("i-x");
  b.addEventListener("click", () => clUserClose(true));
  bar.append(b);
}
/* T1 (Tony Dec 8): the busy state. From the Ask Cluck tap until the reply's first content is painted in the sheet (text or its
   error line; a cached reply is already typed, so it never shows one), the sheet body carries aria-busy. The one visible wait
   indicator is the stages.js status line (G1); this keeps the busy state announced for screen readers. */
function clWait() {
  if (!cl) return;
  const w = wish;
  const run = cl.open && !!w && w.started && !w.idle && !wishTyped(w) && (w.off || ![404, 503].includes(w.failed)) && !(w.drawn > 0) && w.drawn !== -2;
  const bd = cl.el.querySelector(".cl-bd");
  if (!bd) return;
  if (run) bd.setAttribute("aria-busy", "true"); else bd.removeAttribute("aria-busy");
}
const afterPaint = fn => requestAnimationFrame(() => setTimeout(fn, 0));   // T1: after the frame the tap painted, so measuring/focus cannot hold it back
/* A stream that needs the sheet's build (stage rows, the wish area, the error line) flushes a still-pending phone deferred build
   first: its rAF+task may not run before the stream ends (a paused timer queue never fires it), leaving w.open false so the stage
   paint finds no host and wishDraw is skipped — the wheel stays on and no error line lands. Pending is cleared before running: once. */
function clFlushOpen() {
  const f = cl?.later;
  if (!f) return;
  cl.later = null;
  f();
}
const SHEET_DRAG_PX = 3;
const SHEET_SETTLE_MS = 320, SHEET_EASE = "cubic-bezier(.05,.7,.1,1)";   // the sheet's rise (sheetIn) + the phone dim / corner CSS transitions (app.css --cl-settle / --cl-settle-ease)

/* v1 (the one phone sheet): between full and the dock the panel resizes like the Claude panel —
   the top edge rises while the reply body + ask bar stay pinned to the screen bottom; below the dock
   the whole sheet translates. Handle capture; the body swipe still rolls into native body scroll at full. */
function clDrag(el) {
  const grab = el.querySelector(".cl-grab"), bar = el.querySelector(".cl-bar"), bd = el.querySelector(".cl-bd");
  const phone = () => !bridge.sideMQ.matches;
  let vh = 0, vw = 0, peek = 0, pos = 0, full = false, gap = 0, rrFull = 0, inset = 0;
  let raf = 0, flatFrame = 0, rise, dimRise, finishRise, p, t, drag, momentum = 0;
  let rrShown = NaN;   // the last --rr written (px): a drag below the dock keeps 30px and writes nothing
  let ride = null;     // { d, from, to, u }: while it settles, the body also travels d px, to where clPinFit will place the line at rest (u: by time, when the sheet has less left to go than the text)
  const ft = el.querySelector(".cl-ft");
  /* TQ-23CFC2: while the sheet moves the text rides with the header (riding: no counter-move). The rest spacer moves from the top of the
     body to this tail block, so scrollTop and the scroll range stay. Which text rides: rides(). */
  let riding = false;
  /* TQ-23CFC2: a move comes back to the place it left. was = the stop being left, back = the stop before it (each its spacer n and scrollTop); seen =
     scrollTop as the last rest set it: another value at the next move = the student scrolled there, and back is forgotten */
  let was = null, back = null, seen = 0;
  const leave = () => {
    if (!resting()) return;
    if (Math.abs(bd.scrollTop - seen) >= 1) back = null;
    was = { n: inset, st: bd.scrollTop };
  };
  const comeBack = () => {
    const to = was?.n === inset ? was : back?.n === inset ? back : null;
    if (to) bd.scrollTop = to.st;
    if (was && was.n !== inset) back = was;
    was = null;
  };
  const tail = document.createElement("div");
  tail.className = "cl-pin-rs cl-tail"; tail.setAttribute("aria-hidden", "true");   // .cl-pin-rs: clLastBox does not count it as text
  bd.append(tail);
  const counter = () => riding ? 0 : sheetPin(pos, peek, gap);                // how far the body is counter-moved now
  const readShape = () => {                                                   // the full-state shape is CSS-owned (Tony tunes without code; full = edge to edge: gap 0, corners 0)
    const cs = getComputedStyle(el), g = parseFloat(cs.getPropertyValue("--cl-full-gap")), rr = parseFloat(cs.getPropertyValue("--cl-full-rr"));
    gap = Number.isFinite(g) ? g : 0; rrFull = Number.isFinite(rr) ? rr : 0;
  };
  /* SLICE H: the frozen live height follows the VIEWPORT, not a stale innerHeight. vh and --cl-h share one source
     (fitLive); peek stays clTop's px. A resize while not resting is remembered dirty and applied at the next rest
     (atRest), never dropped */
  let fitDirty = false;
  const liveVh = () => Math.round(visualViewport?.height ?? innerHeight);
  const fitLive = () => { vh = liveVh(); fitDirty = false; el.style.setProperty("--cl-h", vh + "px"); };
  const resting = () => el.dataset.state === "peek" || el.dataset.state === "full";
  /* rest-only scroll reservation: the body box stays full-height (no ResizeObserver churn while
     dragging); --cl-bt is the leading flex spacer that keeps the body's top content below the
     header at a stop. Expanded for motion so per-frame drawing stays transforms only. */
  /* under ui-v7 the list starts under the header at every height, nothing is glued to the bottom (Tony Dec 30; TQ-C304BD). A chat read to its end keeps its end
     above the ask bar while the header rises (rides()): dropping the rest spacer would throw its first line up behind the header, so --cl-keep holds the spacer for the move.
     hole(): once the header has passed the first line, the list rises with it. At rest at full the hold is let go, no line steps. */
  let keep = 0;
  const setKeep = n => { if (n === keep) return; keep = n; n ? bd.style.setProperty("--cl-keep", n + "px") : bd.style.removeProperty("--cl-keep"); };
  const dropInset = () => {
    const low = V7() && inset > 0 ? inset - bd.scrollTop : 0;
    setBodyInset(0);
    if (low <= 0) return;
    setKeep(low);
  };
  const hole = at => riding ? 0 : Math.max(0, keep - sheetLift(at, peek, gap));   // the empty room the hold would show under the header at `at`
  cl.foot = () => el.getBoundingClientRect().bottom - (el.clientHeight - bd.offsetTop - bd.offsetHeight) - (el.classList.contains("cl-live") ? sheetPin(pos, peek, gap) : 0);   // the reading box's bottom, paddings included: it stands with the ask bar (v7: the sheet's end; old look: the top of the ask bar, which stands under the list)
  cl.rising = () => !!rise;
  /* everything rides, but a chat read to its end (clReadToEnd; it keeps its end above the ask bar) and, on the old look, a short reply ::before holds at the bottom.
     A pinned question is not "at the end": its spare room puts scrollTop there. */
  const rides = () => !(keep > 0 || (!(cl.pin?.active && !cl.pin.free) && clReadToEnd(bd)) || (parseFloat(getComputedStyle(bd, "::before").height) || 0) > inset + 1);
  const moveInset = (n, under) => {                                           // the spacer changes place, no line moves in the scroll body
    const st = bd.scrollTop;
    inset = n;
    bd.style.setProperty("--cl-bt", n + "px");
    tail.style.height = under ? under + "px" : "";
    bd.scrollTop = st;
    /* near the end of a list the taller reading room would pull it down: spare room holds the line. Twice: ::before takes the free room out of the first spare */
    for (let i = 0, lack; i < 2 && (lack = st - bd.scrollTop) > 0.5; i++) { tail.style.height = (parseFloat(tail.style.height) || 0) + lack + "px"; bd.scrollTop = st; }
    clPinSyncExpect(bd);
  };
  const unseat = () => {                                                      // the sheet is about to move
    if (riding) return;
    const end = !inset && back?.end && bd.scrollTop < 1 ? back.n - back.st : 0;   // it came to full with its end above the ask bar and nobody scrolled: it goes back the same way
    if (end > 0) setKeep(end);
    if (!rides()) { if (was) was.end = true; dropInset(); paint(); return; }
    riding = true;
    moveInset(0, inset + (parseFloat(tail.style.height) || 0));
    ride = null;
    paint();   // spacer and counter-move change together: clPinShift measures the line next
  };
  const setBodyInset = n => {
    if (riding) { riding = false; moveInset(n, 0); return; }                  // the body rode with the header: the same scrollTop is the same place
    if (n === inset) return;
    const st = Math.max(0, bd.scrollTop + n - inset - (n > 0 ? keep : 0));
    if (n > 0) setKeep(0);                                                   // the dock's own spacer carries the reply again
    inset = n;
    bd.style.setProperty("--cl-bt", n + "px");
    tail.style.height = "";                                                   // a ride's spare room would take this scroll too far
    bd.scrollTop = st;
    clPinSyncExpect(bd);
  };
  const flatRest = () => {   // glass back one paint after rest (main's default): cl-flat is only for motion
    cancelAnimationFrame(flatFrame);
    flatFrame = requestAnimationFrame(() => {
      flatFrame = 0;
      if (resting() && !p && !t && !drag) el.classList.remove("cl-flat");
    });
  };
  const onResize = () => {   // at rest: refit now; rising/dragging/settling: apply at the next rest
    if (!phone() || !cl.open) return;
    if (!resting()) { fitDirty = true; return; }
    if (innerWidth !== vw) { refitRest(); setBodyInset(sheetLift(pos, peek, gap)); appearance(pos); state(); }
    else fitLive();
    clPinHandOff();                                                          // what the new height scrolls is not the student
    clPinFit(true);
  };
  addEventListener("resize", onResize);
  visualViewport?.addEventListener("resize", onResize);   // the keyboard moves the visual viewport (often without a timely window resize)

  /* the corner radius: --rr follows the finger per frame while dragging (unchanged values write nothing,
     so a drag below the dock writes nothing); a settle writes only its target so app.css transitions it */
  const setRr = at => {
    const v = radiusAt(at, peek, 30, rrFull);
    if (v === rrShown) return;
    rrShown = v;
    el.style.setProperty("--rr", v + "px");
  };
  const paint = () => {                                                        // three compositor-only writes per frame: top edge, body, ask bar; a drag also writes --rr
    const lift = sheetLift(pos, peek, gap), pin = sheetPin(pos, peek, gap);
    el.style.transform = `translateY(${lift}px)`;
    const along = !ride ? 0 : ride.d * (ride.u === undefined ? Math.max(0, Math.min(1, (pos - ride.from) / (ride.to - ride.from))) : ride.u * (2 - ride.u));
    bd.style.transform = `translateY(${along - (riding ? 0 : pin) - hole(pos)}px)`;
    ft.style.transform = `translateY(${-pin}px)`;
    if (drag) setRr(pos);   // TQ-E1A382: the corners follow the drag (app.css keeps the radius transition off while dragging)
  };
  /* a resize dropped mid-move lands here at the rest: height always; when the width changed (orientation)
     clTop re-runs so the dock follows the reflowed question; pos returns to the stop it was aiming for */
  const refitRest = () => {
    const turned = innerWidth !== vw;
    vw = innerWidth;
    fitLive();
    if (turned) {
      clTop();
      peek = parseFloat(el.style.getPropertyValue("--cl-top")) || 0;
    }
    pos = full ? 0 : peek;
    paint();
  };
  const state = () => {
    el.dataset.state = full ? "full" : "peek";
    grab.setAttribute("aria-label", full ? "Shrink Cluck back down" : "Expand Cluck to full screen");
  };
  /* T2/T5: the stop the settle is heading to, written once when it starts; app.css fades the phone dim's
     opacity and transitions the sheet's corners from the drag value toward them while the spring runs */
  const targets = at => {
    setRr(at);
    cl.dim.style.setProperty("--da", dimAt(at, peek, vh));
  };
  const appearance = at => {
    targets(at);
    el.style.setProperty("--pp", progress(at, peek));
  };
  const layout = to => {
    pos = to; full = to === 0;
    paint();   // --cl-top stays the dock's source; the live inset ignores it
  };
  const atRest = () => {
    if (fitDirty) refitRest();   // a resize dropped mid-rise/mid-drag lands here, at the rest it was waiting for
    setBodyInset(sheetLift(pos, peek, gap));   // rest applies the leading scroll reservation for the hidden top edge
    if (full) setKeep(0);                      // hole() has carried the first line up to the header: the hold goes, the line stays
    paint();   // after a ride the body takes its counter-move again, in the same frame
    appearance(pos);
    state();
    comeBack();
    flatRest();
    clPinFit(true);
    const spare = parseFloat(tail.style.height);                              // the pin's spare may hold the place already: keep only what is still needed, no empty room to scroll into
    if (spare) tail.style.height = Math.max(0, spare - (bd.scrollHeight - bd.clientHeight - bd.scrollTop)) + "px";
    seen = bd.scrollTop;
  };
  const settle = to => {
    if (to >= (fitDirty ? liveVh() : vh)) { clClose(); return; }
    ride = null;
    layout(to);
    atRest();
  };
  const go = (to, v0 = 0, send = false) => {
    cancelAnimationFrame(raf); raf = 0;
    cancelAnimationFrame(flatFrame); flatFrame = 0;   // a pending glass restore must not land mid-move
    el.classList.add("cl-flat");   // glass off only while the sheet moves
    if (send) was = back = null; else leave();
    el.dataset.state = "moving";
    targets(to);   // T2/T5: the settle target, so CSS can animate toward it as the spring runs
    if (bridge.reduceMQ.matches) { if (!send) unseat(); settle(to); return; }
    send ? setBodyInset(0) : unseat();   // motion drops the rest scroll spacer; only the transforms draw each frame (a send pins its question itself)
    clPinHandOff();
    let d = send || to >= vh ? 0 : cl.pin?.active ? clPinShift(sheetLift(to, peek, gap) - sheetLift(pos, peek, gap), sheetPin(to, peek, gap) - counter(), to === 0, riding ? 0 : undefined) : 0;
    d &&= d + hole(to) - hole(pos);                                          // clPinShift measured the line with the hole's share in it
    ride = Math.abs(d) > 0.5 ? { d, from: pos, to, u: Math.abs(to - pos) < Math.abs(d) ? 0 : undefined } : null;
    let vel = v0, last = performance.now();
    const damping = Math.abs(v0) > 50 ? 34 : 39; // A slow release or tap is critically damped.
    const step = now => {
      let dt = Math.min(0.032, (now - last) / 1000); last = now;
      if (ride?.u < 1) ride.u = Math.min(1, ride.u + dt / 0.2);
      while (dt > 0) { const h = Math.min(dt, 0.004); vel += (-380 * (pos - to) - damping * vel) * h; pos += vel * h; dt -= h; }
      if (pos < 0) { pos = 0; vel = 0; }
      if ((to >= vh && pos >= vh - 1) || (Math.abs(pos - to) < 0.5 && Math.abs(vel) < 8 && !(ride?.u < 1))) {
        raf = 0; pos = to; paint(); settle(to); return;
      }
      paint(); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  const momentumStop = () => { if (momentum) cancelAnimationFrame(momentum); momentum = 0; };
  const momentumRun = v => {   // phase 2's release: the body keeps the finger's velocity, a native-feeling decay
    momentumStop();
    if (bridge.reduceMQ.matches) return;
    let vel = -v, last = performance.now();   // v is the finger's (+ = down); the body scrolls the other way
    if (Math.abs(vel) < 20) return;
    const step = now => {
      const dt = Math.min(32, now - last); last = now;
      const before = bd.scrollTop;
      bd.scrollTop = before + vel * dt / 1000;
      if (bd.scrollTop === before) { momentum = 0; return; }   // the body's end
      vel *= Math.pow(0.998, dt);
      if (Math.abs(vel) < 20) { momentum = 0; return; }
      momentum = requestAnimationFrame(step);
    };
    momentum = requestAnimationFrame(step);
  };
  cl.sheetReset = () => {
    cancelAnimationFrame(raf); cancelAnimationFrame(flatFrame); flatFrame = 0; momentumStop();
    rise?.cancel(); dimRise?.cancel(); rise = dimRise = finishRise = null;
    const pointer = p;
    p = t = drag = ride = was = back = null; raf = 0; full = false; inset = 0; vw = 0; riding = false; tail.style.height = "";
    if (pointer?.target.hasPointerCapture(pointer.id)) pointer.target.releasePointerCapture(pointer.id);
    delete el.dataset.state;
    el.classList.remove("cl-live", "cl-flat");
    fitDirty = false;   // the live classes are gone: no deferred fit lands until the next sheetIn refits
    el.style.removeProperty("transform"); el.style.removeProperty("--cl-h");
    ft.style.removeProperty("transform"); bd.style.removeProperty("transform"); bd.style.removeProperty("--cl-bt"); setKeep(0);
    el.style.removeProperty("--rr"); el.style.removeProperty("--pp"); cl.dim.style.removeProperty("--da"); rrShown = NaN;
    grab.setAttribute("aria-label", "Expand Cluck to full screen");
  };
  cl.sheetIn = () => {
    if (!phone()) return;
    cancelAnimationFrame(flatFrame); flatFrame = 0;
    el.classList.add("cl-flat", "cl-live");   // frozen height; the footer is pinned by paint
    readShape(); vw = innerWidth; fitLive();
    peek = parseFloat(el.style.getPropertyValue("--cl-top")) || 0;
    pos = vh;
    const pin = sheetPin(peek, peek, gap);
    bd.style.transform = `translateY(${-pin}px)`;
    ft.style.transform = `translateY(${-pin}px)`;   // it is part of the sheet below the dock: it rises with the box
    inset = pin; bd.style.setProperty("--cl-bt", pin + "px");   // the dock's body viewport for the rise
    el.style.transform = `translateY(${peek - gap}px)`;   // the fallback under the rise: no flash at its end
    el.dataset.state = "moving";
    const finish = () => {
      rise = dimRise = finishRise = null;
      peek = pos = parseFloat(el.style.getPropertyValue("--cl-top")) || 0;
      paint(); atRest();
      bridge.layoutFreeze();
    };
    if (bridge.reduceMQ.matches) { finish(); return; }
    rise = el.animate([{ transform: `translateY(${vh - gap}px)` }, { transform: `translateY(${peek - gap}px)` }],
      { duration: SHEET_SETTLE_MS, easing: SHEET_EASE });
    dimRise = cl.dim.animate([{ opacity: 0 }, { opacity: getComputedStyle(cl.dim).opacity }], { duration: SHEET_SETTLE_MS, easing: SHEET_EASE });
    finishRise = finish;
    rise.onfinish = finish;
  };
  cl.sheetOut = () => {
    if (!resting()) { clClose(); return; }
    go(vh);
  };
  cl.sheetFull = () => {                       // pinfix AC1: send from the half stop -> full stop by the sheet's own transform move; false when already full
    if (!phone() || !cl.open || full) return false;
    if (!resting()) {                                                        // sent while the sheet still rises (no 900 ms wait any more): take over from where it is, or the question would fly to a full sheet that never comes
      if (!rise) return false;
      const top = el.getBoundingClientRect().top;
      rise.onfinish = null; rise.cancel(); dimRise?.cancel(); rise = dimRise = finishRise = null;
      peek = parseFloat(el.style.getPropertyValue("--cl-top")) || 0; pos = Math.min(vh, Math.max(0, top)); paint();
      bridge.layoutFreeze();
    }
    go(0, 0, true);
    return true;
  };
  const begin = gesture => {
    if (!resting()) return false;
    leave();
    drag = gesture;
    cancelAnimationFrame(flatFrame); flatFrame = 0;
    el.classList.add("cl-flat");   // drag start: the perf reason it exists
    unseat();   // the drag body is full-height; transforms clip the top edge per frame
    clPinHandOff();
    drag.start = pos; drag.samples = [[performance.now(), drag.y]];
    drag.body = gesture.top != null; drag.scroll0 = gesture.top || 0; drag.phase2 = false;   // a body drag's phase 2 hands its extra travel to the body
    el.dataset.state = "dragging";
    return true;
  };
  const track = y => {
    if (drag.body) {                               // two-phase swipe both ways (sheet.mjs bodySwipe)
      const s = bodySwipe(drag.start, drag.scroll0, y - drag.y, vh);
      bd.scrollTop = s.scroll;
      drag.phase2 = s.fullBody;
      drag.read = Math.abs(s.scroll - drag.scroll0) > 1.5;                  // the finger moved the text too
      if (s.pos === drag.start && cl.pin?.free) { paint(); clPinAnchor(); }   // the sheet has not left its stop: this is still where the student reads
      pos = s.pos;
    } else pos = clampPos(drag.start + y - drag.y, vh);
    drag.samples.push([performance.now(), y]);
    if (drag.samples.length > 6) drag.samples.shift();
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); });
  };
  const scrolledBy = at => {                                                 // the student's line, as it will stand at stop `at`: header and body are still where the finger left them
    paint();
    const dPin = sheetPin(at, peek, gap) - counter();
    clPinScrolled(sheetLift(at, peek, gap) - sheetLift(pos, peek, gap), dPin, riding ? 0 : undefined);
  };
  const end = () => {
    const samples = drag.samples, phase2 = drag.body && drag.phase2, read = drag.body && drag.read, start = drag.start; drag = null;
    if (read) was = back = null;                                             // the finger moved the text: that is the place now
    const [t1, y1] = samples.at(-1), [t0, y0] = samples.find(([time]) => t1 - time <= 100);
    const v = performance.now() - t1 > 80 || t1 === t0 ? 0 : Math.max(-3000, Math.min(3000, (y1 - y0) / (t1 - t0) * 1000));
    if (phase2) {                                                            // the panel is full: it stays, the body keeps the finger's momentum
      if (read) scrolledBy(0);
      go(0, 0); momentumRun(v);
      if (read && cl.pin) cl.pin.quiet = false;                              // the momentum is the finger's
      return;
    }
    const to = snapV1(pos, peek, fitDirty ? liveVh() : vh, v, full);       // snap to the viewport it will rest in
    if (read && to === start) scrolledBy(to);                                // the sheet goes back where it was: the swipe was a scroll
    go(to, v);
  };
  const toggle = () => {
    if (!resting()) return;
    go(full ? peek : 0);
  };
  const interruptRise = () => {
    if (!rise) return;
    rise.cancel(); dimRise?.cancel();
    finishRise();
  };
  const down = e => {
    momentumStop();
    if (phone() && !e.target.closest(".cl-x")) interruptRise();
    if (!phone() || !resting() || p || t || e.button > 0 || e.target.closest(".cl-x")) return;
    p = { id: e.pointerId, y: e.clientY, target: e.currentTarget };
    p.target.setPointerCapture(p.id);
  };
  const move = e => {
    if (e.pointerId !== p?.id) return;
    if (!drag && (Math.abs(e.clientY - p.y) < SHEET_DRAG_PX || !begin(p))) return;
    e.preventDefault(); track(e.clientY);
  };
  const up = e => {
    if (e.pointerId !== p?.id) return;
    const tap = p.target === grab && e.type === "pointerup" && Math.abs(e.clientY - p.y) < SHEET_DRAG_PX;
    p = null;
    if (drag) end();
    else if (tap) toggle();
    flatRest();   // a tap that never became a drag still ends a pending rise: glass may return
  };
  grab.addEventListener("click", e => {
    if (e.detail === 0 && phone()) toggle();   // Enter / Space.
  });
  el.addEventListener("touchstart", momentumStop, { passive: true });   // the next touch ends phase 2's momentum, wherever on the sheet it lands
  for (const target of [grab, bar]) {
    target.addEventListener("pointerdown", down);
    target.addEventListener("pointermove", move);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) target.addEventListener(name, up);
  }
  bd.addEventListener("touchstart", e => {
    if (phone()) interruptRise();
    if (phone() && resting() && !p && !t && e.touches.length === 1) {
      t = { id: e.touches[0].identifier, y: e.touches[0].clientY, top: bd.scrollTop };
    }
  }, { passive: true });
  bd.addEventListener("touchmove", e => {
    if (!t || t.native) return;
    const touch = [...e.changedTouches].find(finger => finger.identifier === t.id);
    if (!touch) return;
    const y = touch.clientY, dy = y - t.y;
    if (!drag) {
      if (Math.abs(dy) < SHEET_DRAG_PX) return;
      if ((dy < 0 && full) || (dy > 0 && !full && (t.top > 0 || bd.scrollTop > 0))) { t.native = true; return; }
      if (!e.cancelable || !begin(t)) return;
    }
    if (e.cancelable) e.preventDefault();
    track(y);
  }, { passive: false });
  const tend = e => {
    if (![...e.changedTouches].some(finger => finger.identifier === t?.id)) return;
    t = null;
    if (drag) end();
    flatRest();
  };
  bd.addEventListener("touchend", tend); bd.addEventListener("touchcancel", tend);
  bridge.sideMQ.addEventListener?.("change", () => {
    clPinReset(true);                                                      // the pin is a phone thing: its spare room and scroll hold must not follow the thread to the desktop panel
    cl.sheetReset();
    if (phone() && cl.open) {
      clTop(); readShape(); vw = innerWidth;
      peek = pos = parseFloat(el.style.getPropertyValue("--cl-top")) || 0;
      el.classList.add("cl-live", "cl-flat");
      fitLive();
      const pin = sheetPin(peek, peek, gap);
      inset = pin; bd.style.setProperty("--cl-bt", pin + "px");
      paint(); atRest();
      requestAnimationFrame(() => { if (phone() && cl.open) { vw = 0; onResize(); } });   // TQ-19A31B: measure again once shell.js has dropped the landscape .side class
    }
  });
}
/* == §pin == (TQ-BAE54D / TQ-071EE1 / TQ-27280F): phone chat send pins the question under the header and holds the
   reading place while the reply types (R1-R11). One trailing spare block in #clTabEP; the leading ::before rest spacer
   stops growing while .cl-pin is on (Q4). Desktop keeps the send scrollReply, no pin (Q5). */
const CL_PIN_SKIP = false;                                                  // skip-short-turns flag: default OFF (Q2); ?clpin=1 turns it on
const CL_PIN_EM = 0.4, CL_PIN_SKIP_EM = 13, CL_PIN_SKIP_WAIT_MS = 300;
const clPinSkipOn = () => CL_PIN_SKIP || (() => { try { return new URLSearchParams(location.search).get("clpin") === "1"; } catch { return false; } })();
const clPinRem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
function clPinState() {
  if (!cl) return null;
  if (!cl.pin) cl.pin = { q: null, active: false, free: false, gliding: false, quiet: false, anchor: null, head: "q", worded: false, expect: 0, glideId: 0, resolve: null, spare: 0, raf: 0, init: false };
  return cl.pin;
}
function clPinSpareEl() { return cl?.el?.querySelector("#clTabEP > .cl-pin-rs") || null; }
function clPinTargets() {
  const bd = cl.el.querySelector(".cl-bd"), bar = cl.el.querySelector(".cl-bar");
  if (!bd || !bar) return null;
  const r = bd.getBoundingClientRect(), br = bar.getBoundingClientRect();
  const padB = parseFloat(getComputedStyle(bd).paddingBottom) || 0;
  return { bd, readingTop: br.bottom, readingBottom: r.bottom - padB };
}
function clPinLast() {
  const ep = cl?.el?.querySelector("#clTabEP");
  if (!ep) return null;
  for (const e of [...ep.querySelectorAll(":scope > .cl-thread > *, :scope > .vc-slot, :scope > .msg")].reverse()) {
    if (e.hidden) continue;
    const r = e.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return e;
  }
  return null;
}
function clPinSetSpare(px) {
  const s = clPinState(), rs = clPinSpareEl(); if (!s || !rs) return;
  const h = Math.max(0, px || 0);
  s.spare = h;
  rs.style.height = (h / clPinRem()).toFixed(4) + "rem";
}
function clPinSyncExpect(bd) { const s = clPinState(); if (s && bd) s.expect = bd.scrollTop; }
function clPinTrim() {
  const s = cl?.pin; if (!s?.active && !s?.spare) return;                   // let go, its spare room stays: a figure drawn late takes from it
  const t = clPinTargets(), last = clPinLast(); if (!t || !last) return;
  const h = Math.max(0, t.readingBottom - last.getBoundingClientRect().bottom);
  if (h < s.spare - 0.5) clPinSetSpare(h);
}
/* the question sent in this page session, while its turn is still the newest thing in the thread (phone only) */
function clPinTurn() {
  const q = cl?.pin?.q; if (!q?.isConnected || bridge.sideMQ.matches) return null;
  const own = q.classList.contains("vc-slot") && clBox()?.parentElement;   // a card's own reply stands under it
  const later = [...cl.el.querySelectorAll("#clTabEP > .msg, #clTabEP > .cl-thread > :is(.me, .cl-cmp)")].filter(e => e !== own);   // a newer reply stands outside q's group
  return later.some(e => q.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) ? null : q;
}
const clAtEnd = bd => bd.scrollTop > 1 && bd.scrollTop >= bd.scrollHeight - bd.clientHeight - 1;   // a long list scrolled to its end
/* read to its end: there, the head of the newest turn (its question; without a chat the reply) above the reading top, and the last line down at the
   ask bar. A list that is only short at full, or held up by spare room, is at its end too: it rides with the header like any other (TQ-23CFC2) */
const clReadToEnd = bd => {
  const t = clAtEnd(bd) && clPinTargets(); if (!t) return false;
  const head = [...bd.querySelectorAll(".msg.me")].at(-1) || bd.querySelector("#clTabEP .wtext"), last = clPinLast();
  return !!head && !!last && head.getBoundingClientRect().top < t.readingTop - 1 && last.getBoundingClientRect().bottom > t.readingBottom - 2 * clPinRem();
};
/* the first line that stands fully in the reading area, kept as element + offset (a height change keeps the line breaks) */
function clPinAnchor(dLift = 0, dPin = 0, own = dPin) {                    // while the sheet is off its stop: the header has dLift to go, the box dPin, the text own (0 when it rides)
  const s = cl?.pin, t = s && clPinTargets(); if (!t) return;
  const w = document.createTreeWalker(t.bd, NodeFilter.SHOW_TEXT), g = document.createRange();
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement;
    if (!n.data.trim() || el.closest(".sr-only, .katex-mathml, .stg")) continue;
    g.selectNodeContents(n);
    for (const r of g.getClientRects()) if (r.width > 1 && r.top >= t.readingTop + own - 0.5) {
      s.anchor = { el, dy: r.top - el.getBoundingClientRect().top, off: r.top - t.readingTop - own, top: t.readingTop + dLift, bottom: t.readingBottom + dLift - dPin, end: clAtEnd(t.bd) };   // end: a chat read to its end stays at its end
      return;
    }
  }
  s.anchor = null;
}
/* the student scrolled by hand: from now on their own line is what stays */
function clPinScrolled(dLift, dPin, own) {
  const s = cl?.pin; if (!s?.active) return;
  s.free = true;
  clPinAnchor(dLift, dPin, own); clPinTrim();
}
function clPinHandOff() { if (cl?.pin) cl.pin.quiet = true; }                // the sheet or the viewport moves: scroll events are not the student's until the next touch or send
/* the first line of the newest reply's TEXT (never the thinking line), kept like an anchor: element + offset */
function clPinReplyLine(q) {
  const re = q.nextElementSibling?.querySelector(".wreply"); if (!re) return null;
  const w = document.createTreeWalker(re, NodeFilter.SHOW_TEXT), g = document.createRange();
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement;
    if (!n.data.trim() || el.closest(".sr-only, .katex-mathml")) continue;
    g.selectNodeContents(n);
    for (const r of g.getClientRects()) if (r.width > 1) return { el, dy: r.top - el.getBoundingClientRect().top, h: r.height, lh: parseFloat(getComputedStyle(re).lineHeight) || r.height };
  }
  return null;
}
/* a text line is free of the pill while the pill starts at or under its baseline: how far down a box of height h (its text rect, or its line box) that is */
function clPinBase(el, h) {
  const cs = getComputedStyle(el), c = clPinBase.c ||= document.createElement("canvas").getContext("2d");
  c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = c.measureText("x");
  return (h - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
}
/* how far down (screen px) the reply's 2nd line must be clear: its baseline, a paragraph gap counted; a drawn formula is one line, clear to its box's bottom. 0: no 2nd line yet */
function clPinSecond(q) {
  const re = q.nextElementSibling?.querySelector(".wreply"); if (!re) return 0;
  const w = document.createTreeWalker(re, NodeFilter.SHOW_TEXT), g = document.createRange();
  let first = 0, second = 0, need = 0;
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement;
    if (!n.data.trim() || el.closest(".sr-only, .katex-mathml")) continue;
    const box = el.closest(".katex-display"); g.selectNodeContents(n);
    for (const r of box ? [box.getBoundingClientRect()] : g.getClientRects()) {
      if (r.width <= 1) continue;
      if (second && r.top >= second - 2) return need;
      if (second || (first && r.top >= first - 2)) { second = Math.max(second, r.bottom); need = Math.max(need, box ? r.bottom : r.top + clPinBase(el, r.height)); } else first = Math.max(first, r.bottom);
    }
  }
  return need;
}
/* which line goes under the header at a stop that reads from top to bottom (screen px): the question while it and 2 whole reply lines
   are clear of the pill (.5rem over the footer's reservation: ask-glass.css .cl-more), else the first line of the reply's text. At full, and on the old look: the question */
function clPinHead(top, bottom, full) {
  const q = cl.pin.q, r = !full && V7() && clPinReplyLine(q); if (!r) return "q";
  const rem = clPinRem(), second = (clPinSecond(q) || r.el.getBoundingClientRect().top + r.dy + r.lh + clPinBase(r.el, r.h)) - q.getBoundingClientRect().top;   // question top to what must be clear (still typing: a line's height)
  return CL_PIN_EM * rem + second <= bottom - 0.5 * rem - top ? "q" : "reply";
}
const clPinLine = head => cl.pin.q.classList.contains("vc-slot") ? clCardTop(cl.pin.q) : (head === "reply" && clPinReplyLine(cl.pin.q)) || { el: cl.pin.q, dy: 0 };
function clCardTop(card) {                                                 // a held card is not painted at its own place (sticky): read that place from what stands under it
  if (!card.isConnected) return { el: card, dy: 0 };
  let e = card.nextElementSibling; while (e && !e.getClientRects().length) e = e.nextElementSibling;
  const hold = (parseFloat(getComputedStyle(card).top) || 0) + (parseFloat(getComputedStyle(card.closest(".cl-bd")).paddingTop) || 0);
  const air = Math.max(0, hold - CL_PIN_EM * clPinRem());                  // placed at the held line or under it, never over it (a header drag would hold it there)
  return e ? { el: e, dy: -(card.offsetHeight + (parseFloat(getComputedStyle(e).marginTop) || 0) + (parseFloat(getComputedStyle(card.parentElement).rowGap) || 0) + air) } : { el: card, dy: -air };
}
const clPinTop = () => { const l = clPinLine("q"); return l.el.getBoundingClientRect().top + l.dy; };
/* put the line that must stay under the header: the newest question, or the line the student scrolled to. rested: the sheet has just
   come to rest (another stop, a reopen, a turn, a keyboard): a pin that a close or a turn put away comes back here */
function clPinFit(rested) {
  const s = cl?.pin; if (!s || !cl.open) return;
  if (rested === true && !s.active && clPinTurn()) {
    s.active = true;
    cl.el.classList.add("cl-pin");
    cl.el.querySelector(".cl-bd:not(.ag-clone)").style.overflowAnchor = "none";
  }
  if (cl.el.dataset.state === "dragging" || cl.el.dataset.state === "moving" && !cl.rising()) return;   // the rise moves the whole sheet: the line is placed in its first frames, not in a step after it
  if (!s.active) { clPinTrim(); return; }
  const q = s.q; if (!q || !q.isConnected) return;
  const t = clPinTargets(); if (!t) return;
  const { bd, readingTop, readingBottom } = t;
  const a = s.anchor, moved = !a || Math.abs(a.top - readingTop) > 1 || Math.abs(a.bottom - readingBottom) > 1;
  /* decided when the sheet comes to rest and once, in the frame the reply's first word lands; never again while it types */
  const worded = !!clPinReplyLine(q);
  if (rested === true || (worded && !s.worded)) s.head = clPinHead(readingTop, readingBottom, cl.el.dataset.state === "full");
  s.worded ||= worded;
  if (s.free && (a?.end || !(rested === true && moved))) { clPinTrim(); return; }
  if (s.gliding) return;
  if (s.free && !a?.el.isConnected) s.free = false;                           // their line was drawn again: back to the newest question
  const rem = clPinRem(), targetTop = readingTop + (s.free ? a.off : CL_PIN_EM * rem);   // the hand's own line keeps its place under the header
  const line = s.free ? a : clPinLine(s.head), lineTop = line.el.getBoundingClientRect().top + line.dy;
  const S = Math.max(0, bd.scrollTop + (lineTop - targetTop));
  const last = clPinLast();
  if (last) {
    const lastBottomAtS = last.getBoundingClientRect().bottom - (S - bd.scrollTop);
    clPinSetSpare(Math.max(0, readingBottom - lastBottomAtS));
  }
  if (Math.abs(S - bd.scrollTop) > 0.5) bd.scrollTop = S;
  s.expect = bd.scrollTop;
  if (!wish || wish.done && wish.shown >= wish.text.length) clPinLetGo();   // a first reply still arriving or typing above (not cached) grows the list: hold until then
  if (s.free) { a.top = readingTop; a.bottom = readingBottom; }
}
/* the one-time landing (nothing sent since the load) lets go: placed, or the student's first touch, wheel or key. The spare room stays so the place holds */
function clPinLetGo() {
  const s = cl?.pin; if (!s?.once || s.once !== s.q) return;
  s.placed = clPinLine(s.head).el; s.once = s.q = null; s.active = false;
  cl.el.classList.remove("cl-pin"); cl.el.querySelector(".cl-bd:not(.ag-clone)").style.removeProperty("overflow-anchor");
}
/* how far the body must travel on top of the sheet's own move (the header moves dLift, the box's counter-shift dPin, the text's own) so that the
   line clPinFit places at rest gets there with the sheet, not in a step after it */
function clPinShift(dLift, dPin, full, own = dPin) {
  const s = cl?.pin, t = s?.active && !s.gliding && clPinTargets(); if (!t || !s.q?.isConnected) return 0;
  const a = s.free ? s.anchor : null;
  if (s.free && (a?.end || !a?.el.isConnected || Math.abs(t.readingTop + dLift - a.top) <= 1)) return 0;
  const line = a || clPinLine(clPinHead(t.readingTop + dLift, t.readingBottom + dLift - dPin, full));
  return t.readingTop + (a ? a.off : CL_PIN_EM * clPinRem()) - (line.el.getBoundingClientRect().top + line.dy) + own;
}
function clPinOnScroll() {
  const s = cl?.pin; if (!s?.active) return;
  if (cl.el.dataset.state === "dragging" || cl.el.dataset.state === "moving") return;
  const bd = cl.el.querySelector(".cl-bd"); if (!bd) return;
  if (s.free) { if (!s.quiet) clPinAnchor(); clPinTrim(); return; }
  if (s.gliding) return;
  if (!s.quiet && Math.abs(bd.scrollTop - s.expect) > 1.5) clPinScrolled();
}
function clPinStopGlide() {
  const s = cl?.pin; if (!s) return;
  s.glideId++;
  s.gliding = false;
  if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
  const r = s.resolve; s.resolve = null; if (r) r();
}
/* a finger, wheel or key on the body: a scroll from here on is the student's. The touch alone lets go of nothing */
function clPinTouch() {
  const s = cl?.pin; if (!s?.active) return;
  s.quiet = false;
  if (s.gliding) { clPinStopGlide(); clPinSyncExpect(cl.el.querySelector(".cl-bd")); }
}
function clPinUser() {                                                      // the "more" pill: the student asks to go down
  const s = cl?.pin; if (!s?.active) return;
  clPinTouch();
  s.free = true; s.anchor = null;
}
/* keep: the sheet closes or opens again, or the phone turns: the sent question and the student's own line outlive it */
function clPinReply(w) {                                                  // TQ-BD99C4: a new reply under a kept one is treated like a new question: one move, its top under the header
  const q = clBox()?.parentElement; if (painting || bridge.sideMQ.matches || wish !== w || !q || !clOld() || document.documentElement.classList.contains("vc-on")) return;   // with cards the card takes the top (clCardShow)
  if (cl.open && cl.tab === "explain") clPinStart(q, false);                // closed: the open lands on it (clHist)
}
function clPinPlace(q, once) {                                              // no glide: q's top under the header now, with the spare room the list needs for it; once: placed, not held
  clPinReset();
  const bd = cl.el.querySelector(".cl-bd:not(.ag-clone)");
  Object.assign(clPinState(), { q, sent: !once, active: true, free: false, once: once ? q : null, anchor: null, head: "q" });
  cl.el.classList.add("cl-pin"); bd.style.overflowAnchor = "none";
  clPinSetSpare(bd.clientHeight);
  bd.scrollTop += clPinTop() - cl.el.querySelector(".cl-bar").getBoundingClientRect().bottom - CL_PIN_EM * clPinRem();
  clPinSyncExpect(bd);
  clPinFit(true);                                                           // at rest: trims the spare (mid-rise it waits for the rest)
}
function clPinReset(keep) {
  if (!cl) return;
  const s = cl.pin;
  if (s) {
    s.glideId++; s.gliding = false; s.active = false; s.quiet = true; s.expect = 0;
    if (!keep) { s.free = false; s.q = null; s.anchor = null; }
    else if (s.anchor) s.anchor.top = -1;                                   // the scroll position does not survive: place it again
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    const r = s.resolve; s.resolve = null; if (r) r();
  }
  cl.el?.classList.remove("cl-pin");
  cl.el?.querySelector(".cl-bd:not(.ag-clone)")?.style.removeProperty("overflow-anchor");
  cl.el?.querySelector(".cl-bd:not(.ag-clone)")?.classList.remove("qtop");
  const rs = clPinSpareEl(); if (rs) rs.style.height = "0rem";
  if (s) s.spare = 0;
}
/* the send glide: one rAF scrollTop animation (220-460 ms, no native smooth-scroll dependency; reduced motion = jump).
   Resolves when the glide stops (or the user takes over / the pin is reset), so the words can start after it (R2). */
function clPinStart(q, fullStop) {
  if (!cl) return Promise.resolve();
  const s = clPinState(), t = clPinTargets(); if (!s || !t) return Promise.resolve();
  const { bd, readingTop: liveTop, readingBottom } = t;
  const bar = fullStop ? cl.el.querySelector(".cl-bar") : null;
  const readingTop = bar ? Math.max(0, bar.getBoundingClientRect().bottom - cl.el.getBoundingClientRect().top) : liveTop;   // AC1: target the final full-stop reading edge when the sheet slides full
  if (s.gliding) clPinStopGlide();
  s.glideId++;
  s.q = q; s.sent = true; s.active = true; s.free = false; s.gliding = false; s.quiet = false; s.anchor = null; s.head = "q"; s.worded = false;
  cl.el.classList.add("cl-pin");
  bd.style.overflowAnchor = "none";
  const rem = clPinRem(), targetTop = readingTop + CL_PIN_EM * rem;
  if (fullStop && cl.el.dataset.state === "moving" && !bridge.reduceMQ.matches) {
    const go = ++s.glideId, C = clPinTop() - bd.getBoundingClientRect().top + bd.scrollTop, em = CL_PIN_EM * rem;
    s.gliding = true;
    return new Promise(res => {
      s.resolve = res; s.expect = bd.scrollTop; const stop = fit => { s.gliding = false; s.expect = bd.scrollTop; s.resolve = null; s.raf = 0; res(); if (fit) clPinFit(); };
      const step = () => {
        if (go !== s.glideId) { res(); return; } const state = cl.el.dataset.state, tg = clPinTargets(), last = clPinLast(), barEl = cl.el.querySelector(".cl-bar");
        if (!cl.open || state === "dragging") return stop(false); if (!tg || !barEl) return stop(false);
        /* end at the place, or where the body can scroll no further: the first word waits for this promise */
        const want = Math.max(0, tg.bd.getBoundingClientRect().top + C - (barEl.getBoundingClientRect().bottom + em));
        if (last) { const lastBottomAtS = last.getBoundingClientRect().bottom - (want - bd.scrollTop); clPinSetSpare(Math.max(0, tg.readingBottom - lastBottomAtS)); }
        const was = bd.scrollTop; bd.scrollTop = want; if (state !== "moving" && (Math.abs(bd.scrollTop - want) <= 1 || bd.scrollTop === was)) return stop(true); s.raf = requestAnimationFrame(step);
      };
      s.raf = requestAnimationFrame(step);
    });
  }
  const qTop = clPinTop(), S0 = bd.scrollTop;
  const S = Math.max(0, S0 + (qTop - targetTop));
  const last = clPinLast();
  if (last) {
    const lastBottomAtS = last.getBoundingClientRect().bottom - (S - S0);
    clPinSetSpare(Math.max(0, readingBottom - lastBottomAtS));
  }
  s.expect = S;
  if (bridge.reduceMQ.matches || Math.abs(S - S0) < 0.5) {
    bd.scrollTop = S; s.expect = bd.scrollTop;
    return Promise.resolve();
  }
  const go = ++s.glideId, dur = Math.min(320, Math.max(180, Math.abs(S - S0) * 0.45));   // <=320 ms: ends before the 420 ms send morph settles, so the clone lands on the final pill
  s.gliding = true;
  return new Promise(res => {
    s.resolve = res;
    let t0 = 0;
    const step = now => {
      if (go !== s.glideId) { res(); return; }
      if (!t0) t0 = now;                                                    // rAF timestamp can precede the send task's now: start at the first frame, never negative
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      const tg = clPinTargets(), last = clPinLast();                      // a mid-glide resize/keyboard change must not clamp scrollTop (phone resize test)
      if (tg && last) { const lastBottomAtS = last.getBoundingClientRect().bottom - (S - bd.scrollTop); clPinSetSpare(Math.max(0, tg.readingBottom - lastBottomAtS)); }
      bd.scrollTop = S0 + (S - S0) * e;
      if (p >= 1) {
        bd.scrollTop = S;
        s.gliding = false; s.expect = bd.scrollTop; s.resolve = null; s.raf = 0;
        res(); clPinFit();
        return;
      }
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  });
}
/* a small nudge scroll (the skip flag's "smallest nudge that shows the new lines"); reduced motion = jump */
function clPinNudgeTo(S, dur = 180) {
  const s = clPinState(), bd = cl?.el?.querySelector(".cl-bd"); if (!s || !bd) return Promise.resolve();
  const S0 = bd.scrollTop;
  if (bridge.reduceMQ.matches || Math.abs(S - S0) < 0.5) { bd.scrollTop = S; s.expect = bd.scrollTop; return Promise.resolve(); }
  const go = ++s.glideId; s.gliding = true;
  return new Promise(res => {
    s.resolve = res; let t0 = 0;
    const step = now => {
      if (go !== s.glideId) { res(); return; }
      if (!t0) t0 = now;
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      bd.scrollTop = S0 + (S - S0) * e;
      if (p >= 1) { bd.scrollTop = S; s.gliding = false; s.expect = bd.scrollTop; s.resolve = null; s.raf = 0; res(); return; }
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  });
}
/* FLAG (default OFF; ?clpin=1): skip the pin iff the reply is complete within 300 ms after its FIRST TEXT and
   question + thinking line + reply is under 13em (root rem). Else pin first, words after the glide. Returns the
   controller clSend feeds (firstText/end) and the gate promise its words wait on. */
function clPinFlagSend(me, box, re, ty) {
  const s = clPinState();
  let firstAt = 0, ended = false, ok = false, done = false, timer = 0, resolveGate;
  const gate = new Promise(r => { resolveGate = r; });
  const finish = async () => {
    if (done) return; done = true; clearTimeout(timer);
    const t = clPinTargets(); if (!t) { resolveGate(); return; }
    const rem = clPinRem();
    let skip = false, replyH = 0;
    if (ok && firstAt && ended && ty.text && ty.text.trim()) {
      const w0 = re.innerHTML;
      re.innerHTML = wishHTML(ty.text, true);
      const fullH = box.getBoundingClientRect().bottom - me.getBoundingClientRect().top;
      replyH = re.offsetHeight;
      re.innerHTML = w0;
      skip = fullH < CL_PIN_SKIP_EM * rem;
    }
    if (skip) {
      if (s.active && s.q !== me) { s.active = false; s.free = true; }     // a previous pin stops controlling; no clamp
      re.style.minHeight = (replyH / rem).toFixed(4) + "rem";              // reserve the reply height: typing adds no movement
      const t2 = clPinTargets();
      if (t2) {
        const over = box.getBoundingClientRect().bottom - t2.readingBottom;
        if (over > 0.5) await clPinNudgeTo(t2.bd.scrollTop + over, 180);
      }
      resolveGate();
    } else {
      await clPinStart(me);
      resolveGate();
    }
  };
  const kick = () => {
    if (done) return;
    if (ended) { finish(); return; }
    if (firstAt && !timer) timer = setTimeout(finish, CL_PIN_SKIP_WAIT_MS);
  };
  return {
    gate,
    firstText() { if (!firstAt) firstAt = performance.now(); kick(); },
    end(isOk) { ended = true; ok = !!isOk; kick(); },
    abort() { clearTimeout(timer); if (!done) { done = true; resolveGate(); } },
  };
}
function clPinInit() {
  const s = clPinState(); if (!s || s.init) return; s.init = true;
  const bd = cl.el.querySelector(".cl-bd"), ep = cl.el.querySelector("#clTabEP");
  s.ro = new ResizeObserver(() => clPinFit());
  for (const th of ep.querySelectorAll(":scope > .cl-thread")) s.ro.observe(th);
  for (const m of ep.querySelectorAll(":scope > .msg, :scope > .vc-slot")) s.ro.observe(m);
  s.ro.observe(bd);
  new MutationObserver(ms => {
    for (const m of ms) {
      for (const a of m.addedNodes) if (a.nodeType === 1 && (a.matches(".vc-slot, .cl-thread, .msg"))) s.ro.observe(a);
      for (const a of m.removedNodes) if (a.nodeType === 1 && (a.matches(".vc-slot, .cl-thread, .msg"))) s.ro.unobserve(a);
    }
  }).observe(ep, { childList: true });
  bd.addEventListener("scroll", clPinOnScroll, { passive: true });
  for (const ev of ["touchstart", "pointerdown", "wheel", "keydown", "focusin"]) bd.addEventListener(ev, clPinTouch, { passive: true });
  const fit = () => { clPinFit(); requestAnimationFrame(clPinFit); };
  addEventListener("resize", fit);
  visualViewport?.addEventListener("resize", fit);
}
function clScrollTarget() {
  return cl?.el.querySelector(".cl-bd");
}
function clShow(re, q) {                                                  // the smallest scroll that brings re inside the reading box; q (a question) never goes above its top edge (TQ-9D9FF8)
  const sc = clScrollTarget(); if (!sc) return;
  const cs = getComputedStyle(sc), r = re.getBoundingClientRect(), c = sc.getBoundingClientRect();
  const top = c.top + (parseFloat(cs.paddingTop) || 0), bottom = c.bottom - (parseFloat(cs.paddingBottom) || 0);   // the reading box ends above the floating footer, not at the border-box bottom
  const d = r.bottom > bottom ? r.bottom - bottom : r.top < top ? r.top - top : 0;
  if (d) sc.scrollTop += q ? Math.min(d, q.getBoundingClientRect().top - top) : d;
}
/* a graded try starts a turn (TQ-A1B0C1): its card goes to the top of the view, as a sent question does, and its reply types under it. The
   list never chases the end. While a chat reply types the list stays; at its end the same move, if the end of that reply is on screen.
   verdict_card.js mounts the card inside drill:answer, so this runs after it. */
let cardDue = false;                                                        // a graded try's card waits for a chat reply to be typed
let listHand = false;                                                      // the student moved the list since the last send (the down arrow too): the finished reply then moves nothing (TQ-9D9FF8)
const clHead = () => {                                                     // the newest card, while no question stands under it
  const ep = cl.el.querySelector("#clTabEP"), card = [...ep.querySelectorAll(":scope > .vc-slot")].at(-1);
  return card && ![...ep.querySelectorAll(":scope > .cl-thread > :is(.me, .cl-cmp)")].some(e => card.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) ? card : null;
};
function clCardShow() {
  cardDue = false;
  if (!cl?.open) return;
  if (wish?.busy) { cardDue = true; return; }                               // a chat reply types: the list stays, clSend asks again at its end
  if (!bridge.sideMQ.matches && cl.pin?.active && cl.pin.q?.matches(".msg.me") && S.tries.at(-1)?.v === "correct") return;   // a right answer types nothing: a pinned question stays (#923)
  const card = clHead(); if (card) clPinStart(card, false);
}
function clCardRest(re) { if (cardDue && (bridge.sideMQ.matches || re.isConnected && re.getBoundingClientRect().bottom <= cl.el.querySelector(".cl-ft").getBoundingClientRect().top)) clCardShow(); }   // phone: only with that reply's end on screen
function clSpareCut() {                                                    // desktop, a chat under a placed card: no empty room below what is on screen
  const bd = cl.el.querySelector(".cl-bd:not(.ag-clone)"), s = clPinState();
  if (s?.spare) clPinSetSpare(s.spare - Math.max(0, bd.scrollHeight - bd.clientHeight - bd.scrollTop));
}
for (const t of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(t, e => { if (e.target.closest?.(".cl-bd")) cardDue = false; if (e.target.closest?.(".cl")) clPinLetGo(); }, { capture: true, passive: true });
/* listHand: an input AND a list it can move, never one of the two alone (the browser scrolls by itself; a click or a text mark scrolls nothing) */
let clListAt = 0;                                                            // the list's scrollTop at its last scroll event: a passive wheel / touch can run after its own scroll
addEventListener("scroll", e => { if (e.target.classList?.contains("cl-bd")) clListAt = e.target.scrollTop; }, { capture: true, passive: true });
const clHand = (e, dy) => {
  const bd = e.target.closest?.(".cl-bd"); if (!bd || !dy) return;
  const at = [clListAt, bd.scrollTop];
  if (dy < 0 ? Math.max(...at) > 0.5 : Math.min(...at) < bd.scrollHeight - bd.clientHeight - 0.5) listHand = true;
};
let clTouchY = 0;
const CL_KEYS = { ArrowUp: -1, PageUp: -1, Home: -1, ArrowDown: 1, PageDown: 1, End: 1, " ": 1 };
for (const [type, fn] of Object.entries({
  wheel: e => clHand(e, e.deltaY),
  touchstart: e => { clTouchY = e.touches[0].clientY; },
  touchmove: e => { const y = e.touches[0].clientY; clHand(e, clTouchY - y); clTouchY = y; },
  keydown: e => { if (e.key !== " " || !e.target.closest?.("button, textarea, input")) clHand(e, (CL_KEYS[e.key] || 0) * (e.key === " " && e.shiftKey ? -1 : 1)); },
  click: e => { if (e.target.closest?.(".cl-more")) listHand = true; },
  pointerdown: e => {                                                        // the scrollbar: a press counts once the list moves under it
    const bd = e.target;
    if (!bd.matches?.(".cl-bd") || e.offsetX < bd.clientWidth) return;
    const moved = () => { listHand = true; };
    bd.addEventListener("scroll", moved);
    addEventListener("pointerup", () => bd.removeEventListener("scroll", moved), { once: true, capture: true });
  },
})) addEventListener(type, fn, { capture: true, passive: true });
addEventListener("drill:answer", () => queueMicrotask(clCardShow));
addEventListener("drill:problem", () => { cardDue = false; });
function clScrollTopAt(el) {                                                // the message's top at the reading edge
  clPinReset();                                                             // an explicit landing (restore / Compare) ends the pin (R10)
  const bd = cl.el.querySelector(".cl-bd");
  bd.scrollTop += el.getBoundingClientRect().top - bd.getBoundingClientRect().top - 8;
}
function clPlace() {                                                        // side by side: the notes column; phone: over the page
  if (!cl) return;
  clXSync();
  cl.edges?.forEach(s => { s.tabIndex = cl.open && !bridge.sideMQ.matches ? 0 : -1; });
  const home = bridge.sideMQ.matches ? $("#work") : document.body;
  if (cl.el.parentElement !== home) home.append(cl.el);
  $("#work").classList.toggle("cl-on", cl.open && bridge.sideMQ.matches);
  window.stemBrainrot?.sheet(cl.open && bridge.sideMQ.matches);
  document.documentElement.classList.toggle("cl-open", cl.open && !bridge.sideMQ.matches);
}
function clRestore() {                                                      // after a reload: the saved reply + thread of a question with tries, no request
  if (!S || !S.tries.length || (wish && wish.code === S.code && !wish.idle)) return;
  if (idleStays()) return;
  const w = wishNew({ started: false });
  if (!wishFromCache(w)) wish = null;
}
/* the late focus moves of an open (after its first frame): a field outside the sheet that the student went to since the tap (at = the focus then)
   keeps the focus. Taken away, the Enter of an answer pressed Close or sent the starter chip */
const clTyping = at => { const a = document.activeElement; return !!a && a !== at && a.matches("input, textarea") && !cl.el.contains(a); };
function clOpen(tab, from, auto) {                                        // auto (the desktop default, Tony Oct 5): no focus, no scroll
  clearTimeout(clDimT); clDimT = 0; document.documentElement.classList.remove("cl-closing");   // T2: a reopen during the dim's fade cancels it
  window.stemT?.("cluck_open", { tab, auto: !!auto });   // telemetry (NO-CLOSE: no back-row humour kind any more)
  clEl(); if (!cl.open) cl.y = scrollY;
  cl.sheetReset();
  clPinReset(true);
  cl.perm = clPerm();
  clRestore();
  if ((cl.perm || (V7() && !S.tries.length)) && !S.finished && S.prob.wish && !cluckOff && !S.prob.original && (!wish || wish.code !== S.code)) wish = idleWish();   // V2: before any miss the box holds the opener + starters, not a blank. v7: a phone sheet opened before the first try holds them too (the starter chip + the locked strip)
  if (wish && wish.idle) clThreadLoad(wish);                               // TQ-12C8AE: a starter-chip turn from before the reload is still the thread (clThreadPaint draws it in clTab)
  cl.open = true; cl.from = from; cl.auto = !!auto; cl.el.hidden = false; cl.fold = tab === "steps";   // opened for the steps: the fold opens; for a miss: it starts closed
  clTop();                                                                  // after hidden = false: the half stop measures the header and footer
  const openingPhone = !bridge.sideMQ.matches, gen = cl.gen = (cl.gen || 0) + 1; cl.later = null;   // a new open supersedes a still-pending deferred build (clFlushOpen runs the current one)
  const at = document.activeElement;
  clPlace(); clWait();                                                      // T1: the wheel rides the first painted frame (clWait)
  /* T1 (phone): only what the rise needs runs in the tap's task: the sheet is placed and sheetIn starts the rise in this frame. The ask
     field, the tab render, its focus and every measuring read wait until after the first painted frame (rAF, then a task), so none of
     them can hold that frame back. A cached reply still draws in the deferred pass, unchanged; desktop keeps the column path as it was. */
  const later = () => {
    if (cl.later === later) cl.later = null;                                // run (or flushed): no longer pending; the gen guard below still rejects a stale build
    if (!cl.open || cl.gen !== gen) return;                                 // a close or a newer open replaced this one in the one-frame wait
    clAsk(true); clTab(tab, !auto && !clTyping(at), openingPhone); bridge.padRule();
    if (!openingPhone) bridge.layoutFreeze();
    if (bridge.sideMQ.matches && !auto) {                                            // its ask field lands in view. The sheet fits the window below the column's top (app.css
      const ft = cl.el.querySelector(".cl-ft"), r = ft.getBoundingClientRect();   // #work.cl-on), so the page moves only when the field is really off screen (W129 L4: "start" scrolled the page under the student)
      if (r.top < 0 || r.bottom > innerHeight) ft.scrollIntoView({ block: "nearest", behavior: bridge.reduceMQ.matches ? "auto" : "smooth" });
    }
  };
  if (!openingPhone) { later(); cl.sheetIn(); return void dispatchEvent(new CustomEvent("stem:layers")); }
  cl.sheetIn();
  if (clOld()) later(); else { cl.later = later; if (bridge.reduceMQ.matches) queueMicrotask(later); else afterPaint(later); }   // kept replies: built and placed before the first paint, or that frame shows the oldest (TQ-BD99C4). No rise (reduced motion): the same frame too, once the cards stand (verdict_card.js mounts them in a microtask; TQ-C304BD)
  dispatchEvent(new CustomEvent("stem:layers"));                            // nav.js: the iOS Back button
}
const clPerm = () => modeOf() === "sugar" && bridge.sideMQ.matches && !!S;           // BIG PLAN V1 (Tony Nov 2, 22:49): desktop sugar keeps Cluck's box open from the first paint. NO-CLOSE (Tony Nov 30): no X, no Escape close, no dismiss on any desktop; phones keep both
/* the first close of Cluck's sheet on this device (flag stem-ob-cluck, set only when the note was placed): a note on the way back in */
function cluckToast() {
  if (V7()) return;                                                         // v7: no "Cluck lives in Ask Cluck" line; the one button is always at the card's top right
  try { if (localStorage.getItem("stem-ob-cluck")) return; } catch { return; }
  setTimeout(() => {
    const at = document.querySelector(":is(#wish, .rbox) .wchip");
    if (!at || at.hidden || !at.getClientRects().length || noteAt() || !toast("Cluck lives in Ask Cluck. Tap it to reopen.", at)) return;
    try { localStorage.setItem("stem-ob-cluck", "1"); } catch { /* shown, not kept */ }
  }, 80);
}
/* the student closes that remain: a tap on the dim, the phone X, phone Escape / iOS Back. NO-CLOSE (Tony Nov 30): on desktop
   none of them close the sheet or fold the column; the sheet leaves down first on a phone (UIP5), every programmatic close stays instant */
function clUserClose() {
  if (!cl || !cl.open || clPerm()) return;
  if (bridge.sideMQ.matches) return;                                      // NO-CLOSE: no desktop user path closes the sheet (dim, X, Escape, iOS Back, chip)
  if (!bridge.reduceMQ.matches && cl.sheetOut) cl.sheetOut(); else clClose();
}
function clClose(force, keep) {                                            // force: clReset only (a new question empties the box, applyMT opens it again); keep: the window got narrow (phone turned, desktop resized), the repair ladder stays (TQ-83D0B8)
  if (!cl || !cl.open || (clPerm() && !force)) return;
  if (!keep) rpUnmount();   if (!force) cluckToast();                      // the brown repair box goes with the sheet; the first time ever, a note says where Cluck went
  window.stemT?.("cluck_dwell");   // telemetry: ms + scrolled_pct are measured in telemetry.js
  const back = !cl.auto || cl.el.contains(document.activeElement);         // focus goes back to the opener, but an auto-open never pulls it
  /* T2: fade the phone dim out before it is hidden. A sheetOut close wrote --da:0 when its settle began, so
     it is already invisible here; a direct close starts the fade now and html.cl-closing keeps the dim on
     screen until it ends. Reduced motion and programmatic (force) closes stay instant. */
  const dimOut = !force && !bridge.sideMQ.matches && !bridge.reduceMQ.matches && cl.dim && parseFloat(getComputedStyle(cl.dim).opacity) > 0.001;
  cl.open = false; cl.wantAsk = false; cl.sheetReset?.();
  clPinReset(true);
  if (dimOut) {   // before the next style flush: the fade runs from the dim's current value to 0
    cl.dim.style.setProperty("--da", "0");
    document.documentElement.classList.add("cl-closing");
    clearTimeout(clDimT);
    clDimT = setTimeout(() => { clDimT = 0; document.documentElement.classList.remove("cl-closing"); }, SHEET_SETTLE_MS);
  }
  cl.el.hidden = true;
  clTab(cl.tab, false); clPlace(); bridge.padRule();
  bridge.layoutFreeze();
  dispatchEvent(new CustomEvent("stem:layers"));
  if (!bridge.sideMQ.matches && cl.y != null) scrollTo({ top: cl.y, behavior: "instant" });       // back where the student was (clTop moved the page)
  if (cl.from && back) ($(cl.from) || $(".cl-peek .cl-cta"))?.focus({ preventScroll: true });   // the chip that opened it may be the CTA now
}
/* stemIdleTap (the Ask Cluck path, once the duck's tap): opens Cluck with no new AI call
   (T34 budget) and no auto hint (T32 pry-guard): what Cluck already has (his steps, the reference solution) opens in the sheet; else
   his own way in on the page (the "Explain my mistake" chip, the hint card) gets the focus, and the student decides; nothing there = the duck just goes */
/* CLUCK-BTN (Tony Nov 14): the one Ask Cluck button (cluck_btn/cluckbtn.js) asks this file two things. state(): "off" = no key / diet / out of asks /
   not a Cluck question, else "ready" (Nov 22: there is no "first" state any more: before the first try a press opens Cluck on the starter chip and the locked strip).
   enter(): what a press on the old chip did (ask, reopen, Compare, close, or the permanent box's ask field) */
function clAvail() {
  if (!S || S.wl || mockHold() || modeOf() !== "sugar" || !S.prob.wish || cluckOff) return "off";
  if (wish && wish.code === S.code && (wish.out || [404, 503].includes(wish.failed))) return "off";
  return "ready";
}
const preTry = () => !!S && !S.finished && !S.tries.length;                 // before the first graded try: nothing to explain yet, no /explain call
const wlDone = code => { try { return !!localStorage.getItem("stem-welcome-done-" + code); } catch { return false; } };
const clPreTry = () => preTry() && (!!S.wl || !wlDone(S.code));             // ask-bar lock: opens once a try lands or that question's welcome ends (TQ-E457CC)
function clEnter() {
  if (clAvail() !== "ready") return false;
  if (V7() && preTry()) {                                                    // the box holds Cluck's opener, the starter chip and the ask strip; the chip takes focus
    const at = document.activeElement;
    if (!cl || !cl.open) clOpen("explain", ENTRY);
    afterPaint(() => {                                                       // T1: clOpen builds the starters past the first frame; the same chip still takes the focus
      const chip = cl && cl.open && cl.el.querySelector(".cl-starter"); if (chip && chip.getClientRects().length && !clTyping(at)) chip.focus({ preventScroll: true });
    });
    return true;
  }
  if (!wish || wish.code !== S.code || wish.idle) {
    wishNew({ started: false }); wishFromCache(wish);
    if (!V7() || bridge.sideMQ.matches) wishPaint();
  }
  const w = wish;
  w.tapped = true;
  const cueOk = S.finished && w.code === S.code && cueRight();
  if (!w.started && wishFromCache(w)) { /* the reply is in this browser: finished, no call; the sheet draws it */ }
  else if (!w.started || w.failed) wishRetry(w);
  else if (cueOk && w.key && w.key !== ckKey(w.code, S.tries.at(-1))) { clOpen("explain", ENTRY); clCompare(w); return true; }
  else if (clPerm() && w.open) { clAskFocus(); return true; }
  else if (w.open) { if (bridge.sideMQ.matches) { clAskFocus(); return true; } clClose(); return true; }   // NO-CLOSE: a desktop entry never closes it
  clOpen("explain", ENTRY);
  return true;
}
window.stemCluckAsk = { state: clAvail, enter: clEnter };
window.stemCluckOpen = () => !!cl && cl.open;
window.stemCluckClose = () => clUserClose(false);                               // nav.js: the phone iOS Back button closes the sheet; desktop is blocked (NO-CLOSE)
window.stemClOpen = (tab, from, auto) => {   // lockhelp.js: "Open help panel"; TQ-4E1B18: after a try, route via clEnter (it starts/loads the reply) so clTab finds an explain tab and the ask footer is not hidden; before the first try the bare open (idle box + locked strip) is right
  if (tab !== "explain" || clPreTry()) return clOpen(tab, from, auto);
  const gen = cl?.gen || 0;   // clOpen bumps cl.gen: if clEnter opened the sheet (or the Compare) the gen moved and there is nothing to add
  clEnter();   // may only focus the already-open permanent box (desktop) or toggle a phone sheet shut: lockhelp means OPEN, so a gen that did not move gets the open here (a real clOpen: explain, not auto, unless the caller passed auto)
  if ((cl?.gen || 0) === gen) clOpen(tab, from, auto);
};
window.stemCluckModal = () => !!cl && cl.open && !cl.perm && !bridge.sideMQ.matches;   // NO-CLOSE: Cluck never owns Escape / iOS Back / toasts on desktop; a phone sheet is still modal
window.stemLayout = () => { if (S) bridge.layoutFreeze(); };                        // brainrot.js: the docked players folded / unfolded; the notes take the room in the same frame (W129 L4)
window.stemIdleTap = () => {
  const w = wish;
  if (w && S && w.code === S.code && (!w.started || w.failed) && ![404, 503].includes(w.failed)) {   // B7 (Tony, Oct 19, pick b): no prefetch (or it failed): the duck
    w.tapped = true;                                                       // tap is the "Explain my mistake" tap, the same request (the T34 exception, an explicit tap only)
    if (w.started || !wishFromCache(w)) wishRetry(w);                      // a reply in this browser's cache: no call
    clOpen("explain", null); return;
  }
  const said = !!wish && wish.started && !wish.failed;
  if (said || bridge.origEl) { clOpen(said ? "explain" : "steps", null); return; }
  const b = [...document.querySelectorAll(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta, #origHd, #cluckBtn:not([aria-disabled=\"true\"])")].find(x => x.getClientRects().length);
  if (b) { b.scrollIntoView({ block: "nearest", behavior: bridge.reduceMQ.matches ? "auto" : "smooth" }); b.focus({ preventScroll: true }); }
};
/* K1 (Tony, Oct 13): on a phone the sheet docks under the question's first two lines. The page goes to its top (nothing sticky
   sits over the question there), then the sheet's top sits two lines below the question text's first line (at most 45% down: the chat keeps room).
   TQ-F499CA: on a long question (the block runs past that two-line dock) it also stays below the last fully visible MC tile
   (bottom + 8px), capped by MINH (sheet.mjs firstStopTop); a short question whose block ends at/above the dock keeps today's dock.
   No snapshot: clTop runs after its scrollTo top, in the dock's viewport coordinates, so every call (open, width change,
   sideMQ) re-evaluates the same way; tiles stay in layout behind the sheet, so their rects still measure while covered. */
function clTop() {
  if (bridge.sideMQ.matches) return;
  scrollTo({ top: 0, behavior: "instant" });
  const t = $("#blocks > .qtext") || $("#blocks > :not(.ptitle)") || $("#problem"); if (!t) return;
  const lh = parseFloat(getComputedStyle(t).lineHeight) || 28;
  const tr = t.getBoundingClientRect();
  const dock = Math.min(Math.max(tr.top + 2 * lh + 2, 48), innerHeight * 0.45);
  let tileBottom = null;
  if (tr.bottom > dock) for (const o of document.querySelectorAll("#q .choices .opt")) {   // app.js renderQuestion: .choices > .ch > button.opt; tiles only
    const r = o.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= innerHeight) tileBottom = tileBottom == null ? r.bottom : Math.max(tileBottom, r.bottom);
  }
  const top = firstStopTop(dock, tileBottom, innerHeight);
  // Leave room for the idle greeting, a two-line starter and verification note above the locked bar.
  const idle = V7() && wish?.idle && !wish.chat.length && clPreTry();
  cl.el.style.setProperty("--cl-top", clRoomTop(idle ? Math.min(top, Math.max(0, innerHeight - 320)) : top) + "px");
}
/* the half stop is never so low that 2 reply lines, a paragraph apart, are not clear of the pill to the 2nd one's baseline.
   Measured: the header, the footer's reservation (the body's bottom padding) and the reply's line height; never the reply itself. A stop with that room stays;
   at least 40% of the screen stays free above the sheet, and that wins */
function clRoomTop(top) {
  if (!V7()) return top;
  const bd = cl.el.querySelector(".cl-bd:not(.ag-clone)"), bar = cl.el.querySelector(".cl-bar"), wt = cl.el.querySelector("#clTabEP .wtext"), cs = getComputedStyle(wt), rem = clPinRem();
  const raw = parseFloat(cs.lineHeight), lh = raw < 4 ? raw * parseFloat(cs.fontSize) : raw, end = innerHeight - parseFloat(getComputedStyle(bd).paddingBottom) - 0.5 * rem;   // the pill's top
  const max = Math.floor(end - (bar.offsetTop + bar.offsetHeight + CL_PIN_EM * rem + lh + rem + clPinBase(wt, lh)));   // 1rem: the gap between two paragraphs
  return top <= max ? top : Math.max(max, Math.min(top, Math.ceil(innerHeight * 0.4)));
}
function clTab(tab, focus, openingPhone = false) {
  const has = { explain: !!wish && !!(clOld() || (wish.off || ![404, 503].includes(wish.failed)) && wish.started), steps: !!bridge.origEl };   // off: the sheet holds the one line
  if (!has[tab]) tab = has.explain ? "explain" : "steps";
  cl.tab = tab;
  if (!has.explain) cl.fold = true;                                         // nothing above it: the steps are the content
  const fold = cl.el.querySelector(".cl-fold"), n = cl.el.querySelectorAll("#clTabSP .orig-sol li").length;
  cl.el.querySelector("#clTabEP").hidden = !has.explain;
  fold.hidden = !has.steps; fold.setAttribute("aria-expanded", String(cl.fold));
  fold.querySelector(".cl-fold-n").textContent = n ? `${n} step${n > 1 ? "s" : ""}` : "";
  cl.el.querySelector("#clTabSP").hidden = !has.steps || !cl.fold;
  cl.el.querySelector(".cl-ft").hidden = !has.explain || !!wish.off;           // off: no ask field (/chat has no key either)
  const w = wish, was = !!(w && w.open);
  if (w) clFlow(w);
  if (w) w.open = cl.open && has.explain;
  if (w && w.open && !was) { w.said = false; w.drawn = w.ended = undefined; wishDraw(); }   // reopened: w.shown is kept, so the text is redrawn whole, not typed again
  if (w && w.open && !w._thDone) clThreadPaint(w);   // TQ-5F5478: a restored thread paints under the box text before the history folds it
  clHist(!!(w && w.open && !was));
  if (w && !w.open && was) w.tick = 0;
  if (S && S.orig) {
    S.orig.open = cl.open && has.steps && cl.fold;
    $("#origHd")?.setAttribute("aria-expanded", String(S.orig.open));
    if (S.orig.open) cl.el.querySelectorAll("#clTabSP .fig").forEach(f => { if (!f.firstChild) try { Graph.render(f, f._block); } catch (e) { f.textContent = f._block.alt || ""; } });
  }
  if (w && was !== w.open) wishPaint(openingPhone);                                     // the chip's label follows
  clIdleSync();
  if (focus) {                                                              // a manual open: focus goes into the sheet (an auto open never moves it)
    const ta = cl.el.querySelector(".ask textarea");
    if (has.steps && tab === "steps") fold.focus();
    else if (openingPhone) { cl.wantAsk = false; cl.el.querySelector(".cl-x")?.focus({ preventScroll: true }); }
    else if (bridge.sideMQ.matches && ta && !ta.disabled && !cl.el.querySelector(".cl-ft").hidden) ta.focus({ preventScroll: true });
    else { cl.wantAsk = bridge.sideMQ.matches; [...cl.el.querySelectorAll(".cl-x, .cl-fold")].find(b => b.getClientRects().length)?.focus({ preventScroll: true }); }   // desktop: the ask field once the text is typed, else the fold; phone: no keyboard pop
  }
  clWait();                                                                 // T1: the wheel follows the pane state (a cached reply hides it at once; a close clears it)
}
/* the thread reads like a chat (Lane 2, Oct 13): no name/time line; Cluck's text on the sheet at the box edge (no reply avatar,
   Tony Dec 8: only the top-bar duck stays), the student's words in a bubble. The speaker's name stays for screen readers */
const clWho = me => me ? '<span class="sr-only">You: </span>' : '<span class="sr-only">Cluck: </span>';
function clReset() {                                                        // a new question: close, empty, a fresh ask field
  cl?.el.querySelector("#clTabEP .cl-quack")?.remove();                     // D72: the next explanation picks its own QUACK
  if (!cl) return;
  cl.y = null;                                                              // a new question: no scroll back to the old one
  clClose(true);
  clEmpty();
  cl.el.querySelectorAll("#clTabEP [hidden]").forEach(e => { e.hidden = false; });
  cl.el.querySelector(".cl-fi").innerHTML = "";
}
/* the "N lines" hint (Tony, Oct 19, variant A; one owner, TQ-C304BD): clMoreWatch is the only trigger, clMore the only reader and writer, sheet.mjs moreState
   the only rule. While text stands under the reading box, .cl-bd.below shows the pill and the bottom fade; .above / .qtop are the fade under the header.
   Do not call clMore by hand: what moves or changes the list already wakes the watch.
   The watch: a scroll, any change of the list (text, spare room, a fold), each write the sheet's mover makes (its transform, spacer, state) and each new size mark the frame;
   the browser then runs clMore once, after that frame's layout and before its paint (a ResizeObserver delivery), so nothing is late and no layout is forced.
   Closed = nothing has a size = no delivery. */
function clMoreWatch(el, bd) {
  const ro = new ResizeObserver(clMore), at = el.querySelector(".cl-av");     // at: any box with a size; observing it anew asks for one delivery in this frame, however many marks
  const mark = () => { ro.unobserve(at); ro.observe(at); };
  ro.observe(bd);
  bd.addEventListener("scroll", mark, { passive: true });
  const mo = new MutationObserver(mark);
  mo.observe(el, { attributes: true, attributeFilter: ["style", "class", "data-state"] });
  mo.observe(el.querySelector(".cl-ft"), { attributes: true, attributeFilter: ["hidden"] });
  mo.observe(bd, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["style", "hidden"] });   // never class: clMore writes it
  for (const c of bd.children) ro.observe(c);                                 // a figure or a font that arrives late
}
const clLastBox = p => {                                                     // the last thing drawn in the list; spare room (.cl-pin-rs) is not a thing
  for (let c = p.lastElementChild; c; c = c.previousElementSibling) {
    if (c.hidden || c.classList.contains("cl-pin-rs")) continue;
    const r = c.id === "clTabEP" || c.classList.contains("cl-thread") ? clLastBox(c) : c.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) return r;
  }
  return null;
};
function clMore() {
  if (!cl) return;
  const el = cl.el, bd = el.querySelector(".cl-bd:not(.ag-clone)"), ft = el.querySelector(".cl-ft"), phone = !bridge.sideMQ.matches, v7 = V7() && phone;
  let now = { below: false, above: false, qtop: false, text: "" };
  if (cl.open && bd.clientHeight) {
    const cs = getComputedStyle(bd), box = bd.getBoundingClientRect(), wt = el.querySelector("#clTabEP .cl-thread .wtext") || el.querySelector("#clTabEP .wtext");
    const q = el.classList.contains("cl-pin") && cl.pin?.q ? clPinLine(cl.pin.head).el : cl.pin?.placed;   // the line held (or placed once) under the header is never faded
    const qr = q?.isConnected ? q.getBoundingClientRect() : null, first = [...bd.children].find(c => !c.hidden && c.getClientRects().length)?.getBoundingClientRect().top;
    now = moreState({
      head: phone ? el.querySelector(".cl-bar").getBoundingClientRect().bottom : box.top,
      foot: cl.foot ? cl.foot() : box.bottom,                                // while the sheet moves the list may ride with the header: the reading box ends where the ask bar stands, not where the list does
      padTop: parseFloat(cs.paddingTop) || 0, padBottom: parseFloat(cs.paddingBottom) || 0,
      first, last: ft.hidden ? undefined : clLastBox(bd)?.bottom, held: qr && [qr.top, qr.bottom], band: 2.5 * clPinRem(),
      line: v7 ? (wt && parseFloat(getComputedStyle(wt).lineHeight)) || 24 : 0,   // 0: the disc (desktop, old look) has no number
    });
  }
  const was = bd.classList.contains("below"), n = el.querySelector(".cl-more-n");
  for (const k of ["below", "above", "qtop"]) if (bd.classList.contains(k) !== now[k]) bd.classList.toggle(k, now[k]);
  if (n.textContent !== now.text) n.textContent = now.text;
  if (was === now.below || wish?.idle) return;                               // V2: the opener + starters are not a reply: Jev hears nothing for them
  const k = `${wish?.code}#${el.querySelectorAll(".cl-thread .wreply").length}`, m = cl.more;   // Jev: "shown" once per reply (the box text, then each chat reply), "bottom" once per reply that showed it
  if (now.below && m?.k !== k) { cl.more = { k }; window.stemT?.("cluck_more", { act: "shown" }); }
  else if (!now.below && cl.open && m?.k === k && !m.end) { m.end = true; window.stemT?.("cluck_more", { act: "bottom" }); }   // scrolled to the end (a close is not "bottom")
}
/* == §ask-field == */
/* the ask field (STYLE.md "Cluck's surfaces" chat): CHAT_TURNS questions, "N left", a tangerine send; it opens once the box text is out */
/* V2: the permanent box's own words. Idle (before any miss): Cluck's opener line (the idle wish's text) + three starter chips; each sends through the ask field's pipe, so it counts against the 5.
   A question with no Cluck key: the note instead (CL_COPY.nokey). Right on the first try, no steps asked yet: the note points at the duck chip */
function clIdleSync() {
  if (!cl) return;
  const st = cl.el.querySelector(".cl-starters"), nt = cl.el.querySelector(".cl-note"), w = wish, perm = !!(cl.open && (cl.perm || (V7() && w && w.idle)) && !!S);   // v7: a phone sheet on the idle wish (before the first try) is a home for the chip too
  if (cl.open && w && (w.idle || !w.started) && w.code === S?.code) rpPaint(w);   // no reply of its own yet (opener, reload, out of tries): the saved ones stand, each once
  const idle = !!(perm && w && w.idle && w.code === S.code && !w.chat.length && !w.busy && !w.out && CHAT_TURNS - (w.spent || 0) > 0);
  st.hidden = !idle;
  cl.el.classList.toggle("cl-idle", idle);
  /* the bank's own `starter` (served by /p and /b): ONE chip, "Free" tag, its first ask is not counted (serve.py starter_free). No starter, or a try already made: the three generic chips */
  const own = V7() && preTry() && typeof S?.prob?.starter === "string" && S.prob.starter.trim() ? S.prob.starter.trim() : "";
  const used = !!own && !!drEnt(S.code)?.ask?.free;                       // TQ-CB1D8E: the free ask was sent and not answered: the server has spent it, so no tag and it counts
  const key = S ? `${S.code}|${own}|${used}` : "";
  if (idle && st.dataset.k !== key) st.textContent = "";                     // a new question, or the first try landed: the chips are redrawn
  if (idle && !st.firstChild) {
    st.dataset.k = key;
    for (const t of own ? [own] : CL_COPY.starters) {
      const b = document.createElement("button"); b.type = "button"; b.className = "cl-starter";
      if (own && !used) { b.classList.add("has-free"); b.innerHTML = '<span class="free">Free</span>'; b.append(document.createTextNode(t)); } else b.textContent = t;
      b.addEventListener("click", () => { if (wish && wish.idle && !wish.busy) clSend(t, { starter: !!own && !used, from: V7() ? window.stemAskGlass?.snap(b) : undefined }); });
      st.append(b);
    }
  }
  const text = !perm ? "" : (!S.prob.wish || cluckOff) ? CL_COPY.nokey : (!!w && !w.idle && !w.started && S.finished) ? CL_COPY.done : "";
  nt.hidden = !text; nt.textContent = text;
}
/* the ask draft (TQ-E528ED): the typed-but-unsent ask, per question code, in this browser only (localStorage "stem-cluck-draft", 7 days like the
   reply cache, last 8 kept). Restored when the field is built (a reload, or back on the question); kept while the sent question has no answer and cleared once its turn is saved (TQ-0703A8), so a reload or a switch brings it back.
   The student's own text on their own device, like the scratchpad; never telemetry, never the incident record */
const DRK = "stem-cluck-draft", DR_TTL = 7 * 864e5;
const drAll = () => { try { const o = JSON.parse(localStorage.getItem(DRK)); return o && typeof o === "object" ? Object.entries(o).filter(([, v]) => v && typeof v.text === "string" && Date.now() - v.t < DR_TTL) : []; } catch { return []; } };
const drEnt = code => code ? drAll().find(([k]) => k === code)?.[1] || null : null;
const drGet = code => drEnt(code)?.text || "";
function drPut(code, text, ask) {                                          // ask (TQ-EEB69D): the sent question with no answer yet, {q, n: tries at the send, chip: asked by a chip before any try, the chip itself brings it back, free: this browser has spent the free starter}; left out = kept, null = dropped
  if (!code) return;
  try { const a = ask === undefined ? drEnt(code)?.ask : ask, es = drAll().filter(([k]) => k !== code); if (text || a) es.push([code, { text, t: Date.now(), ...(a ? { ask: a } : {}) }]); localStorage.setItem(DRK, JSON.stringify(Object.fromEntries(es.slice(-8)))); } catch { /* blocked or full */ }
}
function clAskFocus() {                                                     // the tray's Ask Cluck on the permanent box: the field takes the cursor (the box stays where it is)
  const ta = cl && cl.el.querySelector(".cl-ft:not([hidden]) .ask textarea:not(:disabled)");
  if (ta) ta.focus({ preventScroll: false }); else clScrollTarget()?.scrollTo({ top: 1e5, behavior: "smooth" });
}
function clAsk(build) {
  if (!cl) return;
  clIdleSync();
  const ft = cl.el.querySelector(".cl-fi"), w = wish;
  cl.el.classList.toggle("wbusy", !!w && w.busy);                          // the field's rim turns while Cluck answers
  if (!w) { ft.innerHTML = ""; return; }
  const left = w.out ? 0 : CHAT_TURNS - (w.spent || 0) - w.chat.filter(t => t.role === "user").length + (w.free || 0);   // spent: the starters asked before the miss; free: the starter chip's ask is not counted
  if (left <= 0) { ft.innerHTML = `<div class="done-row"><p>Classic Cluck, wound down at ${CHAT_TURNS}. On to the next one.</p></div>`; return; }
  const ag = V7() ? window.stemAskGlass : null, lk = !!ag && clPreTry();       // v7: the R3 glass bar (ask_glass/ask-glass.js); before the first try it is a locked strip
  if (build || !ft.querySelector(".ask")) {
    ft.innerHTML = `<form class="ask${ag ? " ag" : ""}">${ag ? ag.html() : ""}<label class="ff"><span class="sr-only">Ask Cluck about a step</span><textarea rows="1" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Ask Cluck about a step"></textarea></label><span class="left"></span><button type="submit" class="send" aria-label="Send">${ag ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>' : icon("i-send")}</button></form>`;
    const f = ft.querySelector(".ask"), inp = f.querySelector("textarea");   // inp: the typed fields' Enter (STYLE.md §5 list), no new shortcut
    const e = drEnt(S?.code), dr = e && !(e.ask?.chip && e.text === e.ask.q) ? e.text : ""; if (dr && !(w.busy && w.chat.findLast(t => t.role === "user")?.content === dr.trim())) inp.value = dr;   // TQ-E528ED: the unsent or unanswered question comes back (reload / switch-back), not the one being answered now; before a try a chip's question is the chip itself
    f.addEventListener("submit", e => { e.preventDefault(); const m = inp.value.trim(); if (m && !inp.disabled) { cl.wantAsk = false; drPut(S?.code, m); const from = ag?.textRect(inp); if (!bridge.sideMQ.matches) inp.blur(); inp.value = ""; askFit(inp); sendOn(f); clSend(m, { from, typed: true }); } });   // SLICE M: an accepted submit consumes wantAsk, so clSend's clAsk() cannot re-focus the field after the send; TQ-0703A8: sending keeps the saved draft until the answer is saved
    inp.addEventListener("keydown", e => {                                  // Enter sends (as the old one-line field did); Shift+Enter is a new line; never mid-IME
      if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); if (!f.querySelector(".send").disabled) f.requestSubmit();
    });
    inp.addEventListener("input", () => { askFit(inp); sendOn(f); drPut(S?.code, inp.value); });   // TQ-E528ED: every keystroke is the saved draft
    inp.addEventListener("blur", () => { if (inp.value) drPut(S?.code, inp.value); });   // empty after a send must not drop the unanswered one; real deleting is saved by input
    if (dr) { askFit(inp); sendOn(f); }                                       // a restored draft already fills the field and lights send
    if (window.ResizeObserver) { let w0 = 0; new ResizeObserver(() => { const w = inp.clientWidth; if (w && w !== w0) { w0 = w; askFit(inp); } }).observe(inp); }   // ASK-ALIGN: a width change (window, sash, column back, late webfont) rewraps the text, so the height is refit; width only, so askFit's own height change cannot loop
  }
  const ready = wishTyped(w) && !w.busy;
  ft.querySelector(".left").textContent = `${left} left`;
  ft.querySelector("textarea").disabled = lk || !wishTyped(w);               // locked: not focusable
  ft.querySelector(".send").disabled = lk || !ready;
  if (ag) { const f = ft.querySelector(".ask"), sc = cl.el.querySelector(".cl-bd"); ag.mount(f, sc, lk); ag.setLocked(f, lk); sendOn(f); }
  if (cl.wantAsk && cl.open && wishTyped(w) && !lk) {                              // the manual open's focus, now that the field takes it; not if the student moved on
    cl.wantAsk = false;
    const a = document.activeElement;
    if (!a || a === document.body || (a.matches(".cl-x") && cl.el.contains(a))) ft.querySelector("textarea").focus({ preventScroll: true });
  }
}
const sendOn = f => { const t = f.querySelector("textarea"), b = f.querySelector(".send"); if (t && b) b.classList.toggle("on", !!t.value.trim() && !b.disabled); };   // v7 send button: the tangerine circle grows from the centre while there is text to send
/* v7: the first graded try lands (S.tries is already pushed when app.js fires drill:answer): the locked strip opens (ask-glass.js setLocked) and the field enables once Cluck's text is typed */
function clLockSync() {
  if (!cl || !V7() || !window.stemAskGlass) return;
  const f = cl.el.querySelector(".cl-fi .ask.ag"); if (!f) return;
  const lk = clPreTry(), t = f.querySelector("textarea"), b = f.querySelector(".send");
  t.disabled = lk || !wish || !wishTyped(wish); b.disabled = lk || !wish || !wishTyped(wish) || wish.busy;
  window.stemAskGlass.setLocked(f, lk); sendOn(f); clIdleSync();
}
addEventListener("drill:answer", () => queueMicrotask(clLockSync));
addEventListener("drill:problem", () => queueMicrotask(clLockSync));       // TQ-EE2ECF: a reload builds the bar before app.js paints the saved tries: read the lock again once they are in
addEventListener("drill:answer", () => { const e = drEnt(S?.code); if (e?.ask?.chip) drPut(S.code, e.text, { ...e.ask, chip: false }); });   // TQ-EEB69D: a try takes the chips away, so an unanswered chip question is now like a typed one
addEventListener("drill:repaint", () => {                                  // TQ-BD99C4: a teacher reset took tries away: their replies go (record and page)
  const r = S && thGet(S.code); if (!r?.replies) return;
  const keep = r.replies.filter(e => e.round !== rpRound(S.code) || rpLive(e, S.code)); if (keep.length === r.replies.length) return;
  thPut(S.code, { ...r, replies: keep });
  const open = cl?.open; wishReset();
  if (open && bridge.sideMQ.matches) clOpen("explain", ENTRY, true);
});
addEventListener("drill:problem", () => { if (cl?.open && S?.tries?.length && !(wish && wish.code === S.code && !wish.idle)) { clRestore(); if (wish?.code === S.code) clTab("explain", false); } });
/* G (Tony, Oct 21): the ask box wraps and grows with its text up to its CSS max-height (min(6 lines, 40vh)), then scrolls inside; no animation */
function askFit(ta) {
  if (!ta.value) { ta.style.height = ""; ta.style.overflowY = "hidden"; return; }   // empty: the CSS one line (ASK-ALIGN). scrollHeight would count a wrapped placeholder (a narrow column for a moment) and keep the field tall
  ta.style.height = "auto";
  const h = ta.scrollHeight, max = parseFloat(getComputedStyle(ta).maxHeight) || Infinity;
  ta.style.height = Math.min(h, max) + "px";
  ta.style.overflowY = h > max + 1 ? "auto" : "hidden";
}
/* Cluck's history (W2, Nov 5): each Cluck turn that answers a graded pick or typed answer starts with a status line (rules either side, small
   muted text, no box): "chose 1.80 J ✓" / "typed 6 ✗", the choice's VALUE, never its letter. Lines build up in order = the history. Once a
   later turn exists, an earlier WRONG reply folds under its line (the line is the toggle); the latest reply and every right one stay open */
const clPlain = md => /[$\\]/.test(String(md ?? "")) ? clTex(md) : String(md ?? "").replace(/`/g, "").replace(/\s+/g, " ").trim();   // plain text (code) stays as shown; only TeX is flattened
const clTex = md => String(md ?? "").replace(/\\(?:text|mathrm|mathbf|textbf)\{([^}]*)\}/g, "$1").replace(/\\circ/g, "°").replace(/\\cdot/g, "·").replace(/\\times/g, "×").replace(/\\pi/g, "π")
  .replace(/\\[,;:! ]|~/g, " ").replace(/\\([%$&#_{}])/g, "$1").replace(/\\(?:left|right|mathit)\b/g, "").replace(/\\[a-zA-Z]+/g, "").replace(/[$*`{}]/g, "").replace(/\s+/g, " ").trim();
const CL_ST_MAX = 28, CL_ST_LONG = 24;                                   // LONG: a math choice past this many flat chars shows its letter
function clTry(t) {                                                         // { v, label } of a graded try; null = no status line (no grade, or no value to show)
  if (!t || (t.v !== "correct" && t.v !== "wrong") || !S || S.prob.type === "proof") return null;   // a proof has no value to name
  const p = S.prob, u = p.type === "multi" && Number.isInteger(t.part) ? p.parts?.[t.part] || p : p;
  let val = t.c != null ? [].concat(t.c).map(id => clPlain((u.choices || []).find(c => c.id === id)?.md ?? "")).filter(Boolean).join(", ") : String(t.a ?? "").trim();
  if (t.c != null && !val) val = "none";                                    // a choose-all with nothing ticked ("neither" can be the key)
  if (!val) return null;
  const pre = t.c != null ? "chose " : "typed ", cut = val.length > CL_ST_MAX ? val.slice(0, CL_ST_MAX - 1).trimEnd() + "\u2026" : val;   // a long (code) choice: cut at ~28 chars, the full text in the title
  const md = t.c != null ? [].concat(t.c).map(id => (u.choices || []).find(c => c.id === id)?.md ?? "").filter(Boolean).join(", ") : "";
  if (/\$/.test(md) && val.length > CL_ST_LONG) {                          // a long formula: its letter instead ("chose C ✓", Tony Nov 13); the formula stays in the title
    const ls = [].concat(t.c).map(id => document.querySelector(`#q .opt[data-id="${CSS.escape(id)}"]`)?.dataset.l).filter(Boolean);
    if (ls.length) return { v: t.v, label: pre + ls.join(", "), full: pre + val, html: "" };
  }
  const html = /\$/.test(md) ? esc(pre) + clMathHTML(md) : "";            // a math choice: drawn with KaTeX, cut by CSS (one line, tap = all)
  return { v: t.v, label: pre + cut, full: pre + val, html };
}
const clMathHTML = md => String(md).split(/(\$\$?[^$]+\$\$?)/).map(x => /^\$/.test(x) ? wishMath(x.replace(/^\$+|\$+$/g, ""), false, esc(x)) : esc(x.replace(/`/g, ""))).join("");
window.__clTry = clTry;   // tests (as __drill): the status line's label for a try
function clStatus(tr) {
  const d = document.createElement("div"); d.className = "cl-st"; d.dataset.v = tr.v; const mark = tr.v === "correct" ? "✓" : "✗";
  d.dataset.t = `${tr.label} ${mark}`; d.dataset.full = `${tr.full || tr.label} ${mark}`; d._html = tr.html || "";
  d.innerHTML = '<i aria-hidden="true"></i><span class="cl-st-b"></span><i aria-hidden="true"></i>';
  return d;
}
function clLab(b, st, lab) {                                                // the label: KaTeX for a math choice (mark kept outside the cut), else plain text
  if (!st._html) { b.append(lab); return; }
  const m = document.createElement("span"); m.className = "cl-st-m"; m.innerHTML = st._html;
  b.append(m, " " + lab.slice(-1));
  requestAnimationFrame(() => m.classList.toggle("cut", m.scrollWidth > m.clientWidth + 1));   // only a clipped line fades
}
/* the thread across a reload (TQ-5F5478 / TQ-F8F442, Tony: "Cluck keeps its messages across a reload"): root cause was that the follow-up
   chat and the Compare box lived only in memory (w.chat) and the DOM (.cl-thread), which a reload (new JS context) and a question switch
   (clReset clears the thread) both throw away; the /explain box text alone had a localStorage cache (stem-cluck, F3 Reveal:0 only). Now the
   finished turns are saved per question code in this browser (localStorage "stem-cluck-thread", 7 days, last 8 codes) and repainted when the
   sheet next opens on that question: w.chat rides back too, so the server history and the "N left" count stay true. A Compare text is kept
   only when it is in the reply cache (F3: a Reveal:1 text is never stored). The student's own words on their own device, like the draft */
const THK = "stem-cluck-thread", TH_TTL = 7 * 864e5;
const thAll = () => { try { const o = JSON.parse(localStorage.getItem(THK)); return o && typeof o === "object" ? Object.entries(o).filter(([, v]) => v && Array.isArray(v?.chat) && Date.now() - v.t < TH_TTL) : []; } catch { return []; } };
const thGet = code => code ? thAll().find(([k]) => k === code)?.[1] || null : null;
const thTalk = v => !!(v.chat.length || v.spent || v.cmp || v.replies?.some(e => e.c));   // 8 places for the chats, 8 more for replies alone: a reply never costs a chat its place
function thPut(code, rec) {
  try { localStorage.setItem(THK, JSON.stringify(Object.fromEntries([...thAll().filter(([k]) => k !== code), [code, rec]].reverse().filter((p => ([, v]) => p[+thTalk(v)]++ < 8)([0, 0])).reverse()))); } catch { /* blocked or full */ }
}
const thMark = s => String(s || "").replace(/ [✓✗]$/, "");
function clThreadBase() { return cl?.el?.querySelector("#clTabEP > .cl-thread"); }
/* the list in time order (TQ-BD99C4): chat before a miss, card 1, reply 1, chat after try 1, card 2, reply 2, ... One group of turns per try
   count (.cl-thread[data-k]; base = before any), one LIVE reply box; earlier replies stand frozen (.msg.cl-old, .wtext.wold). The keys order them */
const clBox = () => cl?.el.querySelector("#clTabEP > .msg:not(.cl-old) > .wtext") || null;
const clOld = () => cl?.el.querySelector("#clTabEP > .msg.cl-old") || null;
function clKey(e, cards) {
  if (e.classList.contains("vc-slot")) return 3 * (cards.indexOf(e) + 1) - 1;
  if (e.classList.contains("cl-thread")) return 3 * +(e.dataset.k || 0) + 1;
  if (e.classList.contains("msg")) return 3 * +(e.dataset.k || 0);
  if (e.classList.contains("cl-st")) return e.nextElementSibling ? clKey(e.nextElementSibling, cards) : -1;
  return e.classList.contains("cl-pin-rs") ? Infinity : e.classList.contains("cl-starters") ? .5 : 0;   // the chips stand under the opener (key 0), above the chat
}
function clPut(ep, el) {                                                  // a reply takes its status line along; nothing moves when in order
  const st = el.classList.contains("msg") && el.previousElementSibling?.matches(".cl-st") ? el.previousElementSibling : null;
  const cards = [...ep.querySelectorAll(":scope > .vc-slot")], k = clKey(el, cards);
  const rest = [...ep.children].filter(e => e !== el && e !== st), ref = rest.find(e => clKey(e, cards) > k) || null;
  if (el.parentElement === ep && [...ep.children].filter(e => e !== st).indexOf(el) === (ref ? rest.indexOf(ref) : rest.length)) return;
  ep.insertBefore(el, ref);
  if (st) ep.insertBefore(st, el);
}
function clFlow(w) {                                                      // the live box stands under the card of the try it explains
  const msg = clBox()?.parentElement; if (!msg || w.code !== S?.code) return;
  msg.dataset.k = String(w.n || 0);
  clPut(msg.parentElement, msg);
}
function clEmpty() {                                                      // no turns, no old replies, the box back on top
  const ep = cl.el.querySelector("#clTabEP");
  ep.querySelectorAll(":scope > .cl-thread").forEach((th, i) => { th.innerHTML = ""; if (i) th.remove(); });
  ep.querySelectorAll(":scope > .msg.cl-old, :scope > .cl-st, .cl-quack").forEach(e => e.remove());
  const msg = clBox().parentElement, th = ep.querySelector(":scope > .cl-thread"); delete msg.dataset.k; clBox().innerHTML = "";
  if (ep.firstElementChild !== msg) ep.prepend(msg);
  if (th) { delete th.dataset.k; clPut(ep, th); }
}
function clOldBox(k) {                                                    // the frozen reply of try k: made once
  const ep = cl.el.querySelector("#clTabEP");
  if (ep.querySelector(`:scope > .msg.cl-old[data-k="${k}"]`)) return null;
  const msg = document.createElement("div"); msg.className = "msg cl-old"; msg.dataset.k = String(k);
  msg.innerHTML = clWho(false) + '<div class="wtext wold"></div>';
  clPut(ep, msg);
  return msg.lastChild;
}
const lostLine = code => `<div class="wl wlost">Cluck lost signal.${incHTML(code)}</div>`;   // a frozen or saved broken reply: no retry chip, a tap has nothing to redo; a code read back from storage is shown only when it looks like one (rpPaint), it goes into an attribute
function clFreeze(p) {                                                    // the reply p showed stays where it stood; half typed: its whole lines
  if (p.done && p.failed && p.text) p.lost = true;                          // the stream itself broke (no in-band line): lost too
  const text = p.lost ? cutClean(p.text) : p.done ? p.text : cutClean(p.text) || keepShown(p.text, p.shown || 0), x = clBox();
  if (!x) return rpSave(p, p.n, text);
  if (!text && !p.lost) { x.innerHTML = ""; return; }
  if (cl.pin?.q && cl.pin.q === x.parentElement) clPinReset();            // the pin was for this reply: it moves on; a new reply pins itself (clPinReply)
  const msg = x.parentElement, st = msg.previousElementSibling?.matches(".cl-st") ? msg.previousElementSibling : null;
  rpSave(p, p.n, text);
  msg.querySelector(":scope > .stg")?.remove();
  const old = clOldBox(p.n); if (!old) return;
  if (st) old.parentElement.before(st);
  const q = msg.querySelector(":scope > .cl-quack"); if (q) old.before(q);
  if (p.ended && !p.lost && !p.failed) old.append(...x.childNodes);        // typed whole: the same nodes, figures and all
  else { old.innerHTML = wishHTML(text, true) + (p.lost ? lostLine(p.inc) : ""); wishFigs(old); }
  x.innerHTML = "";
}
function clThreadFor(n) {                                                 // the group for turns sent after n graded tries; an empty first .cl-thread serves whichever comes first
  const ep = cl?.el?.querySelector("#clTabEP"), base = ep?.querySelector(":scope > .cl-thread"); if (!base) return null;
  const k = Math.min(Number.isInteger(n) ? n : 0, Math.max(ep.querySelectorAll(":scope > .vc-slot").length, triesN()));
  let th = [...ep.querySelectorAll(":scope > .cl-thread")].find(t => +(t.dataset.k || 0) === k && (k || t.childElementCount || t === base));
  if (th) return th;
  if (base.childElementCount) { th = document.createElement("div"); th.className = "cl-thread"; th.setAttribute("aria-live", "polite"); } else th = base;
  th.dataset.k = String(k); clPut(ep, th);
  return th;
}
/* the /explain replies of the thread record (TQ-BD99C4), reveal 1 ones too (the student saw them; the stem-cluck cache rule stays). Painted only
   in the round they were written in and while their try still stands: a redo round or a teacher reset shows none */
const rpRound = code => wishRound(code).round ?? 0;
const rpSig = t => JSON.stringify([t?.c ?? t?.a ?? "", t?.part ?? null]);
const rpLive = (e, code) => e.round === rpRound(code) && !!triesOk()[e.i - 1] && rpSig(triesOk()[e.i - 1]) === e.s;
const rpList = code => code === S?.code ? (thGet(code)?.replies || []).filter(e => rpLive(e, code)) : [];
function rpSave(w, i, text, cmp) {                                        // i = tries counted at the try it explains; cmp = { n: group, at: turns before it, key }
  const t = triesOk()[i - 1];
  const lost = !cmp && w?.lost;                                             // a broken reply keeps its mark: never read back as whole
  if (!w || w.code !== S?.code || !t || !text && !lost || !cmp && w.s && w.s !== rpSig(t)) return;   // w.s: the try the text was asked about; it never goes under another one's card
  const r = thGet(w.code) || { chat: w.chat.at(-1)?.role === "user" ? w.chat.slice(0, -1) : w.chat, spent: w.spent || 0, free: w.free || 0, out: !!w.out };
  const e = { n: i, ...cmp, i, text, q: cmp ? "" : w.quack, round: rpRound(w.code), s: rpSig(t), c: cmp ? 1 : 0, ...(lost && { lost: w.inc || "" }) };
  thPut(w.code, { ...r, replies: [...(r.replies || []).filter(x => !(x.i === e.i && x.round === e.round && x.c === e.c)), e], t: Date.now() });
}
function rpForget(i) {                                                   // saved replies of try i and later, this round
  const r = i > 0 && thGet(S.code); if (!r?.replies) return;
  thPut(S.code, { ...r, replies: r.replies.filter(e => e.round !== rpRound(S.code) || e.i < i) });
}
function rpPaint(w) {                                                     // the earlier replies this page has not drawn (a reload, a sheet built late)
  if (!cl) return;
  for (const e of rpList(w.code)) {
    if (e.c || (!w.idle && e.i >= w.n)) continue;
    const re = clOldBox(e.i); if (!re) continue;
    const tr = clTry(triesOk()[e.i - 1]); if (tr) re.parentElement.before(clStatus(tr));
    re.innerHTML = wishHTML(e.text, true) + (e.lost != null ? lostLine(/^[\w-]{1,32}$/.test(e.lost) ? e.lost : "") : ""); wishFigs(re);
    if (e.q) re.insertAdjacentHTML("beforebegin", `<p class="cl-quack">${esc(e.q)}</p>`);
  }
}
function clThreadSave(w) {
  if (!w || !w.code) return;
  const rec = { chat: w.chat, spent: w.spent || 0, free: w.free || 0, out: !!w.out, replies: thGet(w.code)?.replies, t: Date.now() };   // TQ-12C8AE: spent rides along too, so "N left" is the pre-reload count
  if (w.cmp?.el?.isConnected) { const st = w.cmp.st, text = w.cmp.text || ckGet(w.cmp.key); if (text) rec.cmp = { key: w.cmp.key, text, tr: st ? { v: st.dataset.v, label: thMark(st.dataset.t), full: thMark(st.dataset.full || st.dataset.t) } : null }; }
  thPut(w.code, rec);
}
function clThreadLoad(w) {
  if (!w || w.chat?.length) return;   // a live thread is never overwritten by the saved one (TQ-12C8AE's idle re-entry included)
  const r = thGet(w.code); if (!r) return;
  const turns = r.chat.filter(t => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content.trim()).map(t => ({ ...t }));
  if (turns.some(t => !Number.isInteger(t.n))) {                            // old records: turns before the cut = base; last `after` user turns + replies = newest try at load (base if <= 1)
    const a = Math.max(0, r.after || 0), k = S && S.code === w.code ? triesN() : 0;
    let cut = turns.length;
    if (a) { let seen = 0; for (let i = turns.length - 1; i >= 0; i--) if (turns[i].role === "user" && ++seen === a) { cut = i; break; } }
    turns.forEach((t, i) => { if (!Number.isInteger(t.n)) t.n = i < cut ? Math.min(1, k) : k; });
  }
  /* a student turn with no answer (a Compare saved it in the wait, then a reload) must not go back to the server: two student turns in a row are a 400 for good.
     It moves to the draft entry (field or bubble) and stays counted, in spent */
  const open = turns.filter((t, i) => t.role === "user" && turns[i + 1]?.role !== "assistant"), last = open.at(-1);
  if (last && !drEnt(w.code)?.ask) drPut(w.code, drGet(w.code), { q: last.content, n: last.n, chip: false });   // a record older than the entry's ask
  w.chat = turns.filter(t => !open.includes(t));
  w.spent = (r.spent || 0) + open.length; w.free = r.free || 0; w.out = !!r.out; w._thCmp = r.cmp || null;
}
/* TQ-EEB69D: a sent question with no answer that the field does not hold (new words stand there) is painted as the student's bubble over the failed-reply line.
   It lives on the draft entry only, never in w.chat: the server refuses two student turns in a row (serve.py chat_history). The next send drops it */
function clLostPaint(w) {
  const a = drEnt(w.code)?.ask, last = w.chat.at(-1);
  if (!a || w.busy || a.chip || drGet(w.code).trim() === a.q || (last?.role === "user" && last.content === a.q)) return;
  const host = clThreadFor(a.n) || clThreadBase(); if (!host) return;
  const me = document.createElement("div"); me.className = "msg me cl-lost"; me.innerHTML = clWho(true) + '<p class="md"></p>'; me.lastChild.textContent = a.q;
  const box = document.createElement("div"); box.className = "msg cl-lost"; box.innerHTML = clWho(false) + `<div class="wtext wreply">${wishHTML(LOST_REPLY)}</div>`;
  host.append(me, box);
}
const LOST_REPLY = "Oops, didn't load. Ask again?";
function clThreadPaint(w) {
  w._thDone = true;
  if (!cl) return;
  clFlow(w); rpPaint(w);
  const cmps = rpList(w.code).filter(e => e.c);
  const paintCmp = upto => {
    while (cmps.length && cmps[0].at <= upto) {
      const e = cmps.shift(), th = clThreadFor(e.n) || clThreadBase(), tr = clTry(triesOk()[e.i - 1]); if (!th || w.cmp?.key === e.key && w.cmp.el?.isConnected) continue;
      const st = tr ? clStatus(tr) : null, box = document.createElement("div"); box.className = "msg cl-cmp"; box.innerHTML = clWho(false) + `<div class="wtext wreply"></div>`;
      const re = box.lastChild; re.innerHTML = wishHTML(e.text, true); wishFigs(re);
      if (st) th.append(st); th.append(box);
      w.cmp = { key: e.key, el: box, st };
    }
  };
  /* time order wins: a redo counts its tries from 1 again, so a turn of an earlier round (rd) stands first, one of a later round last, and none stands after a later one */
  const at = [], k = triesN(), rd = rpRound(w.code); w.chat.reduceRight((m, t, i) => (at[i] = Math.min(m, (t.rd ?? rd) > rd ? k : (t.rd ?? rd) < rd ? 0 : t.n ?? m)), k);
  w.chat.forEach((t, i) => {
    paintCmp(i);
    const host = clThreadFor(at[i]) || clThreadBase(); if (!host) return;
    if (t.role === "user") { const me = document.createElement("div"); me.className = "msg me"; me.innerHTML = clWho(true) + '<p class="md"></p>'; me.lastChild.textContent = t.content; host.append(me); }
    else { const box = document.createElement("div"); box.className = "msg"; box.innerHTML = clWho(false) + `<div class="wtext wreply"></div>`; const re = box.lastChild; re.innerHTML = wishHTML(t.content, true); wishFigs(re); host.append(box); }
  });
  paintCmp(Infinity);
  const c = w._thCmp;
  if (c?.text && c.key && (!S || c.key === ckKey(w.code, S.tries.at(-1))) && !(w.cmp && w.cmp.key === c.key && w.cmp.el?.isConnected)) {   // the Compare that belongs to the current tries, as clCompare would draw it from the cache; skipped when clCompare already appended that same Compare before this deferred paint (phone T1), so it is never drawn twice
    const st = c.tr ? clStatus({ v: c.tr.v, label: c.tr.label, full: c.tr.full, html: "" }) : null;
    const box = document.createElement("div"); box.className = "msg cl-cmp"; box.innerHTML = clWho(false) + `<div class="wtext wreply"></div>`;
    const re = box.lastChild; re.innerHTML = wishHTML(c.text, true); wishFigs(re);
    const th = clThreadFor(triesN()) || clThreadBase();
    if (th) { if (st) th.append(st); th.append(box); }
    w.cmp = { key: c.key, el: box, st };
  }
  clLostPaint(w);
}
function clHist(land) {                                                     // idempotent: add the first line, fold/open each turn, land on the latest
  if (!cl) return;
  const pane = cl.el.querySelector("#clTabEP");
  const live = clBox()?.parentElement;
  if (wish?.tr && live && !live.previousElementSibling?.matches(".cl-st")) live.before(clStatus(wish.tr));   // one line per reply
  const segs = [], vcOn = document.documentElement.classList.contains("vc-on");
  for (const e of pane.querySelectorAll(":scope > .cl-st, :scope > .msg, .cl-thread > *")) {
    if (e.classList.contains("cl-st")) segs.push({ st: e, items: [] }); else segs.at(-1)?.items.push(e);
  }
  segs.forEach(({ st, items }, i) => {
    const fold = !vcOn && st.dataset.v === "wrong" && i < segs.length - 1, open = !fold || !!st._open, lab = st.dataset.t;   // verdict card on (html.vc-on): no fold, so no "typed/chose" divider or button; the cards say it (Tony: remove the "chose Answer" line, TQ-0742E1)
    items.forEach(e => { e.hidden = !open; });
    const b = document.createElement(fold ? "button" : "span"); b.className = "cl-st-b"; b.title = st.dataset.full; if (st.dataset.full !== lab) b.setAttribute("aria-label", st.dataset.full);
    if (fold) {
      b.type = "button"; b.setAttribute("aria-expanded", String(open));
      b.innerHTML = `<span class="cl-st-c" aria-hidden="true">${open ? "▾" : "▸"}</span> `; clLab(b, st, lab);
      b.addEventListener("click", () => { st._open = !open; clHist(); st.querySelector(".cl-st-b").focus({ preventScroll: true }); });
    } else {
      clLab(b, st, lab);
      if (st._html) b.addEventListener("click", () => { st.classList.toggle("wrap"); });   // a long math line: tap = the whole line, wrapped
    }
    st.classList.toggle("wrap", !!st._html && fold && open);                // an opened miss shows its whole line too
    st.children[1].replaceWith(b);
  });
  const old = cl.pin?.q, q = land && !bridge.sideMQ.matches && (old ? !old.isConnected : !cl.pin?.sent) && [...pane.querySelectorAll(".msg.me")].at(-1);   // next + back, reload: the question was painted anew
  const head = land && !pane.hidden && clHead();                             // the newest turn begins with its card
  if (head) { if (!(cl.pin?.q === head && cl.pin.free)) clPinPlace(head, !cl.pin?.sent); }
  else if (q && (segs.length < 2 || segs.at(-1).items.includes(q))) { Object.assign(clPinState(), { q, once: old ? null : q, free: false }); clPinFit(true); }   // no later miss under it: the reopen pin places it (#925; once: nothing sent since the load = place, keep no pin)
  else if (land && segs.length > 1 && !pane.hidden && (!clPinTurn() || cl.pin.q === live && !cl.pin.free)) {
    if (!bridge.sideMQ.matches && live && segs.at(-1).st.nextElementSibling === live) clPinPlace(live);   // the newest reply, pinned
    else clScrollTopAt(segs.at(-1).st);
  }   // the sheet opens on the latest reply (a question sent since keeps its own place)
}
/* "See Cluck's steps" after a miss, then a right try (Tony, Oct 26): the sheet's text explains the miss, so Cluck's solution for the
   right answer comes as a NEW message under it (the miss stays above as history), typed like a chat reply and scrolled into view inside the
   sheet (the page does not move). One /explain (not auto) per right answer, cached like the box text; a re-press scrolls to it. Not in the
   chat history (that alternates turns) */
async function clCompare(w) {
  const t = S.tries.at(-1) || {}, key = ckKey(w.code, t), top = el => clScrollTopAt(clHead() || el);   // top: the message's top at the reading edge, or the card it stands under
  if (!w._thDone) clThreadPaint(w);
  if (w.cmp && w.cmp.key === key && w.cmp.el.isConnected) { top(w.cmp.st || w.cmp.el); return; }
  const th = clThreadFor(triesN()) || clThreadBase();   // time order: under the card of the right answer
  const tr = clTry(t), st = tr && clStatus(tr);
  const box = document.createElement("div"); box.className = "msg cl-cmp"; box.innerHTML = clWho(false) + `<div class="wtext wreply"></div>`;
  const re = box.lastChild;
  w.cmp = { key, el: box, st };
  if (st) th.append(st);
  th.append(box); clHist(); top(st || box);
  const i = triesN(), place = { n: +(th.dataset.k || 0), at: w.chat.length + (w.chat.at(-1)?.role === "user" ? 1 : 0), key };   // a question still waiting for its answer keeps the answer with it
  const keep = text => rpSave(w, i, text, place);
  const ty = { text: ckGet(key), pos: 0, shown: 0, done: false }, typed = wishType(re, ty);
  window.stemT?.("cluck_ask", { kind: "other", ...ckTel(), item: w.code, text: "" });   // telemetry: the Compare press
  if (ty.text) { ty.done = true; keep(ty.text); clThreadSave(w); typed.then(() => top(st || box)); return; }    // this browser has it: no call (TQ-5F5478: the Compare joins the saved thread)
  const mine = !w.busy;                                                     // a chat reply still runs: the busy flag is its own, or the next question goes out as a 2nd student turn in a row (400)
  if (mine) { w.busy = true; clAsk(); }
  const t0 = Date.now(), tp = traceparent(), fr = frReq("explain", tp);
  let r = null, bytes = 0, inc = null, ftok = null;
  const fail = x => { inc = reqInc("explain", "/explain", t0, { q: w.code, tp, ...x }); };
  try {
    window.stemBrainrot?.fold?.();                                        // Tony, Nov 3: Cluck starts to generate: the brainrot folds (desktop)
    r = await fetch("explain", { method: "POST", headers: { "content-type": "application/json", traceparent: tp }, credentials: "same-origin",
      body: JSON.stringify({ code: w.code, answer: t.c ?? t.a ?? "", part: t.part, auto: false, scratch: scratchTail(), ...wishRound(w.code) }) });
    fr.h(r);
    if (!r.ok || !r.body) { if (r.status !== 429) fail({ r }); }
    else {
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) { const { value, done } = await rd.read(); if (done) break; if (ftok == null) ftok = Date.now() - t0; bytes += value.length; fr.f(); ty.text += dec.decode(value, { stream: true }); }
      fr.e(bytes);
      if (!ty.text.trim()) fail({ why: "empty", phase: "stream", bytes, status: r.status });
    }
  } catch (e) { fr.x(e); fail(r ? { e, phase: "stream", bytes, status: r.status } : { e }); }
  window.stemT?.("cluck_reply", { kind: "other", ...ckTel(), item: w.code, ok: !!r && r.ok && !!ty.text.trim() && !inc, error: inc ? String(inc.why || inc.status || "fail") : r && r.status === 429 ? "429" : "", chars: ty.text.length, first_token_ms: ftok, total_ms: Date.now() - t0, auto: false, text: ty.text });   // telemetry
  if (wish !== w) return;
  const ok = !!r && r.ok && ty.text.trim() && !inc;
  if (ok) { ty.done = true; if (ckOk(r)) ckPut(key, ty.text); keep(ty.text); clThreadSave(w); await typed; if (wish !== w) return; top(st || box); say(speakable(stripFigs(ty.text))); }   // TQ-5F5478: cache + thread save land before the typing settles, as in clSend: a reload with the Compare already on screen must not lose it
  else { ty.off = true; w.cmp = null; re.innerHTML = wishHTML(r && r.status === 429 ? "Oh duck, Cluck is tired! Come back later." : "Didn't load. Tap Compare to try again.") + incHTML(inc); }   // COPY-PENDING: the Compare retry line
  if (mine) { w.busy = false; clAsk(); }
}
async function clSend(msg, o = {}) {                                      // o.starter: the bank's starter chip (POST /chat {starter:true}: its one ask is free); o.from: the v7 send morph's first box (ask-glass.js flip)
  const w = wish, t = askTry();
  if (!w || w.busy || !wishTyped(w)) return;
  const tryN = triesN(), th = clThreadFor(tryN) || clThreadBase(); if (!th) return;
  const me = document.createElement("div"); me.className = "msg me"; me.innerHTML = clWho(true) + '<p class="md"></p>'; me.lastChild.textContent = msg;
  const box = document.createElement("div"); box.className = "msg"; box.innerHTML = clWho(false) + `<div class="wtext wreply"></div>`;
  const re = box.lastChild;
  th.append(me, box);
  w.chat.push({ role: "user", content: msg, n: tryN, rd: rpRound(w.code) }); w.busy = true; if (o.starter) w.free = 1;
  cl.el.querySelectorAll(".cl-lost").forEach(e => e.remove()); drPut(w.code, drGet(w.code) || msg, { q: msg, n: tryN, chip: !o.typed && !tryN, free: o.starter || !!drEnt(w.code)?.ask?.free }); clAsk();   // TQ-EEB69D: kept until answered, chips too
  window.stemT?.("cluck_ask", { kind: "ask", ...ckTel(), item: w.code, text: msg });   // telemetry: the student's typed question (telemetry.js scrubs it)
  /* SLICE M: scroll the chat container only (clScrollTarget: .cl-bd / the scroll wrapper), never the document. */
  const scrollReply = () => clShow(re);
  listHand = false;                                                         // a starter chip's own tap came before this
  /* Q1: the thinking row is visible at send (no hidden holder during the v7 morph flight); both the question and the
     thinking line are in the DOM before the first paint of the send frame. The wrapper only keeps the SLICE M structure
     (no direct :scope > .stg in the box until the flight lands, send-morph check c). */
  const form = cl.el.querySelector(".ask"), phone = !bridge.sideMQ.matches, v7Phone = phone && V7();
  let landed = !o.from, stg, stgHold = null, stgEl = null, flightP = Promise.resolve(), standRes = null;
  const stgHost = () => {
    if (!box.isConnected) return null;
    if (stgEl) return stgEl;
    stgEl = document.createElement("div"); stgEl.className = "stg"; stgEl.setAttribute("aria-live", "off");
    if (landed) re.before(stgEl);
    else { stgHold = document.createElement("div"); stgHold.className = "stg-hold"; stgHold.style.display = "contents"; stgHold.append(stgEl); re.before(stgHold); }
    return stgEl;
  };
  const sp = { buf: "" }; stg = Stages.make({ host: stgHost });
  if (o.from) {
    form?.classList.add("sending");
    let hold = null, finalBox = null;
    if (v7Phone) {
      const bar = cl.el.querySelector(".cl-bar"), mr = me.getBoundingClientRect();
      finalBox = { left: mr.left, top: (bar ? bar.getBoundingClientRect().bottom - cl.el.getBoundingClientRect().top : 0) + CL_PIN_EM * clPinRem(), width: mr.width, height: mr.height };
      hold = new Promise(r => { standRes = r; });                          // fly to the final full-stop box from the send frame; hold the reveal until the sheet stands
    }
    let flight; try { flight = v7Phone ? window.stemAskGlass?.flip(o.from, me.lastChild, finalBox, hold) : window.stemAskGlass?.flip(o.from, me.lastChild); } catch (e) { flight = null; }
    flightP = Promise.resolve(flight).catch(() => { /* the flight promise settles either way */ }).then(() => { landed = true; form?.classList.remove("sending"); if (stgHold) { const h = stgEl; stgHold.remove(); stgHold = null; if (h.innerHTML) re.before(h); else stgEl = null; } stg?.paint(); });
  }
  if (v7Phone) cl.sheetFull?.();                                           // AC1: every phone-v7 send from the half stop slides to the full stop (0 when already full)
  const skipMode = phone && clPinSkipOn();                                  // FLAG (default OFF): skip-short-turns decision before the first word
  if (!phone) { if (cl.pin?.active) { cl.pin.active = false; cl.el.classList.remove("cl-pin"); cl.el.querySelector(".cl-bd:not(.ag-clone)").style.removeProperty("overflow-anchor"); clSpareCut(); } scrollReply(); }   // Q5: desktop keeps the send scrollReply, no pin
  w.ctl = w.ctl || new AbortController();
  let text = "", err = "", inc = null, r = null, bytes = 0, ftok = null;
  const ty = { text: "", pos: 0, shown: 0, done: false, first: () => { if (V7()) stg.quiet(); } };   // mock 8: first word drawn = the think line goes quiet
  const flag = skipMode ? clPinFlagSend(me, box, re, ty) : null;
  const pinP = flag ? flag.gate : (phone ? clPinStart(me, v7Phone) : Promise.resolve());
  if (standRes) pinP.then(standRes, standRes);
  let tyStarted = false, tyGo = null, tyCap = 0;
  const tyGate = new Promise(res => { tyGo = res; });
  const goType = () => { if (tyStarted) return; tyStarted = true; clearTimeout(tyCap); tyGo(); };
  if (!skipMode && !v7Phone) tyCap = setTimeout(goType, 560);              // R2 cap: first word at most 0.6 s after the send (pin path). Phone v7 has no cap: a slow phone lands later, and the words wait for the landing
  const typed = tyGate.then(() => wishType(re, ty));                        // the reply is typed word by word as it comes, not drawn per chunk
  Promise.all([pinP, flightP]).then(goType, goType);                        // F1: no word before the bubble landed and the sheet/full pin stands
  const answered = () => { const e = drEnt(w.code); if (e) drPut(w.code, e.text.trim() === msg ? "" : e.text, e.ask?.q === msg ? null : e.ask); };   // TQ-0703A8: the turn is saved, drop its draft (never a newer one)
  /* TQ-5F5478: a reload can land any time after the first chunk paints (the reply is already on screen while the stream is still closing). pagehide saves the partial turn synchronously (localStorage survives the reload), and marks the send as leaving so the navigation-aborted fetch below is not reported as a failed reply */
  let leaving = false;
  const savePartial = () => { if (!err && text.trim() && w.chat.at(-1)?.role === "user") { const { n, rd } = w.chat.at(-1); w.chat.push({ role: "assistant", content: slotsResolve(text), n, rd }); clThreadSave(w); answered(); } };
  const onHide = () => { leaving = true; savePartial(); };
  addEventListener("pagehide", onHide);
  const t0 = Date.now(), tp = traceparent(), fail = x => { err = "fail"; inc = reqInc("chat", "/chat", t0, { q: w.code, tp, ...x }); }, fr = frReq("chat", tp);
  let sErr = null, flagFirst = false;
  const noNet = navigator.onLine === false;                                // the browser had no net at the send: with no answer either, the ask never left this device
  try {
    window.stemBrainrot?.fold?.();                                        // Tony, Nov 3: Cluck starts to generate: the brainrot folds (desktop)
    r = await fetch("chat", { method: "POST", headers: { "content-type": "application/json", traceparent: tp }, credentials: "same-origin", signal: w.ctl.signal,
      body: JSON.stringify({ code: w.code, answer: t.c ?? t.a ?? "", part: t.part, scratch: scratchTail(), stages: true, history: [{ role: "assistant", content: w.text }, ...w.chat.map(({ role, content }) => ({ role, content }))], ...(o.starter ? { starter: true } : {}), ...wishRound(w.code) }) });
    fr.h(r);
    if (r.status === 429) err = ((await r.json().catch(() => ({}))).error === "limit") ? "limit" : "hourly";
    else if (!r.ok || !r.body) fail({ r });
    else {
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        if (ftok == null) ftok = Date.now() - t0;
        bytes += value.length; fr.f();
        const c = Stages.feed(sp, dec.decode(value, { stream: true }));
        for (const e of c.events) e.error ? (sErr = e) : stg.event(e);     // {"error": "S-XXXXX"}: the server's in-band failure (status 200 already)
        text += c.text;
        ty.text = text;
        if (flag && !flagFirst && text.trim()) { flagFirst = true; flag.firstText(); }
      }
      fr.e(bytes);
      if (sErr) fail({ why: sErr.why, server: sErr.error, status: sErr.why === "budget_cap" ? 503 : 502, phase: text ? "stream" : "headers", bytes });
      else if (!text.trim()) fail({ why: "empty", phase: "stream", bytes, status: r.status });
    }
  } catch (e) { fr.x(e); if (w.ctl.signal.aborted || leaving) { removeEventListener("pagehide", onHide); stg.stop(); goType(); flag?.abort(); return; } fail(r ? { e, phase: "stream", bytes, status: r.status } : { e }); }
  if (flag) flag.end(!err && !!text.trim());
  window.stemT?.("cluck_reply", { kind: "ask", ...ckTel(), item: w.code, ok: !err, error: err, chars: text.length, first_token_ms: ftok, total_ms: Date.now() - t0, auto: false, text });   // telemetry
  const live = () => wish && wish.code === w.code && wish.chat === w.chat;
  if (wish !== w && !live()) { removeEventListener("pagehide", onHide); stg.stop(); goType(); flag?.abort(); return; }
  if (!err) { const last = w.chat.at(-1); if (last?.role === "assistant") last.content = slotsResolve(text); else w.chat.push({ role: "assistant", content: slotsResolve(text), n: last?.n ?? tryN, rd: last?.rd }); clThreadSave(w); answered(); }   // TQ-5F5478: the reply text is complete now: push + save the finished turn BEFORE the typing animation settles below. A reload with the reply already on screen used to lose the whole turn (only the await-typed save at the end kept it)
  if (err) { ty.off = true; goType(); } else { ty.done = true; await typed; if (flag) re.style.minHeight = ""; if (wish !== w && !live()) { removeEventListener("pagehide", onHide); stg.stop(); return; } }
  stg.finish(!err);                                                         // after the typing ends: the line stays until the reply is whole
  w.busy = false; if (wish !== w && live()) wish.busy = false;
  if (err) {
    /* a try graded meanwhile made a new wish with a copy of free and out: what the server said counts there too (wishNew) */
    const both = wish === w ? [w] : [w, wish];
    w.chat.pop(); if (o.starter) for (const x of both) x.free = 0;         // not answered: it does not count
    if (err === "limit") { for (const x of both) x.out = true; box.remove(); answered(); }   // it can never be sent: no draft left
    else re.innerHTML = wishHTML(err === "hourly" ? "Oh duck, Cluck is tired! Come back later." : LOST_REPLY) + incHTML(inc);
  } else say(speakable(stripFigs(text)));   // TQ-12C8AE: the assistant turn was already pushed + saved above (before the typing settled), so a re-entry shows it, not a regen
  if ((err === "hourly" || noNet && !r) && o.starter) { const a = drEnt(w.code)?.ask; if (a) drPut(w.code, drGet(w.code), { ...a, free: false }); }   // TQ-CB1D8E: the free ask is back after the hourly refusal (serve.py starter_give_back) or when it was never sent. Sent and no answer = unknown: it stays spent, so the page never offers a question the server refuses
  clThreadSave(w);   // TQ-5F5478: the finished turn (or the limit) is saved before the field redraws; a failed turn was already popped above
  removeEventListener("pagehide", onHide);
  clAsk();
  const ta = err && err !== "limit" && o.typed ? cl.el.querySelector(".cl-fi .ask textarea") : null;
  if (ta && !ta.value) { ta.value = msg; drPut(w.code, msg); askFit(ta); sendOn(ta.closest(".ask")); }   // TQ-0703A8: a failed reply gives the words back, unless new ones were typed
  if (bridge.sideMQ.matches && box.isConnected && !cardDue && (err || !listHand)) clShow(re, err ? null : me);   // desktop: the finished reply (or the error line) ends above the ask bar, a long one stops with its question at the top; a waiting card goes on as before
  clCardRest(re);                                                           // a try graded while this reply typed: its card takes the top now
  if (bridge.sideMQ.matches) clSpareCut();
  if (!w.out && bridge.sideMQ.matches) cl.el.querySelector(".ask textarea")?.focus();
}


export { clEl, clPerm, clPlace };
