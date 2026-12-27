// ===== CODEMAP HEADER (comment only, no logic). Map of all files: CODEMAP.md at the repo root. =====
// FILE: app.js
// WHAT: The drill page, part 1 of 3 (split-app.mjs; index.html runs app.js, cluck.js, shell.js in that order): code entry, grading on device, answer box, MC / freeform / multi answers, repair ladder.
// START HERE: a grading or verdict bug -> §grading; code bar or upload -> §entry-box; question markdown or TeX -> §markdown-tex; banks -> §banks; a wrong-answer repair -> §repair-ladder; MC or typed arrow -> §mc-arrow, §freeform; multi-part -> §multi.
// FIND A SECTION: grep -n "== §<name> ==" app.js   (names below; line numbers are never kept)
// SECTIONS (in file order):
//   §markdown-tex    markdown + TeX
//   §grading         grading: the one place
//   §entry-box       code bar + upload
//   §load-shapes    grey shapes while a bank or question loads
//   §banks           practice banks
//   §problem-state   problem state
//   §twist-chip      the Twist chip + its one-time toast
//   §welcome-q1      the welcome Q1
//   §repair-ladder   repair ladder after a miss
//   §mc-arrow        MC: one arrow
//   §second-try      the second try costs 10 s
//   §freeform        freeform: the same arrow
//   §multi           multi: every part
// RELATED:
//   cluck.js     part 2: the Cluck genie, reached through bridge
//   shell.js     part 3: rewards, Copy, Swap, Multitask, boot
//   nav.js       Prev / Next, question list
//   app.css      styles
// ===== END CODEMAP HEADER =====
/* app.js: the drill page. Code entry -> p/<CODE>.json (served from problems.json, or an uploaded problems.json) -> blocks -> answer -> scratchpad -> Copy.
   Layout decisions for the frozen problem: docs/design/FREEZE.md. Payload: copy/COPY-PAYLOAD.md. */
/* ./copy/payload.mjs: used by cluck.js / shell.js only (split-app.mjs) */
import { shuffled, seed } from "../../pure_logic_modules/shuffle.mjs";
import { qmark } from "../../pure_logic_modules/texfix.mjs";
import * as codes from "../../pure_logic_modules/codes.mjs";
import { suggest, remember, isBank, normalize, normalizeLink, entry } from "../../pure_logic_modules/suggest.mjs";
import { match as slipMatch, slipSpot, familyHint } from "../../pure_logic_modules/slips.mjs";   // slips v2 unit C: runtime slip matching for uploaded banks
import { modeOf, setMode, modePrefix, forceSugarOnce, view as modeView, hidden as modeHidden } from "../../pure_logic_modules/mode.mjs";
import { pbKey, pbLoad, pbSubmit, pbFull, pbNext } from "../../pure_logic_modules/progbar.mjs";
import { quack, withQuack } from "../../pure_logic_modules/quack.mjs";
import { cardTitle } from "../../pure_logic_modules/titles.mjs";
/* ./speak.mjs: used by cluck.js / shell.js only (split-app.mjs) */
import { changes } from "../../pure_logic_modules/chg.mjs";
/* ./steps.mjs: used by cluck.js / shell.js only (split-app.mjs) */
/* ./tug.mjs: used by cluck.js / shell.js only (split-app.mjs) */
import { incident, reason, debugOn, incLabel, incDiag, trackingOff, traceparent, traceOf } from "../../pure_logic_modules/incident.mjs";
/* ./sheet.mjs: used by cluck.js / shell.js only (split-app.mjs) */
/* split-app.mjs (W152): part 1 of 3 of the drill page; index.html runs app.js, cluck.js, shell.js in that order. A name from an earlier part: import it. A name from a later part, or a write to another part's let: bridge.<name>, defined by its own part at its top; never declare a local named bridge. tests/split-gate.test.mjs lints it. */
export const bridge = {};   // the bridge to cluck.js + shell.js (split-app.mjs)
Object.defineProperties(bridge, {   // read (or set) from another part as bridge.<name> (split-app.mjs)
  busy: { get: () => busy, set: v => { setBusy(v); }, enumerable: true },   // let
  forceWelcome: { get: () => forceWelcome, set: v => { forceWelcome = v; }, enumerable: true },   // let
  lastEdit: { get: () => lastEdit, set: v => { lastEdit = v; }, enumerable: true },   // let
  lastQuack: { get: () => lastQuack, set: v => { lastQuack = v; }, enumerable: true },   // let
  lostAt: { get: () => lostAt, set: v => { lostAt = v; }, enumerable: true },   // let
  mtForced: { get: () => mtForced, set: v => { mtForced = v; }, enumerable: true },   // let
  mtOpen: { get: () => mtOpen, set: v => { mtOpen = v; }, enumerable: true },   // let
  mtTile: { get: () => mtTile, set: v => { mtTile = v; }, enumerable: true },   // let
  proofHold: { get: () => proofHold, set: v => { proofHold = v; }, enumerable: true },   // let
  swapOn: { get: () => swapOn, set: v => { swapOn = v; }, enumerable: true },   // let
});
if (window.FigCheck) window.FigCheck.qmark = qmark;   // graph.js (a classic script) calls it before KaTeX; a property of the existing FigCheck, so no new window name (window-surface.json)
window.stemCodes = codes;   // offline.js (a classic script, runs after this module) reads the code rules from here

/* Vercel Web Analytics (docs/design/DEPLOY.md): only where Vercel serves the page (https, not localhost). The old http server, local runs,
   tests and the offline file never ask for /_vercel/insights/script.js, which only Vercel has. sw.js never caches it. */
if (location.protocol === "https:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const va = document.createElement("script"); va.defer = true; va.src = "/_vercel/insights/script.js"; document.head.appendChild(va);
}
/* the blind-locale test (blind/locale.js): ?blind=ka|am|th swaps every UI word into a script Tony can't read, the question stays
   English. Kept for the tab; ?blind=off ends it. Without the flag nothing loads. */
try {
  const q = new URLSearchParams(location.search).get("blind");
  if (q === "off") sessionStorage.removeItem("stem-blind"); else if (q) sessionStorage.setItem("stem-blind", q);
  const lang = sessionStorage.getItem("stem-blind");
  if (lang && /^[a-z]{2}$/.test(lang)) { const b = document.createElement("script"); b.src = "client/shell/blind/locale.js"; b.dataset.lang = lang; document.head.appendChild(b); }
} catch { /* storage blocked: no blind test */ }

const $ = s => document.querySelector(s);
const root = document.documentElement;
const MAX_TRIES = 2;   // tries for everything except a 2-choice mc (maxTries)
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const icon = (id, cls = "ico") => `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
/* the ONE reveal-line duck (the old "Why does this work?" CTA's i-duck, moved here after #406 dropped the CTA): Avenged!, "That's it!", "Not it." */
const revDuck = () => `<span class="rv-duck" aria-hidden="true">${icon("i-duck")}</span>`;
let lastQuack = "";   // quack.mjs: the last prefix shown, so the next one differs (Tony D72: every Cluck hint starts with a QUACK)
const quackHint = (h, seed) => { const out = withQuack(h, seed, lastQuack); lastQuack = quack(seed, lastQuack); return out; };
const say = t => { const sr = $("#sr"); sr.textContent = ""; setTimeout(() => { sr.textContent = t; }, 30); };
/* onboarding (STYLE.md §3 Toast): only on a new device, i.e. no stem-* key at the first load; remembered as stem-ob until all are shown */
const onboard = (() => { try {
  if (!Object.keys(localStorage).some(k => k.startsWith("stem-"))) localStorage.setItem("stem-ob", "1");
  return localStorage.getItem("stem-ob") === "1";
} catch { return false; } })();
function obToast(n, text, at, o) {
  if (!onboard || noteAt() || !at || at.hidden) return;                          // a wrong-answer note wins; try again next time
  try { if (localStorage.getItem("stem-ob-" + n)) return; } catch { return; }
  if (!toast(text, at, o)) return;                                               // no place yet (the cover rule): it waits for the next time, uncounted
  try { localStorage.setItem("stem-ob-" + n, "1");
    if ([1, 2, 3].every(i => localStorage.getItem("stem-ob-" + i))) localStorage.setItem("stem-ob", "done"); } catch { /* shown, not kept */ }
}
/* the note (docs/design/STYLE.md §3 Toast; todo 112: the one toast component's note mode, toast.js stemToast.note, element #toast): a short
   line with a caret on the thing it is about. Under its anchor, else above it (the Scratchpad button: above first); on a kept choice it
   lies on the row's own words, caret left at the badge. Strict cover rule: never on a live control, so it may not show (-> false).
   o: { x: the close button (HUD tips, the pad-mode note: Tony's B), prefer, allow, loose }. 2 s, tap or Esc closes it. */
const noteAt = () => window.stemToast?.noteAt() || null;
function hideToast() { window.stemToast?.noteHide(); }
function placeToast() { window.stemToast?.notePlace(); }
window.stemToast?.config({ foot: () => bridge.dockRoom() });                              // a note keeps off the dock (phones: the code bar, the keyboard)
function toast(text, at, o = {}) {
  const T = window.stemToast; if (!T || !at) return false;
  if (mtOpen && mtTile === "q" && $("#q").contains(at)) bridge.setTile("a", false);       // the note is about the answer: show it first
  return T.note({ text, at, ...o });
}
/* the entry line (#entryMsg): every upload / open outcome ends here. tone: bad (red, the default) | warn | ok. The class is reset
   each time, so a green line never colours the next red one. */
function entryMsg(text, tone = "bad", inc = null) {
  const m = $("#entryMsg");
  m.textContent = text;
  if (inc) m.insertAdjacentHTML("beforeend", incHTML(inc));
  m.className = "entry-msg" + (text && tone !== "bad" ? " " + tone : "");
}
/* an incident (incident.mjs, SCHEMA.md "Incidents") after the failure line, whose words stay as they were (Tony, Oct 19):
   "Send Tony this code: E-7K3QX", readable and selectable for a screenshot; a tap copies the code. Never the reason, except in
   Tony's debug mode (?debug=1 once): "E-7K3QX network". Tracking off (DNT / GPC / "Don't record me"): no report went out, and the line says so.
   card: an error card (not Cluck's chip): in debug mode it adds the flight recorder's diag line "v#197 · explain 504 · 20.1 s · AI: cap" */
const incHTML = (c, card = true) => !c ? "" : ` <span class="inc" data-inc="${c}">Send Tony this code: <b>${esc(debugOn() ? incLabel(c) : c)}</b>${trackingOff()
  ? ` <small class="inc-off">Tracking turned off.</small>` : ""}${card && debugOn() && incDiag(c)
  ? ` <small class="inc-diag" data-diag="${c}">${esc(incDiag(c))}</small>` : ""}</span>`;
document.addEventListener("click", async e => {
  const b = e.target.closest?.(".inc[data-inc]"); if (!b || b.closest("button")) return;   // inside Cluck's chip, the tap is the chip's (try again)
  e.stopPropagation(); e.preventDefault();
  say((await bridge.copyText(b.dataset.inc)) ? `Copied ${b.dataset.inc}.` : b.dataset.inc);
}, true);
/* a classic script (offline.js: the SW reload loop) cannot import incident.mjs: it fires "stem:incident" { where, why } */
addEventListener("stem:incident", e => { const d = e.detail || {}; incident(d.where, d.why); });
/* serve.py's X-Incident: "S-7K3QX budget_cap <trace id>" (its code, its reason tag, the request's trace id) */
const xInc = r => (r && r.headers.get("x-incident") || "").trim().split(/\s+/);
/* a request that failed: one incident. r = the Response when one came (its X-Incident, the server's code + reason, win), else e = what fetch threw */
/* tp: the request's traceparent (incident.mjs): its trace id goes in the incident, so this E- code and the server's lines link */
const reqInc = (where, path, t0, { r, e, why, tp, ...x } = {}) => incident(where, why || xInc(r)[1] || (r ? "http" : timedOut(e) ? "timeout" : x.phase === "parse" ? "parse" : "network"),
  { status: r && r.status, phase: timedOut(e) ? "timeout" : "headers", server: xInc(r)[0], trace_id: xInc(r)[2] || traceOf(tp), err: e, ms: Date.now() - t0, path, ...x });
/* a press that cannot move says why (nav.js "drill:note", load()): a note under Next, else the entry line (never silent, T16).
   Tony's pick "the stacked one" (Oct 28): caret under Next, no X, beside a stage toast. For its 2 s it may lie on the brainrot link and
   on the level row (the HUD: Tony, Oct 29 "COVER", the phone's full-width row right under Next), never on the question card or the
   answer area (stepped down onto the card's title it "looks buggy"). On desktop with the brainrot folded or gone (the mock) the Notes
   pad's top edge sits right under Next: the note may lie on it too (#scratch, like the pad-mode note; mock.pw). No such room = the entry
   line (under the bar on desktop, under the code bar on a phone); were that line ever out of sight, the old placement: never silent (T16) */
const NOTE_NEXT = { allow: ".rot-link, .rw-tap, #scratch", clear: "#problem, #q" };
function note(text) {
  const at = $("#qnext"), there = at && !at.hidden && at.getClientRects().length;
  if (there && toast(text, at, NOTE_NEXT)) return;
  entryMsg(text);
  const m = $("#entryMsg");
  if (there && !(m && m.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }))) toast(text, at, { loose: true });
}
addEventListener("drill:note", e => note(String(e.detail && e.detail.text || "")));
addEventListener("keydown", e => { if (e.key !== "Escape") return; if (noteAt()) hideToast(); else if (bridge.cl && bridge.cl.open) bridge.clUserClose(true); });   // Escape: the note, then Cluck's sheet (phone only; desktop NO-CLOSE blocks it, and the strip drawer keeps its Escape)
/* the verdict lives in the answer box, in the arrow's slot (the slot is always reserved, so nothing moves):
   i-ok right, i-x wrong with a try left (goes when the student types), i-lock out of tries. null clears it. */
/* IB-1 (Tony Nov 24): under ui-v7 the typed tick/cross sit on the mock's ONE 24px grid, stroke 2.25 (the sprite's is 2); flag off keeps the sprite. */
const IB1_V = {
  "i-ok": '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  "i-x": '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M7 6l12 12" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><path pathLength="1" d="M19 6L7 18" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
/* the single box's Check arrow: 24px grid, 14x12 ink, stroke 2.25 (mock); hidden off the flag, where the sprite i-go stays */
// feel-better: a press on the rim of a typed box (the input is 54 tall inside a 60px field, 17.5px side pad) still focuses its input
document.addEventListener("pointerdown", e => { const f = e.target instanceof Element && e.target.matches("html.ui-v7 #q .ff:not(.proof, .rbox)") ? e.target : null, i = f && f.querySelector("input.ans:not(:disabled)"); if (i) { e.preventDefault(); i.focus(); } });
/* SHIPPED KEY (Tony Nov 26): every Check / Next is ONE <svg viewBox="0 0 24 24"><path> and the CSS owns its `d`
   (verdict-v7.css §key) so arrow -> spin -> arrow/tick -> arrow interpolates on the same command list. The d attribute
   below is the no-CSS-d fallback (Safari): keyGlyph() rewrites it per stage. */
const KEY_D = {
  arrow: "M5 12 L8.5 12 L12 12 L15.5 12 L19 12 M13 6 L16 9 L19 12 L16 15 L13 18",
  spin: "M12 4.5 L16.57 6.05 L19.24 10.06 L18.93 14.87 L15.75 18.5 M12 19.5 L7.43 17.95 L4.76 13.94 L5.07 9.13 L8.25 5.5",
  cross: "M7 7 L9.5 9.5 L12 12 L14.5 14.5 L17 17 M17 7 L14.5 9.5 L12 12 L9.5 14.5 L7 17",
  tick: "M5.5 12.5 L6.625 13.625 L7.75 14.75 L8.875 15.875 L10 17 M10 17 L12.125 14.625 L14.25 12.25 L16.375 9.875 L18.5 7.5",
};
const KEY_CSS_D = !!(window.CSS && CSS.supports && CSS.supports("d", 'path("M0 0")'));
const IB1_GO = `<svg class="ib1-go" viewBox="0 0 24 24" aria-hidden="true"><path d="${KEY_D.arrow}"/></svg>`;
const keySvg = b => b && b.querySelector("svg.ib1-go");
function keyGlyph(b, name) {
  const p = b && b.querySelector("svg.ib1-go path");
  if (p && !KEY_CSS_D) p.setAttribute("d", KEY_D[name] || KEY_D.arrow);
}
function keyReset(b) {
  if (!b) return;
  clearTimeout(b._kHold); clearTimeout(b._kDone); clearTimeout(b._kSpin);
  b.classList.remove("k-ok", "k-bad", "k-wait", "k-stop", "k-spin", "k-swap");
  keyGlyph(b, "arrow");
}
/* the live verdict: freeze the spin, ease to the next 180deg while the glyph morphs to the disabled arrow / tick, hold 600 ms,
   then morph back to the arrow in 200 ms. Wrong waits inert (the retry re-arms on the next edit); right ends
   as the normal --chip / --ink Next. Reduced motion: colours + shapes switch at once, no rotation. */
function keyVerdict(b, v, src) {
  if (!b || !root.classList.contains("ui-v7") || painting || !v) return;
  const fs = keySvg(src || b), s = keySvg(b);
  let a = 0, spinning = false;
  if (fs) { const k = keyAngle(src || b); if (k != null) { a = k; spinning = true; } else if (src && typeof src._kA === "number") { a = src._kA; spinning = true; } }
  clearTimeout(b._kHold); clearTimeout(b._kDone); clearTimeout(b._kSpin);
  b.classList.remove("k-wait", "k-ok", "k-bad", "k-exit");
  if (v === "bad" && !b.classList.contains("nx")) b.disabled = true;   // T17b-1: the .nx is a nav key, not the retry Check: a finished item has no next edit to re-arm it
  const swap = () => { if (!KEY_CSS_D) { b.classList.add("k-swap"); clearTimeout(b._kSpin); b._kSpin = setTimeout(() => b.classList.remove("k-swap"), 220); } };
  /* grading is removed one task after feedback(): stage after it, so the busy rules never fight the verdict */
  setTimeout(() => {
    if (spinning && KEY_CSS_D && a) {
      b.classList.add("k-stop", "k-spin"); if (s) s.style.rotate = a + "deg";
      void b.getBoundingClientRect();
      if (s) { s.style.transition = "rotate 120ms var(--key-exit)"; s.style.rotate = Math.ceil(a / 180) * 180 + "deg"; }
      b._kSpin = setTimeout(() => { if (s) { s.style.transition = "none"; s.style.rotate = "0deg"; void s.getBoundingClientRect(); s.style.transition = ""; } }, 140);
    }
    b.classList.remove("k-spin");
    b.classList.add(v === "ok" ? "k-ok" : "k-bad");
    keyGlyph(b, v === "ok" ? "tick" : "arrow");
    swap();
  }, 0);
  b._kHold = setTimeout(() => {
    b.classList.remove("k-ok", "k-bad", "k-stop");
    if (v === "bad") b.classList.add("k-wait");
    keyGlyph(b, "arrow");
    swap();
  }, 600);
  b._kDone = setTimeout(() => {
    if (v !== "bad") return;
    b.classList.add("k-wait");
  }, 800);
}
function keyBusy() {   // the no-CSS-d fallback: the arrow becomes the spinner while grading
  if (KEY_CSS_D) return;
  const busy = document.documentElement.classList.contains("grading");
  document.querySelectorAll("#q .ff#ff:not(.proof):not(.rbox) > #ansGo, #q .mparts .part.g-on > .ff > .send, #q .chk > #mcGo, #q .ff.proof#ff > #ansGo").forEach(b => {
    if (b.classList.contains("k-ok") || b.classList.contains("k-bad")) return;
    keyGlyph(b, busy ? "spin" : "arrow");
  });
}
/* the spin angle at a verdict: the running key-spin timeline (700ms, 120ms delay) even when the button is already hidden
   (finish() captures it first), so the Next freezes where the Check was and eases to the next half-turn. null = not spinning. */
function keyAngle(b) {
  const s = keySvg(b); if (!s) return null;
  const anim = s.getAnimations ? s.getAnimations().find(a => a.animationName === "key-spin") : null;
  if (anim && anim.currentTime != null && Number.isFinite(Number(anim.currentTime))) {
    const t = Number(anim.currentTime) - 120; return t > 0 ? (t % 700) / 700 * 360 : 0;
  }
  const cs = getComputedStyle(s);
  if (cs.animationName === "none") return null;
  return parseFloat(cs.rotate) || 0;
}
function vmark(box, id) {
  if (!box) return;
  let m = box.querySelector(".vk");
  if (!id) { if (m) m.remove(); return; }
  if (!m) { m = document.createElement("span"); m.className = "vk"; m.setAttribute("aria-hidden", "true"); box.append(m); }
  m.dataset.v = id; m.innerHTML = root.classList.contains("ui-v7") && IB1_V[id] ? IB1_V[id] : icon(id);
  /* VK-DRAW (Tony Nov 26): a LIVE mark draws on with #764's keyframes (verdict-v7.css .vmark-live); a restored one stays still.
     The typed single + multi rows are covered by strip.js's IB-4 ring (strip.css); the proof box and the sugar reveal pill are not. */
  const solo = box.classList.contains("proof") || (box.id === "ff" && !box.closest(".part") && rboxOn() && !!S && S.finished);
  m.classList.toggle("vmark-live", !painting && solo && (id === "i-ok" || id === "i-x"));
}
/* the words the screen reader hears (the page shows only the icon) */
const verdictWords = r => r.verdict === "correct" ? "Correct." : r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0) ? "Out of tries, fight it later."
  : r.verdict === "wrong" ? "Not quite. One more try, I swear." : "";

/* == §markdown-tex == */
/* ================= markdown + TeX ================= */
/* bug 7: a typed answer as TeX, numbers as typed. math.js toTex prints 222222 as 2.22222·10^{+5} (format upperExp 5);
   a number JS writes plainly stays plain, a typed e-number (1.2e-7) keeps the ·10^ form */
const NUM_TEX = n => n.type === "ConstantNode" && typeof n.value === "number" && !/e/i.test(String(n.value)) ? String(n.value) : undefined;
const answerTex = s => math.parse(s).toTex({ parenthesis: "auto", implicit: "hide", handler: NUM_TEX });
/* KaTeX 0.16 has no U+00B7 in text mode: \text{N·m} printed a red "\cdotp" (the real bank's torque answers). Split the \text at each dot and put a math \cdot between. */
const textDots = s => s.indexOf("\u00b7") < 0 ? s : s.replace(/\\text\{([^{}]*\u00b7[^{}]*)\}/g, (_, t) => t.split("\u00b7").map(x => x ? `\\text{${x}}` : "").join("{\\cdot}"));
function renderMath(src, display) {
  if (typeof katex === "undefined") return `<code>${esc(src)}</code>`;
  return katex.renderToString(qmark(textDots(src)), { displayMode: display, throwOnError: false, output: "htmlAndMathml", trust: c => c.command === "\\htmlClass" });   // \htmlClass: a snack's changed number (chg.mjs)
}
/* the codeblock (T43; docs/design/STYLE.md "Codeblock"): a fenced block in question or choice text. One span per real line: its number
   is a CSS counter, and a long line wraps hanging under its own indent with no number. Colour: a tiny regex highlighter (Tokyo Night,
   app.css --syn-*). Comments and strings match first, so a keyword or a // inside them stays theirs. An unknown language stays plain. */
const FENCE = /^```[^\n`]*\n[\s\S]*?^```[ \t]*$/gm;
const CB_LANG = { c: "C", cpp: "C++", "c++": "C++", java: "Java", js: "JavaScript", javascript: "JavaScript", py: "Python", python: "Python", ts: "TypeScript" };
const words = s => new Set(s.split(" "));
/* one token regex per family: 1 comment, 2 string, 3 number, 4 a word, 5 the "(" that makes it a call */
const synRe = com => new RegExp(`(${com})|("(?:\\\\.|[^"\\\\])*"?|'(?:\\\\.|[^'\\\\])*'?|\`(?:\\\\.|[^\`\\\\])*\`?)`
  + "|(\\b(?:0[xX][\\da-fA-F]+|\\d+\\.?\\d*(?:[eE][+-]?\\d+)?)[a-zA-Z]*\\b)|([A-Za-z_]\\w*)(\\s*\\()?", "g");
const C_SYN = { pre: true, re: synRe("//.*|/\\*.*?(?:\\*/|$)"),
  kw: words("if else for while do switch case default break continue return goto sizeof struct union enum typedef const static extern inline volatile register "
    + "class public private protected virtual override template typename namespace using new delete this true false nullptr NULL try catch throw finally operator "
    + "friend constexpr noexcept extends implements interface import package final abstract instanceof throws super function let var of in typeof async await yield export from null undefined"),
  type: words("int char short long float double bool void unsigned signed auto size_t string vector map set pair boolean byte String Integer Object") };
const PY_SYN = { re: synRe("#.*"),
  kw: words("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False self"),
  type: words("int float str bool list dict tuple set bytes object") };
const SYN = { c: C_SYN, cpp: C_SYN, "c++": C_SYN, java: C_SYN, js: C_SYN, javascript: C_SYN, ts: C_SYN, typescript: C_SYN, py: PY_SYN, python: PY_SYN };
const tok = (k, t) => `<span class="t-${k}">${esc(t)}</span>`;
/* one line to HTML; st.open = inside a block comment that began on an earlier line */
function hl(t, syn, st) {
  let out = "", i = 0;
  if (st.open) { const e = t.indexOf("*/"); if (e < 0) return tok("com", t); st.open = false; out = tok("com", t.slice(0, e + 2)); t = t.slice(e + 2); }
  if (!syn) return out + esc(t);
  if (syn.pre && /^\s*#/.test(t)) return out + tok("pre", t);
  for (const m of t.matchAll(syn.re)) {
    const [w, com, str, num, id, call] = m;
    out += esc(t.slice(i, m.index)); i = m.index + w.length;
    if (com) { if (com.startsWith("/*") && !com.slice(2).endsWith("*/")) st.open = true; out += tok("com", com); }
    else if (str) out += tok("str", str);
    else if (num) out += tok("num", num);
    else { const k = syn.kw.has(id) ? "kw" : syn.type.has(id) ? "type" : call ? "fn" : ""; out += (k ? tok(k, id) : esc(id)) + esc(call || ""); }
  }
  return out + esc(t.slice(i));
}
function codeblock(code, lang = "", copy = true) {
  const l = String(lang || "").trim().split(/\s+/)[0], name = CB_LANG[l.toLowerCase()] || l, syn = SYN[l.toLowerCase()], st = {};
  return `<figure class="cb${copy ? " cb-nowrap" : ""}" aria-label="${esc(name ? name + " code" : "Code")}"><div class="cb-hd"><span class="cb-lang">${esc(name)}</span>`
    + `<span class="cb-act"><span class="cb-slot" aria-hidden="true"></span>${copy ? `<button type="button" class="cb-wrap" aria-pressed="false">${icon("i-wrap")}<span>Wrap</span></button>` : ""}${copy ? `<button type="button" class="btn cb-copy" aria-label="Copy code" title="Copy code">${icon("i-copy")}</button>` : ""}</span></div>`
    + `<pre><code>${String(code).replace(/\n$/, "").split("\n").map(t =>
      `<span class="l" style="--ind:${/^[ \t]*/.exec(t)[0].replace(/\t/g, "  ").length}">${hl(t, syn, st)}</span>`).join("")}</code></pre></figure>`;
}
/* $$..$$ and $..$ are cut out before markdown so marked never sees TeX; "\$" is a literal dollar. */
/* big: a choice row. Its inline math sets in display style, so $\frac12$ and $\dfrac12$ look the same in every row (a lone 1/2 is never
   the tiny text-style one); nested parts (a fraction in an exponent) still shrink the TeX way. */
function md(text, inline = false, big = false) {
  const src = Array.isArray(text) ? text.join("\n") : String(text);
  const math = [], fences = [];
  const tok = i => `KXMATH${i}Z`;
  let s = src.replace(FENCE, m => { fences.push(m); return `KXCODE${fences.length - 1}Z`; });   // a codeblock is never TeX
  s = s.replace(/\\\$/g, () => { math.push({ lit: "$" }); return tok(math.length - 1); });
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => { math.push({ t, d: true }); return tok(math.length - 1); });
  s = s.replace(/\$([^$\n]+?)\$/g, (_, t) => { math.push({ t, d: false }); return tok(math.length - 1); });
  s = s.replace(/KXCODE(\d+)Z/g, (_, i) => fences[+i]);
  let html;
  if (typeof marked !== "undefined") {
    const renderer = new marked.Renderer();
    renderer.html = tokOrText => esc(typeof tokOrText === "string" ? tokOrText : tokOrText.text);   // raw HTML is escaped
    renderer.image = () => "";                                                                         // images ignored
    renderer.table = function (...a) { return `<div class="tbl">${marked.Renderer.prototype.table.apply(this, a)}</div>`; };
    renderer.code = (c, lang) => typeof c === "object" ? codeblock(c.text, c.lang, !inline) : codeblock(c, lang, !inline);   // no Copy inside a choice (it is a button)
    html = inline && !fences.length ? marked.parseInline(s, { renderer, gfm: true }) : marked.parse(s, { renderer, gfm: true });
  } else {
    html = esc(s).split(/\n{2,}/).map(p => inline ? p : `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
  }
  /* inline math keeps the punctuation that touches it on its line: "($v$)." never leaves "." or "(" alone on a line (.mx) */
  return html.replace(/\uE000/g, '<mark class="chg">').replace(/\uE001/g, "</mark>").replace(/(\(?)KXMATH(\d+)Z([.,;:!?)]*)/g, (_, pre, i, post) => {
    const m = math[+i];
    if (m.lit) return pre + "$" + post;
    const k = renderMath(big && !m.d ? "\\displaystyle " + m.t : m.t, m.d);
    return (pre || post) && !m.d ? `<span class="mx">${pre}${k}${post}</span>` : pre + k + post;
  });
}

/* == §grading == */
/* ================= grading: THE one place =================
   Server problems: POST /check grades (answers never reach the browser). Reply shape (SCHEMA.md "Grading"):
     { verdict: "correct"|"wrong"|"invalid"|"locked", triesLeft, error?, hint?, repeat?, part? }
   Uploaded problems.json: the file is the student's own copy, so the same rules run here, on that file.
   No server and no file (static host): { verdict: "pending" }; Copy still sends the try to Tony.
   `answer` is { answer: "typed text" } or { choice: "b" } or, pick all, { choices: ["a", "c"] } (wrong adds struck?); a multi grades one part at a time: { part: i, answer: "typed text" }. */
/* every request goes through net(): aborted after 8 s (a call may pass its own ms: the proof Check waits 25 s), so nothing can wait forever (docs/design/RELOAD.md).
   In-flight requests are kept so a resumed page (bfcache, a long-hidden tab) can abort the stale ones. */
const TIMEOUT = 8000, PROOF_TIMEOUT = 25000;   // PROOF_TIMEOUT: serve.py PROOF_TIMEOUT is 20 s per model; the proof Check waits 25 s (todo 109)
const inflight = new Set();
const timedOut = e => !!e && e.name === "AbortError";
/* flight.js: one request's start / headers / first byte / end / error in the page's ring (on the device; only an incident carries it) */
const FR_NONE = { h() {}, f() {}, e() {}, x() {} };
const frReq = (ep, tp) => window.stemFR?.req(ep, tp) || FR_NONE;
async function net(url, init = {}, ms = TIMEOUT) {
  const ctl = new AbortController(), req = { ctl, ms, t0: Date.now(), ep: url.split(/[/?]/)[0] };
  const t = setTimeout(() => ctl.abort(), ms), fr = frReq(req.ep, init.headers?.traceparent);
  inflight.add(req);
  try {
    let r;
    try { r = await fetch(url, { ...init, signal: ctl.signal }); }
    catch (e) {   // a GET killed by a non-abort TypeError (Safari "Load failed" as the service worker takes control mid-fetch): once more; never a POST, never a timeout
      if (!(e instanceof TypeError) || timedOut(e) || ctl.signal.aborted || String(init.method || "GET").toUpperCase() !== "GET") throw e;
      fr.x(e);
      r = await fetch(url, { ...init, signal: ctl.signal });
    }
    fr.h(r); return r;
  }
  catch (e) { fr.x(e); throw e; }
  finally { if (!init.stream) clearTimeout(t); inflight.delete(req); }   // init.stream (a staged body): the cut-off also covers the body, headers come first
}
const localState = new Map();
/* /check timed out twice in a row (flight recorder P2): the 2nd is its own incident, timeout_x2, so it is not folded into the 1st (flight.js
   dedupe) and its report shows the page after two waits; any other answer resets the count */
let checkSlow = 0;
async function check(code, answer, st) {   // st: the proof Check's stage tracker (stages.js)
  const off = window.stemOffline;
  if (off && off.has(code)) return gradeLocal(modeView(off.get(code), modeOf()), answer);   // an upload: the same mode view the server uses
  const t0 = Date.now(), tp = traceparent(), slow = checkSlow;
  let inc = null;
  checkSlow = 0;
  try {
    const rd = window.stemRedo.has(code) ? { round: window.stemRedo.get().n } : {};   // a redo round grades in its own namespace
    const r = await net("check", { method: "POST", headers: { "content-type": "application/json", traceparent: tp }, credentials: "same-origin",
                                     body: JSON.stringify({ code, ...answer, ...rd, ...(st && { stages: true }) }), stream: !!st }, S?.prob?.code === code && S.prob.type === "proof" ? PROOF_TIMEOUT : TIMEOUT);
    if (r.ok) { try { return st ? await staged(r, st) : await r.json(); } catch (e) { if (timedOut(e)) throw e; inc = reqInc("check", "/check", t0, { e, phase: "parse", q: code, tp }); } }   // a staged body cut by the 25 s abort is a timeout, not a parse failure
    else if (r.status >= 500) inc = reqInc("check", "/check", t0, { r, q: code, tp });   // a 4xx: no grader here (a static host), not a failure
  } catch (e) {
    if (timedOut(e)) checkSlow = slow + 1;
    st?.finish(false);
    inc = reqInc("check", "/check", t0, { e, q: code, tp, why: checkSlow >= 2 ? "timeout_x2" : undefined });
    if (timedOut(e)) return { verdict: "timeout", inc }; /* else offline */
  }
  st?.finish(false);
  return { verdict: "pending", inc };
}
/* BUG-C (Dec 8 field: a bank "Load failed", an 8 s timeout): a check that never got a verdict — offline ("pending" above) or an 8 s
   "timeout" — stayed lost: the note showed, but nothing re-sent it when the network came back (the timeout note's retry key is the
   student's manual path; the "pending" note has none). Queue that ONE check instead: the browser "online" event re-runs its submit
   once (the pick/text is still in the box, so the verdict paints like a manual retry). Guards: only a failed check queues (its inc
   is set: network / 5xx / parse — never the static-host 4xx "pending", where no grader exists to come back to); only while the box
   still holds that exact pick (an edit drops it: the student presses Check themselves); any newer submit drops it first, so this
   queue never grades the same try twice (serve.py also folds a repeat: _grade's repeat/locked). A queued "pending" try was already
   recorded by its submit (record() runs before the pending branch), so the resend splices that one entry out first: one pick, one
   recorded try. The slot is single: a second failure on the page replaces the first (its box text stays, Check still works). */
let checkQueued = null;   // { go, still, ti }: the failed check waiting for the network; ti = its recorded "pending" try index, or -1
function queueCheck(go, still, ti) { checkQueued = { go, still, ti }; }
function dropCheck() { checkQueued = null; }
addEventListener("online", () => {
  const q = checkQueued; checkQueued = null;
  if (!q || busy || !S || S.finished) return;
  let still = false; try { still = q.still(); } catch { /* the box is gone: not still */ }
  if (!still) return;
  if (q.ti >= 0 && S.tries[q.ti]?.v === "pending") S.tries.splice(q.ti, 1);
  q.go();
});
/* a staged /check body (stages.js): event lines drive the stage rows, the rest is today's JSON; no event at all = a plain JSON body */
async function staged(r, st) {
  const rd = r.body.getReader(), dec = new TextDecoder(), sp = { buf: "" };
  let text = "";
  for (;;) {
    const { value, done } = await rd.read(); if (done) break;
    const c = Stages.feed(sp, dec.decode(value, { stream: true }));
    c.events.forEach(st.event); text += c.text;
  }
  const v = JSON.parse(text);
  st.finish(v.verdict !== "busy" && v.verdict !== "timeout");   // a tick only for a real verdict: busy = the grader gave up
  return v;
}
/* mirror of serve.py grade(): keep the two in step */
const PROOF_TRIES = 3;                                     // serve.py PROOF_TRIES (W107, Tony Oct 27: a proof gets 3 Checks)
const maxTries = p => p.tries ?? (p.type === "proof" ? PROOF_TRIES : p.type === "mc" && !p.grid && shown(p).length === 2 ? 1 : MAX_TRIES);   // serve.py max_tries(): 2-choice mc = ONE try (a grid: two), else two; a mode view keeps its count
const all = p => p.type === "mc" && p.pick === "all";                              // checkboxes, graded as a set (docs/design/CHOOSE-ALL.md)
const FIX_NUDGE = "All ducks almost in a row... check your math carefully.";   // serve.py FIX_NUDGE
const WRONG_MISS = "QUACK. At least one ticked row is wrong.";   // serve.py WRONG_MISS (miss default: mode.mjs NONE_MISS)
const squash = t => String(t).replace(/\s+/g, "").toLowerCase();
function unitSig(u, t) {                                  // serve.py signature()
  if (u.type === "text") { if (!squash(t)) throw 0; return squash(t); }
  if (/^\s*(dne|does not exist)\s*$/i.test(t)) return "dne";
  if (u.type === "num") t = numText(t);
  const v = u.var || "x", c = math.compile(t.replace(/ln\s*\(/gi, "log(").replace(/π/g, "pi").replace(/∞/g, "Infinity"));
  const at = x => { let r = c.evaluate({ [v]: x }); if (typeof r !== "number") r = math.number(r); if (Number.isNaN(r)) throw 0; return r; };
  return u.type === "expr" ? u.points.map(at) : at(undefined);
}
/* serve.py numtext(): 1.07x10^14, 1.07 X 10^14, 1.07×10^14, 1.07·10^14, 1.07 10^14 -> 1.07*10^14; 107 000 -> 107000 */
const numText = t => String(t).trim().replace(/(\d)\s*(?:[x×·*]\s*)?10\s*\^/gi, "$1*10^").replace(/(?<=\d) (?=\d{3}(?!\d))/g, "");
/* serve.py sigfig() / figures(): hard-mode fix boxes, the key rounded to n figures, then +-1 in the last */
const figures = u => Number.isInteger(u.sf) && u.sf > 0 ? u.sf : +((String(u.how || "").match(/(?<![≥>\d])(?<!at least )(\d+)\s*sig/i) || [])[1] || 3);   // serve.py figures(): "≥4" is the ask, not the grade
const sigfig = (a, b, n) => typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b) && b !== 0
  && (u => Math.abs(a - Math.round(b / u) * u) <= u * (1 + 1e-9))(10 ** (Math.floor(Math.log10(Math.abs(b))) - (n - 1)));
/* serve.py same() / tol_of(): relative to the key (tolerance 1b), a zero key gets the absolute ZERO window, expr points always do.
   tolOf() is the grading window only: wrong-entry matches and repeats keep u.tol ?? 1e-6 (98 and 99 are two tries), slips use SLIP_WIN */
const ZERO = 1e-9, TOL_NUM = 0.02, EXACT = 1e-4;          // slips.py ZERO / TOL_NUM / EXACT
const same = (a, b, tol, floor = 0) => Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i], tol, ZERO))
  : typeof a === "string" || typeof b === "string" || !Number.isFinite(a) || !Number.isFinite(b) ? a === b
  : Math.abs(a - b) <= Math.max(tol * Math.abs(b), b === 0 ? ZERO : floor);
const tolOf = u => u.tol ?? u.topic_tol ?? u.bank_tol ?? (u.type === "num" && !u.fixbox ? TOL_NUM : 1e-6);   // question > topic > bank (offline.js inheritTol) > default
/* right to 3 significant figures (serve.py sig3; Tony, Oct 3: the prompt asks for 4+): correctness only, never wrong-entry matching or repeats */
const sig3 = (a, b) => Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => sig3(x, b[i]))
  : typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b) && b !== 0
    && Math.abs(a - b) <= 0.5 * 10 ** (Math.floor(Math.log10(Math.abs(b))) - 2) * (1 + 1e-9);
function unitOk(u, g) {
  if (u.type === "text") return [u.answer, ...(u.accept || [])].map(squash).includes(g);
  const a = u.answer === "dne" ? "dne" : unitSig(u, u.answer);
  if (u.fixbox && !Array.isArray(g)) return same(g, a, tolOf(u)) || sigfig(g, a, figures(u));
  if (exactInt(u, a)) return same(g, a, Math.min(tolOf(u), 0.5 / Math.abs(a)));
  return same(g, a, tolOf(u)) || sig3(g, a);
}
/* serve.py exact_int(): an exact integer key (question tol <= EXACT): no 3 s.f. pass, a window under half a unit (1023 is wrong for 1024,
   9999 for 10000); 9*sqrt(3) keeps 3 s.f. */
const exactInt = (u, a) => typeof a === "number" && a !== 0 && Number.isInteger(a) && (u.tol ?? 1) <= EXACT;
function unitHit(u, t, g) {                               // re entries first, then match
  const w = u.wrong || [];
  return w.find(x => x.re && new RegExp(x.re, "i").test(t))
    || w.find(x => { try { return x.match != null && same(g, unitSig(u, x.match), u.tol ?? 1e-6); } catch { return false; } });
}
/* T19 sugar reveal (Tony, Oct 12): mirror of serve.py answer_of(). The answer of one unit, only ever handed out once the unit is shut out of tries */
const g4 = v => {                                         // Python's format(v, ".4g"), exponent as x 10^n
  if (!Number.isFinite(v)) return String(v);
  if (v === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(+v.toPrecision(4))));
  if (e < -4 || e >= 4) { const [m, x] = v.toExponential(3).split("e"); return `${+m} \u00d7 10^${+x}`; }
  return String(+v.toPrecision(4));
};
function answerOf(u) {
  if (u.type === "mc") return all(u) ? [].concat(u.correct).sort() : u.correct;
  const a = String(u.answer);
  if (a === "dne") return "does not exist";
  if (u.type !== "num") return a;
  try { return g4(unitSig(u, a)); } catch { return a; }
}
/* the hint the student sees for a reply: `spot` when record() let it through Jev's gate (r.shown), else the plain `hint`. gradeLocal's
   `spot` (slips.mjs slipSpot) passes the same gate (record() guards on r.spot) */
const hintOf = r => r.shown === "spot" && r.spot ? r.spot : r.hint;
const mockHold = () => !!window.stemMock?.on?.();             // the night-before mock (nav.js, W103b): one try, no hint, no reveal, no Cluck
function gradeLocal(key, answer) {                        // multi: { part: i, answer } grades ONE part, with its own tries and lockout
  if (key.type === "proof") return { verdict: "busy", why: "upload", triesLeft: maxTries(key) };   // W107: only Cluck's server grades a proof
  const multi = key.type === "multi", idx = answer.part;
  if (multi && !(Number.isInteger(idx) && idx >= 0 && idx < key.parts.length)) return { verdict: "invalid", triesLeft: maxTries(key) };
  const sk = multi ? `${key.code}#${idx}` : key.code, st = localState.get(sk) || { wrong: [], done: false };
  localState.set(sk, st);
  const R = o => multi ? { ...o, part: idx } : o;
  const left = () => maxTries(key) - st.wrong.length;
  const shut = o => modeOf() === "sugar" && !st.done ? { ...o, correct: answerOf(multi ? key.parts[idx] : key) } : o;   // T19: sugar only, only once shut
  if (st.done || left() <= 0) return R(shut({ verdict: "locked", triesLeft: 0 }));
  let hit = null, correct, sig;
  if (all(key)) {                                         // { choices: [ids] }; hint = first ticked distractor in shown (authored) order, else miss
    /* prove mode (key.fix): + fixes { id: text } for exactly the un-ticked, unlocked rows; a right set then grades each fix like a part */
    const ch = answer.choices, sh = shown(key), right = [].concat(key.correct), lk = sh.filter(c => c.lock).map(c => c.id), fx = answer.fixes;
    const need = key.fix && Array.isArray(ch) ? sh.filter(c => !c.lock && !ch.includes(c.id)).map(c => c.id) : [];
    if (!Array.isArray(ch) || ch.some(x => !sh.some(c => c.id === x)) || new Set(ch).size !== ch.length
        || (ch.length > 1 && ch.some(x => lk.includes(x)))
        || (key.fix && (!fx || typeof fx !== "object" || Array.isArray(fx) || Object.keys(fx).length !== need.length
            || need.some(id => typeof fx[id] !== "string" || !fx[id].trim())))) return { verdict: "invalid", triesLeft: left() };
    sig = [...ch].sort().join(",");
    correct = ch.length === right.length && ch.every(x => right.includes(x));
    const w = key.wrong || [];
    if (!correct) {
      const c = sh.find(c => ch.includes(c.id) && !right.includes(c.id) && w.some(x => x.choice === c.id));
      hit = c ? { ...w.find(x => x.choice === c.id), struck: c.id } : { error: "incomplete", hint: ch.every(x => right.includes(x)) ? key.miss : WRONG_MISS };   // no struck id: never leak which row is false
      if (modeOf() === "sugar" && ch.length && ch.every(x => right.includes(x))) hit.kept = [...ch].sort();   // sugar kept rows (serve.py): every tick right
      if (key.fix) sig = [sig, ...need.map(id => squash(fx[id]).slice(0, 200))];
    } else if (key.fix) {                                 // unreadable fix = invalid; else the first wrong fix in authored order
      const us = need.map(id => { const e = w.find(x => x.choice === id); return e && e.fix ? { id, u: { ...key.fix, ...e.fix, fixbox: true }, t: fx[id].slice(0, 200) } : null; }).filter(Boolean);
      try { for (const x of us) x.g = unitSig(x.u, x.t); } catch { return { verdict: "invalid", triesLeft: left() }; }
      sig = [sig, ...us.map(x => x.g)];
      const bad = us.find(x => { try { return !unitOk(x.u, x.g); } catch { return true; } });
      if (bad) { correct = false; hit = { ...(unitHit(bad.u, bad.t, bad.g) || { hint: FIX_NUDGE }), fixWrong: bad.id }; }
    }
  } else if (key.type === "mc") {
    sig = answer.choice;
    if (!shown(key).some(c => c.id === sig)) return { verdict: "invalid", triesLeft: left() };
    correct = sig === key.correct;
    if (!correct) hit = (key.wrong || []).find(w => w.choice === sig);
  } else {
    const u = multi ? key.parts[idx] : key, text = String(answer.answer ?? "").slice(0, 200);
    try { sig = unitSig(u, text); correct = unitOk(u, sig); }
    catch { return R({ verdict: "invalid", triesLeft: left() }); }
    if (!correct) hit = unitHit(u, text, sig);
    /* slips v2 (docs/design/HANDOFF-slips-v2.md): author wrong -> a slip of `form` (family hint, same shape as a wrong hit) -> nudge */
    if (!correct && !hit && u.type === "num" && u.form) {
      let skip;
      try { skip = [unitSig(u, String(u.answer)), ...(u.ignore_slips || []).map(s => Number(math.evaluate(String(s).replace(/\*\*/g, "^"))))]; } catch { skip = null; }
      const fam = skip && slipMatch(u.form, sig, undefined, skip);   // undefined: slips.mjs SLIP_WIN, never the grading tol (Tony D2)
      if (fam) hit = slipSpot(u.form, sig, skip, fam) || { error: fam, hint: familyHint(fam) };   // serve.py slip_hit: a k=2 pair / SLIP_TIE collide may carry `spot`
    }
  }
  if (correct) { st.done = true; return R({ verdict: "correct", triesLeft: left() }); }
  const tol = (multi ? key.parts[idx] : key).tol ?? 1e-6;
  const repeat = st.wrong.some(w => same(sig, w, tol));
  if (!repeat) st.wrong.push(sig);
  const out = { verdict: "wrong", triesLeft: left(), hint: hit && hit.hint ? hit.hint : (key.nudge || "Time to consult the duck oracle.") };
  if (hit && hit.error) out.error = hit.error;
  if (hit && hit.struck) out.struck = hit.struck;
  if (hit && hit.fixWrong) out.fixWrong = hit.fixWrong;
  if (hit && hit.kept) out.kept = hit.kept;
  if (hit && hit.collide) out.collide = hit.collide;
  if (hit && hit.spot) out.spot = hit.spot;
  if (repeat) out.repeat = true;
  return R(left() <= 0 ? shut(out) : out);
}

/* == §entry-box == */
/* ================= entry box: code bar + upload ================= */
const codeIn = $("#code"), dock = $("#dock"), mainEl = $("#main");
let mtForced = false;                                                          // phone: the split opened by itself for a proof item (isProof), not by the Open notes button
const isProof = () => !!S && S.prob.type === "proof";
const oneBox = () => !!S && /^(text|num|expr)$/.test(S.prob.type);       // a typed single-box item: the keyboard never restyles the page (Tony, Nov 8)
/* a proof item's split is for typing (Tony, Nov 8: "If unfocused, return back to the old proof screen"): on while focus is in the proof
   pane (#work: the box, Check, the ladder) or a press there is down (a tap on Check blurs the box before its click lands) */
let proofHold = false;
const proofTyping = () => proofHold || ($("#work").contains(document.activeElement) && (mtOpen || bridge.editing()));   // opens on a typing field only: a press on Skip / Check must not move the page under the finger
let swapOn = false, lostAt = 0, mtOpen = false, mtTile = "q", lastEdit = null;   // mtOpen: the phone's pad page (variant 9); lastEdit: see backInView          // Swap state (see "Swap" below)
/* the box is empty while a problem is open (its code is the placeholder); empty = Paste button, text = submit arrow */
const codeGo = $("#codeGo"), codePaste = $("#codePaste");
function syncCode() { const empty = !codeIn.value; codePaste.hidden = !empty; codeGo.hidden = empty; }
/* typing keeps the box up: clearing the message below must not hide a dock that only the message was holding open (focus would be lost) */
codeIn.addEventListener("input", () => { entryMsg(""); root.classList.add("entry-open"); syncCode(); sugShow(); });
function putCode(code) { if (code) bridge.barOpen(true); codeIn.value = code; syncCode(); sugHide(); }   // a code landing in the box: the bar shows
syncCode();
/* suggestions (suggest.mjs): the codes this browser knows (opened here before, newest first; the live bank and its list; an
   uploaded file) that contain what is typed. Banks first, then questions. The server never lists codes (docs/design/NAV.md).
   A combobox: ArrowDown / ArrowUp move, Enter opens the marked one (else the typed code), Escape closes, a tap opens. */
const sugEl = $("#codeSug");
let sugAt = -1, sugList = [];
const recent = v => {
  try { if (v === undefined) return JSON.parse(localStorage.getItem("stem-codes") || "[]"); localStorage.setItem("stem-codes", JSON.stringify(v)); } catch { /* blocked */ }
  return [];
};
const remembered = code => recent(remember(recent(), code));
function knownCodes() {
  const off = window.stemOffline, live = bank ? [bank.code, ...bank.codes] : [];
  return [...recent(), ...live, ...(off && off.codes ? off.codes() : [])];
}
/* the prefixes of those codes: a custom prefix seen on this device is "known" (a paste into any other field may take it; a dead
   link then says "not found", not "needs BANK_X") */
const knownPrefixes = () => new Set(knownCodes().filter(c => !isBank(c)).map(codes.prefixOf));
function sugShow() {
  sugList = suggest(codeIn.value, knownCodes());
  sugAt = -1;
  sugEl.innerHTML = sugList.map((c, i) => `<li role="option" id="sug${i}" aria-selected="false" data-code="${esc(c)}">${icon(isBank(c) ? "i-list" : "i-doc")}<span>${esc(c)}</span></li>`).join("");
  sugEl.hidden = !sugList.length;
  codeIn.setAttribute("aria-expanded", String(!!sugList.length));
  codeIn.removeAttribute("aria-activedescendant");
  sugFit();
}
/* the list must fit what the VISUAL viewport leaves (keyboard up): vh / vw units stay the large viewport on Android Chrome, so
   a CSS cap alone let it run past the top and over the field. Phones only; --sug-max feeds app.css .code-sug max-height. */
function sugFit() {
  const vv = window.visualViewport;
  if (sugEl.hidden || !vv || !bridge.dockMQ.matches) { root.style.removeProperty("--sug-max"); return; }
  const e = $("#entry").getBoundingClientRect(), gap = 16;
  const above = root.classList.contains("dock-bottom") && !root.classList.contains("start");
  const coding = root.classList.contains("coding");   // search mode hides the top bar + HUD: the list may rise to the top of the visual viewport
  const top = Math.max(vv.offsetTop, above && !coding ? ($(".top")?.getBoundingClientRect().bottom || 0) : 0);
  const room = above ? e.top - top - (coding ? 8 : gap) : vv.offsetTop + vv.height - e.bottom - gap;
  const cap = Math.floor(vv.height * (coding ? 1 : above ? 0.5 : 0.6));    // never more than about half the visible area: the question stays in sight above it (search mode hides it, so the list takes all the room)
  root.style.setProperty("--sug-max", Math.max(96, Math.min(cap, Math.floor(room))) + "px");
}
if (window.visualViewport) for (const ev of ["resize", "scroll"]) window.visualViewport.addEventListener(ev, () => sugFit());
addEventListener("resize", () => sugFit());
function sugHide() {
  root.style.removeProperty("--sug-max");
  sugList = []; sugAt = -1; sugEl.hidden = true; sugEl.innerHTML = "";
  codeIn.setAttribute("aria-expanded", "false"); codeIn.removeAttribute("aria-activedescendant");
}
function sugMark(i) {
  sugAt = i;
  [...sugEl.children].forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
  if (i < 0) { codeIn.removeAttribute("aria-activedescendant"); return; }
  codeIn.setAttribute("aria-activedescendant", "sug" + i);
  sugEl.children[i].scrollIntoView({ block: "nearest" });
}
function sugPick(code) { codeIn.value = code; syncCode(); sugHide(); $("#entry").requestSubmit(); }
codeIn.addEventListener("keydown", e => {
  if (e.isComposing) return;
  if (e.key === "Escape" && !sugEl.hidden) { e.preventDefault(); sugHide(); return; }
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && sugList.length) {
    e.preventDefault();
    const n = sugList.length, d = e.key === "ArrowDown" ? 1 : -1;
    sugMark(sugAt < 0 ? (d > 0 ? 0 : n - 1) : sugAt + d >= n || sugAt + d < 0 ? -1 : sugAt + d);   // past either end: back to the typed text
    return;
  }
  if (e.key === "Enter" && sugAt >= 0) { e.preventDefault(); sugPick(sugList[sugAt]); }
});
sugEl.addEventListener("pointerdown", e => e.preventDefault());   // keep the focus (and the phone keyboard) in the box
sugEl.addEventListener("click", e => { const li = e.target.closest("li[data-code]"); if (li) sugPick(li.dataset.code); });
codeIn.addEventListener("blur", () => { sugHide(); codingOff(); });
/* search mode (phones; Tony, Oct 17): while the code field has focus the page behind it (question, choices, pad, FAB) is visibility:hidden
   (app.css html.coding), so the list never sits on a peeking card. visibility keeps the layout, so nothing jumps; scrollY is restored on exit. */
let codingY = null;
function codingOn() {
  if (!bridge.dockMQ.matches || bridge.sideMQ.matches || root.classList.contains("start") || root.classList.contains("coding")) return;   // phones only: a touch tablet (iPad: pointer coarse, side by side) keeps its page
  if (root.classList.contains("ql-open")) return;   // the question list is open: it stays up with the keyboard (it hid #qlist; nav.js fit sizes it to the visual viewport)
  codingY = scrollY; root.classList.add("coding"); sugFit();
}
function codingOff() {
  if (!root.classList.contains("coding")) return;
  root.classList.remove("coding");
  if (codingY !== null && Math.abs(scrollY - codingY) > 1) scrollTo(0, codingY);
  codingY = null;
}
codeIn.addEventListener("focus", codingOn);
addEventListener("resize", () => { if (!bridge.dockMQ.matches || bridge.sideMQ.matches) codingOff(); });
/* a whole problem code pasted into any other field lands in the code box instead (not opened: the user presses the arrow) */
document.addEventListener("paste", e => {
  const t = e.target;
  if (t === codeIn || !(t instanceof HTMLElement) || !t.matches("input:not([type=file]), textarea, [contenteditable]")) return;
  const n = normalize((e.clipboardData && e.clipboardData.getData("text")) || "", knownPrefixes());   // a custom prefix only when known: "max_val" stays text
  if (!n) return;
  e.preventDefault();
  putCode(n.code); entryMsg(""); root.classList.add("entry-open"); codeIn.focus();   // a resting box (C2 / C7 / C8) comes out for it
});
codePaste.addEventListener("click", async () => {
  let n = null;
  try { n = normalize(await navigator.clipboard.readText(), codes.ANY); } catch { /* plain http or denied: paste by hand */ }
  if (!n) { codeIn.focus(); return; }
  putCode(n.code); entryMsg(""); codeGo.focus();
});
$("#entry").addEventListener("submit", e => {
  e.preventDefault();
  sugHide();
  const mp = modePrefix(codeIn.value);                                    // DIET_<code> = the original questions, SUGAR_<code> = saccharine (docs/design/EASY.md)
  if (mp) { setMode(mp.mode); codeIn.value = mp.rest; modeFlip = true; }
  const n = entry(codeIn.value);   // a bare suffix ("p2x") opens BANK_P2X
  if (!n) { entryMsg("Whoops, that's not a valid code! Try CALC1_T6B instead."); codeIn.focus(); return; }
  codeIn.blur();
  asked = true;                                                          // a valid code only: a typo is not an ask (as on main)
  const done = n.prefix === "BANK" ? openBank(n.code) : load(n.code);
  if (mp) done.then(() => { modeFlip = false; say(mp.mode === "diet" ? "Originals are on." : "Easy mode is on."); });
});
let modeFlip = false;   // the mode just changed: reopen even what is already open (its view differs)
window.stemBrainrotWanted = () => modeOf() === "sugar" && !!S && !!S.prob.wish;   // brainrot.js: sugar questions with a layer only
window.stemBrainrotWarm = () => modeOf() === "sugar" && (S ? !!S.prob.wish : !location.hash.slice(1));   // brainrot.js: may buffer off screen (start page, or a question with a layer)
window.stemHidden = c => { const o = window.stemOffline; return !!(o && o.has(c) && modeHidden(o.get(c), modeOf())); };   // nav.js: uploads
/* upload = offline.js reads ONE problems.json (every problem in it) into memory; that store also answers fetch("p/<CODE>.json").
   After a file is loaded: open the code already typed if the file has it, else the file's first problem. */
$("#upload").addEventListener("click", async () => {
  const off = window.stemOffline;
  if (!off || !off.pickFile) { entryMsg("Uh-oh! Files won't open here, sorry!"); return; }
  const r = await off.pickFile();
  if (r && r.error) entryMsg(r.error, r.tone);
});
addEventListener("DOMContentLoaded", () => {
  /* offline.js loads after this module; take over its "file loaded" event */
  if (window.stemOffline) window.stemOffline.onProblemLoaded(async p => {
    const typed = normalize(codeIn.value, codes.ANY), off = window.stemOffline;
    asked = true;
    leaveBank();                                                     // an upload is the live list now
    await load(typed && off.has(typed.code) ? typed.code : p.code);
    /* load() clears the line when it succeeds, so the upload's own line (offline.js report) is written after it, and only once */
    const r = off.report; off.report = null;
    if (r && r.text && !$("#entryMsg").textContent) entryMsg(r.text, r.tone);   // a clean upload has no text: nothing extra (Q11 = b)
  });
});

const retryLoad = $("#retryLoad");
/* == §load-shapes == */
/* grey shapes while a bank or a question loads (TQ-80C2FF, SKELETON-STAGGER). Three regions, each on and off by itself: "bar" (the top
   bar's notches; the start page has no top bar, the code box sits there), "list" (its rows, only while the list is open), "card" (question + answer
   tiles). The old page stays under the shapes, hidden, so an error brings it back as it was. Only the newest ask calls these.
   Colours, sweep and block classes are the splash's (index.html SK:css). Nothing shows for a wait under SK_WAIT ms. */
const SK_WAIT = 300;
const skOn = new Set();
let skT = 0, skCap = 0, skShown = false, skFocus = null;
const skHosts = r => r === "card" ? [$("#freeze")] : r === "list" ? ($("#qlist").hidden ? [] : [$("#qlist")])
  : (S || bank) ? [$("#pbTile")] : [];
addEventListener("drill:qlist", e => { if (e.detail.open && skShown && skOn.has("list")) requestAnimationFrame(() => skOn.has("list") && skPaint("list")); });
function skWait(regions) {                         // the newest ask: exactly these regions are still to come
  if (!root.classList.contains("ui-v7")) return;
  for (const r of [...skOn]) if (!regions.includes(r)) skDone(r);
  for (const r of regions) if (!skOn.has(r)) { skOn.add(r); if (skShown) skPaint(r); }
  if (skOn.size && !skShown && !skT) skT = setTimeout(skShow, SK_WAIT);
  if (skShown) { clearTimeout(skCap); skCap = setTimeout(() => skDone(), TIMEOUT); }   // the 8 s limit starts again with each new ask
}
function skShow() {
  skT = 0; skShown = true;
  for (const r of skOn) skPaint(r);
  say("Loading");
  skCap = setTimeout(() => skDone(), TIMEOUT);     // a load that never settles (p/ down: offline.js waits for a file) must not leave shapes up
}
function skPaint(r) {
  if (r === "card" && !S) {                        // start page: take the working layout, so the shapes sit where the card will
    root.classList.add("sk-page"); root.classList.remove("start");
    $("#freeze").hidden = false; $("#work").hidden = false;
    if (!bank && skOn.has("bar")) { $("#qnav").hidden = false; root.classList.add("qnav-on"); }   // a bank has a top bar: its row, empty (a lone question has none)
    bridge.applyMT();                              // shell.js sizes the two columns
  }
  for (const host of skHosts(r)) {
    if (!host || host.querySelector(":scope > .stem-sk")) continue;
    const rem = parseFloat(getComputedStyle(root).fontSize), a = document.activeElement;
    if (a && a !== document.body && host.contains(a)) skFocus = a;
    host.dataset.sk = r;
    const box = document.createElement("div");
    box.className = "auto-skeleton stem-sk"; box.dataset.animate = "true"; box.setAttribute("aria-hidden", "true");
    host.append(box);
    const o = box.getBoundingClientRect(), u = v => (v / rem).toFixed(3) + "rem";
    box.style.setProperty("--auto-skeleton-w", u(o.width));
    const add = (x, y, w, h, radius, tone) => {
      const k = document.createElement("div");
      k.className = "auto-skeleton__block" + (tone ? " " + tone : "");
      k.style.cssText = `left:${u(x)};top:${u(y)};width:${u(w)};height:${u(h)};border-radius:${radius};--_x:${u(x)}`;
      box.append(k);
    };
    const at = (el, tone) => { const b = el.getBoundingClientRect(); if (b.width && b.height) add(b.x - o.x, b.y - o.y, b.width, b.height, getComputedStyle(el).borderRadius, tone); };
    if (r === "bar") { const p = 0.5 * rem; add(p, p, o.width - 2 * p, o.height - 2 * p, "1rem"); }
    else if (r === "list") host.querySelectorAll("li > a, li > .qrow").forEach(e => { if (e.parentElement.querySelector(":scope > .qrow") && e.tagName === "A") return; at(e); });
    else {
      const pr = $("#problem").getBoundingClientRect(), x = pr.x - o.x, y = pr.y - o.y, w = pr.width, h = S ? pr.height : 16 * rem;
      add(x, y, w, h, "1.25rem", "sk-card");
      add(x + 1.5 * rem, y + h - 7 * rem, w * 0.55, 1.25 * rem, "0.4rem");
      add(x + 1.5 * rem, y + h - 4.5 * rem, w * 0.75, 0.75 * rem, "0.4rem");
      add(x + 1.5 * rem, y + h - 2.75 * rem, w * 0.45, 0.75 * rem, "0.4rem");
      const tiles = S ? [...$("#q").querySelectorAll(".opt, input, textarea")].filter(e => e.getBoundingClientRect().width > 4 * rem) : [];
      if (tiles.length) tiles.forEach(e => at(e));
      else { const g = 0.5 * rem, tw = (w - g) / 2, th = 4.5 * rem; for (let i = 0; i < 4; i++) add(x + (i % 2) * (tw + g), y + h + 1.5 * rem + Math.floor(i / 2) * (th + g), tw, th, "1rem"); }
    }
  }
}
function skUnpaint(r) {
  document.querySelectorAll(`[data-sk="${r}"]`).forEach(h => { h.querySelector(":scope > .stem-sk")?.remove(); delete h.dataset.sk; });
  /* start page: put back what only the shapes turned on (a bank or question that arrived keeps it) */
  if (r === "card" && root.classList.contains("sk-page")) {
    root.classList.remove("sk-page");
    if (!bank && !S) { $("#qnav").hidden = true; root.classList.remove("qnav-on"); }
    if (!S) { $("#freeze").hidden = true; $("#work").hidden = true; root.classList.add("start"); bridge.applyMT(); }
  }
}
function skDone(...regions) {                      // no argument: everything
  for (const r of regions.length ? regions : [...skOn]) if (skOn.delete(r) && skShown) skUnpaint(r);
  if (skOn.size) return;
  clearTimeout(skT); clearTimeout(skCap); skT = 0; skShown = false;
  const f = skFocus; skFocus = null;
  if (f && f.isConnected && document.activeElement === document.body) f.focus({ preventScroll: true });
}
/* == §banks == */
/* ================= practice banks (docs/design/BANK.md) =================
   BANK_XXX = a file on the server (banks/BANK_XXX.json). The server keeps the answers, this browser's progress (marks) and
   where it was in each bank (at). localStorage "stem-src" = the live list: a bank code, or "file" for an uploaded file. */
let bank = null;                         // { code, codes, get: Map code -> public problem, marks }
const src = v => { try { if (v === undefined) return localStorage.getItem("stem-src"); localStorage.setItem("stem-src", v); } catch { /* blocked */ } return null; };
window.stemBank = {
  get code() { return bank && bank.code; },
  get front() { return (bank && bank.front) || ""; },                 // the front bank's bar title (serve.py FRONT sends it), else ""
  codes: () => bank ? bank.codes.slice() : [],
  get: c => bank && bank.get.get(c),
  mark: c => (bank && bank.marks[c]) || null
};
const bankChanged = () => dispatchEvent(new CustomEvent("drill:bank"));
/* an old bank's banner (SCHEMA.md Version table: "BANK_X must be updated by 2026-11-05") at the top of the question list */
addEventListener("drill:bank", () => {
  const panel = $("#qlist"), text = bank ? bank.banner : "";
  let el = panel && panel.querySelector(".bank-banner");
  if (!panel || !text) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("p"); el.className = codes.BANNER_CLASS; el.setAttribute("role", "status"); panel.prepend(el); }
  el.textContent = text;
});
/* a re-showing (docs/design/plans/QUEUE.md, D60/D61; replaces "Redo my misses", D50): the queue (nav.js) brings a question back (a
   Redeem when it owes a miss), graded fresh in its own server namespace (serve.py grade() round) and kept in its own done record (offline.js "r:"); the
   real history and marks stay as they were. One showing at a time, per bank; localStorage, so a reload stays in it. UI: the retry tag (retryTag) + the list's faded marks (nav.js). */
const REDO = "stem-redo";
window.stemRedo = {
  get() {
    let r = null;
    try { r = JSON.parse(localStorage.getItem(REDO)); } catch { /* blocked or broken */ }
    return r && bank && r.bank === bank.code && Array.isArray(r.codes) && Number.isInteger(r.n) ? r : null;
  },
  has(code) { const r = this.get(); return !!r && r.codes.includes(code); },
  set(code, n, redeem = true) {                                          // nav.js, before it opens code; redeem = it owes a miss
    if (!bank) return;
    try { localStorage.setItem(REDO, JSON.stringify({ bank: bank.code, n, codes: [code], redeem: !!redeem })); } catch { return; }
    /* T41: drop the "r:" record only when it is an older showing's. Prev / Next back to this showing (a step through an r = 0 item
       cleared the redo key on the way) keeps its own round's work; saveDone tags the record with its round */
    const st = doneStore(), rec = st && st.doneGet(code);
    if (rec && rec.round !== n) { st.doneDrop(code); draftClear(code); }
  },
  clear() { try { localStorage.removeItem(REDO); } catch { /* blocked */ } }
};
/* the last code asked wins (the student types A, then B, and A answers last): a late answer of an older ask changes nothing, not the
   screen, not the message, not Retry. askN counts every open (bank or question), bankN the banks. */
let askN = 0, bankN = 0;
let asked = false;   // the student typed, tapped, uploaded or changed the hash since the page started: boot then loads no #CODE of its own
function leaveBank() { bankN++; src("file"); if (bank) { bank = null; bankChanged(); } }
/* code: BANK_XXX, or "last" (the server's pointer for this browser). go: open a question (at, else the first).
   quiet (boot): no message, no retry; a bank that is gone just leaves the page as it is. */
async function openBank(code, o) {
  const f = !modeFlip && forceSugarOnce(code);                            // FORCE_SUGAR_ONCE (mode.mjs): the open view is the old mode's
  if (f) modeFlip = true;
  try { return await openBankIn(code, o); } finally { if (f) modeFlip = false; }
}
async function openBankIn(code, { go = true, quiet = false } = {}) {
  retryLoad.hidden = true;
  let b = null, r = null;
  const t0 = Date.now(), path = `/b/${code}.json`, tp = traceparent();
  /* the boot restore (quiet) takes no number of its own (0 = "the student asked nothing"): any ask of theirs, before or after it starts, outranks it */
  const ask = quiet ? 0 : ++askN, mine = quiet ? 0 : ++bankN;
  /* quiet (the boot restore) still fills the list when a question was asked meanwhile; it only does not move the card (below) */
  const stale = () => mine !== bankN || (!quiet && ask !== askN);
  if (!quiet || !askN) skWait(code === "last" ? [] : go ? ["bar", "list", "card"] : ["bar", "list"]);   // "last": a new browser may have no bank at all
  try {
    r = await net(`b/${code}.json`, { headers: { traceparent: tp } });
    if (r.ok) b = await r.json(); else r.text().catch(() => {});
    if (r.status >= 500) throw r;                                         // the server broke: a failure with a code, not "not found"
  } catch (e) {
    const inc = reqInc("bank", path, t0, e === r ? { r, tp } : r ? { e, phase: "parse", tp } : { e, tp });
    if (stale()) return false;
    if (ask === askN) skDone(); else skDone("bar", "list");
    if (!quiet) {
      entryMsg(timedOut(e) ? "Loading timed out, that's on me (╥﹏╥)" : "Failed to load.", "bad", inc);   // the kaomoji: Tony #36 [[sad kaomoji]], OK'd Oct 26
      retryLoad.hidden = false; retryLoad.onclick = () => openBank(code, { go });
    }
    return false;
  }
  if (stale()) return false;
  if (!b || !b.problems.length || codes.bankNotice(b).dropped) { if (ask === askN) skDone(); else skDone("bar", "list"); }
  const nb = codes.bankNotice(b), at = { status: r && r.status, path };   // the three bank outcomes that said nothing (docs/design/BANKCHECK.md)
  if (nb.dropped) { incident("bank", "dropped", at); if (!quiet) entryMsg(nb.dropped, "warn"); return false; }   // past its sunset (SCHEMA.md Version table): the message, not "not found"
  if (!b) {   // 404: a typo is not a failure (app.js:297): one console line, no beacon. A 200 null (no last bank) is a normal answer
    if (at.status === 404) console.warn("incident " + JSON.stringify(reason("bank", "not_found", at)));
    if (!quiet) entryMsg("QUACKK, code not found."); return false;
  }
  if (!b.problems.length) { incident("bank", "empty", at); if (!quiet) entryMsg("QUACKK, code not found."); return false; }
  bank = { code: b.code, codes: b.problems.map(p => p.code), get: new Map(b.problems.map(p => [p.code, p])), marks: b.marks || {}, burstGap: b.burst_gap_s, banner: nb.banner, front: b.front || "" };
  src(b.code);
  remembered(b.code);
  bankChanged();
  skDone("bar", "list");
  if (!go || ask !== askN) return true;
  const to = bank.codes.includes(b.at) ? b.at : bank.codes.find(c => welcomeDue(bank.get.get(c)))   // resume where you were, else the welcome Q1 (once),
    || (window.stemOrder ? window.stemOrder(bank.codes) : bank.codes)[0];                            // else the queue's pick (nav.js)
  if (S && S.code === to && !modeFlip) { skDone(); putCode(""); entryMsg(""); } else await load(to);
  return true;
}
/* == §problem-state == */
/* ================= problem state ================= */
let busy = false;    // a grading request is out (MC and typed answers)
/* the wait is shown (Tony, Nov 17: "no animation denoting it is waiting"): html.grading while a request is out, 150 ms late so an
   on-device grade (instant) never flashes it. app.css "grading wait" dims the Check button and spins a ring in it. One place: setBusy. */
let busyT = 0, busyRow = null, liveEl = null, liveT = 0;
function setBusy(v, row) {   // row: a multi-part item's own part (only its Check spins, not every part's)
  busy = v; clearTimeout(busyT); busyT = 0;
  const H = document.documentElement;
  if (busyRow) busyRow.classList.remove("g-on");
  busyRow = v && row ? row : null;
  if (busyRow) busyRow.classList.add("g-on");
  /* IB-4: a live check marks its field's row (multi) or the page (single / mc) so strip.js tells a live verdict from a restore.
     The mark is removed one task later, after strip.js's MutationObserver microtask has seen the verdict; it is never a visible state. */
  if (v) { const el = row || H; if (liveEl && liveEl !== el) liveEl.removeAttribute("data-check-live"); clearTimeout(liveT); liveEl = el; el.setAttribute("data-check-live", ""); }
  else if (liveEl) { const el = liveEl; liveEl = null; liveT = setTimeout(() => el.removeAttribute("data-check-live"), 0); }
  if (v) busyT = setTimeout(() => { H.classList.add("grading"); keyBusy(); }, 150); else { H.classList.remove("grading"); keyBusy(); }
}
let S = null;        // { code, prob, start, tries, hints, triesLeft, finished, selected, box }
/* answer drafts (TQ-6E8B73): one localStorage key per question code + part, this browser only (stem-draft-<code>, stem-draft-<code>#<part>),
   7 days, last 24 kept (Cluck's ask draft style); every call swallows blocked storage. Restored on load only when there is no submitted/last
   answer and the box is open; cleared when graded final, closed/read-only, reset, or the round changes. */
const DRAFT_P = "stem-draft-", DRAFT_TTL = 7 * 864e5, DRAFT_MAX = 24;
const draftKey = (code, part) => DRAFT_P + code + (part == null ? "" : "#" + part);
const draftRound = code => { try { const r = window.stemRedo?.get?.(); return r && r.codes.includes(code) ? r.n : 0; } catch { return 0; } };
function draftGet(code, part) {
  try {
    const k = draftKey(code, part), o = JSON.parse(localStorage.getItem(k));
    if (!o) return null;
    if (typeof o.v !== "string" || typeof o.t !== "number" || Date.now() - o.t >= DRAFT_TTL || (o.r || 0) !== draftRound(code)) { localStorage.removeItem(k); return null; }
    return o.v;
  } catch { return null; }
}
function draftPut(code, part, v) {
  if (!code) return;
  try {
    const k = draftKey(code, part), now = Date.now(), text = String(v ?? "");
    if (!text) { localStorage.removeItem(k); return; }
    const rest = [];
    for (const x of Object.keys(localStorage)) {
      if (!x.startsWith(DRAFT_P) || x === k) continue;
      let o = null; try { o = JSON.parse(localStorage.getItem(x)); } catch { /* broken entry */ }
      if (!o || typeof o.t !== "number" || now - o.t >= DRAFT_TTL) localStorage.removeItem(x); else rest.push([x, o.t]);
    }
    rest.sort((a, b) => a[1] - b[1]);
    for (let i = 0; i <= rest.length - DRAFT_MAX; i++) localStorage.removeItem(rest[i][0]);
    localStorage.setItem(k, JSON.stringify({ v: text, t: now, r: draftRound(code) }));
  } catch { /* blocked or full */ }
}
function draftClear(code, part) {
  if (!code) return;
  try {
    if (part != null) { localStorage.removeItem(draftKey(code, part)); return; }
    for (const k of Object.keys(localStorage)) if (k === DRAFT_P + code || k.startsWith(DRAFT_P + code + "#")) localStorage.removeItem(k);
  } catch { /* blocked */ }
}
function draftRestore() {
  if (!S || !S.prob) return;
  const p = S.prob, code = S.code;
  if (S.finished) { draftClear(code); return; }
  const put = (inp, part) => {
    if (!inp || inp.value.trim()) return;
    const d = draftGet(code, part);
    if (d != null) { inp.value = d; inp.dispatchEvent(new Event("input", { bubbles: true })); }
  };
  if (p.type === "multi") {
    p.parts.forEach((_, i) => {
      if (S.parts?.[i]?.shut) { draftClear(code, i); return; }
      const last = S.tries.filter(t => t.part === i).pop();
      if (!last || typeof last.a !== "string") put(partEls(i).inp, i);   // a submitted/last answer wins
    });
  } else if (p.type !== "mc") {
    const last = S.tries[S.tries.length - 1];
    if (!last || typeof last.a !== "string") put($("#ans"), null);
  }
}
/* one problem source: the open bank already holds every question (the same public view the server sends), so it answers at
   once; p/CODE.json still goes out in the background (the server's resume pointer for this browser). Else the network
   (offline.js answers it for an uploaded file). docs/design/NAV.md */
async function getProblem(code) {
  const p = !modeFlip && bank && bank.get.get(code);                      // a mode flip: the bank in memory is the old mode's view
  if (p) { net(`p/${code}.json`, { headers: { traceparent: traceparent() } }).then(r => r.text()).catch(() => {}); return structuredClone(p); }   // a copy, like a fresh fetch
  const t0 = Date.now(), path = `/p/${code}.json`, tp = traceparent();
  let r;
  try { r = await net(`p/${code}.json`, { headers: { traceparent: tp } }); if (r.ok) return await r.json(); }
  catch (e) { e.inc = reqInc("problem", path, t0, r ? { e, phase: "parse", q: code, tp } : { e, q: code, tp }); throw e; }
  r.text().catch(() => {});   // drain the 404 body so the request completes
  const e = new Error("not found"); e.status = r.status;
  if (r.status !== 404) e.inc = reqInc("problem", path, t0, { r, q: code, tp });
  throw e;
}
/* a 404 on a code: a custom prefix this device has never seen names its bank ("BEAR_QAA needs BANK_BEAR", a shared link on a
   fresh device); a prefix it knows (a bank with it is open or uploaded) or a built-in one is a typo: "not found" */
const deadCode = code => {
  const pre = codes.prefixOf(code);
  return codes.isCustomPrefix(pre) && !knownPrefixes().has(pre) ? codes.needsBank(code) : "QUACKK, code not found.";
};
let failT = null;
async function load(code) {
  if (!codes.isCode(code)) { note(`Quack, can't open ${code}.`); return; }   // T16: said, not silent
  if (failT) { failT.until = 1; failT = null; if (document.querySelector(".stoast.on.stoast-c-load")) window.stemToast.hide(true); }
  let prob;
  const ask = ++askN;
  skWait(["card"]);
  retryLoad.hidden = true;
  const f = !modeFlip && forceSugarOnce(code);                            // a question of a forced bank, opened directly
  if (f) modeFlip = true;
  try {
    try { prob = await getProblem(code); } finally { if (f) modeFlip = false; }
    if (ask !== askN) return;
    if (window.stemOffline && window.stemOffline.has(code)) {             // an upload: the server's mode rules, applied here
      if (modeHidden(prob, modeOf())) { skDone(); entryMsg(`Can't open ${code} here.`); return; }
      prob = modeView(prob, modeOf());
    }
  }
  catch (e) {
    if (ask !== askN) return;                                               // an older load failed late: the newer one owns the screen
    skDone();
    entryMsg(e.status === 404 ? deadCode(code) : timedOut(e) ? "Loading timed out, that's on me (╥﹏╥)" : "Failed to load.", "bad", e.status === 404 ? null : e.inc);   // the kaomoji: Tony #36 [[sad kaomoji]], OK'd Oct 26
    if (e.status !== 404) { retryLoad.hidden = false; retryLoad.onclick = () => load(code); }
    if (e.status !== 404 && S && S.prob) window.stemToast?.show?.(failT = { cls: "load", row: true, duck: "late", text: timedOut(e) ? "Loading timed out." : "Failed to load.", bar: false, ms: 8000, until: Date.now() + 9000, clear: ".nx", action: { label: "Retry", run: () => load(code) }, at: () => $("#q") });   // a question is open: the line above sits in the closed list
    return;
  }
  const wl = welcomeDue(prob) ? await welcomeLadder(code) : null;         // the welcome Q1: its ladder (none: the item as a normal question)
  if (ask !== askN) return;
  entryMsg("");
  putCode(""); codeIn.placeholder = code;   // the open problem's code is the placeholder
  remembered(code);
  if (location.hash !== "#" + code) history.replaceState(history.state && history.state.stemD != null ? { stemD: history.state.stemD } : null, "", "#" + code);   // keeps the in-app depth (nav.js iOS Back)
  if (!S || S.code !== code) bridge.barOpen(false);                        // another problem opened: the bar goes back to its strip
  if (!S || S.code !== code) bridge.wishReset();                                  // a new question: Cluck's wish stops
  skDone();
  $("#rpHost")?.remove();                                                  // the last question's repair ladder
  waitLeave();
  S = { code, prob, start: Date.now(), tries: [], hints: [], triesLeft: maxTries(prob), finished: false, selected: null, box: null, wl };
  bridge.qSeen(code);                                                             // B7: the first questions this session get Cluck's prefetch
  root.classList.remove("start");   // leave the start page now: html.start hides main, so figures drawn under it measure 0 wide
  const rec =doneStore() ? doneStore().doneGet(code) : null;
  if (rec && off()) seedLocal(code, rec, prob);
  render();
  window.stemT?.("q_open", { code, bank: bank ? bank.code : null, type: prob.type, mode: modeOf(), tries: maxTries(prob) });   // telemetry (docs/design/plans/TELEMETRY.md)
  if (rec) paint(rec);
  draftRestore();
  window.stemLockHelp?.resume(code);   // LOCK-HELP: a stored lock offer for this item shows again after a reload / when the student returns
  if (!off()) syncServer(S);
  dispatchEvent(new CustomEvent("drill:problem", { detail: { code } }));   // nav.js (docs/design/NAV.md)
  if (S.finished && !$("#q .nx")) { painting = true; try { cueNext(); } finally { painting = false; } }   // first load: the list came on after paint(), so a restored closed question gets its still Next now (T17b-1)
  $("#codeChipTx").textContent = code; root.classList.remove("entry-open");    // C7: the box rests as a label again
  bridge.rwSync();
  retryTag();   // after rwSync: the redo line's sugar gate (rewardOn) reads the synced state
  twistToast();
  bridge.origRender();
  bridge.padRule();
  window.stemBrainrot?.sync();
}

function render() {
  const { prob, code } = S;
  document.title = code;
  $("#freeze").hidden = false; $("#work").hidden = false;
  $("#freeze").classList.remove("open");
  $("#pcode").textContent = code;
  const blocks = $("#blocks"); blocks.innerHTML = "";
  /* the card's bold lead is the question's title, the one the list shows ("Practice Exam 2, Question 13"), not the tip (owner, Oct 6:
     the tip read as a give-away). Sugar only, like the tip was; prob.tip stays on the problem, unshown */
  const lead = modeOf() === "sugar" ? cardTitle(prob.title, code) : "";   // titles.mjs: a slug or no title = no big title, the card's normal no-title layout
  if (lead) { const t = document.createElement("p"); t.className = "ptitle"; t.innerHTML = md(lead, true); blocks.append(t); }   // TITLE-MATH (Tony Nov 16): $..$ in a title renders (was raw text)
  if (prob.twist === true && !root.classList.contains("ui-v7")) twistChip(blocks);   // ui-v7: no chip, the row toast announces it (twistToast)                             // W133: a twist item's "Twist" chip, left of the title (none: nothing at all)
  const C = snackChg();
  if (C?.pairs.length) {
    const c = document.createElement("p"); c.className = "chg-chip";
    c.textContent = "Changed: " + C.pairs.map(x => `${x.from} → ${x.to}${x.unit ? (x.unit === "°" ? "" : " ") + x.unit : ""}`).join(" · ");
    blocks.append(c);
  }
  for (const [i, b] of prob.body.entries()) {
    if (b.type === "text") { const d = document.createElement("div"); d.className = "md"; d.innerHTML = md(C ? C.snack[i] : b.md); blocks.append(d); }
    else if (b.type === "graph") {
      const f = document.createElement("div"); f.className = "fig"; f.setAttribute("role", "img"); f.setAttribute("aria-label", b.alt || "figure");
      f._block = b; blocks.append(f);
    }
  }
  if (typeof prob.ask === "string" && prob.ask.trim()) { const d = document.createElement("div"); d.className = "md qask"; d.innerHTML = md(prob.ask); blocks.append(d); }   // ASK (SCHEMA.md `ask`): the question, its own block after the setup; qcard.js shows it as the lead and never promotes a setup sentence
  wideBoxes(blocks); texTables(blocks);
  drawFigures();
  proofHome();
  renderQuestion();
  $("#fb").innerHTML = "";
  bridge.mountBox();
  window.CalcCoach?.onItem(bank && bank.code);                                   // Calc chip, cram strip + toast on BANK_P3X (calc-coach.js)
  $("#freezeIn").scrollTop = 0;
  scrollTo({ top: 0 });
  $("#pstripCode").textContent = code;
  lastEdit = null; bridge.padPeekText();
  bridge.applyMT();
  if (isProof()) bridge.layoutDock();                                                    // the split opened by itself: the dock steps away as it does for the pad page
  bridge.layoutFreeze();
}
/* Proof items (Tony, Nov 4: "NO NESTED BOX. NO."): the proof box takes the notes pad's place in the multitask split (docs/design/MULTITASK.md
   Pick 9 + stage 2). #q (the how line, the box, the chips, the reference proof) and #fb (the verdict) live in #work, the pad's pane; the
   notes pad (#xb) is not shown. Any other item: both go back into the question card. Same #sash, same anchors (applyMT). */
function proofHome() {
  const on = isProof() && !bridge.sideMQ.matches, fi = $("#freezeIn"), w = $("#work");   // PROOF-UNDER (Tony Nov 16, supersedes Nov 4 on wide screens): side by side, the proof box sits right under the question card; the split (pad's place) is phone-only
  if (on && !w.contains($("#q"))) w.append($("#q"), $("#fb"));
  else if (!on && !fi.contains($("#q"))) fi.append($("#q"), $("#fb"));
  root.classList.toggle("proof-split", on);
}
matchMedia("(min-width: 720px)").addEventListener("change", () => { if (S) { proofHome(); bridge.applyMT?.(); } });   // same breakpoint as shell.js sideMQ (bridge may not be ready at load)   // crossing the side breakpoint moves the proof box home
/* == §twist-chip == */
/* ---------- the Twist chip + its one-time toast (W133, todo 133; copy LOCKED, Tony Oct 29, verbatim) ----------
   An item with `twist: true` (SCHEMA.md) gets a small "Twist" chip in the card's header, left of the title (the title row when sugar
   shows one, else a header row of its own). A tap opens a note popover (popover.js, docs/design/POPOVER.md) with TWIST_POP. The first twist
   on this device also gets the short toast (toast.js: no bar, one action): TWIST_TOAST + "What is that?", which opens the chip's popover.
   Once per device: localStorage TWIST_KEY, set when the toast is on screen (blocked storage: no toast, never a toast every time).
   The toast keeps off the answer area (#q: the box, the ladder, the choices) and Next, tap or no tap. No twist: no chip, no row, no toast.
   Phone (ui-v7 row toast, toast.js desk()): the title alone, so its 150 ms/char life stays ~2.7 s; a tap in #q or a scroll over 8 px yields the float. */
const TWIST_TOAST = "You found a twist.", TWIST_ACT = "What is that?", TWIST_SUB = "One detail differs from the exam question.";
const TWIST_POP = "You’ll see twists often. These twists change one detail from real exam questions, which will improve retention.";
const TWIST_KEY = "stem-twist-seen";
let twistAsked = false;                                                    // queued once per page load (a re-load of the same code never queues a second)
/* the chip's own glyph (W139, Tony Oct 31): three drawn variants, 16px, strokes in currentColor; a swap = change TWIST_ICON's key.
   A: a ribbon turning over once. B: an arrow bending back on itself. C: a twisted pair */
const TWIST_SVG = {
  A: '<path d="M1.5 4.5h3c3.5 0 3.5 7 7 7h3M1.5 11.5h3c3.5 0 3.5-7 7-7h3"/>',
  B: '<path d="M4 13.5V7.5a4 4 0 0 1 8 0v3.5"/><path d="M9.5 8.5 12 11l2.5-2.5"/>',
  C: '<path d="M1.5 8c1.6-4.3 4.9-4.3 6.5 0s4.9 4.3 6.5 0M1.5 8c1.6 4.3 4.9 4.3 6.5 0s4.9-4.3 6.5 0"/>',
};
const TWIST_ICON = TWIST_SVG.A;
function twistChip(blocks) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "qtag twist-chip"; b.id = "twistChip";
  b.innerHTML = `<svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TWIST_ICON}</svg><span>Twist</span>`;
  b.addEventListener("click", () => twistPop(b, true));
  let row = blocks.querySelector(".ptitle");
  if (!row) { row = document.createElement("p"); row.className = "ptitle twist-row"; blocks.append(row); }
  row.prepend(b);
}
function twistPop(b, toggle) {
  const o = { variant: "note", label: "What is a twist?", build: el => { const p = document.createElement("p"); p.textContent = TWIST_POP; el.append(p); } };
  return toggle ? Pop.toggle(b, o) : Pop.open(b, o);
}
function twistToast() {
  const T = window.stemToast, code = S && S.code;
  if (T && S && S.prob.twist === true && root.classList.contains("ui-v7")) {   // ui-v7: no chip; the duck "twist" row toast announces every twist question, once per show (open, never a re-render)
    const o = { row: true, duck: "twist", text: TWIST_TOAST, bar: false, ms: 6000, until: Date.now() + 15000, clear: "#q, .nx",
      at: () => S && S.code === code ? ($("#fb")?.textContent.trim() ? $("#fb") : $("#q")) : null };
    if (T.desk && T.desk()) o.sub = TWIST_SUB;   // PHONE-TOAST-FLOAT: the phone's row toast is the title alone (18 chars -> 2.7 s); the desk keeps the sub
    T.show(o);
    return;
  }
  if (!T || !S || S.prob.twist !== true || twistAsked) return;
  try { if (localStorage.getItem(TWIST_KEY)) return; } catch { return; }
  twistAsked = true;
  T.show({ text: TWIST_TOAST, bar: false, ms: 6000, until: Date.now() + 15000, clear: "#q, .nx",
    at: () => S && S.code === code ? ($("#fb")?.textContent.trim() ? $("#fb") : $("#q")) : null,
    onshow: () => { try { localStorage.setItem(TWIST_KEY, "1"); } catch { /* shown, not kept */ } },
    action: { label: TWIST_ACT, run: () => { const b = $("#twistChip"); if (!b || S.code !== code) return; b.scrollIntoView({ block: "nearest" }); twistPop(b, false); } } });
}
/* a snack in sugar: what it changed from its original (chg.mjs), once per problem; else null */
function snackChg() {
  const p = S && S.prob, o = p && p.original;
  if (modeOf() !== "sugar" || !p.snack || !o || !Array.isArray(o.body)) return null;
  return p._chg ??= changes(p.body, o.body);
}
function drawFigures() {
  document.querySelectorAll("#blocks .fig").forEach(f => { try { Graph.render(f, f._block); } catch (e) { console.error(e); f.textContent = f._block.alt || ""; f.classList.add("fig-off"); } });
}

/* == §welcome-q1 == */
/* ---------- the welcome Q1 (todo 119; brain design-round-66 DESIGN-v3 §2, TONY-DECISIONS #5) ----------
   A bank's `welcome: true` item opens first on a fresh device, once per bank and device: welcome.js (repair.js's welcome variant; its
   ladder from GET /repair/<code>, served for this item before any try) takes the answer box's place, the question stays above it.
   Done: welcome_done (telemetry) + stem-welcome-<bank>, then its Next goes on to the queue (the cue's Next). Not for a returner
   (stem-noob-<bank>: nav.js sets it at the first answer), nor with no ladder (offline, an error): then it is a normal question. */
let forceWelcome = false;                                                         // set by the boot redirect, cleared when the welcome is done (this page load only)
const wlKey = () => "stem-welcome-" + bank.code;
const wlPosKey = code => "stem-welcome-pos-" + code;
const wlDoneKey = code => "stem-welcome-done-" + code;
const wlPosLoad = code => { try { const o = JSON.parse(localStorage.getItem(wlPosKey(code)) || "null"); return o && Array.isArray(o.steps) ? o : null; } catch { return null; } };
const wlPosSave = (code, o) => { try { localStorage.setItem(wlPosKey(code), JSON.stringify(o)); } catch { /* blocked */ } };
function welcomeDue(p) {
  if (!bank || !p || p.welcome !== true || !bank.codes.includes(p.code) || !window.Welcome) return false;
  if (forceWelcome) return true;                                                  // the cram-window redirect (welcome-first.js): even an established user sees the welcome once
  try { return !localStorage.getItem(wlKey()) && !localStorage.getItem("stem-noob-" + bank.code); } catch { return false; }
}
async function welcomeLadder(code) {
  try { const r = await net(`repair/${code}`, { headers: { traceparent: traceparent() } }); return r.ok ? await r.json() : null; } catch { return null; }
}
function welcomeQ(q) {
  fcardGlassOff();
  $("#fcard")?.remove();                                                         // the Key formulas card would answer its sheet step
  const mine = S, code = S.code, saved = wlPosLoad(code);
  const grade = (value, n) => net(`repair/${code}/check`, { method: "POST", headers: { "content-type": "application/json", traceparent: traceparent() },
    credentials: "same-origin", body: JSON.stringify({ value, n }) }).then(r => r.ok ? r.json() : null, () => null);   // no answer: a hint, never a dead tap
  let w = null;
  const finishWelcome = d => {
    if (S !== mine) return;
    forceWelcome = false;
    window.stemToast?.clear();                                                    // the reward start line queued before Q1 is stale once Q1 is done; it would land on the freed foot after the answer row's key goes, one 8px slide outside the card (desk-layout 4_answer)
    try { localStorage.setItem(wlKey(), "1"); localStorage.setItem(wlDoneKey(code), "1"); localStorage.removeItem(wlPosKey(code)); } catch { /* blocked: it shows again next visit */ }
    S.wl = null;
    window.stemCluckBtn?.sync();
    window.stemT?.("welcome_done", { code, bank: bank && bank.code, why_ok: !!d.why_ok, final_wrong: !!d.final_wrong });
    if (d.final_wrong) {                                                          // V3: end the welcome, unlock Cluck, leave the question answerable (not solved, grading untouched)
      S.finished = false;
      const dead = w; w = null;
      try { dead?.destroy?.(); } catch { /* already gone */ }
      renderQuestion();
      bridge.layoutFreeze?.();
      window.stemCluckBtn?.sync();
      return;
    }
    S.finished = true;
    if (!$("#qnav").hidden) { const nx = nextBtn(); w.el.append(nx); nx.focus({ preventScroll: true }); }
  };
  w = Welcome.mount(q, { ...S.prob, repair: S.wl }, { sheet: S.wl.sheet, grade, saved,
    onState: d => { if (S === mine && S.wl) wlPosSave(code, d); },
    on: (name, d) => { if (name === "welcome_done") finishWelcome(d); } });
  window.CalcCoach?.welcomeCard(q);                                              // Calc Coach's welcome entry (calc-coach.js): app chrome under the ladder, never a reply
}

/* == §repair-ladder == */
/* ---------- the repair ladder after a miss (brain design-round-66 DESIGN-v3 §3, T8; Tony Nov 3) ----------
   Every graded wrong try on an item with `repair` draws its ladder (repair.js, variant "repair") under the verdict: GET /repair/<code>
   is sent only after the /check that recorded the miss (403 before it), 404 = no ladder = nothing changes. Not on the welcome item or in
   the mock. The same slip family on the next miss keeps the element (a step is never reset); another family redraws. The answer box,
   the tries and Cluck (the tray, Ask Cluck) are untouched: this is no Cluck entry. The ladder replaces the #fb miss hint card
   (feedback drops it when ladderDue); a miss with no ladder keeps the hint card. */
function rpUnmount() {                                                          // the brown repair box goes: Cluck's close, a right main answer
  if (S?.rp) { S.rp.m?.destroy(); S.rp = null; }
  $("#rpHost")?.remove(); $("#rpGone")?.remove();
}
/* will this miss mount a ladder? The one rule repairAfterMiss acts on; feedback reads it too, to drop the #fb miss hint card
   (the ladder replaces it). A miss with no ladder keeps the hint card as before. */
function ladderDue(r) {
  if (!S || S.wl || mockHold() || !window.Repair) return false;
  if (r?.repair && r.repair.gen === true && S.prob.type === "proof") return Array.isArray(r.repair.steps) && r.repair.steps.length > 0;   // the generated proof ladder ships its steps in the reply (genLadder)
  return !!S.prob.has_repair && S.prob.type !== "proof";                       // has_repair (public()): no ladder = no request
}
function repairAfterMiss(r) {
  if (!ladderDue(r)) return;
  if (r.repair && r.repair.gen === true && S.prob.type === "proof") return genLadder(r.repair);   // the server's generated proof ladder (PR3): steps in the reply, no GET
  const mine = S, code = S.code, fam = r.error || "";
  if (mine.rp && mine.rp.fam === fam) return;                                    // same family: the ladder stays as the student left it
  const host = (() => { let h = $("#rpHost"); if (!h) { h = document.createElement("div"); h.id = "rpHost"; $("#fb").after(h); } return h; })();
  mine.rp?.m?.destroy();                                                          // another family: the old ladder goes first
  const tok = mine.rp = { fam };                                                  // a slower fetch of an earlier miss must not land over this one
  net(`repair/${code}`, { headers: { traceparent: traceparent() } }).then(x => x.ok ? x.json() : null, () => null).then(rp => {
    if (S !== mine || mine.rp !== tok) return;
    if (!rp || !rp.steps) { mine.rp = null; return; }
    const grade = (value, n) => net(`repair/${code}/check`, { method: "POST", headers: { "content-type": "application/json", traceparent: traceparent() },
      credentials: "same-origin", body: JSON.stringify({ value, n }) }).then(x => x.ok ? x.json() : null, () => null);
    mine.rp.m = Repair.mount(host, { ...mine.prob, repair: rp }, { variant: "repair", error: fam || null, sheet: rp.sheet, grade, on: (name, d) => { if (name === "repair_answer") repairPick(mine, d); else if (name === "repair_skip") repairSkip(mine); } });
  });
}

/* The generated proof ladder (STEM_PROOF_LADDER=1; serve.py proof_grade): a wrong proof's /check reply carries repair {gen: true, att, steps}, steps
   with no `ok` (the keys stay on the server, 1 h). Each wrong Check brings a fresh set (new att): the old one goes. Steps grade through
   POST /repair/<code>/check {value, step, att} -> {ok}; 404 = the keys expired: one line, the ladder unmounts. Without gen:true (flag off, an authored
   proof) this is never reached and a proof miss draws nothing, as before. */
function genLadder(rp) {
  if (S.wl || mockHold() || !window.Repair || !Array.isArray(rp.steps) || !rp.steps.length) return;
  const mine = S, code = S.code, att = rp.att;
  rpUnmount();
  const host = document.createElement("div"); host.id = "rpHost"; $("#fb").after(host);
  const grade = (value, n, step) => net(`repair/${code}/check`, { method: "POST", headers: { "content-type": "application/json", traceparent: traceparent() },
    credentials: "same-origin", body: JSON.stringify({ value, step, att }) }).then(x => x.ok ? x.json() : x.status === 404 ? { expired: true } : null, () => null);
  mine.rp = { fam: "", gen: true };
  mine.rp.m = Repair.mount(host, { type: "proof", repair: { steps: rp.steps } }, { variant: "repair", gen: true, grade, on: name => {
    if (name === "repair_skip") repairSkip(mine);
    else if (name === "repair_expired" && S === mine) {                           // the keys are gone: say so, once, where the ladder was
      rpUnmount();
      const p = document.createElement("p"); p.id = "rpGone"; p.className = "rp-line"; p.textContent = "These steps expired. Check for new ones.";
      $("#fb").after(p);
    }
  } });
}

/* "Skip for now" (repair.js repair_skip): the brown box goes and the focus goes back to the answer box; preventScroll keeps the page where it is */
function repairSkip(mine) {
  if (S !== mine) return;
  rpUnmount();
  const t = $("#q #ans") || $("#q textarea, #q input:not([disabled])") || $("#q .opt:not(.disabled):not([disabled])");
  try { t?.focus({ preventScroll: true }); } catch { /* not focusable */ }
}

/* the ladder's "Final answer" chip, graded right (repair.js repair_answer): the main box takes the same option and checks it, so one tap is not two.
   The option whose shown value equals the chip's value (its id only if the words differ in markup); none matches = nothing happens */
function repairPick(mine, d) {
  if (S !== mine || S.finished || busy || S.prob.type !== "mc" || all(S.prob)) return;
  const plain = t => String(t ?? "").replace(/[$\s]+/g, "").toLowerCase();
  const o = opts().find(x => !x.disabled && plain(x.querySelector(".txt")?.textContent) === plain(d.md)) || opts().find(x => !x.disabled && x.dataset.id === d.value);
  if (!o) return;
  select(o); submitMC();
}

/* == §mc-arrow == */
/* KEY-MOVED hint (Tony, Nov 27; PR #769 moved the MC answer key from the tile to .chk #mcGo): once per browser, on an MC item under ui-v7,
   the plain row toast (stemToast.show, the same queue + placement as the twist toast). The flag is set when it first shows, so a reload never repeats it. */
const KEY_MOVED = "stem-key-moved-1", KEY_MOVED_TEXT = "Looking for the key?", KEY_MOVED_SUB = "It's at the bottom right now.";
const KEY_RING_MS = 1800;   // two .9 s pulses (toast.css key-hint-pulse); reduced motion holds the ring the same time
function keyRing(on) {   // the focus ring on #mcGo; removing the class leaves a really focused key to the normal :focus-visible ring
  const k = $("#mcGo"); if (!k) return;
  clearTimeout(keyRing.t); k.classList.toggle("key-hint", on);
  if (on) keyRing.t = setTimeout(() => keyRing(false), KEY_RING_MS);
}
/* C1 key placement (bento.js owns data-key + layout; app.js moves .chk.key-slot; CSS keys on it):
   below = after .choices in #q; tile = last child of .choices; beside = last child of the picked/wrong .ch.key-host
   (idle = after .choices, hidden by CSS; deselect fades .chk.key-leaving inside the old host for 200 ms, then returns it).
   Never changes #mcGo/.nx or their state (and never strips class "send" from #mcGo). */
let keyLeaveT = 0, keyLeaveChk = null;
function cancelKeyLeave() { clearTimeout(keyLeaveT); keyLeaveT = 0; keyLeaveChk = null; }
function placeKey() {
  const q = $("#q"); if (!q) return;
  const g = q.querySelector(".choices"), chk = q.querySelector(".chk");
  if (!g || !chk) { cancelKeyLeave(); return; }
  if (keyLeaveChk && keyLeaveChk !== chk) cancelKeyLeave();
  const clearHost = keep => { q.querySelectorAll(".ch.key-host").forEach(c => { if (c !== keep) c.classList.remove("key-host"); }); };
  const afterG = () => { if (chk.parentElement !== q || g.nextElementSibling !== chk) g.after(chk); };
  const settle = () => { cancelKeyLeave(); chk.classList.remove("key-leaving"); };
  if (!S || S.prob.type !== "mc" || !root.classList.contains("ui-v7")) { settle(); clearHost(null); afterG(); return; }
  if (all(S.prob) || g.classList.contains("all")) g.dataset.key = "below";
  const mode = g.dataset.key || "below";
  chk.classList.add("key-slot");
  if (mode === "below") { settle(); clearHost(null); afterG(); return; }
  const cl = chk.querySelector(".cluck");   // a below-row hint never rides into a 4rem key slot
  if (cl) { const fb = $("#fb"); if (fb) fb.appendChild(cl); else cl.remove(); }
  if (mode === "tile") {
    settle(); clearHost(null);
    if (chk.parentElement !== g || g.lastElementChild !== chk) g.appendChild(chk);
    return;
  }
  const chs = [...q.querySelectorAll(".ch")];
  const byId = id => id == null ? null : chs.find(c => c.dataset.id === String(id)) || null;
  let host = byId(S.selected);
  if (!host) { const t = S.tries && S.tries.length ? S.tries[S.tries.length - 1] : null; host = t ? byId(t.c) : null; }
  if (!host) host = chs.find(c => c.querySelector('.opt[aria-checked="true"], .opt.wrong, .opt.right')) || null;
  if (host) {
    settle();
    clearHost(host);
    host.classList.add("key-host");
    const opt = host.querySelector(".opt");
    if (opt && host.firstElementChild !== opt) host.insertBefore(opt, host.firstElementChild);
    if (chk.parentElement !== host || host.lastElementChild !== chk) host.appendChild(chk);
    return;
  }
  clearHost(null);   // idle: the old host expands back at once; the key fades in place, then moves after .choices
  const old = chk.parentElement && chk.parentElement.classList.contains("ch") && chk.parentElement.closest(".choices") === g ? chk.parentElement : null;
  if (old) {
    if (keyLeaveT && keyLeaveChk === chk && chk.classList.contains("key-leaving")) return;
    cancelKeyLeave();
    chk.classList.add("key-leaving");
    keyLeaveChk = chk;
    keyLeaveT = setTimeout(() => {
      keyLeaveT = 0; keyLeaveChk = null;
      if (!chk.isConnected || chk.closest("#q") !== q || q.querySelector(".choices") !== g) { chk.classList.remove("key-leaving"); return; }
      if (chk.parentElement !== old || g.querySelector(".ch.key-host") || old.classList.contains("key-host")) return;
      if (!S || S.prob.type !== "mc" || !root.classList.contains("ui-v7") || (g.dataset.key || "below") !== "beside") { chk.classList.remove("key-leaving"); return; }
      chk.classList.remove("key-leaving");
      g.after(chk);
    }, 200);
  } else { settle(); afterG(); }
}
window.stemKeyPlace = placeKey;
document.addEventListener("drill:keylayout", placeKey);
if (window.MutationObserver) {
  let v7 = root.classList.contains("ui-v7");
  new MutationObserver(() => { const now = root.classList.contains("ui-v7"); if (now !== v7) { v7 = now; placeKey(); } }).observe(root, { attributes: true, attributeFilter: ["class"] });
}
let keyMovedQ = 0;   // until-stamp of a queued, not-yet-shown hint: a re-render never queues it twice (a dropped one frees itself)
function keyMovedHint() {
  const T = window.stemToast;
  if (!root.classList.contains("ui-v7") || !T?.show || S.wl || Date.now() < keyMovedQ) return;
  try { if (localStorage.getItem(KEY_MOVED)) return; } catch (e) { return; }
  const code = S && S.code; keyMovedQ = Date.now() + 15000;
  T.show({ row: true, text: KEY_MOVED_TEXT, sub: KEY_MOVED_SUB, bar: false, ms: 6000, until: Date.now() + 15000, clear: "#q, .nx",
    at: () => S && S.code === code && $("#q > .choices")?.dataset.key === "below" ? $("#q") : null,   // C1: beside / tile keys are not at the bottom right
    onend: () => keyRing(false),
    onshow: () => { keyMovedQ = 0; keyRing(true); try { localStorage.setItem(KEY_MOVED, "1"); } catch (e) { /* private window: shows again next visit */ } } });
}
/* ---------- MC: one arrow, flush inside the selected choice ---------- */
const LETTERS = "ABCDEFG";
function renderQuestion() {
  const q = $("#q"), p = S.prob;
  cancelKeyLeave();   // a new problem never inherits the last one's pending key fade-out timer
  q.classList.remove("closed", "solved");
  $("#freezeIn").classList.toggle("boxed", p.type === "multi");      // multi: question + boxes in one box (Tony's sketch)
  if (S.wl) return welcomeQ(q);
  if (p.type === "mc") {
    const list = off() && p.shuffle !== false ? shuffled(shown(p), localSeed() + ":" + p.code) : shown(p);   // server problems arrive shuffled
    const many = all(p);       // pick all: square check badge + the letter beside it, one Check button under the list (CHOOSE-ALL.md §4)
    q.innerHTML = `${howLine(p)}<div class="choices${many ? " all" : ""}" data-cs="${p.choice_style === "math" ? "math" : "text"}" data-key="below" ${many ? (howLine(p) ? 'role="group" aria-labelledby="how"' : 'role="group" aria-label="Choices"') : 'role="radiogroup" aria-label="Choices"'}>${list.map((c, i) => `
      <div class="ch" data-id="${esc(c.id)}">
        <button type="button" class="opt" role="${many ? "checkbox" : "radio"}" aria-checked="false" tabindex="${i ? -1 : 0}" data-id="${esc(c.id)}" data-l="${LETTERS[i]}"${c.lock ? " data-lock" : ""}>
          ${many ? `<span class="badge" aria-hidden="true">${icon("i-ok")}</span><span class="lt" aria-hidden="true">${LETTERS[i]}</span>`
            : `<span class="badge" aria-hidden="true">${LETTERS[i]}</span>`}<span class="txt">${md(c.md, true, true)}</span>
        </button>
        ${!many && !root.classList.contains("ui-v7") ? `<button type="button" class="btn btn-go send" aria-label="Check ${LETTERS[i]}" hidden>${icon("i-go")}${IB1_GO}</button>` : ""}
        ${p.fix && many && !c.lock ? `<p class="fix-how" id="fh${i}" hidden>${esc(p.fix.how || "Enter your answers here...")}</p><div class="ff fix" hidden><input class="ans" type="text" aria-label="Right answer for ${LETTERS[i]}" ${INPUT_ATTRS}
          data-how="${esc(p.fix.how || "Enter your answers here...")}" placeholder="${esc(p.fix.how || "Enter your answers here...")}"></div>` : ""}
      </div>`).join("")}</div>${many || root.classList.contains("ui-v7") ? `<div class="chk key-slot"><button type="button" class="btn btn-go send" id="mcGo" aria-label="Check" disabled>${icon("i-go")}${IB1_GO}</button></div>` : ""}`;
    /* C1 key layout class contract (bento.js owns data-key, app.js moves .chk.key-slot; CSS keys on it):
       .choices[data-key="beside"] -> .chk.key-slot sits in the picked/wrong .ch.key-host (grid col 2; idle = after .choices, hidden);
       .choices[data-key="tile"]   -> .chk.key-slot is the last flex/grid item of .choices (4rem tile, dim until pick);
       .choices[data-key="below"]  -> .chk.key-slot stays after .choices (pick-all / narrow text 2-col).
       #mcGo and .nx never gain new ids/classes; .chk stays their parent so toast.css + verdict-v7.css key rules keep matching. */
    q.querySelectorAll(".opt").forEach(o => o.setAttribute("aria-label", `${o.dataset.l}: ${o.querySelector(".txt").textContent.trim()}`));
    wireMC(q);
    if (all(p)) syncTicks();                                               // nothing ticked can already be checked (prove mode: not yet)
    fitChoices();
    window.stemBento?.now?.();
    placeKey();
    keyMovedHint();
  } else if (p.type === "multi") {
    /* one row per part: "a)", its sub-question (if it has one), its own box with its own arrow inside (the freeform pattern).
       Each part is graded alone, with its own tries and lockout (SCHEMA.md "Grading"). */
    q.innerHTML = `${howLine(p)}<div class="mparts" id="ff" role="group" aria-label="Answers"${p.how ? ' aria-describedby="how"' : ""}>${p.parts.map((u, i) => {
      const l = esc(u.label || LETTERS[i].toLowerCase()), lab = `${l}<span class="mk-p">)</span>`;   // IB-1: ui-v7 hides .mk-p (bare "a"); flag off/late toggle keeps the live "a)" (render.pw pins it)
      return `<div class="part${u.prompt ? "" : " nopr"}" data-i="${i}" data-t="${u.type}"><span class="mk" id="mk${i}" aria-hidden="true">${lab}</span>${u.prompt ? `<div class="pr md" id="pr${i}">${md(u.prompt)}</div>` : ""}
        <div class="ff"><input class="ans" type="text" aria-labelledby="mk${i}${u.prompt ? ` pr${i}` : ""}"${p.how ? ` aria-describedby="how${i}"` : ""} ${INPUT_ATTRS}>
          <button type="button" class="btn btn-go send" id="go${i}" aria-label="Check ${l}" hidden>${icon("i-go")}${IB1_GO}</button></div>
        ${phow(p, "how" + i)}<div class="phint" id="ph${i}" aria-live="polite"></div></div>`;
    }).join("")}</div>`;
    wireParts();
  } else if (p.type === "proof") {
    /* W107 (Tony approved, Oct 27): one tall box for the whole proof, Check in its corner (the Next slot, T17b-1); the one verdict chip
       (correct | partly there | not yet) under it after a Check; the reference proof in #preview once a sugar lockout reveals it */
    q.innerHTML = `${howLine(p)}<div class="ff proof" id="ff">
        ${proofField(p)}
        <button type="button" class="btn btn-go send" id="ansGo" aria-label="Check proof" disabled>${icon("i-go")}${IB1_GO}</button>
      </div><div class="proof-len" id="plen" aria-live="polite" hidden></div><div class="stg" id="stgp" aria-live="off"></div><div class="rubric" id="rubric" aria-live="polite" hidden></div><div class="preview proofref" id="preview" aria-hidden="true"></div>`;
    wireProof();
  } else {
    const v = p.var || "x";
    const lead = p.type === "expr" ? `<span class="lead" aria-hidden="true">${renderMath(`f(${v}) =`, false)}</span>` : "";
    const ph = p.type === "expr" ? "Use " + v + " in your answer" : p.type === "num" ? "Ex: 9/2, 5e-4, sqrt(3), dne" : "";
    const hasUnit = typeof p.unit === "string" ? p.unit.length > 0 : typeof p.unit === "number";   // IB-1: only a string/number unit renders; an object would print [object Object]
    const unit = root.classList.contains("ui-v7") && p.type === "num" && hasUnit ? `<span class="unit" aria-hidden="true">${esc(String(p.unit)).replace(/\^(-?\d+)/g, "<sup>$1</sup>")}</span>` : "";   // IB-1: the unit at the value's right (mock .unit); ui-v7 only
    q.innerHTML = `${howLine(p)}<div class="ff" id="ff">${lead}
        <input id="ans" class="ans" type="text" aria-label="${p.type === "expr" ? `Answer: f(${v})` : "Answer"}"${p.how ? ' aria-describedby="how"' : ""}
          ${INPUT_ATTRS} placeholder="${ph}">${ph ? `<span class="fl" aria-hidden="true">${ph}</span>` : ""}${unit}
        <button type="button" class="btn btn-go send" id="ansGo" aria-label="Check answer" disabled>${icon("i-go")}${IB1_GO}</button>
      </div>${phow(p, "howb")}<div class="preview" id="preview" aria-hidden="true"></div>`;
    wireFF();
  }
  formulaCard();
}
/* sugar: Key formulas (Tony, Oct 5, archive/design/mockups/formula-use.html ?v=7): the question's formula-sheet rows (saccharine.part) in the order
   they get used, centred, under a "Key formulas" label notched into the box's border. Under the answer, before the hint. KEYF-CLEAN (Tony
   Nov 19): the chain arrow between rows is gone ("its useless"); the rows keep their order. */
/* The thinking ladder (SCHEMA.md "Formula ladder", Tony Oct 21): with p.ladder the card starts as the big pieces only (the part rows); S.lad pieces are out,
   in order: the mid pieces (each pops inside its row). window.stemLadder.step() shows the next one (Jev's hit, lane 4). The old chain-arrow steps are
   gone with the arrows (KEYF-CLEAN, Tony Nov 19). */
const ladderSteps = p => {
  const ld = p.ladder, ids = (p.formulas || []).map(f => f.id);
  if (!ld) return ids.slice(1).map(id => ({ k: "row", id }));   // no ladder (every Exam 3 item): row 1 only at first, then the rows, one per step
  return (ld.mid || []).filter(m => ids.includes(m.of)).map((m, i) => ({ k: "mid", i, ...m }));
};
function ladderStep() {
  const sec = $("#fcard"), steps = S && sec ? ladderSteps(S.prob) : [];
  if (!steps.length || (S.lad ||= 0) >= steps.length) return false;
  const st = steps[S.lad++], el = sec.querySelector(st.k === "mid" ? `[data-mid="${st.i}"]` : `.f[data-row="${st.id}"]`);
  sec.querySelectorAll(".f.mid.cur").forEach(m => midOpen(m, false));                 // the last piece's notes fold to its "why?"
  if (el) { el.hidden = false; el.classList.add("lad-in"); if (st.k === "mid") midOpen(el, true); keyfFit(sec); }
  ladClock();                                                                          // any reveal restarts the 30 s clock
  const sr = $("#sr"); if (sr) sr.textContent = st.k === "row" ? "A formula was added to Key formulas." : `A step was added to the key formulas${st.use || st.why ? ", with a note" : ""}.`;
  return true;
}
/* the clock (Tony, Nov 5): on the question with Cluck's sheet closed, the next piece shows 30 s after the last reveal (or after the question loaded), until all are
   out. Counted in visible seconds: a hidden tab does not run it. A wrong try or Jev's hit still reveals at once and restarts it */
const LAD_S = 30;
let ladTimer = 0;
function ladClock() {
  clearInterval(ladTimer); ladTimer = 0;
  const mine = S;
  if (!mine || !$("#fcard") || (mine.lad || 0) >= ladderSteps(mine.prob).length) return;
  let n = 0;
  ladTimer = setInterval(() => {
    if (S !== mine || !$("#fcard")) { clearInterval(ladTimer); ladTimer = 0; return; }
    if (document.visibilityState === "hidden" || window.stemCluckModal?.()) return;
    if (++n >= LAD_S) ladderStep();                                                // reveals, then ladClock() restarts (or stops when all are out)
  }, 1000);
}
window.stemLadder = { step: ladderStep, left: () => S && $("#fcard") ? ladderSteps(S.prob).length - (S.lad || 0) : 0 };
/* "?" next to a formula (Tony, Oct 21): a static popup built from the sheet row's doc (what it is for, each symbol = meaning + unit, when to use it, one tiny example), like code docs. No AI.
   A mid piece's use/why (Oct 23) ride inside its piece's <li>, so they show when the piece pops */
const docText = t => esc(t).replace(/([A-Za-zΔα-ω])_([A-Za-z0-9,]+)/g, "$1<sub>$2</sub>");
/* Notes, light (Oct 23, brain ladder-ui-2026-10-23/RESEARCH.md): only the newest piece (.cur) shows them; an older one folds them behind an inline "why?"
   that opens them in place (no hover bubble: touch + WCAG 1.4.13). Quiet "Use it for"/"Why this" run-in labels; the text is as authored */
const midNotes = (m, cur) => m.use || m.why ? `<button type="button" class="fh-more" aria-expanded="false" aria-controls="fh-${m.i}"${cur ? " hidden" : ""}>why?</button>`
  + `<span class="fhs" id="fh-${m.i}"${cur ? "" : " hidden"}>${[["use", "Use it for"], ["why", "Why this"]].map(([k, b]) => m[k] ? `<span class="fh fh-${k}"><b>${b}</b> ${docText(m[k])}</span>` : "").join("")}</span>` : "";
function midOpen(li, cur) {                                                       // cur: the newest piece, notes open and no toggle; else folded
  li.classList.toggle("cur", cur);
  const b = li.querySelector(".fh-more"), n = li.querySelector(".fhs"); if (!b) return;
  b.hidden = cur; b.setAttribute("aria-expanded", "false"); n.hidden = !cur;
}
/* the "?" popover (Tony, Oct 23): popover.js, variant "doc" (docs/design/POPOVER.md). Built on open, removed on close. The row's formula again (same KaTeX,
   same size, centred under the row's formula), the purpose as its bold title, then the muted body: symbols + units, when, example */
/* a row's picture (formula-figs.js, docs/design/FORMULA-FIGS.md; Tony, Oct 26): under the formula, drawn by graph.js once the popover is in the page */
function docHTML(d, tex, fig) {
  const sym = (d.sym || []).map(y => `<li><span class="fd-s">${renderMath(y.s, false)}</span><span class="fd-m">${esc(y.m || "")}</span>${y.u ? `<span class="fd-u">${esc(y.u)}</span>` : ""}</li>`).join("");
  return `<div class="pop-h">${renderMath(tex, false)}</div>${fig ? `<div class="pop-fig fig fd-fig" role="img" aria-label="${esc(fig.alt)}"></div>` : ""}${d.purpose ? `<p class="pop-t fd-p">${docText(d.purpose)}</p>` : ""}<ul class="fd-sym">${sym}</ul>`
    + (d.when ? `<p class="fd-w"><b>Use it</b> ${esc(d.when)}</p>` : "") + (d.ex ? `<p class="fd-x"><b>Example</b> ${docText(d.ex)}</p>` : "");
}
/* at most FIG_H tall, so the popover stays a glance: a taller scene is redrawn narrower and centred (graph.js's own phone rule, tighter) */
const FIG_H = 168;
function drawDocFig(g, fig) {
  Graph.render(g, fig);
  for (let i = 0; i < 2; i++) {                                                   // a widened popover (a long formula) can make it much taller: two tries
    const W = g.clientWidth, H = g.offsetHeight;
    if (!(H > FIG_H + 1 && W > 160)) return;
    g.style.width = Math.max(160, Math.floor(W * FIG_H / H)) + "px";
    Graph.render(g, fig); g.style.marginInline = "auto";
  }
}
/* KEYF-V7 (Tony Nov 18; ui-v7 only): a formula wider than its row is never cut and never under the "?" (the "?" is a flex sibling, outside .fm). First the math
   shrinks to a 70% floor (--kf-k on .fm, KaTeX is em-based), then .fm scrolls sideways with a 24px fade on each edge that still has more to show (.kf-sx + --kf-l/--kf-r).
   Re-fit when the card's width changes, when fonts arrive, and when a ladder row appears (a hidden row has no width to measure) */
const KF_FLOOR = 0.7, KF_FADE = "24px";
function keyfEdges(fm) {
  const sx = fm.scrollWidth > fm.clientWidth + 1;
  fm.classList.toggle("kf-sx", sx);
  fm.style.setProperty("--kf-l", sx && fm.scrollLeft > 1 ? KF_FADE : "0px");
  fm.style.setProperty("--kf-r", sx && fm.scrollLeft + fm.clientWidth < fm.scrollWidth - 1 ? KF_FADE : "0px");
}
function mathFit(el) {                                                              // one formula box: shrink to the 70% floor, then scroll + edge fade
  el.style.removeProperty("--kf-k");
  let k = 1;
  for (let i = 0; i < 3 && el.scrollWidth > el.clientWidth + 1 && k > KF_FLOOR; i++) {   // the padding does not scale: a second pass settles it
    k = Math.max(KF_FLOOR, k * el.clientWidth / el.scrollWidth);
    el.style.setProperty("--kf-k", k.toFixed(3));
  }
  keyfEdges(el);
}
/* KEYF-FIT (Tony Nov 22; ui-v7, wider than a phone, a card with no ladder pieces): "Balanced rows" (brain ui-polish/keyf-v16 _lib.js layout8) as flow, not
   absolute: top-level formulas (the "?" counts as part of its formula) are cut into the fewest rows that fit the column, the rows as equal in width as can be
   (min sum of squared distance to the mean row; a formula wider than half the column stands alone); each row's gaps are equal (outer ones too). The card
   hugs its widest row (min(column, widest row + the card's padding)): sec.style.width + .kf-fit; ol.kf-rows turns the stacked column into wrapping rows whose
   margins fill the row to the pixel, so the browser breaks exactly where this did. A ladder card (any .mid piece, notes need a stable width) and a phone
   (<= 480px) keep the stacked, full-width card. keyf-glass follows through its own ResizeObserver on the card */
const KF_GAP = 24, KF_PHONE = "(max-width: 480px)";
function keyfRows(ol, lis) {
  const col = ol.clientWidth, f = lis.map(li => li.getBoundingClientRect().width), n = f.length;
  const need = (i, j) => { let t = 0; for (let k = i; k < j; k++) t += f[k]; return j - i === 1 ? t : t + (j - i + 1) * KF_GAP; };   // one formula: no gap; more: equal gaps incl. both outer ones
  const rows = []; let seg = [];
  const flush = () => {
    if (!seg.length) return;
    const a = seg[0], m = seg.length;
    for (let R = 1; R <= m; R++) {                                                   // fewest rows first; among them the most equal widths
      const memo = new Map(), tot = need(a, a + m), mean = tot / R;
      const go = (i, r) => {
        const key = i * 64 + r; if (memo.has(key)) return memo.get(key);
        let best = null;
        if (r === 1) { const s = need(a + i, a + m); if (s <= col + .5) best = { c: (s - mean) ** 2, cuts: [] }; }
        else for (let j = i + 1; j <= m - r + 1; j++) { const s = need(a + i, a + j); if (s > col + .5) break; const rest = go(j, r - 1); if (!rest) continue; const c = (s - mean) ** 2 + rest.c; if (!best || c < best.c) best = { c, cuts: [j, ...rest.cuts] }; }
        memo.set(key, best); return best;
      };
      const res = go(0, R);
      if (res) { const cuts = [0, ...res.cuts, m]; for (let k = 0; k < cuts.length - 1; k++) rows.push([a + cuts[k], a + cuts[k + 1]]); seg = []; return; }
    }
    seg.forEach((_, k) => rows.push([a + k, a + k + 1])); seg = [];                  // unreachable (a lone formula always fits, mathFit shrank it); stack them
  };
  for (let i = 0; i < n; i++) { if (f[i] > col / 2) { flush(); rows.push([i, i + 1]); } else seg.push(i); }
  flush();
  return { rows, need, f, col };
}
function keyfLayout(sec) {
  const ol = sec.querySelector("ol");
  if (matchMedia(KF_PHONE).matches || ol.querySelector(":scope > .f.mid")) return;
  const lis = [...ol.querySelectorAll(":scope > .f:not([hidden])")];
  if (!lis.length || !ol.clientWidth) return;
  const { rows, need, f, col } = keyfRows(ol, lis);
  const wide = Math.min(col, Math.ceil(Math.max(...rows.map(([i, j]) => need(i, j)))) + 1);   // the widest row + 1px: sub-pixel safe
  const cs = getComputedStyle(sec), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth || 0) + parseFloat(cs.borderRightWidth || 0);
  sec.style.width = (wide + pad) + "px"; sec.classList.add("kf-fit"); ol.classList.add("kf-rows");
  rows.forEach(([i, j]) => {
    if (j - i === 1) { lis[i].classList.add("kf-solo"); return; }
    let t = 0; for (let k = i; k < j; k++) t += f[k];
    const g = Math.floor(100 * (wide - t) / (j - i + 1)) / 100;                      // equal gaps, floored: the row never overfills, so the next formula wraps
    for (let k = i; k < j; k++) lis[k].style.marginLeft = g + "px";
    lis[j - 1].style.marginRight = g + "px";
  });
}
function keyfFit(sec) {
  if (!document.documentElement.classList.contains("ui-v7")) return;
  if (sec.isConnected && !sec.offsetWidth) return;                                  // hidden (a right answer hides the recap): fitted when it shows
  const ol = sec.querySelector("ol");
  if (ol) {                                                                          // measure at the full column, as today
    ol.classList.remove("kf-rows"); sec.classList.remove("kf-fit"); sec.style.removeProperty("width");
    ol.querySelectorAll(":scope > .f").forEach(li => { li.style.removeProperty("margin-left"); li.style.removeProperty("margin-right"); li.classList.remove("kf-solo"); });
  }
  sec.querySelectorAll(".f .fm").forEach(fm => {
    if (!fm.offsetParent) return;                                                   // a hidden ladder row: fitted when it shows
    mathFit(fm);
  });
  if (ol) keyfLayout(sec);
}
function keyfWire(sec) {
  sec.querySelectorAll(".fm").forEach(fm => fm.addEventListener("scroll", () => keyfEdges(fm), { passive: true }));
  let w = 0, pw = 0;
  const fit = () => { keyfFit(sec); w = sec.clientWidth; pw = sec.parentElement?.clientWidth || 0; };
  if (window.ResizeObserver) {                                                       // the card AND its column: a hugging card no longer changes when the column does
    const ro = new ResizeObserver(() => { if (sec.clientWidth !== w || (sec.parentElement?.clientWidth || 0) !== pw) fit(); });
    ro.observe(sec); if (sec.parentElement) ro.observe(sec.parentElement);
  }
  document.fonts?.ready.then(fit);
  fit();
}
let fcardGlass = null;                                                           // KEYF smoked-lens glass handle (keyf_glass/keyf-glass.js), html.ui-v7 only
const fcardGlassOff = () => { try { fcardGlass?.destroy(); } catch (e) { console.error(e); } fcardGlass = null; };
function formulaCard() {
  if (window.Pop && Pop.anchor()?.closest("#fcard")) Pop.close();
  fcardGlassOff();
  $("#fcard")?.remove();
  const fs = S && S.prob.formulas;
  if (!fs || !fs.length || modeOf() !== "sugar") return;
  const steps = ladderSteps(S.prob), out = st => (S.lad || 0) > steps.indexOf(st), cur = steps[(S.lad || 0) - 1];
  const sec = document.createElement("section");
  sec.id = "fcard"; sec.className = "fcard"; sec.setAttribute("role", "note");
  sec.setAttribute("aria-label", fs.length > 1 ? "Key formulas, in order" : "Key formulas");
  sec.innerHTML = `<span class="fc-notch" aria-hidden="true">${icon("i-bulb")}Key formulas</span><ol>${fs.map((f, i) => {
    const rowStep = steps.find(x => x.k === "row" && x.id === f.id);
    const q = f.doc ? `<button type="button" class="fq" data-i="${i}" aria-haspopup="dialog" aria-expanded="false" aria-label="What do the symbols in this formula mean?">?</button>` : "";
    return `<li class="f"${rowStep ? ` data-row="${esc(f.id)}"${out(rowStep) ? "" : " hidden"}` : ""}><span class="fm">${renderMath(f.tex, false)}</span>${q}</li>`   /* no copy button on the card (Tony, Nov 3 18:14: "hide the copy buttons on the key formula box"); a drag still copies plain text */
      + steps.filter(m => m.k === "mid" && m.of === f.id).map(m => `<li class="f mid${m === cur ? " cur" : ""}" data-mid="${m.i}"${out(m) ? "" : " hidden"}><span class="fm">${renderMath(m.tex, false)}</span>${midNotes(m, m === cur)}</li>`).join("");
  }).join("")}</ol>`;
  sec.addEventListener("click", e => {
    const w = e.target.closest(".fh-more");
    if (w) { const open = w.getAttribute("aria-expanded") !== "true"; w.setAttribute("aria-expanded", String(open)); sec.querySelector("#" + w.getAttribute("aria-controls")).hidden = !open; return; }
    const b = e.target.closest(".fq"); if (!b) return;
    const f = S.prob.formulas[b.dataset.i];
    Pop.toggle(b, { variant: "doc", label: "What this formula means", align: b.closest(".f").querySelector(".fm"), build: el => {
      const fig = window.FormulaFigs?.[f.id];
      el.innerHTML = docHTML(f.doc, f.tex, fig); el.classList.toggle("fd-has-fig", !!fig);   // a figure needs a fixed width to draw at
      /* a formula wider than the popover widens it, up to the viewport (past that .pop-h scrolls sideways): never cut short. Before the figure, so it draws at the final width */
      const hd = el.querySelector(".pop-h"), need = Math.ceil(hd.scrollWidth + el.offsetWidth - hd.clientWidth);
      if (need > el.offsetWidth) el.style.width = el.style.maxWidth = Math.min(need, innerWidth - 32) + "px";
      if (document.documentElement.classList.contains("ui-v7")) {                     // POPOVER-V7: the KEYF-V7 rule reused for the header (70% floor, then side-scroll)
        mathFit(hd); hd.addEventListener("scroll", () => keyfEdges(hd), { passive: true });
        document.fonts?.ready.then(() => { if (hd.isConnected) mathFit(hd); });
        if (window.ResizeObserver) { let w = 0; new ResizeObserver(() => { if (hd.clientWidth !== w) { w = hd.clientWidth; mathFit(hd); } }).observe(hd); }
      }
      const g = fig && el.querySelector(".fd-fig");
      if (g) try { drawDocFig(g, fig); } catch (e) { console.error(e); g.textContent = fig.alt; g.classList.add("fig-off"); }
    } });
  });
  $("#q").after(sec);
  keyfWire(sec);
  if (document.documentElement.classList.contains("ui-v7")) try { fcardGlass = window.stemGlass?.mount(sec, { seed: S.code }) || null; } catch (e) { console.error(e); }   // the smoked lens behind the formulas; a missing engine = the plain card
  ladClock();                                                                    // the question loaded: the first piece's 30 s start now
}
const INPUT_ATTRS = 'inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"';
/* the problem's "how to type the answer" line, right above the answer box */
/* the default choose-all line is sugar only: diet shows the question as authored (Tony, Oct 3).
   It shows on the first choose-all question of the visit only (clutter C6, Tony Oct 5); an authored how always shows */
let howAt = null;
const GRID_HOW = "Tick the correct options. There may be none, some, or all.";   // a grid item with no how (SCHEMA.md grid)
const howLine = p => {
  let h = p.how;
  if (!h && all(p) && p.grid) h = GRID_HOW;                                    // a grid: say that nothing ticked is an answer too, in both modes
  if (!h && all(p) && modeOf() === "sugar" && (howAt ??= p.code) === p.code) h = "Tick all true options.";
  return h ? `<p class="how" id="how">${md(h, true)}</p>` : "";
};
/* ui-v7 typed answers (Tony Nov 25): the grey "how" line sits UNDER each box, repeated per part of a multi (the schema has one shared `how`;
   a per-part hint / type is queued). The top .how stays in the DOM for flag off; CSS (strip.css) shows one of the two. */
const phow = (p, id) => p.how ? `<p class="how phow" id="${id}">${md(p.how, true)}</p>` : "";
const off = () => window.stemOffline && window.stemOffline.has(S.code);
/* shuffle for problems from an uploaded file (the server shuffles its own): seeded by a random id kept in this browser */
const localSeed = () => seed("stem-seed", "stem");
const MAX_SHOWN = 7;                                           // the one cap on choices on screen (A-G, keys 1-7); serve.py MAX_SHOWN is the same
/* Up to MAX_SHOWN choices shown. The server already cut them (serve.py public()); an uploaded file may have up to 8:
   same rule here: the right one, locked ones, then the rest, in authored order */
function shown(p) {
  const ch = p.choices;
  if (ch.length <= MAX_SHOWN) return ch;
  const keep = ch.filter(c => [].concat(p.correct).includes(c.id) || c.lock);   // pick all: correct is a list, keep every one
  keep.push(...ch.filter(c => !keep.includes(c)).slice(0, Math.max(0, MAX_SHOWN - keep.length)));
  return ch.filter(c => keep.includes(c));
}
/* One row of pills for 2 choices, or 3 short ones. Decided by measuring, not by guessing lengths: lay the row out, then for each
   pill in turn give it the selected look (its 56px arrow room) and check nothing wraps, clips or overflows the row.
   Any pill failing means today's stacked list. Re-run when the width changes and when fonts arrive (the answer depends on both). */
function fitChoices() {
  const g = document.querySelector("#q .choices");
  if (!g || !S || S.prob.type !== "mc") return;
  if (!g.offsetWidth || g.offsetWidth < 120) return;             // laid out at (near) zero width (Swap hides it): keep the last answer
  const was = g.classList.contains("inline");
  const n = g.querySelectorAll(":scope > .ch").length;
  let fits = !g.classList.contains("all") && n >= 2 && n <= 3;   // pick all: never one row
  if (fits) {
    g.classList.add("inline");
    for (const c of g.querySelectorAll(":scope > .ch")) {   // the Check key can be a tile of this grid
      c.classList.add("probe");
      const o = c.querySelector(".opt"), t = o.querySelector(".txt");
      if (g.scrollWidth > g.clientWidth + 0.5 || o.scrollWidth > o.clientWidth + 0.5 || t.scrollWidth > t.clientWidth + 0.5) fits = false;
      c.classList.remove("probe");
      if (!fits) break;
    }
  }
  g.classList.toggle("inline", fits);
  if (!(root.classList.contains("ui-v7") && window.stemBento && g.dataset.cs === "math" && !g.querySelector(".fix"))) fitMath(g);   // v7 formula tiles: bento.js mathFit owns the size; an inline shrink here gave four sizes and a wrong column count
  g.querySelectorAll(".fix").forEach(fitFix);
  if (fits !== was) bridge.layoutFreeze();
}
/* inline math wider than its row (KaTeX can't wrap a fraction or a root): shrink it to fit, down to 85%; still too wide -> it
   scrolls sideways on its own (.kx-scroll), never clipped and never wider than the card. Re-run from scratch on every resize. */
const MATH_MIN = 0.85;
function fitMath(root) {
  for (const k of root.querySelectorAll(".opt .txt .katex")) {
    const u = k.closest(".mx") || k, box = k.closest(".txt");
    k.style.fontSize = ""; u.classList.remove("kx-scroll");
    const span = () => { const a = u.getBoundingClientRect(), b = k.getBoundingClientRect(); return Math.max(a.right, b.right) - Math.min(a.left, b.left); };   // a root sign can overhang its span
    const avail = box.clientWidth, w = span();
    if (!avail || w <= avail + 0.5) continue;
    const px = parseFloat(getComputedStyle(k).fontSize), f = Math.max(MATH_MIN, avail / w);
    k.style.fontSize = (px * f).toFixed(2) + "px";
    if (span() > avail + 0.5) u.classList.add("kx-scroll");
  }
}
/* G4.3: a table / display equation wider than the card scrolls inside its own box; the box takes keyboard focus (tabindex 0 + a label) only
   while it overflows. The edge fade is CSS (.md .tbl / .katex-display). Re-checked on resize and once fonts are in. */
/* LATEX-BOOKTABS: a table is "LaTeX-based" (class tbl-tex, CSS: KaTeX_Main in every cell) when any cell holds KaTeX, or every non-empty cell is a bare number.
   Prose tables keep the text face. The booktabs rules themselves are CSS (app.css, html.ui-v7 only). */
function texTables(root) {
  root.querySelectorAll(".md .tbl table").forEach(t => {
    const cells = [...t.querySelectorAll("th, td")].filter(c => c.textContent.trim());
    const num = c => /^[-+\u2212]?[\d.,]+(\s*[%\u00b0])?$/.test(c.textContent.trim());
    t.classList.toggle("tbl-tex", !!t.querySelector(".katex") || (cells.length > 0 && cells.every(num)));
  });
}
function wideBoxes(root) {
  const run = () => root.querySelectorAll(".md .tbl, .md .katex-display").forEach(b => {
    const wide = b.scrollWidth > b.clientWidth + 1;
    if (wide) { b.tabIndex = 0; b.setAttribute("role", "region"); b.setAttribute("aria-label", b.classList.contains("tbl") ? "Table, scrolls sideways" : "Equation, scrolls sideways"); }
    else { b.removeAttribute("tabindex"); b.removeAttribute("role"); b.removeAttribute("aria-label"); }
  });
  run();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
  if (!root._wb) { root._wb = true; addEventListener("resize", run); }
}
function opts() { return [...document.querySelectorAll("#q .opt")]; }
/* a fix box's placeholder is the problem's fix.how. When it is wider than the box (it clipped: "Type increases or decr…" at 390px),
   the same words move to a wrapping line right above the box (linked by aria-describedby) and the placeholder goes empty */
let fixCtx = null;
function fitFix(f) {
  const inp = f && f.querySelector("input"), cap = f && f.previousElementSibling;
  if (!inp || f.hidden || !cap || !cap.classList.contains("fix-how")) return;
  const how = inp.dataset.how || "", w = inp.clientWidth;
  if (!w) return;
  const cs = getComputedStyle(inp);
  fixCtx = fixCtx || document.createElement("canvas").getContext("2d");
  fixCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const ls = parseFloat(cs.letterSpacing) || 0;
  const fits = fixCtx.measureText(how).width + ls * how.length <= w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  inp.placeholder = fits ? how : "";
  cap.hidden = fits;
  if (fits) inp.removeAttribute("aria-describedby"); else inp.setAttribute("aria-describedby", cap.id);
}
function select(o) {
  S.selected = o ? o.dataset.id : null;
  for (const x of opts()) {
    const on = x === o;
    x.setAttribute("aria-checked", on);
    if (!root.classList.contains("ui-v7")) { const s = x.parentElement.querySelector(".send"); if (s) s.hidden = !on; }   // flag off keeps the tile key
  }
  syncTicks();                                                 // ui-v7 MC key (the .chk row): live only once a choice is picked
  keyReset($("#mcGo"));
  placeKey();
  placeToast();   // a row of choices reflows when the arrow shows: the toast follows its struck choice, never lands on a live one
}
/* #q outlives every problem (only its innerHTML changes), so wire it ONCE: a listener per load stacked up and one tap
   ran select() twice (select, then "tap again = deselect"), leaving the choice with only its hover border. */
function wireMC(q) {
  if (q.dataset.mcWired) return;
  q.dataset.mcWired = "1";
  q.addEventListener("click", e => {
    if (!S || S.prob.type !== "mc") return;
    if (S.finished) return;
    const send = e.target.closest(".send");
    if (send) { submitMC(); return; }
    const o = e.target.closest(".opt"); if (!o || o.disabled) return;
    if (waiting() && !all(S.prob)) { curfewNudge(); return; }  // the 10 s second-try wait: a single MC's options ignore taps; the attempt pops the duck toast
    if (o.classList.contains("kept")) { keptTap(o); return; }
    if (all(S.prob)) tick(o, S.prob.fix && !o.hasAttribute("data-lock") && markOf(o) ? "x" : "on");   // prove: blank -> tick -> X -> blank
    else select(o.getAttribute("aria-checked") === "true" ? null : o);   // tap the selected choice again: deselect
    roving(o);
  });
  /* pick all: arrows only move focus, Space / A-G / 1-7 toggle, Enter = Check; prove mode: X or Backspace = mark wrong.
     A fix box: Enter goes to the next empty box, then Check. */
  q.addEventListener("input", e => { if (e.target.closest(".fix")) { e.target.parentElement.classList.remove("bad"); syncTicks(); } });
  q.addEventListener("keydown", e => {
    if (e.target.closest(".fix")) {
      if (e.key !== "Enter" || !S || S.finished) return;
      e.preventDefault();
      const n = [...q.querySelectorAll(".fix:not([hidden]) input")].find(x => !x.value.trim());
      if (n) n.focus(); else submitMC();
      return;
    }
    const o = e.target.closest(".opt"); if (!o || !S || S.finished) return;
    if (waiting() && !all(S.prob)) {                                         // the second-try wait: no select / Enter on a single MC
      if (e.key === "Enter" || e.key === " " || (!e.ctrlKey && !e.metaKey && !e.altKey && /^([a-g]|[1-7])$/i.test(e.key))) curfewNudge();
      return;
    }
    const many = all(S.prob), live = opts().filter(x => !x.disabled && !x.classList.contains("kept")), i = live.indexOf(o);
    const move = d => { const n = live[(i + d + live.length) % live.length]; roving(n); n.focus(); if (!many) select(n); };
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") { e.preventDefault(); if (many || o.getAttribute("aria-checked") === "true") submitMC(); else select(o); }
    else if (e.key === " ") { e.preventDefault(); if (many) tick(o); else select(o.getAttribute("aria-checked") === "true" ? null : o); }
    else if (many && S.prob.fix && /^(x|Backspace)$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); tick(o, "x"); }
    else if (/^([a-g]|[1-7])$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {         // A-G or 1-7 jump to that choice
      const n = opts().find(x => x.dataset.l === (/\d/.test(e.key) ? LETTERS[+e.key - 1] : e.key.toUpperCase()));
      if (n && !n.disabled) { e.preventDefault(); roving(n); n.focus(); if (many) tick(n); else select(n); }
    }
  });
}
/* pick all: a row is "on" (ticked), "x" (prove mode: marked wrong, its fix box shows) or "" (blank).
   tick(o, m) sets m, or clears it when the row already has it. A locked choice ("None of these") is exclusive:
   ticking it clears the other ticks, ticking another clears it. Locked rows are never X'd. */
const ticked = () => opts().filter(x => x.getAttribute("aria-checked") === "true");
const markOf = o => o.getAttribute("aria-checked") === "true" ? "on" : o.dataset.mark === "x" ? "x" : "";
const fixOf = o => o.parentElement.querySelector(".fix");
function mark(o, m) {
  o.setAttribute("aria-checked", m === "on");
  if (m === "x") o.dataset.mark = "x"; else delete o.dataset.mark;
  if (!o.classList.contains("wrong")) o.querySelector(".badge").innerHTML = icon(m === "x" ? "i-x" : "i-ok");
  const f = fixOf(o); if (f) { f.hidden = m !== "x"; const h = f.previousElementSibling; if (h && h.classList.contains("fix-how")) h.hidden = true; fitFix(f); }
  o.setAttribute("aria-label", `${o.dataset.l}: ${o.querySelector(".txt").textContent.trim()}${m === "x" ? ", marked wrong" : ""}`);
}
function tick(o, m = "on") {
  if (o.classList.contains("kept")) { keptTap(o); return; }
  const lock = o.hasAttribute("data-lock");
  if (lock && opts().some(x => x.classList.contains("kept"))) return;   // "None of these" would untick the kept rows (the server calls it invalid anyway)
  if (m === "x" && (lock || !fixOf(o))) return;
  const next = markOf(o) === m ? "" : m;
  if (next === "x") window.stemT?.("_xmark", { choice: o.dataset.id });   // J6: the student's own X (not the lock path / strike); intent.js log only, telemetry.js drops "_" names
  for (const x of opts()) if (x !== o && next === "on" && (lock || x.hasAttribute("data-lock")) && markOf(x) === "on") mark(x, "");
  /* prove mode: "None of these" says every other row is false, so it X's them and opens their boxes (blank rows could never be
     sent: Check needs every row marked. Tony, Oct 3, PHYS_NPT). Struck rows keep their X already. */
  if (lock && next === "on" && S.prob.fix) for (const x of opts()) if (x !== o && !x.hasAttribute("data-lock") && !x.classList.contains("wrong") && fixOf(x) && markOf(x) !== "x") mark(x, "x");
  mark(o, next);
  syncTicks();
  keyReset($("#mcGo"));
  placeKey();
}
/* sugar kept rows (brain tick-lock proposal, look B, Tony Oct 20): after a pick-all miss whose ticks are ALL right (the server says so
   from the key: `kept` = the ticked ids, never an unticked one; gradeLocal mirrors it), those rows stay ticked in green and can't be
   unticked. aria-disabled (not disabled: still read and focusable); arrows skip them; a tap only toasts, once per question.
   Unticked right rows stay plain. Cleared by a new render (next question, redo); a reload keeps them again from the try record (k).
   Off: ?keep=0 (localStorage stem-keep=0; ?keep=1 clears it), like ?jev=0. Diet never: `kept` comes in sugar only */
const keepOff = (() => { try { const f = new URLSearchParams(location.search).get("keep"); if (f === "0") localStorage.setItem("stem-keep", "0"); if (f === "1") localStorage.removeItem("stem-keep"); return localStorage.getItem("stem-keep") === "0"; } catch { return false; } })();
const keepOn = () => modeOf() === "sugar" && !keepOff;
function keep(o) {
  if (!o || o.disabled) return;
  mark(o, "on");
  o.classList.add("kept"); o.setAttribute("aria-disabled", "true");
  o.setAttribute("aria-label", `${o.dataset.l}: ${o.querySelector(".txt").textContent.trim()}, right, kept`);
}
function keptTap(o) {
  window.stemT?.("_kepttap", { choice: o.dataset.id });   // intent.js log only, telemetry.js drops "_" names
  if (S.keptTold) return;
  S.keptTold = true;
  if (!toast("That one's already correct!", o)) S.keptTold = false;            // kept A: on the row; no place (the cover rule) = the next tap tries again
}
/* Check is live with nothing ticked too (that is the answer "none of them": docs/design/EASY.md); prove mode also needs every unlocked row ticked or X'd, every X with its fix */
function syncTicks() {
  if (all(S.prob)) S.selected = ticked().map(x => x.dataset.id);   // single MC keeps select()'s pick
  const proved = !S.prob.fix || opts().every(o => o.hasAttribute("data-lock") || markOf(o) === "on" || (markOf(o) === "x" && fixOf(o).querySelector("input").value.trim()));
  const has = all(S.prob) ? true : !!S.selected;                  // a single pick needs a pick; pick-all's nothing ticked = "none of them is true"
  const go = $("#mcGo"); if (go) go.disabled = !proved || S.finished || !has;      // nothing ticked = "none of them is true": a real answer
}
function strike(o) {                                        // a wrong choice: unticked, struck through, disabled (prove mode: X'd, its box live)
  if (!o) return;
  o.classList.add("wrong"); o.disabled = true; o.setAttribute("aria-disabled", "true");
  mark(o, fixOf(o) ? "x" : "");
  glyph(o, "i-x");
}
/* the verdict glyph (V1 thin light): pick-all's square badge is the glyph slot; a single-pick row keeps its letter and shows the glyph at its right end.
   ui-v7 uses the typed mark's inline 24-grid paths (IB1_V, pathLength 1) so the live draw can run; a restored try carries no .vmark-live. */
function glyph(o, id) {
  const live = !painting && root.classList.contains("ui-v7");
  const html = root.classList.contains("ui-v7") && IB1_V[id] ? IB1_V[id] : icon(id);
  if (o.closest(".choices.all")) {
    const b = o.querySelector(".badge"); b.innerHTML = html;
    b.classList.toggle("vmark-live", live); b.dataset.v = id; return;
  }
  let g = o.querySelector(".vg");
  if (!g) { g = document.createElement("span"); g.className = "vg"; g.setAttribute("aria-hidden", "true"); o.append(g); }
  g.innerHTML = html; g.classList.toggle("vmark-live", live); g.dataset.v = id;
}
function roving(o) { for (const x of opts()) x.tabIndex = x === o ? 0 : -1; }
/* one-shot feedback on a choice (Tony, Oct 6 TK1): a wrong pick shakes once, a right one pulses. CSS only animates it (app.css
   .opt.jolt / .opt.pop), reduced motion keeps it still. Live picks only: a restored try never shakes */
function nudge(o, cls) {
  if (!o) return;
  o.classList.remove(cls); void o.offsetWidth;
  o.classList.add(cls);
  o.addEventListener("animationend", () => o.classList.remove(cls), { once: true });
}
/* == §second-try == */
/* ---------- the second try costs 10 s (Tony Nov 5; sugar, 2-try items only) ----------
   The first wrong verdict starts S.wait = { until }. The submit is the progress bar: a typed item's #ansGo and a choose-all's #mcGo get a CCW clock sweep (app.css .waiting),
   a single MC's live, un-picked options drain 100% -> 0% in the same neutral tone and ignore taps (aria-disabled + .waiting only: o.disabled means "struck wrong"). Typing / ticking stay allowed.
   The curfew stays silent until an attempted answer (typed Check, choose-all Check, single-MC tap/Enter): then the duck toast (stemToast.curfew) pops with "Retry after Xs, quack.", X read live from S.wait each paint, and leaves at the wait end.
   No stored timer: a reload or a return with one try left picks up the saved deadline (expired = ready, no new 10 s);
   leaving hides the toast; the wall clock keeps running. Telemetry retry_wait {code, item, phase, waited_ms}. */
const WAIT_MS = 10000;
const CURFEW_TEXT = "Retry after {#}s, quack.";
let waitTimer = 0, waitTick = 0;
const waiting = () => !!(S && S.wait);
function waitLive() {
  let e = document.getElementById("waitLive");
  if (!e) { e = document.createElement("div"); e.id = "waitLive"; e.className = "sr-only"; e.setAttribute("aria-live", "polite"); document.body.append(e); }
  return e;
}
const waitReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function waitEls() {
  const p = S.prob;
  if (all(p)) return { btn: $("#mcGo") };
  if (p.type === "mc") return { box: $("#q .choices") };
  return { btn: $("#ansGo") };
}
function waitPaint() {
  const { btn, box } = waitEls(), n = Math.max(0, Math.ceil((S.wait.until - Date.now()) / 1000));
  for (const e of [btn, box]) if (e && !e.style.getPropertyValue("--wd")) e.style.setProperty("--wd", `${-(Date.now() - S.wait.t0)}ms`);   // the sweep's animation-delay: a layer shown late (hidden -> shown) still starts at the elapsed time
  if (btn) {
    btn.classList.add("waiting"); btn.setAttribute("aria-disabled", "true"); btn.dataset.w = "1";
    if (!btn.dataset.lbl) btn.dataset.lbl = btn.getAttribute("aria-label") || "Check";
    btn.setAttribute("aria-label", `Check (wait ${n} s)`);
  }
  if (box) {
    box.classList.add("waiting");
    for (const o of opts()) if (!o.disabled) { o.setAttribute("aria-disabled", "true"); o.dataset.w = "1"; }
  }
  window.stemToast?.curfewTick?.({ until: S.wait.until, t0: S.wait.t0 });   // the duck toast's live seconds (when popped) read the one wait, never a timer of its own
}
function waitClear() {
  clearTimeout(waitTimer); clearInterval(waitTick); waitTimer = waitTick = 0;
  document.querySelectorAll("#q .waiting").forEach(x => { x.classList.remove("waiting"); x.style.removeProperty("--wd"); });
  document.querySelectorAll("#q [data-w]").forEach(x => {
    x.removeAttribute("aria-disabled"); delete x.dataset.w;
    if (x.dataset.lbl) { x.setAttribute("aria-label", x.dataset.lbl); delete x.dataset.lbl; }
  });
  window.stemToast?.curfewHide?.();   // the wait is over (or the item closed): the curfew goes with it
}
/* the deadline survives a reload / a discarded tab coming back (same tab only: sessionStorage, one item at a time). Wall-clock: an expired one means ready, not a new 10 s. */
const WAIT_KEY = "stem-wait";
function waitSaved(code) {
  try { const o = JSON.parse(sessionStorage.getItem(WAIT_KEY) || "null"); return o && o.code === code && typeof o.until === "number" ? o : null; } catch (e) { return null; }
}
function waitSave(code, w) { try { sessionStorage.setItem(WAIT_KEY, JSON.stringify({ code, until: w.until, t0: w.t0 })); } catch (e) {} }
function waitForget(code) { try { if (waitSaved(code)) sessionStorage.removeItem(WAIT_KEY); } catch (e) {} }
function curfewNudge() {   // a blocked answer attempt inside the wait: pop the duck toast with the live seconds left
  const T = window.stemToast;
  if (!T || !T.curfew || !S || !S.wait) return;
  T.curfew({ text: CURFEW_TEXT, at: () => ($("#fb")?.textContent.trim() ? $("#fb") : $("#q")), clear: "#fb, #q .cc-welcome", until: S.wait.until, t0: S.wait.t0, row: true, duck: "late" });
  T.curfewTick?.(S.wait);
  T.pulse?.();
}
function startWait() {
  if (!S || S.finished || modeOf() !== "sugar" || S.triesLeft !== 1 || maxTries(S.prob) !== 2 || /^(proof|multi)$/.test(S.prob.type)) return;
  const fresh = !S.wait, mine = S;
  if (fresh) {
    const sv = waitSaved(S.code);
    if (sv && sv.until <= Date.now()) { if (S.prob.type !== "mc") $("#ansGo").hidden = false; return; }   // the wait ran out before the reload: ready, no new 10 s
    if (sv) S.wait = { until: sv.until, t0: sv.t0 };                                    // this tab's own wait, picked up where it was
    else { S.wait = { until: Date.now() + WAIT_MS, t0: Date.now() }; waitSave(S.code, S.wait); window.stemT?.("retry_wait", { code: S.code, item: S.code, phase: "start", waited_ms: 0 }); }
  }
  clearTimeout(waitTimer); clearInterval(waitTick);
  waitPaint(); if (S.prob.type !== "mc") $("#ansGo").hidden = false;                // the typed Check is the bar: up even though the miss hid it (a reload paints the miss first)
  window.stemToast?.clear?.();                                                    // the wait is silent: drop any toast already on screen (e.g. the stage start line) so nothing paints over the answer tray
  const red = waitReduced(), say = n => { if (red) waitLive().textContent = `Check unlocks in ${n} s`; };
  say(Math.ceil((S.wait.until - Date.now()) / 1000));
  waitTick = setInterval(() => {
    if (S !== mine || !S.wait) return;
    const n = Math.ceil((S.wait.until - Date.now()) / 1000); waitPaint();
    if (n === 5) say(5);
  }, 1000);
  waitTimer = setTimeout(() => {
    if (S !== mine || !S.wait) return;
    const ms = Date.now() - S.wait.t0; S.wait = null; S.waited = ms; waitClear();
    waitLive().textContent = "Ready";
    window.stemT?.("retry_wait", { code: S.code, item: S.code, phase: "ready", waited_ms: ms });
  }, Math.max(0, S.wait.until - Date.now()));
}
function waitLeave() {   // the item closed (another opened): hide the toast; the saved wall-clock deadline keeps running (S4)
  if (S && S.wait) window.stemT?.("retry_wait", { code: S.code, item: S.code, phase: "left", waited_ms: Date.now() - S.wait.t0 });
  if (S) S.wait = null;
  waitClear();
}
function cancelWait() {   // the item is done for good: the wait stops and its deadline goes
  if (S) { S.wait = null; waitForget(S.code); }
  waitClear();
}
function waitSubmitted() {   // the first submit after the unlock
  if (S && S.waited != null) { window.stemT?.("retry_wait", { code: S.code, item: S.code, phase: "submit", waited_ms: S.waited }); S.waited = null; }
}
async function submitMC() {
  if (waiting()) { curfewNudge(); return; }
  if (all(S.prob)) return submitAll();
  const o = opts().find(x => x.dataset.id === S.selected); if (!o || S.finished || busy) return;
  const c = S.prob.choices.find(x => x.id === S.selected), mine = S;
  dropCheck(); setBusy(true); waitSubmitted();
  let r;
  try { r = await check(S.code, { choice: c.id }); } finally { setBusy(false); }
  if (S !== mine) return;                                   // another problem opened meanwhile
  if (r.verdict === "timeout") {                            // not a try: the choice stays picked, retry resends it
    if (r.inc) queueCheck(submitMC, () => S === mine && S.selected === c.id, -1);   // BUG-C: re-send once when the network returns
    feedback(r); return;
  }
  record({ a: c.md, c: c.id, l: o.dataset.l }, r);
  const send = o.parentElement.querySelector(".send") || $("#mcGo");
  if (r.verdict === "correct") { o.classList.add("right"); glyph(o, "i-ok"); finish(); }   // no pop: Next is the one motion after Check (T17b-1)
  else if (r.verdict === "wrong") {
    o.classList.add("wrong"); o.disabled = true; o.setAttribute("aria-disabled", "true"); glyph(o, "i-x"); if (r.triesLeft > 0) nudge(o, "jolt");   // the closing pick: no shake
    select(null);
    const next = opts().find(x => !x.disabled); if (next) { roving(next); next.focus(); }
    if (r.triesLeft <= 0) finish();
  } else if (r.verdict === "pending") { o.classList.add("pend"); send.hidden = true; if (r.inc) queueCheck(submitMC, () => S === mine && S.selected === c.id, S.tries.length - 1); }   // BUG-C: + the pending try record() just pushed
  else if (r.verdict === "locked") finish();
  feedback(r);
}
/* pick all: send the ticked ids (prove mode: + fixes { id: text } for every X'd row). Wrong: the ticks and texts stay (the student
   edits the set); the struck row (if any) is unticked + disabled; a wrong fix turns its box red.
   Copy payload: a = the ticked choices' text, c / l = their ids / letters; prove mode: a = { tick, fix: { letter: text } } */
/* a right choose-all with NOTHING ticked (the key is "none"): every row is right as left, so every row wears the ok look. With ticks, only
   the ticked rows are right (the unticked ones stay plain). Without it Next (.ch.cue:has(.opt.right)) and the boxes stay neutral. Struck wrong rows keep their x. */
function rightRest(ticked) {
  if (ticked.some(Boolean)) return;
  for (const o of opts()) if (!ticked.includes(o) && !o.classList.contains("wrong")) { o.classList.remove("kept"); o.classList.add("right"); glyph(o, "i-ok"); }
}
async function submitAll() {
  const on = ticked(), go = $("#mcGo");
  if (waiting()) { curfewNudge(); return; }
  if (!go || go.disabled || S.finished || busy) return;
  waitSubmitted();
  const mine = S, c = on.map(o => o.dataset.id), xs = S.prob.fix ? opts().filter(o => markOf(o) === "x" && fixOf(o)) : [];
  const f = Object.fromEntries(xs.map(o => [o.dataset.id, fixOf(o).querySelector("input").value.trim()]));
  const still = () => S === mine && ticked().map(o => o.dataset.id).join(",") + "|" + xs.map(o => fixOf(o).querySelector("input").value.trim()).join(",") === c.join(",") + "|" + Object.values(f).join(",");
  dropCheck(); setBusy(true);
  let r;
  try { r = await check(S.code, { choices: c, ...(S.prob.fix ? { fixes: f } : {}) }); } finally { setBusy(false); }
  if (S !== mine) return;
  if (r.verdict === "timeout") {                            // not a try: the ticks stay, retry resends them
    if (r.inc) queueCheck(submitAll, still, -1);            // BUG-C: re-send once when the network returns
    feedback(r); return;
  }
  const tick = c.map(id => S.prob.choices.find(x => x.id === id).md);
  if (r.verdict !== "invalid") record({ a: S.prob.fix ? { tick, fix: Object.fromEntries(xs.map(o => [o.dataset.l, f[o.dataset.id]])) } : tick, c, l: on.map(o => o.dataset.l),
    ...(S.prob.fix ? { f } : {}), ...(r.struck ? { s: r.struck } : {}), ...(r.fixWrong ? { w: r.fixWrong } : {}), ...(r.kept ? { k: r.kept } : {}) }, r);
  if (r.verdict === "correct") {
    for (const o of on) { o.classList.remove("kept"); o.classList.add("right"); glyph(o, "i-ok"); }   // no pop: Next is the one motion (T17b-1); kept turns right in place
    rightRest(on);
    for (const o of xs) fixOf(o).classList.add("ok", "done");
    finish();
  } else if (r.verdict === "wrong") {
    const o = r.struck && opts().find(x => x.dataset.id === r.struck), was = document.activeElement;
    const bad = r.fixWrong && opts().find(x => x.dataset.id === r.fixWrong); if (bad && fixOf(bad)) fixOf(bad).classList.add("bad");
    strike(o); if (r.triesLeft > 0) nudge(o, "jolt"); syncTicks();
    const kept = r.kept && keepOn() ? r.kept.map(id => opts().find(x => x.dataset.id === id)).filter(Boolean) : [];
    if (kept.length) {                                       // no pop: a miss is a wrong try. Focus goes to the first live empty row
      kept.forEach(keep); window.stemT?.("_kept", { n: kept.length });
      const n = opts().find(x => !x.disabled && !x.classList.contains("kept") && markOf(x) !== "on");
      if (n && r.triesLeft > 0 && (was === go || kept.includes(was))) { roving(n); n.focus(); }
    }
    if (o && fixOf(o) && was === go) fixOf(o).querySelector("input").focus();              // prove mode: the struck row needs its fix now
    else if (o && (was === o || (was === go && go.disabled))) { const n = opts().find(x => !x.disabled); if (n) { roving(n); n.focus(); } }
    else if (o && o.tabIndex === 0) { const n = opts().find(x => !x.disabled); if (n) roving(n); }
    if (r.triesLeft <= 0) finish();
  } else if (r.verdict === "pending") { for (const o of on) o.classList.add("pend"); if (r.inc) queueCheck(submitAll, still, S.tries.length - 1); }   // BUG-C: + the pending try record() just pushed
  else if (r.verdict === "locked") finish();
  feedback(r, Object.values(f).join(", "));                 // invalid here = a fix that can't be read
}

/* == §freeform == */
/* ---------- freeform: the same arrow, flush inside the input ---------- */
function wireFF() {
  const ins = [...document.querySelectorAll("#q .ans")], go = $("#ansGo"), pv = $("#preview"), mathy = /^(num|expr)$/.test(S.prob.type);
  for (const inp of ins) {
    inp.addEventListener("input", () => {
      draftPut(S.code, null, inp.value);
      go.disabled = ins.some(x => !x.value.trim());
      keyReset(go);
      const ff = $("#ff"); if (ff.classList.contains("bad")) { ff.classList.remove("bad"); go.hidden = false; }
      if (!pv) return;
      if (xOn(null)) { xPreview(pv, inp.value, null); const ln = $("#xline"); if (ln && ln.classList.contains("bad")) { ln.className = "xline"; ln.textContent = X_PROMPT; } return; }   // W137: the working + its value
      pv.innerHTML = "";
      const t = inp.value.trim(); if (!t || !mathy || typeof math === "undefined") return;
      try { pv.innerHTML = /^dne$/i.test(t) ? "DNE" : renderMath(answerTex(t), false); } catch { /* still typing */ }
      pvFit(pv);
    });
    /* Enter: next empty box first, submit when all are filled */
    inp.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const empty = ins.find(x => !x.value.trim());
      if (empty) empty.focus(); else submitFF();
    });
  }
  go.addEventListener("click", submitFF);
}
/* W91: the preview's room. One line is reserved (app.css); taller math ratchets it up (150 ms), it never shrinks while this question is open (the element is
   rebuilt per question), and past 3 lines the math scales down inside it: typing never moves the page more than the ratchet steps */
function pvFit(pv) {
  let w = pv.querySelector(":scope > .pvi");
  if (!w) { w = document.createElement("div"); w.className = "pvi"; w.append(...pv.childNodes); pv.append(w); }
  w.style.transform = "";
  const line = parseFloat(getComputedStyle(pv).minHeight) || 0, cap = 3 * line, nat = w.getBoundingClientRect().height;
  let need = nat;
  w.classList.toggle("scaled", cap > 0 && nat > cap);
  if (cap && nat > cap) { w.style.transform = `scale(${cap / nat})`; need = cap; }
  const room = pv._room || line;                             // unlocked, the box is the reserved line (its height: auto already grew with the new math)
  if (need <= room + 0.5) return;
  if (!pv._room) { pv.style.height = room + "px"; void pv.offsetHeight; }   // lock it at the line first, so the first step animates too
  pv._room = need; pv.style.height = need + "px";
}
/* ---------- W137 expression answers (todo 137; serve.py EXPR_MODE, expr.py): after one miss on a typed num answer / num part of an
   Exam 3 bank, the server's reply says exprMode and the box asks for the whole working (X_PROMPT). Under the box: the working, rendered
   (KaTeX), and its own value dim "(= 67.87)", live as they type (never the right answer: only what they typed). A bare number gets the
   prompt, a syntax slip a friendly line: neither is a try. A wrong working: Cluck opens with the 6 moves (diag.msg; L3 via POST /diagnose
   when L1 named no family), the off span underlined in the rendered working. The flag off: the server never says exprMode, nothing here runs. */
const X_PROMPT = "Type your whole working, e.g. 2.5*9.8/(pi*0.4^2)";   // expr.PROMPT
const XNAMES = /^(sqrt|sin|cos|tan|asin|acos|atan|exp|log|ln|abs|pi|g)$/i;
const xClean = t => String(t).replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/−/g, "-")
  .replace(/[A-Za-z]+/g, w => XNAMES.test(w) ? w.toLowerCase() : w);
const xImplicit = t => /(\d|\))\s*(?![eE][-+]?\d)[A-Za-z(]|\)\s*[\d.]/.test(t);                 // expr.py refuses hidden multiplying: no value then
const xVal = v => Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(3).replace(/\.?0+e/, "e").replace(/e\+?(-?\d+)/, "×10^$1") : String(Number(v.toPrecision(4)));
const xKey = i => i == null ? "ff" : "p" + i;
const xOn = i => !!S?.xm?.has(xKey(i));
function xPreview(pv, text, off) {
  if (!pv) return;
  const t = xClean(String(text || "").trim()).replace(/\bln\(/g, "log(");
  pv.innerHTML = "";
  if (!t || typeof math === "undefined") return;
  let node; try { node = math.parse(t); } catch { return; }                                    // still typing
  const opt = { parenthesis: "keep", implicit: "show" };
  let want = null, hit = false;
  if (off) try { want = math.parse(xClean(off).replace(/\bln\(/g, "log(")).toString(); } catch { want = null; }
  let tex;
  try { tex = node.toTex({ ...opt, handler: n => { if (want && !hit && n.toString() === want) { hit = true; return `\\htmlClass{xoff}{\\underline{${n.toTex(opt)}}}`; } } }); } catch { return; }
  let v = null;
  if (!xImplicit(t)) try { const r = node.evaluate({ g: Number(S?.prob?.g) || 9.8 }); if (typeof r === "number" && Number.isFinite(r)) v = r; } catch { v = null; }
  pv.innerHTML = `<span class="xexpr">${renderMath(tex, false)}</span>${v == null ? "" : ` <span class="xval">(= ${esc(xVal(v))})</span>`}`;
  if (pv.id === "preview") pvFit(pv);
}
function xEls(i) {                                                         // the box's preview (the working) and its prompt line
  if (i == null) {
    const pv = $("#preview"); if (!pv) return {};
    let ln = $("#xline"); if (!ln) { ln = document.createElement("p"); ln.id = "xline"; ln.className = "xline"; ln.setAttribute("aria-live", "polite"); pv.after(ln); }
    return { pv, ln, inp: $("#ans") };
  }
  const { row, box, inp } = partEls(i);
  let pv = row.querySelector(".xpv"), ln = row.querySelector(".xline");
  if (!pv) { pv = document.createElement("div"); pv.className = "preview xpv"; pv.setAttribute("aria-hidden", "true"); box.after(pv); }
  if (!ln) { ln = document.createElement("p"); ln.className = "xline"; ln.setAttribute("aria-live", "polite"); pv.after(ln); }
  return { pv, ln, inp };
}
function xOpen(i) {                                                        // the box now wants the whole working
  (S.xm ||= new Set()).add(xKey(i));
  const { ln, inp } = xEls(i);
  if (inp) inp.placeholder = X_PROMPT;
  if (ln) { ln.className = "xline"; ln.textContent = X_PROMPT; }
}
function xLine(i, r) {                                                     // not a try: the prompt again, or the syntax line
  const { ln } = xEls(i); if (!ln) return;
  ln.className = "xline " + (r.verdict === "unparsed" ? "bad" : "nudge");
  ln.textContent = r.verdict === "unparsed" ? r.syntax || "I can't read that working." : r.prompt || X_PROMPT;
  say(ln.textContent);
}
function xCluck(msg) {                                                     // Cluck's 6 moves, as his message; he opens (the wrong-answer prefetch path)
  if (!S || !msg) return;
  bridge.wishNew();
  Object.assign(bridge.wish, { text: msg, done: true, started: true, failed: 0, shown: msg.length, pos: msg.length, skip: true, at: 1, key: "expr|" + S.code, expr: true });
  bridge.wishPaint();
  bridge.clOpen("explain", ":is(#wish, .rbox) .wchip", true);
  if (bridge.wish.open) bridge.wishDraw();
}
async function xDiag(r, text, i) {                                         // a wrong working: underline + Cluck; L3 when L1 named no family
  const d = r.diag; if (!d) return;
  const { pv, ln } = xEls(i);
  if (pv) { pv.classList.remove("spent"); xPreview(pv, text, d.off?.span); }
  if (ln) { ln.className = "xline"; ln.textContent = ""; }
  xCluck(d.msg);
  if (!d.pending) return;
  const mine = S, w = bridge.wish;
  try {
    const rd = window.stemRedo.has(S.code) ? { round: window.stemRedo.get().n } : {};
    const res = await net("diagnose", { method: "POST", headers: { "content-type": "application/json", traceparent: traceparent() }, credentials: "same-origin",
      body: JSON.stringify({ code: S.code, expr: text, ...(i == null ? {} : { part: i }), ...rd }) });
    const o = res.ok ? await res.json() : null;
    if (!o || S !== mine || bridge.wish !== w || !o.msg) return;
    Object.assign(w, { text: o.msg, shown: o.msg.length, pos: o.msg.length });
    bridge.wishPaint(); if (w.open) bridge.wishDraw();
    if (pv && o.off?.span) xPreview(pv, text, o.off.span);
  } catch { /* the L1 moves stay */ }
}
async function submitFF() {
  const ins = [...document.querySelectorAll("#q .ans")], vals = ins.map(x => x.value.trim());
  if (vals.some(v => !v) || S.finished || busy) return;
  if (waiting()) { curfewNudge(); return; }
  dropCheck(); setBusy(true); waitSubmitted();
  const t = vals.join(" , ");
  vmark($("#ff"), null);   // a new verdict replaces the old mark, never stacks on it
  try {
    const mine = S, r = await check(S.code, { answer: vals[0] });
    if (S !== mine) return;
    const still = () => S === mine && [...document.querySelectorAll("#q .ans")].map(x => x.value.trim()).join(" , ") === t;
    if (r.verdict === "timeout") {                          // not a try: the text stays, retry resends it
      if (r.inc) queueCheck(submitFF, still, -1);           // BUG-C: re-send once when the network returns
      feedback(r); return;
    }
    if (r.verdict === "expr_needed" || r.verdict === "unparsed") { xOpen(null); xLine(null, r); return; }   // W137: not a try, the text stays
    const closes = r.verdict === "correct" || r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0);
    if (r.verdict !== "invalid") { record({ a: t }, r); const pv = $("#preview"); if (pv) { if (closes) pv.classList.add("spent"); else pv.innerHTML = ""; } }   // closing: the preview hides but keeps its room (nothing moves, T17b-1)
    if (r.diag) xDiag(r, vals[0], null);                    // W137: before feedback(), so wishOnWrong finds Cluck's 6 moves, not a new /explain
    else if (xOn(null)) { const ln = $("#xline"); if (ln) ln.textContent = ""; }
    if (r.exprMode && !closes) xOpen(null);
    if (r.verdict === "correct") { $("#ff").classList.add("ok", "done"); finish(); }
    else if (r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0)) finish();
    if (r.verdict === "pending" && r.inc) queueCheck(submitFF, still, S.tries.length - 1);   // BUG-C: + the pending try record() just pushed
    feedback(r, t);
  } finally { setBusy(false); }
}

/* ---------- proof (W107): a textarea (Enter = a new line, no new key handler), Check sends it to Cluck's grader ---------- */
const PROOF_MAX = 3000;                                    // serve.py PROOF_MAX
const PROOF_V = { correct: ["i-ok", "correct"], partial: ["i-x", "partly there"], wrong: ["i-x", "not yet"] };   // verdict text, sr-only (ui-v7: no visible chip; Nov 8: no rubric rows)
/* ICK4-WRAP (Tony Nov 18, 3a): under ui-v7 the proof field is a contenteditable div, not a <textarea>: a textarea cannot flow its text around
   anything, a div can (verdict-v7.css §ick4-wrap: a float with shape-outside at the content's foot = the Check key + the in-box duck).
   .pwrap = the scroller (keyboard mode) and the flex line that gives the float a height; #ans keeps the textarea's API through ceField(). Flag off: the textarea. */
const proofCE = () => root.classList.contains("ui-v7");
function proofField(p) {
  const a = `id="ans" class="ans" aria-label="Your answer"${p.how ? ' aria-describedby="how"' : ""} ${INPUT_ATTRS.replace(' enterkeyhint="send"', "")}`;
  return proofCE()
    ? `<div class="pwrap"><div ${a} contenteditable="plaintext-only" role="textbox" aria-multiline="true" tabindex="0" data-ph="Write your answer here"></div></div>`
    : `<textarea ${a} rows="8" maxlength="${PROOF_MAX}" placeholder="Write your answer here"></textarea>`;
}
/* the textarea API the ~30 readers use, on the div: .value (get / set), .disabled (get / set). Plain text only; maxlength by hand. */
function ceField(el) {
  if (el.contentEditable !== "plaintext-only") {   // an engine without plaintext-only (Firefox < 136): rich editing, pasted as text
    el.contentEditable = "true";
    el.addEventListener("paste", e => { const t = e.clipboardData && e.clipboardData.getData("text/plain"); if (t == null) return; e.preventDefault(); document.execCommand("insertText", false, t); });
  }
  const mode = el.contentEditable;
  const read = () => { const t = (el.innerText || "").replace(/\u00a0/g, " ").replace(/\r/g, ""); return t.endsWith("\n") ? t.slice(0, -1) : t; };   // the engine keeps one filler line break at the end
  const mark = () => el.classList.toggle("empty", !read());
  const end = () => { try { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch { /* not in the page */ } };
  Object.defineProperty(el, "value", { configurable: true, get: read, set(v) { el.textContent = v == null ? "" : String(v); mark(); } });
  Object.defineProperty(el, "disabled", { configurable: true, get: () => el.contentEditable === "false",
    set(on) { el.contentEditable = on ? "false" : mode; if (on) { el.setAttribute("aria-disabled", "true"); el.tabIndex = -1; } else { el.removeAttribute("aria-disabled"); el.tabIndex = 0; } } });
  /* the wrap float (verdict-v7.css §ick4-wrap): --wrap-w / --wrap-n = the notch (measured off the keys in the box), --wrap-f = the float's height.
     height: 100% alone is one line short when the notch itself pushes a new line (the percentage is resolved before the re-wrap), so grow it to the text. */
  const sc = el.parentElement, ff = el.closest(".ff");
  const textH = () => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); if (!b.height) return 0;
    return b.bottom - el.getBoundingClientRect().top + (/\n$/.test(el.textContent) ? parseFloat(getComputedStyle(el).lineHeight) || 22 : 0); };
  let last = "";
  const fit = () => {
    if (!el.isConnected) return;
    const top = sc.scrollTop, set = (f, w, n) => { el.style.setProperty("--wrap-f", f + "px"); el.style.setProperty("--wrap-w", w + "px"); el.style.setProperty("--wrap-n", n + "px"); };
    el.style.setProperty("--wrap-f", "0px");   // first: every read below is of this one layout (the box at its resting height)
    const keys = [...ff.querySelectorAll(":scope > button, :scope > .nx")].map(k => k.getBoundingClientRect()).filter(r => r.width && r.height);
    const a = el.getBoundingClientRect(), s = sc.getBoundingClientRect(), h0 = el.clientHeight;
    const w = keys.length ? Math.max(0, Math.ceil(a.right - Math.min(...keys.map(k => k.left)) + 12)) : 0;   // 12 = the key gap (verdict-v7.css --key-gap): wider than one mono space, so a wrapped line's hanging space never reaches under a key
    const n = keys.length ? Math.max(0, Math.ceil(s.bottom - (parseFloat(getComputedStyle(sc).paddingBottom) || 0) - Math.min(...keys.map(k => k.top)) + 6)) : 0;
    let f = h0;
    for (let i = 0; i < 4; i++) { set(f, w, n); const t = textH(); if (t <= f + 0.5) break; f = Math.ceil(t); }
    if (sc.scrollTop !== top) sc.scrollTop = top;
    last = f + "|" + w + "|" + n;
  };
  let raf = 0; const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; const was = last; fit(); if (last !== was) el.dispatchEvent(new Event("pwrap")); }); };   // never write inside an observer delivery (bug class write-inside-observer-delivery)
  new ResizeObserver(later).observe(sc);
  new MutationObserver(later).observe(ff, { childList: true, attributes: true, attributeFilter: ["hidden", "class"], subtree: true });   // the duck moves in / out, Check <-> Next
  el.addEventListener("input", () => { if (read().length > PROOF_MAX) { el.textContent = read().slice(0, PROOF_MAX); if (document.activeElement === el) end(); } mark(); fit(); });
  const setV = Object.getOwnPropertyDescriptor(el, "value").set;
  Object.defineProperty(el, "value", { configurable: true, get: read, set(v) { setV(v); fit(); } });
  mark(); later();
}
function wireProof() {
  const inp = $("#ans"), go = $("#ansGo"), sc = inp.closest(".pwrap") || inp;   // sc = the element that scrolls
  if (sc !== inp) ceField(inp);
  const fade = () => { const t = sc.scrollTop; sc.classList.toggle("pf-t", t > 1); sc.classList.toggle("pf-b", t + sc.clientHeight < sc.scrollHeight - 1); };   // ICK4-FADE: verdict-v7.css §proof-v7
  sc.addEventListener("scroll", fade, { passive: true }); inp.addEventListener("input", fade); new ResizeObserver(fade).observe(sc);
  inp.addEventListener("input", () => {
    draftPut(S.code, null, inp.value);
    go.disabled = !inp.value.trim();
    keyReset(go);
    proofLen(inp.value);
    const ff = $("#ff"); if (ff.classList.contains("bad")) { ff.classList.remove("bad"); go.hidden = false; }
  });
  go.addEventListener("click", submitProof);
  proofLen("");
}
/* the soft length guard (item.len.sentences [lo, hi]): a counter and a gentle note outside the range; Check is never blocked */
function proofLen(v) {
  const el = $("#plen"), r = S?.prob.len?.sentences; if (!el) return;
  if (!r) { el.hidden = true; return; }
  const n = (v.match(/[^.!?\n]+[.!?]*/g) || []).filter(x => /\w/.test(x)).length, [lo, hi] = r;
  el.hidden = false;
  el.textContent = `${n} sentence${n === 1 ? "" : "s"} (aim for ${lo === hi ? lo : lo + " to " + hi})` + (n && n < lo ? ". A little more?" : n > hi ? ". Maybe trim it a bit?" : "");
}
function rubricChips(g) {
  const el = $("#rubric"); if (!el) return;
  el.hidden = !g;
  const [, w] = PROOF_V[g] || PROOF_V.wrong;
  el.innerHTML = g ? `<span class="sr-only" data-v="${esc(g)}">${w}</span>` : "";
}
async function submitProof() {
  const inp = $("#ans"), v = inp ? inp.value : "";
  if (!v.trim() || S.finished || busy) return;
  dropCheck(); setBusy(true);
  try {
    const mine = S, host = () => (S === mine ? $("#stgp") : null), st = Stages.make({ host, cap: PROOF_TIMEOUT / 1000, initial: "read" });   // stages.js: the Check's real steps, live
    const r = await check(S.code, { answer: v }, st);
    if (S !== mine) { st.stop(); return; }
    if (r.verdict === "busy" || r.verdict === "timeout" || r.verdict === "pending") {   // not a try: the text stays
      if (r.inc) queueCheck(submitProof, () => S === mine && inp.value === v, -1);   // BUG-C: offline/timeout only (a "busy" grader reply has no inc: its retry key is the path)
      proofWait(r); return;
    }
    if (r.verdict !== "invalid") record({ a: v }, r);
    if (r.grade) rubricChips(r.grade);
    if (r.verdict === "correct") { $("#ff").classList.add("ok", "done"); finish(); }
    else if (r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0)) finish();
    if (r.verdict === "invalid") { $("#fb").innerHTML = `<p class="verdict bad">${icon("i-x")}<span>Write your answer here first (up to ${PROOF_MAX} letters).</span></p>`; bridge.layoutFreeze(); return; }
    feedback(r, "");
    if (r.verdict === "wrong" && r.triesLeft > 0) { const ff = $("#ff"); ff.classList.remove("bad"); vmark(ff, null); $("#ansGo").hidden = false; }   // the chips say what is wrong; the box stays open to edit, Check with it
  } finally { setBusy(false); }
}
/* the grader could not answer (no key, the hourly cap, a failure, an uploaded file): one wait line, with the S- code when there is one */
function proofWait(r) {
  const why = { off: "Cluck can't check proofs right now.", hourly: "Cluck needs a short break. Try again soon.", upload: "Proof checks need the hosted bank. Open it by code." }[r.why]
    || (r.verdict === "timeout" ? "Cluck is taking too long. Tap to try again." : "Cluck could not check it. Tap to try again.");
  $("#fb").innerHTML = `<p class="verdict wait">${icon("i-wait")}<span>${esc(why)}</span>${incHTML(r.inc)}${r.why === "upload" || r.why === "off" ? "" : `<button type="button" class="btn retry" id="retry" aria-label="Try again" title="Try again">${icon("i-retry")}</button>`}</p>`;
  const again = $("#retry"); if (again) again.addEventListener("click", () => { $("#fb").innerHTML = ""; bridge.layoutFreeze(); submitProof(); });
  say($("#fb").textContent.replace(/\s+/g, " ").trim());
  bridge.layoutFreeze();
}

/* == §multi == */
/* ---------- multi: every part has its own arrow, verdict, tries and lockout ---------- */
const partEls = i => { const r = document.querySelector(`#q .part[data-i="${i}"]`); return { row: r, box: r.querySelector(".ff"), inp: r.querySelector(".ans"), go: r.querySelector(".send"), hint: r.querySelector(".phint") }; };
/* a part's Check key. ui-v7 (Tony Nov 25): on every open part, dimmed + inert (disabled) while its box is empty, full once it has text, so the 60px
   slot never changes. Flag off: hidden until there is text. A shut part hides it (shutPart). */
function partKey(i) {
  const { inp, go } = partEls(i), has = !!inp.value.trim();
  if (S.parts[i]?.shut) return;
  if (root.classList.contains("ui-v7")) { go.hidden = false; go.disabled = !has; go.setAttribute("aria-disabled", String(!has)); if (!has) keyReset(go); }
  else { go.hidden = !has; go.disabled = false; go.removeAttribute("aria-disabled"); }
}
function wireParts() {
  S.parts = S.prob.parts.map(() => ({ shut: false, ok: false }));
  S.prob.parts.forEach((_, i) => {
    const { inp, go, box } = partEls(i);
    partKey(i);
    inp.addEventListener("input", () => { draftPut(S.code, i, inp.value); partKey(i); keyReset(go); box.classList.remove("bad"); vmark(box, null); if (xOn(i)) xPreview(xEls(i).pv, inp.value, null); });   // the arrow appears once there is text (like the code box); W137: the working + its value
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submitPart(i); } });   // Enter submits THIS box
    go.addEventListener("click", () => submitPart(i));
  });
}
/* a part is closed for good: right (green) or out of tries (dim). Disabled, not read-only: a tap doesn't focus it. */
function shutPart(i, ok) {
  const { box, inp, go } = partEls(i);
  S.parts[i].shut = true; S.parts[i].ok = ok;
  draftClear(S.code, i);
  box.classList.remove("bad"); box.classList.add("shut"); box.classList.toggle("ok", ok); box.classList.toggle("done", ok);
  for (const x of [inp, go]) { x.disabled = true; x.setAttribute("aria-disabled", "true"); }
  go.hidden = true;                                                            // a shut part's key leaves; its box mark carries the verdict
  vmark(box, ok ? "i-ok" : "i-lock");
}
/* J17: the grader never answered (the "Saved! Tap Copy..." / "Timeout! Tap to try again." notes in both feedback paths):
   tell Jev a check is pending, so it does not read the wait as "no answer". One stemT call, called from both paths;
   the queueCheck/dropCheck resend queue (BUG-C) is untouched. */
function pendNote(r) { if (r.verdict === "pending" || r.verdict === "timeout") window.stemT?.("_pend"); }
function partFeedback(i, r, typed) {
  pendNote(r);
  const { hint, box, go } = partEls(i), row = hint.parentElement;
  let h = "";
  if (r.verdict === "wrong" && !S.parts[i].shut) { box.classList.add("bad"); go.hidden = !root.classList.contains("ui-v7"); vmark(box, "i-x"); if (root.classList.contains("ui-v7")) keyVerdict(go, "bad"); }   // the box says it (IB-4: the key takes the verdict, then waits dim for the edit)
  else if (r.verdict === "invalid") h = `<p class="verdict bad">${icon("i-x")}<span>Oops! Can't read <code>${esc(typed)}</code>, try again!</span></p>`;
  else if (r.verdict === "pending") h = `<p class="verdict wait">${icon("i-wait")}<span>Saved! Tap Copy to send to Tony.</span>${incHTML(r.inc)}</p>`;
  else if (r.verdict === "timeout") h = `<p class="verdict wait">${icon("i-wait")}<span>Timeout! Tap to try again.</span>${incHTML(r.inc)}<button type="button" class="btn retry" aria-label="Try again" title="Try again">${icon("i-retry")}</button></p>`;
  if (hintOf(r)) {
    const hintWithQuack = quackHint(hintOf(r), S.code + ":part" + i + ":" + S.tries.length);
    h += `<div class="cluck">${icon("i-duck")}<div><div class="md">${md(hintWithQuack)}</div></div></div>`;
  }
  hint.innerHTML = h;
  row.classList.toggle("hinted", !!h);
  const again = hint.querySelector(".retry");
  if (again) again.addEventListener("click", () => { hint.innerHTML = ""; row.classList.remove("hinted"); bridge.layoutFreeze(); submitPart(i); });
  say((partEls(i).row.querySelector(".mk").textContent + " " + verdictWords(r) + " " + hint.textContent).replace(/\s+/g, " ").trim());
}
async function submitPart(i) {
  const { inp, hint } = partEls(i), v = inp.value.trim();
  if (!v || S.parts[i].shut || S.finished || busy) return;
  dropCheck(); setBusy(true, partEls(i).row);
  try {
    const mine = S, r = await check(S.code, { part: i, answer: v });
    if (S !== mine) return;
    const still = () => S === mine && partEls(i).inp.value.trim() === v;
    if (r.verdict === "timeout") {                          // not a try: the text stays, retry resends it
      if (r.inc) queueCheck(() => submitPart(i), still, -1);   // BUG-C: re-send once when the network returns
      partFeedback(i, r); bridge.layoutFreeze(); return;
    }
    if (r.verdict === "expr_needed" || r.verdict === "unparsed") { xOpen(i); xLine(i, r); bridge.layoutFreeze(); return; }   // W137: not a try
    if (r.verdict !== "invalid") record({ a: v, part: i }, r);
    if (r.verdict === "pending" && r.inc) queueCheck(() => submitPart(i), still, S.tries.length - 1);   // BUG-C: + the pending try record() just pushed
    if (r.diag) xDiag(r, v, i);
    if (r.exprMode && r.verdict === "wrong" && r.triesLeft > 0) xOpen(i);
    const spent = r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0);
    if (r.verdict === "correct") { shutPart(i, true); partFeedback(i, r, v); }
    else if (spent) { shutPart(i, false); partFeedback(i, r, v); const rv = reveal(r, i); if (rv) say(rv); }
    else partFeedback(i, r, v);
    if (mine.parts.every(x => x.shut)) { settle(); bridge.rewardMulti(mine); }
    else if (r.verdict === "correct" || spent) { const nxt = S.parts.findIndex(x => !x.shut); if (nxt >= 0 && [document.body, inp].includes(document.activeElement)) partEls(nxt).inp.focus(); }   // inp: Chromium 153 keeps focus on the just-disabled box until the next frame, 141 blurred at once (W100)
    bridge.layoutFreeze();
  } finally { setBusy(false); }
}
/* every part right or locked: the problem is finished. It counts as correct only if every part is right. */
function settle() {
  const right = S.parts.filter(x => x.ok).length, n = S.parts.length;
  S.solved = right === n;
  finish();
  $("#fb").innerHTML = S.solved ? ""                                         // every box shows its check: no words
    : `<p class="verdict bad">${icon("i-x")}<span>${right} of ${n} right.</span></p>`;   // no out-of-tries line (Q13): the shut boxes + Next say it
  say(S.solved ? "Correct." : "Out of tries, but you've done your best!");
}

/* ---------- attempts, feedback ---------- */
function record(a, r) {
  if (mockHold() && r.verdict === "wrong") { r.triesLeft = 0; delete r.hint; delete r.spot; delete r.correct; }   // one try (W103b): the wrong closes it
  const t = Date.now();
  /* "pending" is not a server verdict; the payload schema allows it for pre-server tries (COPY-PAYLOAD.md) */
  S.tries.push({ t, ...a, v: r.verdict });
  window.stemT?.("pick", { code: S.code, choice: a.c ?? null, part: a.part ?? null, right: r.verdict === "correct", verdict: r.verdict, tries_left: r.triesLeft ?? null, error: r.error, collide: r.collide, families: r.families, typed: a.c == null && typeof a.a === "string" && S.prob.type !== "proof" ? a.a : null });   // W107: a proof never rides in telemetry   // telemetry (telemetry.js drops error + collide + families + typed: on device only, except Tony's own devices, T36)
  /* SLIP_TIE spot: the reply's `spot` (a place in the formula) shows instead of `hint` only when Jev's gate says so (intent.js spotOk:
     improving + nearly there). Asked once, after the pick line; Jev off (no stemJev) = the plain hint. hintOf(r) reads the result */
  if (r.verdict === "wrong" && typeof r.spot === "string" && r.spot) r.shown = window.stemJev?.spot?.()?.ok === true ? "spot" : "hint";
  const mine = x => x.part === a.part;        // a multi counts wrong tries per part; the others have part undefined
  if (r.verdict === "wrong" && hintOf(r) && !r.repeat) S.hints.push({ t, ...(a.part != null ? { part: a.part } : {}), n: S.tries.filter(x => x.v === "wrong" && mine(x)).length, kind: r.shown === "spot" ? "spot" : r.error || "nudge" });
  if (typeof r.triesLeft === "number") S.triesLeft = r.triesLeft;
  if (r.verdict === "correct" || r.verdict === "wrong") saveDone(r);
  else if (r.verdict === "locked") syncServer(S);              // the server knows more than this page: ask it
  if (r.verdict === "correct" || r.verdict === "wrong") dispatchEvent(new CustomEvent("drill:answer", { detail: { code: S.code, right: r.verdict === "correct", ms: t - S.start } }));   // nav.js: the queue re-ranks
  bridge.rewardTry(a, r);
  if (r.verdict === "wrong") startWait();                                                                                       // the second try costs 10 s (sugar, 2-try items: startWait gates)
}

/* ---------- done questions: kept per bank + code across reloads (docs/design/DONE.md) ----------
   Record: { v: 2, units: [{ x, done, hint, gen, sigs? }], x, done, tries, hints }. One unit per problem, one per part for a multi.
   x = wrong tries, done = "open" | "correct" | "out". Top level (for the list): x = all wrong tries, done = "correct" when every
   unit is right, "out" when every unit is closed and one isn't, else "open".
   Never the answer or the right choice: a reopened question shows only what the student did. */
const doneStore = () => window.stemOffline && window.stemOffline.doneGet ? window.stemOffline : null;
const unitCount = p => p.type === "multi" ? p.parts.length : 1;
const freshUnit = () => ({ x: 0, done: "open", hint: null, gen: 0 });
function units(rec, p) {
  const n = unitCount(p), u = rec && Array.isArray(rec.units) ? rec.units : [];
  return Array.from({ length: n }, (_, i) => ({ ...freshUnit(), ...(u[i] || {}) }));
}
function wrapRec(us, tries, hints) {
  const x = us.reduce((a, u) => a + u.x, 0);
  const done = us.every(u => u.done === "correct") ? "correct" : us.every(u => u.done !== "open") ? "out" : "open";
  return { v: 2, units: us, x, done, tries, hints };
}
function saveDone(r) {
  const st = doneStore(); if (!st) return;
  const p = S.prob, max = maxTries(p), i = p.type === "multi" ? r.part ?? 0 : 0, us = units(st.doneGet(S.code), p);
  const x = Math.max(0, max - (typeof r.triesLeft === "number" ? r.triesLeft : max)), u = us[i];
  Object.assign(u, { x, done: r.verdict === "correct" ? "correct" : x >= max ? "out" : "open" });
  if (r.verdict === "wrong") u.hint = hintOf(r) || null;               // the hint the student saw for their own wrong answer (spot or plain)
  if (typeof r.gen === "number") u.gen = r.gen;
  if (off()) u.sigs = ((localState.get(p.type === "multi" ? `${S.code}#${i}` : S.code) || {}).wrong || []).slice();
  const rec = wrapRec(us, S.tries.filter(t => t.v === "correct" || t.v === "wrong"), S.hints.slice());
  if (window.stemRedo.has(S.code)) rec.round = window.stemRedo.get().n;   // a re-showing's record names its round (stemRedo.set, T41)
  st.donePut(S.code, rec);
  if (rec.done === "correct") doneExit(S);
}
/* all correct: nothing is left to type here, so after a beat to see the ticks the pad page and the keyboard step away and the
   question row (Next) comes back into view (Tony, Oct 3). Out of tries keeps the pad: the student may want to find the mistake. */
function doneExit(mine) {
  setTimeout(() => {
    if (S !== mine) return;                                                      // moved on already
    const a = document.activeElement; if (a && a !== document.body && a.blur && !a.matches(".nx") && !a.closest("#cluck, #q .vdrawer, #q .vk, #q .vkb")) a.blur();   // Next in the Check slot keeps focus (T17b-1); so does Cluck's sheet (opened in the beat), and the strip: its verdict icon / drawer take focus on purpose (a close inside the beat returns it to the icon)
    if (mtOpen) bridge.closeMT(false);
    if (swapOn) bridge.setSwap(false);
    root.classList.remove("dock-away", "bar-off");
    /* no scroll to the top any more (A1 audit): Next sits in the Check slot where the eye already is, and the card never moves after Check */
  }, 900);
}
/* upload mode: gradeLocal picks up where it was */
function seedLocal(code, rec, p) {
  units(rec, p).forEach((u, i) => { if (u.sigs || u.done !== "open") localState.set(p.type === "multi" ? `${code}#${i}` : code, { wrong: (u.sigs || []).slice(), done: u.done === "correct" }); });
}
/* show a record on the freshly rendered question: struck wrong choices, the student's right one, their last typed answer;
   closed = read-only. The right choice is never marked unless the student picked it. */
function paint(rec) {
  painting = true;                                          // a restore: Next shows still (no g-next-in), no focus, no nod
  try { paintRec(rec); } finally { painting = false; }
}
function paintRec(rec) {
  const p = S.prob, max = maxTries(p), us = units(rec, p);
  S.tries = (rec.tries || []).slice(); S.hints = (rec.hints || []).slice();
  if (p.type === "multi") {
    us.forEach((u, i) => {
      const last = S.tries.filter(t => t.part === i).pop(), { inp, go } = partEls(i);
      if (last && typeof last.a === "string") { inp.value = last.a; go.hidden = u.done !== "open"; }
      if (u.done !== "open") shutPart(i, u.done === "correct");
      if (u.done === "correct") partFeedback(i, { verdict: "correct" });
      else if (u.x > 0) { const r = { verdict: "wrong", triesLeft: Math.max(0, max - u.x), hint: u.hint || undefined }; partFeedback(i, r); }
    });
    if (S.parts.every(x => x.shut)) settle();
    return;
  }
  const u = us[0];
  S.triesLeft = Math.max(0, max - u.x);
  if (all(p)) {                                             // struck rows, then the last try's ticks and fixes (green if it was right)
    const opt = id => opts().find(x => x.dataset.id === id), last = S.tries[S.tries.length - 1];
    for (const t of S.tries) if (t.s) strike(opt(t.s));
    if (last && Array.isArray(last.c)) for (const o of last.c.map(opt)) {
      if (!o || o.disabled) continue;
      mark(o, "on");
      if (last.v === "correct") { o.classList.add("right"); glyph(o, "i-ok"); }
      else if (last.v === "wrong" && last.k && last.k.includes(o.dataset.id) && keepOn()) keep(o);
    }
    if (last && last.v === "correct") rightRest(Array.isArray(last.c) ? last.c.map(opt) : []);   // a right "tick none" has no ticked row to carry the look
    if (last && last.f) for (const [id, v] of Object.entries(last.f)) {
      const o = opt(id), f = o && fixOf(o); if (!f) continue;
      if (!o.disabled) mark(o, "x");
      f.querySelector("input").value = v;
      f.classList.toggle("bad", last.w === id); if (last.v === "correct") f.classList.add("ok", "done");
    }
    const live = opts().find(x => !x.disabled && !x.classList.contains("kept")); if (live) roving(live);
    syncTicks();
  } else if (p.type === "mc") {
    for (const t of S.tries) {
      const o = opts().find(x => x.dataset.id === t.c); if (!o) continue;
      if (t.v === "wrong") { o.classList.add("wrong"); o.disabled = true; o.setAttribute("aria-disabled", "true"); glyph(o, "i-x"); }
      else if (t.v === "correct") { o.classList.add("right"); glyph(o, "i-ok"); }
    }
    const live = opts().find(x => !x.disabled); if (live) roving(live);
  } else {
    const last = S.tries[S.tries.length - 1], inp = $("#ans");
    if (last && typeof last.a === "string" && inp) { inp.value = last.a; const go = $("#ansGo"); if (go) go.disabled = !inp.value.trim(); }
    if (u.done === "correct") $("#ff").classList.add("ok", "done");
  }
  if (p.type === "mc") placeKey();
  if (u.done !== "open") finish();
  if (u.done === "correct") feedback({ verdict: "correct" });
  else if (u.x > 0) feedback({ verdict: "wrong", triesLeft: S.triesLeft, hint: u.hint || undefined });
  if (!S.finished && S.triesLeft === 1) startWait();       // a reload / reopen with one try left: its saved deadline still holds (expired = ready, no new 10 s)
}
function repaint(rec) {
  Object.assign(S, { tries: [], hints: [], triesLeft: maxTries(S.prob), finished: false, selected: null });
  renderQuestion(); $("#fb").innerHTML = "";
  if (rec) paint(rec);
  draftRestore();
  bridge.layoutFreeze();
}
/* server mode: the server is the source of truth for tries, the record is a display cache. Per unit:
   server further: it wins. Cache further: stay locked, unless the server's gen is newer (Tony deleted the entry = reset). */
async function syncServer(mine) {
  const st = doneStore(); if (!st || !mine || off() || window.stemRedo.has(mine.code)) return;   // /state is the real history, not the round
  let s;
  try { const r = await net(`state/${mine.code}`, { credentials: "same-origin" }); if (!r.ok) { r.text().catch(() => {}); return; } s = await r.json(); }   // drain a 404 so the request completes
  catch { return; }                                            // unreachable or slow: the cache stands
  if (S !== mine || busy) return;
  const p = mine.prob, max = maxTries(p), c = st.doneGet(mine.code), us = units(c, p), ss = s.parts || [s];
  if (ss.length !== us.length || ss.some(x => typeof x.wrong !== "number")) return;
  let tries = c ? (c.tries || []).slice() : [], hints = c ? (c.hints || []).slice() : [], shown = false, quiet = false;
  ss.forEach((su, i) => {
    const u = us[i], sd = su.done ? "correct" : su.wrong >= max ? "out" : "open";
    const mineOf = t => p.type === "multi" ? t.part === i : true;
    if (su.wrong > u.x || (sd !== "open" && u.done === "open") || (sd === "correct" && u.done !== "correct")) {
      Object.assign(u, { x: su.wrong, done: sd, gen: su.gen }); shown = true;
    } else if (u.x > su.wrong || (u.done !== "open" && sd === "open")) {
      if (su.gen > (u.gen || 0)) {                             // Tony reset it by hand
        us[i] = { ...freshUnit(), gen: su.gen }; shown = true;
        tries = tries.filter(t => !mineOf(t)); hints = hints.filter(t => !mineOf(t));
        draftClear(mine.code, p.type === "multi" ? i : null);
      }
    } else if (u.gen !== su.gen) { u.gen = su.gen; quiet = true; }
  });
  const showRev = () => { if (S === mine && modeOf() === "sugar") ss.forEach((su, i) => { if (su.correct != null && !su.done) reveal({ verdict: "wrong", correct: su.correct, part: i }, i); }); };   // T19: a reload gets the answer again (never stored here)
  if (!shown && !quiet) { showRev(); return; }
  const rec = wrapRec(us, tries, hints);
  if (!rec.x && rec.done === "open" && !tries.length) st.doneDrop(mine.code); else st.donePut(mine.code, rec);
  if (shown) repaint(rec.x || rec.done !== "open" || tries.length ? rec : null);
  showRev();
}
/* Solved = the unit's done state (the server sync restores it), never the local try log alone (F2: a purged store left a solved item
   reading locked). Single: the unit record says correct. Multi: S.solved. A correct try is the fallback only when no done state exists. */
function isSolved(st) {
  if (!st) return false;
  if (st.prob.type === "multi") return !!st.solved;
  const u = doneStore()?.doneGet?.(st.code)?.units?.[0];
  return u && u.done ? u.done === "correct" : st.tries.some(x => x.v === "correct");
}
/* answered or out of tries: every answer control is off and looks it (dimmed, not-allowed, no hover); the right one keeps its ok look.
   Answer boxes are disabled, not just read-only, so a tap doesn't focus them (no focus ring, no keyboard) */
/* the retry tag (round 7 PICKER 9: retry-tag "Agreed" on the shadcn 6px shape): a re-showing says so at the top of the card, so a blank card
   never reads as lost work. Owes a miss = Pity roll, else Review; once closed: Avenged! / Reviewed, or Comes back later. No "+3" until
   D60 pays it. No lockout sub-lines (Tony, Oct 17: drop). */
const RTAG = { owe: ["Pity roll", "i-back"], won: ["Avenged!", "i-ok"], review: ["Review", "i-back"], kept: ["Reviewed", "i-ok"], out: ["Comes back later", "i-back"] };
function retryTag() {
  const t = $("#rtag"), r = window.stemRedo.get(), on = !!S && !!r && r.codes.includes(S.code);
  const won = !!S && S.finished && isSolved(S);
  const k = !on ? null : !S.finished ? (r.redeem !== false ? "owe" : "review") : won ? (r.redeem !== false ? "won" : "kept") : "out";
  t.hidden = true;   // RTAG-TOAST (Tony, Nov 16): no chip on the card; the state lands as a toast, once per question + state (the hidden tag keeps its words for state reads)
  t.className = "qtag rtag" + (k ? " rt-" + k : "");
  t.textContent = k ? RTAG[k][0] : "";
  const key = k && S.code + ":" + k;
  if (!k || key === rtagLast) return;
  rtagLast = key;
  const rd = k === "owe" && !painting ? bridge.rwRedoTip?.() : null, sub = rd && rd.line;   // the first Redeem on this device: "Gravity pulled you back for review."
  const v7 = document.documentElement.classList.contains("ui-v7");     // v7: the row toast's dim subtitle; else the plain toast's bold head + line
  window.stemToast?.show({ text: sub && !v7 ? RTAG[k][0] + "\n" + sub : RTAG[k][0], sub: (v7 && sub) || undefined, row: true, dock: true, onshow: rd ? rd.take : undefined, duck: k === "won" || k === "kept" ? "landmark" : "twist", at: () => $("#q"), until: Date.now() + 15000 });
}
let rtagLast = null;
/* PROGBAR-P4 (PORT-ARCH D2): a closed question = one notch submit, fed from finish() (settle() reaches it for a multi). State only, no DOM:
   saved under pbKey(bank) via pbLoad's tolerant read; blocked/throwing storage is a silent no-op. A restore (painting) is not a submit.
   A full set stays readable (the P8 set-end overlay reads it) and rolls over lazily: the next submit calls pbNext first (sets + 1, run carries).
   left = bank questions after this one not yet in the set (position-based; 0 on the last one ends a short set early). */
function pbFeed() {
  try {
    if (!bank || painting || !S) return;
    const k = pbKey(bank.code), st = pbLoad(localStorage.getItem(k));
    const multi = S.prob.type === "multi", n = multi ? S.parts.length : 1;
    const f = multi ? S.parts.filter(x => x.ok).length / n : isSolved(S) ? 1 : 0;
    const r = window.stemRedo?.get?.(), retry = !!r && r.codes.includes(S.code);
    if (pbFull(st)) pbNext(st);
    const at = bank.codes.indexOf(S.code), left = at < 0 ? undefined : bank.codes.slice(at + 1).filter(c => !st.notches.some(x => x.q === c)).length;
    pbSubmit(st, { q: S.code, f, retry }, left);
    localStorage.setItem(k, JSON.stringify(st));
    dispatchEvent(new CustomEvent("drill:pb"));   // P5: progbar.js re-reads the saved state (no payload; the storage is the truth)
  } catch { /* storage blocked: the bar state is optional */ }
}
function finish() {
  S.finished = true; cancelWait();
  draftClear(S.code);
  pbFeed();
  $("#q").classList.add("closed");
  $("#q").classList.toggle("solved", isSolved(S));   // right: the Key formulas box goes (Tony Nov 13: "no one would need it anymore")
  document.querySelectorAll("#q .opt, #q .ans, #q .send").forEach(x => { x.disabled = true; x.setAttribute("aria-disabled", "true"); });
  document.querySelectorAll("#q .send").forEach(b => { b._kA = keyAngle(b); b.hidden = true; });   // SHIPPED KEY: keep the spin angle for the Next that takes this slot
  placeKey();   // Next takes the Check slot in the final host (last try's tile / math last row / below row)
  cueNext();
  retryTag();
  const mine = S, still = painting;
  queueMicrotask(() => { if (S === mine) cueChip(still); });   // after feedback(): a wrong last try makes its own wish first (wishOnWrong)
}
/* ---------- T17b-1 DEFAULT CUE (r5/B cue3.html, the R3 REC set): a labelled Next lands in the Check slot of the last try ----------
   Every answer type: the mc row's own arrow slot, the num / expr / text box, the multi part's box, the pick-all Check row. The Check rect
   lies inside Next (96x48, right edges flush), so nothing moves and the card stays put. Focus goes to Next (no scroll); a held Enter
   (e.repeat) never skips a question. Live: g-next-in (app.css) lands it once; a restored question shows it still. No list (#qnav hidden)
   = nowhere to go, so no Next. */
let painting = false;
function nextBtn() {                                                             // the cue's Next: nav.js go(1), the same queue as the bar's Next
  const b = document.createElement("button");
  b.type = "button"; b.className = "nx" + (painting ? "" : " g-next"); b.setAttribute("aria-label", "Next question");
  b.innerHTML = `<span class="nf"><span>Next</span>${icon("i-tri")}${IB1_GO}</span>`;   // SHIPPED KEY: one arrow, no word, no plate (the span / sprite stay for screen readers, visually hidden)
  b.addEventListener("click", e => {
    e.stopPropagation();
    if (document.documentElement.classList.contains("ui-v7") && window.stemNavNext) { window.stemNavNext(); return; }   // ui-v7: the exact action of the top bar's Next (nav.js goNext), no detour through #qnext's state
    const n = $("#qnext");
    if (!n || n.disabled) { dispatchEvent(new CustomEvent("drill:note", { detail: { text: "No more questions, no more eggs." } })); return; }
    n.click();
  });
  return b;
}
function cueCarrier() {
  const p = S.prob, t = S.tries.at(-1) || {};
  if (all(p)) return { box: $("#q .chk"), send: $("#mcGo") };
  if (p.type === "mc") {
    if (!root.classList.contains("ui-v7")) {                                       // flag off: the tile key is still the MC Check
      const id = t.c ?? S.selected ?? $("#q .opt.right")?.dataset.id;
      const box = (id != null && [...document.querySelectorAll("#q .ch")].find(c => c.dataset.id === String(id))) || $("#q .ch");
      return { box, send: box && box.querySelector(".send") };
    }
    return { box: $("#q .chk"), send: $("#mcGo") };           // SHIPPED KEY: the MC key lives in the .chk row (the pick-all slot), never in a tile
  }
  if (p.type === "multi") { const e = partEls(typeof t.part === "number" ? t.part : p.parts.length - 1); return { box: e.box, send: e.go }; }
  return { box: $("#ff"), send: $("#ansGo") };
}
/* 114r v1f (Tony Nov 2: "build + ship"; mock brain mock-opus/114r/v1f.html): a closed typed single-field question in sugar is ONE reveal box. The field tints with the
   verdict and keeps the student's answer; Ask Cluck (the duck chip, adopted from #wish) is the field's flush right segment in Cluck's brown; Next sits outside the
   field, beside it; the line under it is a plain sentence. Nothing is added after Check, so nothing moves. Idempotent: called after every paint of the pieces */
const rboxOn = () => !!S && modeOf() === "sugar" && !!S.prob.wish && !["mc", "multi", "proof"].includes(S.prob.type);
const DUCK = `<svg class="dk" viewBox="0 2 24 20.5" aria-hidden="true"><ellipse cx="10" cy="16" rx="9" ry="6" fill="#f6a623"/><circle cx="15" cy="8" r="5" fill="#f6a623"/><path d="M19.5 7.5l4 1.5-4 1.6z" fill="#ff7a1a"/><circle cx="16" cy="7" r="1" fill="#222"/></svg>`;
function rboxSync() {
  const ff = document.querySelector("#q #ff.ff.cue");
  if (!ff || !rboxOn() || !S.finished) return;
  const ok = ff.classList.contains("ok");
  if (!root.classList.contains("ui-v7")) {                                 // KEY-ONE: under ui-v7 the closed box keeps its typed look (ring + tick) and Next is the Check key in its outside slot (verdict-v7.css §key); no joined reveal pill
    ff.classList.add("rbox");
    ff.classList.toggle("tight", ff.parentElement.clientWidth < 480);      // the label needs room: below it, the duck-only segment (the mock's 390 fallback)
  }
  const wb = document.querySelector("#wish .wbar"), btn = wb && wb.querySelector(".wchip");
  if (btn) {
    ff.querySelectorAll(":scope > .wchip").forEach(x => x.remove());
    const img = btn.querySelector(".dk");
    if (img) { const t = document.createElement("template"); t.innerHTML = DUCK; const svg = t.content.firstChild; if (img.classList.contains("g-nod")) svg.classList.add("g-nod"); img.replaceWith(svg); }
    btn.hidden = bridge.wishEl().hidden;
    ff.insertBefore(btn, ff.querySelector(".nx"));
    wb.remove();
  }
  if (ok && !document.querySelector("#q .ansl")) {                         // right: the line says it too; the value is what the student typed
    const u = S.prob, host = $("#preview"), v = $("#ans").value.trim();
    if (host && v) {
      let val = esc(v);
      if (u.type === "expr" && typeof math !== "undefined") { try { val = renderMath(answerTex(v), false); } catch { /* the plain text stands */ } }
      const unit = u.type === "num" && u.unit ? `<span class="ansv"><b>${val}</b> <span class="ansu">${esc(u.unit).replace(/\^(-?\d+)/g, "<sup>$1</sup>")}</span></span>` : `<b>${val}</b>`;
      host.classList.remove("spent"); host.innerHTML = ""; host.removeAttribute("aria-hidden");
      host.insertAdjacentHTML("beforeend", `<p class="ansl">${revDuck()}<span>That's it! The answer is </span>${unit}${bridge.mathCopyBtn("Copy answer", v)}</p>`);
      pvFit(host);
    }
  }
}
function cueNext() {
  document.querySelectorAll("#q .nx").forEach(x => x.remove());
  document.querySelectorAll("#q .cue").forEach(x => x.classList.remove("cue"));
  const nav = $("#qnav");
  if (!S || !nav || nav.hidden) return;
  const { box, send } = cueCarrier();
  if (!box || !send) return;
  const h0 = box.matches(".ch") ? box.offsetHeight : 0;                         // a row whose text rewraps round Next keeps Next on Check's old spot
  box.classList.add("cue");
  const nx = nextBtn();
  send.after(nx);
  const last = S && S.tries.at(-1), v = last && (last.v === "correct" ? "ok" : last.v === "wrong" || last.v === "locked" ? "bad" : "");
  if (v) {
    if (painting) { if (v === "bad") nx.classList.add("k-wait"); }   // restored: the same neutral arrow, still a live Next (T17b-1)
    else {
      /* the Next takes the Check's slot mid-spin: paint it as the frozen spinner once, so its d / rotate transition starts from there (seamless) */
      const ka = keyAngle(send), a = ka != null ? ka : (typeof send._kA === "number" ? send._kA : 0), s = keySvg(nx);
      nx.classList.add("k-spin"); if (s) s.style.rotate = a + "deg"; void nx.offsetWidth;
      keyVerdict(nx, v, send);
    }
  }   // SHIPPED KEY: verdict hold + exit on the Next; a reload shows the final state, no replay
  if (h0 && Math.abs(box.offsetHeight - h0) > 0.5) nx.style.top = h0 / 2 + "px";
  const g = box.closest(".choices.inline");                                     // pills: Next must fit its pill, else the rows stack
  if (g && (g.scrollWidth > g.clientWidth + 0.5 || [...g.querySelectorAll(".opt")].some(o => o.scrollWidth > o.clientWidth + 0.5))) g.classList.remove("inline");
  if (!painting) nx.focus({ preventScroll: true });
  rboxSync();
  if ($("#padFab") && !$("#padFab").hidden) requestAnimationFrame(() => bridge.fabPlace({ avoid: true }));      // Open notes steps off Next (A1: it sat on the 4th multi box)
}
/* keys (Tony, Oct 21 locks): Enter = Check (a picked choice, a typed box) and the chat send, and NEVER Next, even though Next keeps focus
   after Check and even under the level-up overlay. A held Space that sent Check never presses Next either (only its repeats drop). */
addEventListener("keydown", e => {
  if (!e.target.matches?.("#q .nx, #qnext")) return;
  if (e.key === "Enter" || (e.repeat && e.key === " ")) e.preventDefault();
}, true);
/* → = Next, ← = Prev (the bar's own buttons: nav.js's queue), only when focus is not in a choice list (there the arrows move the pick,
   and that handler takes the key first), a text box or the splitter. An overlay up: the first → only closes it (rewards/fx.js takes the
   key on capture, same as Escape); while it fades out the arrows still do nothing. */
const ARROW_OWN = "input, textarea, select, [contenteditable]:not([contenteditable=false]), .choices, [role=radiogroup], [role=listbox], [role=separator], #qlist";
addEventListener("keydown", e => {
  if ((e.key !== "ArrowRight" && e.key !== "ArrowLeft") || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (document.querySelector(".fx-ov")) { e.preventDefault(); return; }
  if (!e.target.matches?.("#q .nx") && e.target.closest?.(ARROW_OWN)) return;   // Next in the Check slot sits inside the choice row
  const nav = $("#qnav"), b = $(e.key === "ArrowRight" ? "#qnext" : "#qprev");
  if (!nav || nav.hidden || !b || b.disabled || b.hidden) return;
  e.preventDefault();
  b.click();
});
/* ---------- T19 SUGAR REVEAL (Tony, Oct 12): out of tries in sugar shows the right answer ----------
   The server sends `correct` only with the lockout and only in sugar (serve.py answer_of; a reload gets it from /state).
   mc: the missed answer gets a check (class right + reveal, neutral under ui-v7), and wrong picks stay struck with their x.
   Typed: an "Answer 2.02" line in the preview's room (a multi: the part's hint slot). Cluck's why is the wish already
   streaming for the wrong try (/explain). A reveal pays no XP and stays a miss (rewardTry). Diet never has r.correct. */
function reveal(r, part) {
  if (modeOf() !== "sugar" || !S || r.correct == null || r.verdict === "correct") return "";
  const p = S.prob, c = r.correct;
  if (p.type === "mc") {
    const ids = [].concat(c);
    for (const o of opts()) {
      if (ids.includes(o.dataset.id)) {
        if (all(p)) mark(o, "on");
        o.classList.remove("wrong"); o.classList.add("right"); o.classList.toggle("reveal", !o.classList.contains("kept")); glyph(o, "i-ok");   // kept = yours: solid
      } else if (all(p) && markOf(o) === "on" && !o.classList.contains("wrong")) strike(o);      // a ticked wrong row: struck, x
    }
    return "The right answer: " + opts().filter(o => ids.includes(o.dataset.id)).map(o => o.querySelector(".txt").textContent.trim()).join(", ") + ".";
  }
  const multi = p.type === "multi", i = multi ? (part ?? r.part) : 0, u = multi ? p.parts[i] : p;
  const host = multi ? partEls(i).hint : $("#preview"); if (!host) return "";
  if (p.type === "proof") {                                  // W107: the reference proof, as markdown with its math, under the box
    host.classList.remove("spent"); host.removeAttribute("aria-hidden");
    host.innerHTML = `<p class="ansl">${icon("i-ok")}<span>A proof</span></p><div class="md refmd">${md(String(c))}</div>`;
    return "A proof is shown under your box.";
  }
  let val = esc(c);
  if (u.type === "expr" && typeof math !== "undefined") { try { val = renderMath(answerTex(String(c)), false); } catch { /* the plain text stands */ } }
  host.querySelector(".ansl")?.remove();
  if (!multi) { host.classList.remove("spent"); host.innerHTML = ""; host.removeAttribute("aria-hidden"); }
  const unit = u.type === "num" && u.unit ? `<span class="ansv"><b>${val}</b>\u2009<span class="ansu">${esc(u.unit).replace(/\^(-?\d+)/g, "<sup>$1</sup>")}</span></span>` : `<b>${val}</b>`;   // W132: value green + thin space + unit in ink; copy = the value only
  const sentence = !multi && rboxOn();                       // 114r v1f: the line under the reveal box is a plain sentence, no check, no chip
  host.insertAdjacentHTML("beforeend", `<p class="ansl">${sentence ? `<span>Not it. The answer is\u00a0</span>` : `${icon("i-ok")}<span>Answer</span>`}${unit}${bridge.mathCopyBtn("Copy answer", String(c))}${sentence ? revDuck() : ""}</p>`);
  if (!multi) pvFit(host);                                   // W91: the reveal's line uses the preview's room (the same ratchet)
  if (multi) host.parentElement.classList.add("hinted");
  return "The answer: " + (host.querySelector(".ansl .ansv") || host.querySelector(".ansl b")).textContent.replace(/\s+/g, " ").trim() + ".";
}
/* the duck chip (sugar, questions with Cluck's key only): right = "See Cluck's steps", out of tries = "Ask Cluck". A tap pays no XP */
function cueChip(still) {
  if (mockHold()) return;
  if (modeOf() !== "sugar" || !S || !S.finished || !S.prob.wish) return;
  if (!bridge.wish || bridge.wish.code !== S.code || bridge.wish.idle) { bridge.wishNew({ started: false }); bridge.wishFromCache(bridge.wish); }
  if (!still && bridge.wish.nod == null) { if (cueRight()) bridge.wish.nod = nodGate(); else { bridge.wish.nod = false; nodMiss(); } }
  bridge.wishPaint();
  if (!still) window.stemCluckBtn?.sheen(cueRight() ? "right" : "out");      // the steps are ready (right) / Cluck can explain the last miss (out of tries): the one Ask Cluck button sheens (v7)
}
const cueRight = () => S.prob.type === "multi" ? !!S.solved : !!(document.querySelector("#q .opt.right:not(.reveal)") || $("#ff.ok"));   // a revealed row is the answer, not the student's pick
/* the calm nod (r5 BRIEF reward rule 4): the first 3 rights of a PT day nod, then about 1 in 3, never twice in a row, and always on a
   first-try right after a miss. One small record in this browser; blocked storage = no nod */
const ptDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const nodGet = () => { try { return JSON.parse(localStorage.getItem("stem-nod")) || null; } catch { return null; } };
function nodGate() {
  const day = ptDay(), first = !S.tries.some(t => t.v === "wrong");
  let st = nodGet();
  if (!st || st.day !== day) st = { day, n: 0, last: false, miss: !!(st && st.miss) };
  const n = st.n + 1, yes = n <= 3 || (first && st.miss) || (!st.last && n % 3 === 0);
  try { localStorage.setItem("stem-nod", JSON.stringify({ day, n, last: yes, miss: !first })); } catch { return false; }
  return yes;
}
function nodMiss() { const st = nodGet() || { day: ptDay(), n: 0, last: false }; st.miss = true; try { localStorage.setItem("stem-nod", JSON.stringify(st)); } catch { /* blocked */ } }
/* MC-HINT-FOLD (Tony Nov 23, option A): the hint keeps its place under the tiles (option B was measured: moving it above
   shifted every tile down 72 px and the phone fill then re-laid its rows). On a short phone screen the hint can land under
   the fold, so a miss brings it in with the least scroll; no smooth scroll under prefers-reduced-motion (cluck.js's rule). */
function hintFold(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.top >= 0 && r.bottom <= innerHeight) return;
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: bridge.reduceMQ?.matches ? "auto" : "smooth" });
}
function feedback(r, typed) {
  pendNote(r);
  if (r.verdict === "correct") rpUnmount();                                  // right: the repair box has done its job
  const fb = $("#fb");
  let h = "";
  /* right / wrong / out: the answer box (or the MC badge) shows the icon; no words on the page */
  const ff = S.prob.type === "mc" ? null : $("#ff");
  if (ff && r.verdict === "correct") vmark(ff, "i-ok");
  else if (ff && (r.verdict === "locked" || (r.verdict === "wrong" && r.triesLeft <= 0))) { ff.classList.remove("bad"); ff.classList.add("lock"); vmark(ff, "i-lock"); }
  else if (ff && r.verdict === "wrong") { ff.classList.add("bad"); $("#ansGo").hidden = root.classList.contains("ui-v7") ? false : !waiting(); vmark(ff, "i-x"); }   // the 10 s second-try wait: the Check stays up as the progress bar (IB-4: ui-v7 keeps it dimmed after the wait too)
  if (r.verdict === "invalid") h = `<p class="verdict bad">${icon("i-x")}<span>Oops! Can't read <code>${esc(typed)}</code>, try again!</span></p>`;
  else if (r.verdict === "pending") h = `<p class="verdict wait">${icon("i-wait")}<span>Saved! Tap Copy to send to Tony.</span>${incHTML(r.inc)}</p>`;
  else if (r.verdict === "timeout") h = `<p class="verdict wait">${icon("i-wait")}<span>Timeout! Tap to try again.</span>${incHTML(r.inc)}<button type="button" class="btn retry" id="retry" aria-label="Try again" title="Try again">${icon("i-retry")}</button></p>`;
  /* out of tries: no words on the page (Q13). The lock, the struck rows / box and Next in the Check slot say it; the screen reader hears verdictWords.
     The mock night (W103b) is the exception: one try, no hint, no Cluck, so the lock alone read as a dead end (Tony, Nov 3 18:14, img3): one line says why and where next */
  else if (mockHold() && r.verdict === "wrong") h = `<p class="verdict wait mock-next">${icon("i-back")}<span>Mock round: one try each. Tap Next. Misses come back at the end.</span></p>`;
  const hint = hintOf(r);
  const showHint = !!hint && !(r.verdict === "wrong" && ladderDue(r));           // a repair ladder replaces the miss hint card under the box (#fb)
  let quackHtml = "";
  if (showHint) {
    const hintWithQuack = quackHint(hint, S.code + ":" + S.tries.length);
    quackHtml = `<div class="cluck">${icon("i-duck")}<div><div class="md">${md(hintWithQuack)}</div></div></div>`;
  }
  /* a hint on a tick-all question with tries left sits in the empty room left of Check if it fits in 2 lines (Tony, Oct 5), else under the question.
     Phones: the Scratchpad button sits on that row, so under the question. */
  const chk = $("#q .chk"), gMC = $("#q .choices"); chk?.querySelector(".cluck")?.remove();
  const keyBelow = !!(chk && gMC && gMC.dataset.key === "below" && chk.parentElement === $("#q"));
  let inRow = !!(chk && keyBelow && showHint && r.verdict === "wrong" && r.triesLeft > 0 && !root.classList.contains("pad-off"));
  fb.innerHTML = h;
  if (inRow) {
    chk.insertAdjacentHTML("afterbegin", quackHtml);
    const m = chk.querySelector(".cluck .md"), lh = parseFloat(getComputedStyle(m).lineHeight) || 24;
    if (m.offsetHeight > 2 * lh + 2 || m.scrollWidth > m.clientWidth) { chk.querySelector(".cluck").remove(); inRow = false; }
  }
  if (!inRow && showHint) fb.insertAdjacentHTML("beforeend", quackHtml);
  const again = $("#retry");
  if (again) again.addEventListener("click", () => { fb.innerHTML = ""; bridge.layoutFreeze(); (S.prob.type === "mc" ? submitMC : S.prob.type === "proof" ? submitProof : submitFF)(); });
  const rev = reveal(r);
  say((verdictWords(r) + " " + rev + " " + fb.textContent + " " + (inRow ? chk.querySelector(".cluck").textContent : "")).replace(/\s+/g, " ").trim());
  bridge.layoutFreeze();
  rboxSync();
  /* SHIPPED KEY: no Next (a retry is still open) -> the Check itself wears the verdict; a restore is still */
  if (!document.querySelector("#q .nx") && (r.verdict === "wrong" || r.verdict === "locked")) {
    const go = cueCarrier().send;
    if (go) { if (painting) go.classList.add("k-wait"); else keyVerdict(go, "bad"); }
  }
  if (r.verdict === "wrong") { if (S && !S.prob.ladder) ladderStep(); bridge.wishOnWrong(); repairAfterMiss(r); if (showHint) hintFold(inRow ? chk.querySelector(".cluck") : fb.querySelector(".cluck")); }   // no ladder: each wrong try shows the next formula row, then the arrows
  window.stemBrainrot?.sync();
}

/* the hash routing (moved here from the boot section by split-app.mjs MOVE_TO_APP) */
const hashCode = () => location.hash.length > 1 ? normalizeLink(decodeURIComponent(location.hash.slice(1))) : null;
const fromHash = e => {                                                 // e: the hashchange event (a tap, Next, Back); boot calls without it
  const n = hashCode();
  if (e && n) asked = true;
  if (!n) { if (location.hash.length > 1) note(`Quack, can't open ${location.hash.slice(1, 40)}.`); return; }   // a #code that is no code (T16: said, not silent)
  if (n.prefix !== "BANK" && S && S.code === n.code && window.stemMock?.again?.(n.code)) return load(n.code);   // the mock starting on the open X3 Q1 (nav.js, W103b): its fresh round
  if (n.prefix === "BANK") { if (!bank || bank.code !== n.code) return openBank(n.code); }
  else if (!S || S.code !== n.code) return load(n.code);
};

export { $, S, asked, bank, check, cueRight, dock, drawFigures, esc, fitChoices, frReq, fromHash, hashCode, hideToast, icon, incHTML, inflight, isProof, mainEl, maxTries, md, mockHold, noteAt, obToast, off, oneBox, openBank, opts, painting, partEls, proofTyping, rboxSync, renderMath, reqInc, retryLoad, root, rpUnmount, say, select, snackChg, src, toast, waitReduced, xInc };
