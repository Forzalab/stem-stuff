/* repair.js: the Repair ladder (brain design-round-66 DESIGN-v3 §3, v2 §B). App chrome, not a reply format: the steps are author-time
   data (item.repair, SCHEMA.md), drawn by our code; nothing Cluck says goes through here. Graded on the device: the item is already a miss.

   Repair.mount(host, item, opts)   draws the ladder into host (replacing what is there); returns { el, destroy() }
       opts: { variant: "repair" | "alt" | "welcome" | "full", error, sheet, grade(value, n), answer, on(name, data) }
       answer = the full card's display string for an answer step with no key on the device (else its worked value)
       error = the slip family (slipMatch / a `wrong` entry: "sign", "drop+sign"), "SLIP_TIE" or null; sheet = { id: tex } for `sheet` steps
       grade(value, n) -> Promise<{ ok, answer? }>: grades a step that has no `ok` (the answer step: its key never ships, TONY-DECISIONS #29.7;
       the host wires it to POST /repair/<code>/check). Such a step takes the item's own type (a twin shares its template's ladder): mc = a
       pick of the item's choices, num = a number box; another type keeps the ladder's kind. Steps with `ok` grade here
       n = the 1-based try on that step; an `answer` (display string, 2nd miss, #33 A) = the worked solution: stem + answer, try struck, no hue
       on: repair_done { why_ok, variant, ladder, auto } · repair_skip { variant } · repair_next { } (full, after the study pause)
   Repair.blankStep(item, error)    the step id the slip lives in, or null (= the fallback ladder). stemJev.repairBlank's signature

   Which steps are blank (v2 §B):
     repair   family matched → that `fam` step blank + its why; the steps before and after worked; `answer` blank
              no family / SLIP_TIE → fallback: all worked, `answer` blank, why on step 1. Never only a red box
     alt      the item's `alt` ladder by the same rule (no authored alt → the main ladder, fallback only: never the same blank twice)
     welcome  every step blank, why on the fam step (else step 1); unfailable: a wrong tap is a hint, no red, no auto-fill
     full     the worked solution, every step ✓; Next dim for STUDY_MS, then "come back later" is the student's call
   LOOK: html.ui-v7 (both variants, not `full`) draws the step page (.rp[data-look="step"], brain picks/STEPS-SPEC.md): a rail of step lines, the open
   step's question + duck, its answers as bento tiles (bento.js stemBento.lay) and ONE verdict line .say holding the words, Skip and the one button.
   Flag off and `full` draw the list described here.
   A step: reveal one at a time (done = one ✓ line, active = open, future = a dim label). Welcome keeps the form instead (W129, PLAN L6 "no
   jank"): every step's input is drawn from the start and never leaves its place: future = an inert preview, active = live, done = locked
   with the pick marked (the ✓ in the head); a row never shrinks, so a tap changes its own row and the next one and moves nothing else. A wrong try: ✗ on it + the miss line; TRIES
   wrong → the step HOLDS (tap, right answer, reason, Skip) until the button, then fills itself in with its why shown and
   moves on (a generated step has no key: no hold, it is skipped). ✓ / ✗ are glyphs, never hue alone. All text lands as textContent;
   `$..$` math goes through Graph.tex (escapes the text around it).
   Lines (copy/repair-lines.js, contract v2): doneBy{L1,L2,L3,tail} else done; hintBy{far[],two,three[]} by the welcome wrong-tap count else
   hint; auto / intro.<variant> "" or missing = no line (an auto-filled step's number badge gets data-auto instead). The fallback tab
   (no slip family) is the short pool LADDER_TABS in this file, picked by the item's code; intro.fallback is not read.
*/
(function (root) {
  "use strict";
  const TRIES = 2;            // TUNABLE (v2 §B): wrong tries on one step before it fills itself in
  const STUDY_MS = 10000;     // TUNABLE (DESIGN-v3 §3): the full solution's study pause before Next is live
  const TOL = 0.02;           // a `num` step's relative tolerance when it names none
  const LADDER_TABS = ["Let's waddle!", "One step, quack.", "Step by step.", "Waddle with me!"];   // short fallback tabs; the shared tab also truncates safely
  const L = () => root.__stemRepairLines || {};
  const v7 = () => !!(root.document && root.document.documentElement.classList.contains("ui-v7"));

  const any = a => Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a;   // one of a rotation (Math.random: stubbed in tests)
  /* the fallback tab, picked by the item's code: the same item always says the same line (no Math.random, no flicker) */
  function tabLine(code) {
    let n = 0;
    for (const ch of String(code || "")) n = (n * 31 + ch.codePointAt(0)) >>> 0;
    return LADDER_TABS[n % LADDER_TABS.length];
  }
  const ladderOf = item => (item && item.repair && item.repair.steps) || [];
  function blankOf(steps, error) {
    if (!error || error === "SLIP_TIE") return null;
    const fams = String(error).split("+");
    const s = steps.find(s => s.fam && s.id !== "answer" && fams.includes(s.fam));
    return s ? s.id : null;
  }
  const blankStep = (item, error) => blankOf(ladderOf(item), error);

  /* ---- small DOM helpers: text only, math through Graph.tex ---- */
  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) put(el, text);
    return el;
  }
  function put(el, s) {
    s = String(s);
    if (s.includes("$") && root.Graph && root.Graph.tex) el.innerHTML = root.Graph.tex(s);   // Graph.tex escapes everything outside $..$
    else el.textContent = s;
  }
  /* "$x$." -> "$x.$": a mark alone wraps to the head of the next line. Pieces are paired as Graph.tex pairs them, so a mark inside a formula stays there */
  function glue(s) {
    const p = String(s).split("$");
    for (let i = 1; i + 1 < p.length; i += 2) if (p[i] && /^[.,?]/.test(p[i + 1])) { p[i] += p[i + 1][0]; p[i + 1] = p[i + 1].slice(1); }
    return p.join("$");
  }
  const TEXOP = { "−": "-", "×": "\\times", "÷": "\\div", "·": "\\cdot" };
  const fillTex = (st, v) => "$" + String(st.tex).replace("▢", v == null ? "\\square" : (TEXOP[v] || v)) + "$";
  const num = s => parseFloat(String(s).replace(/−/g, "-").replace(/,/g, "").trim());

  /* a 2-row quiz grid (`grid: true`, SCHEMA.md): the answer step is one tap, so each of the 4 sets is a chip. "none" = nothing ticked
     (serve.py GRID_NONE); "a,b" = both, the id list /repair/<code>/check splits */
  const gridOpts = ([a, b]) => [{ id: "none", md: "Neither" }, { id: a.id, md: `${a.md} only` }, { id: b.id, md: `${b.md} only` }, { id: `${a.id},${b.id}`, md: "Both" }];

  /* ---- the step look (ui-v7, brain picks/STEPS-SPEC.md): rail, question + duck, answer tiles, ONE verdict line ---- */
  const EYE = { x: '<path d="M57 31l10 10M67 31L57 41" fill="none" stroke="#16110d" stroke-width="4.5" stroke-linecap="round"/>', happy: '<path d="M56 38q6-9 12 0" fill="none" stroke="#16110d" stroke-width="4.5" stroke-linecap="round"/>',
    look: '<circle cx="60" cy="38" r="4.5" fill="#16110d"/><path d="M54 27l12-3" fill="none" stroke="#16110d" stroke-width="4.5" stroke-linecap="round"/>' };
  const duck = (eye, k) => `<svg class="dk ${k}" viewBox="0 0 104 104" aria-hidden="true"><g class="da"><ellipse cx="46" cy="76" rx="38" ry="25" fill="#efedf7"/><path d="M84 76a38 25 0 0 1-19 21.6C58 90 56 76 60 60c10 1 20 6 24 16z" fill="#8d544b"/><path d="M22 74q16 14 34 0" fill="none" stroke="#cbc4da" stroke-width="5" stroke-linecap="round"/><g class="dh"><path d="M42 54q20 16 41 3" fill="none" stroke="#efedf7" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="40" r="25" fill="#5a9440"/><path d="M84 36l18 6-18 8z" fill="#f7ca57"/><g class="de">${EYE[eye]}</g></g></g></svg>`;
  const ico = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${id}"></use></svg>`;
  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const inkWidth = k => { const R = [...k.querySelectorAll(".katex-html .base, :scope > .base")].map(x => x.getBoundingClientRect()); return R.length ? Math.max(...R.map(r => r.right)) - Math.min(...R.map(r => r.left)) : 0; };
  /* a formula stays on ONE line: shrunk to its box, down to 48%, then it scrolls sideways */
  function fitMath(el) {
    el.querySelectorAll(".opt, .tx, .st.end .hero").forEach(b => {
      const k = b.querySelector(".katex");
      if (!k || b.textContent.trim() && b.querySelectorAll(".katex").length !== 1) return;
      k.style.fontSize = "";
      const w = inkWidth(k); if (!(w > 0)) return;
      const vg = b.classList.contains("opt") ? 2.6 * (b.querySelector(".rp-vg")?.getBoundingClientRect().width || Math.min(1.125 * remPx(), el.offsetWidth * .055)) : 0;
      const room = (b.classList.contains("hero") ? b.closest(".st").clientWidth : b.clientWidth) - vg;
      if (w > room) { const f = parseFloat(getComputedStyle(k).fontSize) / parseFloat(getComputedStyle(k.parentElement).fontSize); k.style.fontSize = (f * Math.max(.48, room / w * .985)).toFixed(3) + "em"; }
    });
  }
  /* formulas, then the head (end: duck beside or on top; else the title takes the big size when it fits one line), then the verdict line's shape */
  function fitStep(el) {
    if (!el.isConnected) return;
    fitMath(el);
    const end = el.querySelector(".st.end"), t = el.querySelector(".hero:not(.big)"), s = el.querySelector(".say");
    if (end) { const f = end.querySelector(".katex-html") || end.querySelector(".hero"); end.classList.toggle("stk", (end.clientWidth - (inkWidth(f) || f.scrollWidth)) / 2 < 1.08 * end.querySelector(".dk").getBoundingClientRect().width); }
    if (t) { t.classList.add("lg"); if (t.getBoundingClientRect().height > 2.5 * remPx() || t.scrollWidth > t.clientWidth + 1) t.classList.remove("lg"); }
    if (s) { s.classList.toggle("big", s.offsetWidth < 15 * remPx()); s.classList.toggle("flat", !!end || s.offsetHeight > innerHeight * .4); }
  }

  function mount(host, item, o = {}) {
    const variant = o.variant || "repair";
    if (root.stemMock && root.stemMock.on() && variant !== "welcome") return { el: null, destroy() {} };   // the night-before mock (W103b): no ladder until it ends
    const alt = variant === "alt" && item.repair && item.repair.alt;
    const steps = alt ? alt.steps : ladderOf(item);
    const welcome = variant === "welcome", full = variant === "full";
    const blank = variant === "repair" || alt ? blankOf(steps, o.error) : null;
    const fam = steps.findIndex(s => s.why && s.fam);
    const whyAt = full ? -1 : blank ? steps.findIndex(s => s.id === blank) : welcome && fam >= 0 ? fam : 0;
    const keyless = st => st.id !== "answer" || st.ok != null ? st             // a twin shares its template's ladder (todo 117): the answer step
      : item.type === "mc" && item.grid && (item.choices || []).length === 2 ? { ...st, kind: "pick", opts: gridOpts(item.choices) }   // a 2-row grid: one chip per set
      : item.type === "mc" ? { ...st, kind: "pick", opts: item.choices }        // with no key takes the SHOWN item's type, not the ladder's kind
      : item.type === "num" ? { ...st, kind: "num", opts: undefined, tol: item.tol } : st;
    const S = steps.map(keyless).map((st, i) => ({
      st, i, worked: full || (!welcome && st.ok != null && st.id !== "answer" && st.id !== blank),
      ask: i === whyAt && !!st.why, state: full ? "done" : "future", ok: false, why: null, tried: new Set(), whyTried: new Set(), miss: "", auto: false
    }));
    let whyOk = true, autos = 0, finished = full, timer = 0, gone = false, solved = null, finalWrong = false;   // solved = { wrong, answer } once the server sends it
    let missed = false, taps = 0;                                               // any wrong try (done level); welcome wrong taps on this item (hint tier)
    let at = null, came = "", openId = "", fitQueued = 0;                        // step look: the step on screen, how the student got to it, the solved line that is open
    const widths = new WeakMap();                                               // a tile's width changes (turn the phone, late layout): lay the tiles and fit again
    const watch = root.ResizeObserver && new ResizeObserver(entries => {
      let n = 0;
      for (const e of entries) { const w = Math.round(e.contentRect.width); if (widths.get(e.target) !== w) { widths.set(e.target, w); n = 1; } }
      if (n && !fitQueued) fitQueued = requestAnimationFrame(() => { fitQueued = 0; const g = el.querySelector(".choices"); if (g && root.stemBento) root.stemBento.lay(g); fitStep(el); });
    });
    if (welcome && o.saved && Array.isArray(o.saved.steps)) {                    // V3: resume the guided-step position on return
      for (let i = 0; i < S.length; i++) {
        const sv = o.saved.steps[i]; if (!sv || sv.id !== S[i].st.id) continue;
        const s = S[i];
        if (sv.hold && sv.state === "active") s.hold = sv.hold;
        if (sv.state === "done") {
          s.state = "done"; s.ok = true;
          if (sv.val !== undefined) s.val = sv.val;
          if (sv.why !== undefined && sv.why !== null) s.why = sv.why;
          if (sv.miss) s.miss = sv.miss;
          if (sv.missGone) s.missGone = true;
          if (sv.auto) s.auto = s.given = true;
          if (sv.skipped) s.skipped = true;
        } else if (sv.state === "active") {
          s.state = "active";
          if (sv.val !== undefined) s.val = sv.val;
          if (sv.miss) s.miss = sv.miss;
        }
      }
      if (typeof o.saved.whyOk === "boolean") whyOk = o.saved.whyOk;
      if (o.saved.missed) missed = true;
      if (typeof o.saved.autos === "number") autos = o.saved.autos;
    }
    const liveSeen = new Set();                                                 // VK-DRAW: a mark animates on the draw that earns it, not on a later redraw
    let drawn = false;                                                          // nor on the first draw: a reload and a worked step are still
    const firstLive = key => { if (liveSeen.has(key)) return false; liveSeen.add(key); return drawn; };
    const optsOf = st => st.opts || (st.kind === "pick" && item.choices) || [];
    const emit = (name, data) => { if (o.on) o.on(name, data); };
    function hint() {                                                            // welcome: tap 1 far, 2 two, 3+ three; old shape: the one hint
      const H = L().hintBy;
      if (!H) return L().hint || "";
      taps++;
      return any(taps === 1 ? H.far : taps === 2 ? H.two : H.three) || "";
    }
    function doneLine() {                                                        // L1 no wrong try, L2 some, L3 the answer was revealed
      const D = L().doneBy;
      return D ? (D[solved || full ? "L3" : missed ? "L2" : "L1"] || "") + (D.tail || "") : L().done || "";
    }

    const el = h("section", "rp ai-skin");                                      // Cluck's token scope (app.css .ai-skin), as the welcome box: its rim's --ai-line
    el.dataset.variant = variant; el.dataset.ladder = alt ? "alt" : "main";
    el.setAttribute("aria-label", "Repair");
    host.replaceChildren(el);

    /* ---- the state machine: finish the active step, open the next one that needs the student ---- */
    function advance() {
      for (const s of S) {
        if (s.state === "done") continue;
        if (s.worked) s.ok = true;
        if (s.ok && (!s.ask || s.why != null)) { s.state = "done"; continue; }
        s.state = "active"; return;
      }
      if (!finished) { finished = true; if (!doneSent) emit("repair_done", { why_ok: whyOk, variant, ladder: el.dataset.ladder, auto: autos, final_wrong: finalWrong }); }
    }
    function fillIn(s) {                                                         // out of tries: the step fills itself in, its why shown
      if (o.gen) { s.ok = true; s.skipped = true; s.miss = ""; return; }         // a generated step has no answer here: it is skipped, nothing revealed
      if (!s.ok) s.given = true;                                                 // the value itself was filled in (not only its why)
      s.ok = true; s.auto = true; autos++;
      if (s.ask && s.why == null) { s.why = s.st.why.ok; whyOk = false; }
      s.miss = L().auto || "";
    }
    const ladderEmit = ok => { try { if (root.stemT) root.stemT("_ladder", { ok: !!ok }); } catch (e) { /* J8: Jev's on-device ladder fact (telemetry drops "_" names) */ } };
    const judged = (s, v, right, said) => { ladderEmit(right); judge(s, v, right, said); };
    function tryValue(s, v) {
      const st = s.st;
      if (st.ok == null && o.grade) {                                            // the key is on the server: one grade in flight at a time
        if (s.busy) return;
        s.busy = true; s.n = (s.n || 0) + 1;
        if (!o.gen && !welcome && s.tried.size + 1 >= TRIES) { const had = el.contains(document.activeElement); s.hold = { v: String(v), kind: "value", pending: true }; settle(); parked = had; }   // 2nd try in flight: tap marked, step locked, no green yet, Skip stays
        else quiet();
        let t; const late = o.gen ? [] : [new Promise(ok => { t = setTimeout(ok, 12000, null); })];   // net() stops its timer at the headers: a body that never comes is no verdict
        Promise.race([Promise.resolve(o.grade(v, s.n, st.id)).catch(() => null), ...late]).then(r => {   // a rejected grade (empty / HTML 200) = null
          clearTimeout(t); s.busy = false;
          if (gone) return;
          if (o.gen) {                                                           // a generated proof step: the reply is {ok} only, never an answer
            if (r && r.expired) return emit("repair_expired", {});              // the keys are gone (404): the host says so and unmounts
            if (!r || typeof r.ok !== "boolean") return;                         // a network blip is not a wrong try
            return judged(s, v, r.ok);
          }
          if (!r || typeof r.ok !== "boolean") {                                 // no verdict (500, timeout, offline, unreadable or no body): not a miss, not a try; the answer stays, one line says so
            s.n--; el.querySelectorAll("[aria-busy]").forEach(b => b.removeAttribute("aria-busy"));
            if (s.hold) {
              const a = document.activeElement, free = !a || a === document.body || el.contains(a), typed = st.kind === "num" || st.kind === "expr";
              s.hold = null; settle(typed);
              const i = el.querySelector('.rp-step[data-state="active"] .rp-in, :scope > .rp-val-ui .rp-in');   // step page: the field stands outside the rail
              if (i) { i.value = String(v); i.dispatchEvent(new Event("input")); if (s.inField && free && !navigator.maxTouchPoints) i.focus({ preventScroll: true }); }   // never opens a touch keyboard by itself
            }
            const line = el.querySelector(".say > div"), li = line || el.querySelector('.rp-step[data-state="active"]');
            const note = "Cluck could not check it. Tap to try again.";          // app.js proof check's words
            if (li) { li.querySelectorAll(".rp-miss").forEach(m => m.remove()); li.append(line ? h("p", "rp-miss", note) : hintEl(note, false)); if (line) fitStep(el); }
            return;
          }
          const waiting = !!s.hold; s.hold = null;
          if (r.ok === true || r.answer == null) return judged(s, v, r.ok === true, typeof r.hint === "string" ? r.hint : "");   // todo 130: the server's slip / wrong line
          const p = st.kind === "pick" && optsOf(st).find(p => p.id === v);         // the step fills in with it; no miss / auto line under it
          const why = (st.miss && st.miss[v]) || (typeof r.hint === "string" && r.hint) || "";
          missed = true; s.tried.add(String(v)); ladderEmit(false);
          s.hold = { v: String(v), kind: "value", answer: String(r.answer), wrong: p ? p.md : String(v) }; s.miss = why || (waiting ? L().miss || "" : s.miss);
          told(s); settle();
        });
        return;
      }
      judged(s, v, st.kind === "num" ? Math.abs(num(v) - Number(st.ok)) <= (st.tol != null ? st.tol : TOL) * (Math.abs(Number(st.ok)) || 1)
        : String(v) === String(st.ok));
    }
    function judge(s, v, right, said) {                                         // said: the server's {error, hint} line for this miss (a slip family), else ""
      const st = s.st;
      if (right && variant === "repair" && s === S[S.length - 1]) { const p = st.kind === "pick" && optsOf(st).find(p => p.id === v); emit("repair_answer", { value: v, md: p ? p.md : String(v) }); }   // opt-in: the final answer graded right (app.js repairPick)
      if (right) { s.ok = true; s.val = v; if (welcome) s.missGone = true; else s.miss = ""; }   // welcome: the hint line keeps its room, emptied (a row never shrinks)
      else {
        s.tried.add(String(v)); missed = true; s.missGone = false;
        const h = welcome ? hint() : L().miss || "";
        s.miss = (st.miss && st.miss[v]) || said || h;
        if (welcome && s === S[S.length - 1]) {                                   // V3: ONE wrong FINAL answer ends the welcome and unlocks Cluck
          s.miss = (st.miss && st.miss[v]) || said || "";                       // bank reason only: no "keep trying" line on a locked step
          s.hold = { v: String(v), kind: "value", final: true, ...(st.ok != null ? { right: String(st.ok) } : {}) };
          settle();
          return;
        }
        if (!welcome && s.tried.size >= TRIES) {
          if (o.gen) fillIn(s);                                                   // generated step: no key ever, today's skip
          else { s.hold = { v: String(v), kind: "value", ...(st.ok != null ? { right: String(st.ok) } : {}) }; told(s); }
        }
      }
      settle();
    }
    function tryWhy(s, i) {
      const w = s.st.why;
      if (i === w.ok) { s.why = i; if (welcome) s.missGone = true; else s.miss = ""; }
      else {
        whyOk = false; s.whyTried.add(i); missed = true; s.missGone = false;
        s.miss = (w.miss && w.miss[i]) || (welcome ? hint() : L().miss || "");   // the chip's own line (todo 76), else the generic one
        if (!welcome && s.whyTried.size >= TRIES) {
          if (o.gen) fillIn(s);
          else { s.hold = { v: String(i), kind: "why", right: String(w.ok) }; told(s); }
        }
      }
      settle();
    }
    let doneSent = false;
    function told(s) {                                                           // repair_done still fires when the 2nd miss lands on the last open step (same count as before, also under Skip)
      if (welcome || doneSent || s !== S[S.length - 1] || (s.ask && s.hold.kind !== "why" && s.why == null && s.st.ok != null)) return;
      doneSent = true; emit("repair_done", { why_ok: whyOk && !(s.ask && s.why == null), variant, ladder: el.dataset.ladder, auto: autos + 1, final_wrong: finalWrong });
    }
    function release(s) {                                                        // the button: from here on it is today's fill-in
      const hd = s.hold; if (!hd || hd.pending) return;
      s.hold = null;
      if (hd.final) { finalWrong = true; whyOk = false; s.ok = true; s.auto = s.given = true; s.val = hd.v; }
      else if (hd.answer != null) { solved = { wrong: hd.wrong, answer: hd.answer }; fillIn(s); s.miss = ""; s.shown = hd.answer; }
      else fillIn(s);
      settle();
    }
    function dressHold(s, li, box) {                                             // marks the held step's tiles; returns { head, tail, why } (null while the reply is on its way)
      const hd = s.hold;
      li.dataset.hold = hd.pending ? "pending" : "shown";
      let right = hd.right;
      if (right == null && hd.answer != null) { const m = optsOf(s.st).find(p => p.md === hd.answer); if (m) right = String(m.id); }
      (box ? [li, box] : [li]).forEach(x => x.querySelectorAll("input, button.rp-chip, .rp-check").forEach(c => { c.disabled = true; }));
      if (box) box.querySelectorAll(".rp-chip").forEach(c => {
        const k = c.dataset.why != null ? c.dataset.why : c.dataset.v;
        if (k === hd.v) { c.classList.add("rp-tried"); if (!c.querySelector(".rp-vg")) c.insertAdjacentHTML("beforeend", mark("i-x", firstLive(`x:${s.st.id}:${k}`))); }
        if (right != null && k === right) { c.classList.add("rp-right"); c.insertAdjacentHTML("beforeend", mark("i-ok")); }
      });
      const inp = box && box.querySelector(".rp-in"); if (inp) { inp.value = hd.v; inp.classList.add("rp-in-bad"); }
      if (hd.pending) return null;
      const green = box && box.querySelector(".rp-right");
      const W = L().held || {}, say = x => String(W.answerIs || "").replace("{x}", () => String(x));   // a function: a $math$ answer is not a replace pattern
      const head = hd.final ? W.notQuite : W.notThatEither;
      const tail = green ? W.green : hd.answer != null ? say(hd.answer) : inp && right != null ? say(right) : "";
      const why = hd.kind === "why" ? (s.st.why.miss && s.st.why.miss[hd.v]) || "" : !hd.final && s.miss === L().miss ? "" : s.miss;   // the generic "try again" line is not a reason
      return { head, tail, why };
    }
    const heldStep = () => S.find(s => s.hold && !s.hold.pending && s.state === "active");
    function goLabel(held) {
      const W = L().held || {};
      return held.hold.final ? W.nextQuestion : held !== S[S.length - 1] ? W.nextStep : held.hold.right == null && held.hold.answer == null ? W.goOn : W.seeFull;   // no key from the server (unreadable input): promise no answer
    }
    function goBtn(label, icon, cls, onTap) {
      const b = h("button", cls, label);
      b.type = "button"; b.insertAdjacentHTML("beforeend", ico(icon)); b.addEventListener("click", onTap);
      return b;
    }
    function nextQuestion() {                                                    // the guided start's own Next when the app gave one, else the top bar's
      const own = el.closest("section.wl")?.querySelector(":scope > .nx");
      if (own) own.click(); else if (root.stemNavNext) root.stemNavNext(); else document.querySelector("#qnext")?.click();
    }

    /* one line per step on the rail; a solved line is a button that opens its label and reason */
    function railEl(s, act, why, tried, end) {
      const st = s.st, li = h("li", "rp-step"), ok = s.state === "done" || (s === act && why), val = ok && !s.skipped ? shown(s) : "";
      li.dataset.id = st.id; li.dataset.state = s.skipped ? "skipped" : s.state;
      if (s === act) { li.setAttribute("aria-current", "step"); if (s.hold) li.dataset.hold = s.hold.pending ? "pending" : "shown"; }
      const opens = s.state === "done" && !!val, nd = h("span", "nd"), tx = h(opens ? "button" : "span", "tx"), mine = ok && !s.given && !s.skipped && (!s.worked || s.why != null && !s.auto);
      nd.innerHTML = "<i></i>";
      if (s === act && !why && tried) { nd.classList.add("x"); nd.firstChild.innerHTML = ico("i-x"); }
      else if (mine) { nd.classList.add("y"); nd.firstChild.innerHTML = mark("i-ok", firstLive(`h:${st.id}`)); }
      if (val) tx.append(h("span", "rp-val", val));
      else if (s === act && !why && st.kind === "fill") { const t = h("span", null, fillTex(st, null)); t.querySelectorAll(".amsrm, .mord").forEach(e => { if (e.textContent === "□") { e.className = "bk"; e.textContent = "?"; } }); tx.append(t); }
      else if (s === act && !why) tx.append(h("span", "bk", "?"));
      else tx.append(h("span", "rp-label", st.label));
      li.append(nd, tx);
      if (opens) {                                                              // a line that shows its label already has nothing to open
        const mo = h("div", "mo");
        mo.append(h("i", "rp-label", st.label));
        if (s.ask && s.why != null) mo.append(h("i", "rp-because", st.why.opts[st.why.ok]));
        mo.hidden = s === S[S.length - 1] || !end && openId !== st.id;
        tx.type = "button"; tx.setAttribute("aria-expanded", String(!mo.hidden));
        tx.addEventListener("click", () => { openId = openId === st.id ? "" : st.id; mo.hidden = !mo.hidden; tx.setAttribute("aria-expanded", String(!mo.hidden)); fitStep(el); });
        li.append(mo);
      }
      return li;
    }
    /* the open step's answers as the main question's bento tiles (bento.js lays them out) */
    function tilesEl(s, why) {
      const src = why ? whyUi(s) : valueUi(s), opts = src.querySelector(".rp-opts");
      if (!opts) return src;                                                      // a typed step: the number field, no tiles
      const g = h("div", "choices rp-tiles"), tiles = [...opts.children];
      g.setAttribute("role", "group");
      tiles.forEach((b, i) => {
        b.querySelectorAll(".rp-x").forEach(x => x.remove());
        const t = h("span", "txt"), glyphs = [...b.querySelectorAll(":scope > .rp-vg")], c = h("div", "ch");
        glyphs.forEach(x => x.remove());
        t.append(...b.childNodes); b.append(t, ...glyphs); b.classList.add("opt"); c.dataset.id = String(i); c.append(b); g.append(c);
      });
      g.dataset.cs = tiles.every(b => { const c = b.firstChild.cloneNode(true); c.querySelectorAll(".katex").forEach(x => x.remove()); return c.textContent.trim().length <= 3; }) ? "math" : "text";
      for (const type of ["click", "keydown"]) g.addEventListener(type, e => e.stopPropagation());   // the guided start sits inside #q: app.js must not take a step tile for an answer of the question
      return g;
    }
    function drawStep() {
      const W = L().say || {}, H = L().held || {}, last = S[S.length - 1];
      const act = S.find(s => s.state === "active") || null, end = !act;
      const why = !!(act && act.ask && act.ok && act.why == null);
      const key = act ? act.st.id + (why ? "?" : "") : "";
      const moved = at !== null && at.key !== key;
      if (moved) {
        const p = at.s, filled = p && (p.auto || p.skipped);
        came = !p || p === act && !why ? "" : filled ? "filled" : "won";
        if (filled && p !== last) openId = p.st.id;
      }
      at = { key, s: act };
      if (act && (act.hold || (why ? act.whyTried : act.tried).size)) came = "";   // the green praise for the step before ends at the first tap on this one
      const pending = !!(act && act.hold && act.hold.pending), held = act && act.hold && !act.hold.pending ? act : null;
      const set = act && (why ? act.whyTried : act.tried), tried = !!(set && set.size && !pending);
      const auto = !!(solved || finalWrong || last.auto), skipped = S.some(s => s.skipped);
      const ol = h("ol", "rp-steps");
      for (const s of S) ol.append(railEl(s, act, why, tried, end));
      /* the head: the question of the open step, the duck beside it */
      const st = h("div", end ? "st end" : "st"), hero = h("h2", end ? "hero big" : "hero"), wrap = h("div");
      const ask = item.ask || (item.body || []).filter(b => b.type === "text").map(b => [].concat(b.md)[0]).pop();
      put(hero, glue(end ? (!last.skipped && shown(last)) || last.st.label : why ? act.st.why.q || L().why
        : act === last && /^(Pick the answer|Final answer)$/.test(act.st.label) && ask ? ask : act.st.ask || act.st.label));
      wrap.append(hero); st.append(wrap);
      st.insertAdjacentHTML("beforeend", duck(end ? (auto || skipped ? "look" : "happy") : tried ? "x" : "look", end && !auto && !skipped ? "k-ok" : tried ? "k-no" : ""));
      const box = act ? tilesEl(act, why) : null;
      if (moved) { wrap.classList.add("in"); box?.classList.add("in"); }
      const marked = act && act.hold ? dressHold(act, ol.querySelector(`[data-id="${act.st.id}"]`), box) : null, words = held && marked;
      /* THE verdict line: the only place that speaks */
      const cls = tried ? "x" : end ? (auto || skipped ? "n" : "y") : came === "won" ? "y" : "n";
      const line = h("div", "say " + cls), body = h("div"); let head = h("p");
      line.setAttribute("role", "status");
      if (cls !== "n") line.innerHTML = ico(cls === "x" ? "i-x" : "i-ok");
      const nx = !act ? "" : why ? W.reason : act === last ? W.answer : act.st.kind === "fill" ? W.fill : act.st.kind === "num" || act.st.kind === "expr" ? W.type : W.pick;
      const bold = t => head.append(h("b", null, t)), more = t => head.append(document.createTextNode(t));
      if (words) bold(words.head);
      else if (tried) {
        const left = box.querySelectorAll(".rp-chip:not(.rp-tried)").length;
        bold(H.notQuite);
        if (left) more(" " + (left === 1 ? W.other : W.another));
      } else if (end) bold(skipped && !auto ? doneLine() : auto ? W.shown : W.earned);
      else if (came === "won") { bold(W.yes); more(" " + (why || act === last ? W.now : W.next) + " " + nx + "."); }
      else if (came === "filled") { more((why ? W.now : act === last ? W.lastOne : W.nextStep) + " "); bold(nx); }
      else head = lead(act, nx);
      body.append(head);
      const reason = words ? [words.tail, words.why].filter(Boolean).join(" ") : tried && (welcome || act.miss !== L().miss) ? act.miss : "";
      if (reason) body.append(h("p", "rp-miss", reason));
      if (end && !(skipped && !auto)) body.append(h("p", "rp-done", auto ? W.read : doneLine()));
      line.append(body);
      if (!end && !welcome) {
        const sk = h("button", "rp-skip", W.skip);
        sk.type = "button"; sk.setAttribute("aria-label", L().skip); sk.addEventListener("click", () => emit("repair_skip", { variant }));
        line.append(sk);
      }
      if (held) line.append(goBtn(goLabel(held), goLabel(held) === H.seeFull ? "i-key" : "i-go", "go rp-go", () => release(held)));
      else if (end) line.append(goBtn(H.nextQuestion, "i-go", "go", nextQuestion));
      el.replaceChildren(ol, st, ...(box ? [box] : []), line);
      if (box && box.classList.contains("choices") && root.stemBento) root.stemBento.lay(box);
      fitStep(el);
      if (watch) { watch.disconnect(); el.querySelectorAll(".opt").forEach(b => watch.observe(b)); watch.observe(el); }
    }

    function lead(act, nx) {                                                     // the neutral line: "Fix step 3: pick one"
      const p = h("p", "", (L().say[welcome ? "step" : "fix"]) + " " + (act.i + 1) + ": ");
      p.append(h("b", null, nx));
      return p;
    }
    function quiet() {                                                           // a grade is on its way with no redraw: a green line goes neutral in place (the field keeps its text)
      came = "";
      const line = el.querySelector(".say.y"), act = S.find(s => s.state === "active");
      if (!line || !act) return;
      const W = L().say || {}, k = act.st.kind;
      line.style.minHeight = line.getBoundingClientRect().height + "px";        // shorter words must not pull the page under the student
      line.classList.replace("y", "n"); line.querySelector(":scope > svg")?.remove();
      line.querySelector("p").replaceWith(lead(act, act === S[S.length - 1] ? W.answer : k === "fill" ? W.fill : k === "num" || k === "expr" ? W.type : W.pick));
    }
    let parked = false;                                                          // the focus was on the step when its tiles locked for the grade
    function settle(stay) {                                                      // stay: the caller places the focus itself
      const a = document.activeElement, focusIn = !stay && (el.contains(a) || parked && (!a || a === document.body)), was = at && at.key;   // moved elsewhere in the wait: left there
      parked = false;
      advance(); draw();
      if (focusIn) {
        let f = el.querySelector(':is(.rp-step[data-state="active"]:has(.rp-head), .choices, .rp-val-ui) :is(button:not(:disabled), input:not(:disabled))') || el.querySelector(".rp-next, .go");
        if (f && f.matches("input") && !document.documentElement.classList.contains("kbup")) {   // WebKit reveals a focused text box even with preventScroll: one off screen
          const r = f.getBoundingClientRect();                                  // takes the focus on its row instead (Tab goes on into it)
          if (r.top < 0 || r.bottom > innerHeight) { f = f.closest(".rp-step") || f.closest(".rp-val-ui"); f.tabIndex = -1; }
        }
        if (f) f.focus({ preventScroll: true });                                // focus never scrolls the page under the student (W129 L6); a new step scrolls in seat()
      }
      if (at) seat(at.key !== was || !!heldStep() || !!el.querySelector(".say.flat.x"), at.key !== was);
    }
    /* the room for a message (tiles + 10rem) that the scroller lacks under the card: made once, when the step opens (the first one: at the start), so a wrong tap moves 0 px
       and covers no tile (1280x800: the message lay over the tiles). It stays until the next step; the end card has none. */
    function makeRoom() {
      const card = el.closest("section.wl") || el, box = el.querySelector(".st:not(.end) + .choices, .st:not(.end) + *:not(.say)");
      let sc = card.parentElement; while (sc && !/auto|scroll/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      sc ??= document.scrollingElement;
      const y = sc.scrollTop; card.style.marginBottom = "";
      const low = sc === document.scrollingElement ? innerHeight : sc.getBoundingClientRect().bottom;
      const lack = box ? box.getBoundingClientRect().bottom + 10 * remPx() - low - (sc.scrollHeight - sc.clientHeight - sc.scrollTop) : 0;
      if (lack > 0) card.style.marginBottom = Math.ceil(lack) + "px";
      sc.scrollTop = y;
    }
    /* the step page's own scroll, never on a wrong tap (giant text apart): a new step or the end card once, so its tiles and the room for a
       message (.say scroll-margin) are on screen; the held 2nd miss once, by what its message covers; with the keyboard up, the field and the message under it */
    let wide = root.innerWidth, seated = false, turnT;
    function seat(move, opens) {
      requestAnimationFrame(() => {
        const say = el.querySelector(".say"), head = el.querySelector(".st"), i = el.querySelector(".rp-in:focus");
        const kb = !!i && document.documentElement.classList.contains("kbup");
        if (gone || !say || !(move || kb)) return;
        seated ||= move;
        if (opens && !kb) makeRoom();
        const how = { block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" };
        say.style.position = "static";
        (kb ? say : head).scrollIntoView({ block: "nearest" });                 // first what may give way, last what must be seen
        (kb ? i : say).scrollIntoView(how);
        say.style.position = "";
      });
    }
    const onView = () => {
      requestAnimationFrame(() => seat(false));                                 // the keyboard came up or went (after app.js layoutDock's own pass)
      if (wide === root.innerWidth || !el.dataset.look) return;                 // height alone (address bar) moves nothing
      wide = root.innerWidth; clearTimeout(turnT);
      turnT = setTimeout(() => {                                                // a new width (tablet turned, window narrower) makes the room again, after shell.js's own pass (120 ms)
        if (gone) return;
        if (seated) seat(true, true); else makeRoom();                          // the first step stays where it is: the student may still read the question
      }, 200);
    };
    root.visualViewport?.addEventListener("resize", onView);

    /* ---- drawing ---- */
    function shown(s) {                                                          // a step's worked value, as text / $math$
      if (s.shown != null) return s.shown;                                     // the server's display string, as is
      const st = s.st, ok = st.ok != null ? st.ok : s.val;                     // no key here: the value the server took (none if it filled in)
      if (ok == null) return "";
      if (st.kind === "pick") { const p = optsOf(st).find(p => p.id === ok); return p ? p.md : ""; }
      if (st.kind === "sheet") return o.sheet && o.sheet[ok] ? "$" + o.sheet[ok] + "$" : String(ok);
      if (st.kind === "fill") return fillTex(st, ok);
      return String(ok) + (st.unit ? " " + st.unit : "");
    }
    const V7 = () => !!root.document && root.document.documentElement.classList.contains("ui-v7");
    const VG = {                                                                 // the main tiles' glyphs, inline with pathLength 1 under ui-v7 so a live mark can draw on (#764's vk-draw)
      "i-ok": '<path pathLength="1" d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
      "i-x": '<path pathLength="1" d="M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path pathLength="1" d="M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    };
    /* LADDER-STATES: the inline glyphs (i-ok / i-x). ui-v7: the same paths as the main tiles, so the shared .vmark-live draw applies;
       flag off / the lab keeps index.html's sprite (<use>) exactly as before. */
    function mark(id, live) {
      const cls = "rp-vg" + (live ? " vmark-live" : "");
      return V7() && VG[id]
        ? `<svg class="${cls}" viewBox="0 0 24 24" data-v="${id}" aria-hidden="true" focusable="false">${VG[id]}</svg>`
        : `<svg class="${cls}" data-v="${id}" aria-hidden="true" focusable="false"><use href="#${id}"></use></svg>`;
    }
    function okMark(live) {                                                      // the step head's ✓ (same draw under ui-v7; welcome.css hides it until done)
      return V7()
        ? `<svg class="rp-ok${live ? " vmark-live" : ""}" viewBox="0 0 24 24" data-v="i-ok" aria-hidden="true" focusable="false">${VG["i-ok"]}</svg>`
        : '<span class="rp-ok">✓</span>';
    }
    function hintEl(text, gone) {                                                // LADDER-STATES: one .hintcard (app.css --hint-fill / --hint-edge), duck in front
      const m = h("p", "rp-miss hintcard");
      m.insertAdjacentHTML("afterbegin", '<svg class="hintcard-ico" aria-hidden="true" focusable="false"><use href="#i-duck"></use></svg>');
      m.append(h("span", "hintcard-t", text));
      if (gone) { m.hidden = true; m.setAttribute("aria-hidden", "true"); } else m.setAttribute("aria-live", "polite");   // emptied after the right pick: no room kept (was visibility:hidden = the gap under an answered step)
      return m;
    }
    function chip(text, data, onTap, s, key, tried) {
      const b = h("button", "rp-chip", text);
      b.type = "button"; Object.assign(b.dataset, data);
      if (tried.has(key)) {                                                     // LADDER-STATES (Tony Nov 18): a tried-wrong chip says so in every variant (ui-v7: the wrong fill + a cross)
        b.classList.add("rp-tried"); b.insertAdjacentHTML("beforeend", mark("i-x", firstLive(`x:${s.st.id}:${key}`)));
        if (!welcome) { b.disabled = true; b.append(h("span", "rp-x", "✗")); }   // welcome stays tappable (unfailable); the glyph text only where it locks
      }
      b.addEventListener("click", () => onTap(s, data.why != null ? Number(data.why) : data.v));
      return b;
    }
    function valueUi(s) {
      const st = s.st, box = h("div", "rp-val-ui");
      if (st.kind === "num" || st.kind === "expr") {                             // expr (generated proof steps): the same box, a text keyboard
        const f = h("form", "rp-num"), fld = h("span", "rp-field"), inp = h("input", "rp-in"), go = h("button", "rp-check");
        go.append(h("span", "rp-check-t", L().check || "Check"));
        go.insertAdjacentHTML("beforeend", '<svg class="ib1-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12 L8.5 12 L12 12 L15.5 12 L19 12 M13 6 L16 9 L19 12 L16 15 L13 18" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg>');   // ui-v7: the shipped key's one glyph (verdict-v7.css §key); flag off: the word
        inp.type = "text"; inp.inputMode = st.kind === "expr" ? "text" : "decimal"; inp.autocomplete = "off";
        if (st.kind === "expr") inp.placeholder = "e.g. 2" + (st.var || "k") + "+4"; inp.setAttribute("aria-label", st.label);
        go.type = "submit";
        let at;                                                                 // did the field have the focus before the press? (a click moves it to the key first)
        go.addEventListener("pointerdown", () => { at = document.activeElement === inp; });
        f.addEventListener("submit", e => { e.preventDefault(); s.inField = document.activeElement === inp || !!at; at = false; if (inp.value.trim()) { go.setAttribute("aria-busy", "true"); tryValue(s, inp.value); } });   // Enter submits natively: no key handler
        const idle = () => { go.disabled = !inp.value.trim(); };                 // KEY-ALL: an empty box leaves the key dimmed + inert, full once there is text
        inp.addEventListener("input", idle); idle();
        fld.append(inp); if (st.unit) fld.append(h("span", "rp-unit", st.unit));   // the unit sits inside the box, like the typed answer's .unit
        f.append(fld, go); box.append(f);
        return box;
      }
      if (st.kind === "fill") box.append(h("div", "rp-tex", fillTex(st, null).replace("$", "$\\displaystyle ")));
      const opts = h("div", "rp-opts rp-val-opts");
      const list = st.kind === "pick" ? optsOf(st).map(p => [p.id, p.md]) : st.kind === "sheet" ? st.pool.map(id => [id, o.sheet && o.sheet[id] ? "$" + o.sheet[id] + "$" : id])
        : st.opts.map(v => [v, v]);
      for (const [v, text] of list) opts.append(chip(text, { v }, tryValue, s, String(v), s.tried));
      box.append(opts);
      return box;
    }
    function whyUi(s, mask) {
      const w = s.st.why, box = h("div", "rp-why"), q = h("p", "rp-q", w.q || L().why || "Why is that?");
      if (mask) {                                                                // the preview (LADDER-UI): its real words keep the room, unseen; a
        box.classList.add("rp-mask");                                            // neutral question shows over them ("Why half?" before d/2 gives the answer away)
        const real = h("span", "rp-real"); real.append(...q.childNodes); q.append(h("span", "rp-mask-t", L().why || "Why is that?"), real);
      }
      box.append(q);
      const opts = h("div", "rp-opts");
      w.opts.forEach((t, i) => opts.append(chip(t, { why: String(i) }, tryWhy, s, i, s.whyTried)));
      box.append(opts);
      return box;
    }
    /* welcome (W129): a box that is not answerable now is still drawn, in place: its controls disabled (never `inert`: toast.js would take the
       inert rows for empty page and slide its card onto the ladder), hidden from a screen reader; `picked` marks the answer */
    function lock(box, how, picked, stepId) {
      box.classList.add(how);
      box.setAttribute("aria-hidden", "true");
      box.querySelectorAll("button, input").forEach(c => { c.disabled = true; c.tabIndex = -1; });
      if (picked != null) box.querySelectorAll(".rp-chip").forEach(c => {
        const on = (c.dataset.why != null ? c.dataset.why : c.dataset.v) === String(picked);
        c.classList.toggle("rp-picked", on);
        if (on && how === "rp-locked" && !c.querySelector(".rp-vg")) c.insertAdjacentHTML("beforeend", mark("i-ok", firstLive(`v:${box.classList.contains("rp-why") ? "w" : "v"}:${stepId}:${picked}`)));   // LADDER-STATES: the right pick gets the tick
      });
      const inp = box.querySelector(".rp-in"); if (inp && picked != null) inp.value = String(picked);
    }
    function keptEl(s) {
      const st = s.st, li = h("li", "rp-step"), live = s.state === "active";
      li.dataset.id = st.id; li.dataset.state = s.state;
      if (live) li.setAttribute("aria-current", "step");
      const head = h("div", "rp-head"), n = h("span", "rp-n", String(s.i + 1));
      if (s.auto && !L().auto) n.dataset.auto = "";
      head.append(n, h("span", "rp-label", st.label));
      const typedDone = v7() && s.ok && (st.kind === "num" || st.kind === "expr");   // LADDER-UNIFY (Tony Nov 26, ui-v7 only): a typed answer is the same green verdict;
      if (!typedDone && s.ok) head.append(h("span", "sr-only", shown(s)));       // flag off keeps the locked field in its row (welcome.css W129, PLAN L6: nothing changes size)
      head.insertAdjacentHTML("beforeend", okMark(s.state === "done" && !s.skipped && firstLive(`h:${st.id}`)));   // always there (welcome.css hides it until done): its room never moves the label
      li.append(head);
      if (typedDone) {                                                           // chip as a picked one, on the line under number + label; the locked field goes
        const v = h("span", "rp-val", shown(s)); v.insertAdjacentHTML("beforeend", mark("i-ok", firstLive(`c:${st.id}`))); li.append(v);   // VK-DRAW: the chip's tick draws once, on the verdict
      }
      const body = h("div", "rp-body");
      if (!typedDone) {                                                          // the chip is the single verdict mark: no locked field below it
        const val = valueUi(s), pick = s.ok ? (s.val != null ? s.val : st.ok) : null;
        if (s.state === "future") lock(val, "rp-ghost", null, st.id); else if (!live || s.ok) lock(val, "rp-locked", pick, st.id);
        body.append(val);
      }
      /* the hint line sits right under the chips, ABOVE the why's unseen room (GAP-1: below it, the room was an empty band between them) */
      if (s.miss && s.state !== "future") {
        body.append(hintEl(s.miss, s.missGone));
      }
      if (s.ask) {
        const early = s.state === "future" || (live && !s.ok), w = whyUi(s, early);
        if (early) lock(w, "rp-ghost", null, st.id);   // its room stays (W129 L6: the pick moves nothing), drawn as a preview like every future input: dashed chips with
        else if (s.why != null) lock(w, "rp-locked", s.why, st.id);   // their words unseen under a neutral "Why is that?" (LADDER-UI, Tony Nov 3: the unseen room was a ~200px empty band)
        body.append(w);
      }
      li.append(body);
      return li;
    }
    function stepEl(s) {
      if (welcome) return keptEl(s);
      const st = s.st, li = h("li", "rp-step");
      li.dataset.id = st.id; li.dataset.state = s.skipped ? "skipped" : s.state;   // skipped (generated step, tries out): muted, no ✓, no value
      if (s.state === "active") li.setAttribute("aria-current", "step");
      const head = h("div", "rp-head");
      const n = h("span", "rp-n", String(s.i + 1));
      if (s.auto && !L().auto) n.dataset.auto = "";                              // no auto line: the badge says it filled itself in
      head.append(n, h("span", "rp-label", st.label));
      li.append(head);
      if (!s.skipped && (s.state === "done" || (s.state === "active" && s.ok))) {
        const v = h("span", "rp-val", shown(s));                                   // ui-v7: the chip carries the visible verdict glyph
        if (s.auto && s.val == null && !s.worked) v.classList.add("rp-reveal");     // running out of tries on the why can also auto-fill a step with a known value
        v.insertAdjacentHTML("beforeend", mark("i-ok", !s.worked && firstLive(`c:${st.id}`)));   // VK-DRAW: the chip's tick draws once, on the verdict (a worked step's is still)
        li.append(v);                                                             // under the number + label line, at the body indent: the welcome row rhythm
        if (s.state === "done") li.insertAdjacentHTML("beforeend", okMark(!s.worked && firstLive(`h:${st.id}`)));   // flag off: the tick follows the value (hidden under ui-v7: the chip carries it)
      }
      if (s.state === "done" && s.ask && s.why != null) li.append(h("p", "rp-because", s.st.why.opts[s.st.why.ok]));
      if (s.state === "active") {
        const body = h("div", s.seen ? "rp-body" : "rp-body rp-open");   // fades in once, when it opens; a redraw after a try does not
        s.seen = true;
        if (st.ask && !s.ok) body.append(h("p", "rp-ask", st.ask));             // a generated step's one question (the label names it)
        if (!s.ok) body.append(valueUi(s));
        if (s.ask && s.why == null) body.append(whyUi(s));
        li.append(body);
      }
      if (s.miss && s.state !== "future") li.append(hintEl(s.miss, false));
      return li;
    }
    function introEl() {                                                         // Cluck's line; a leading *action* is italic, the rest text
      const I = L().intro || {}, many = String(o.error).split("+").length > 1;
      const key = o.gen ? "proof" : variant !== "repair" ? variant : !blank ? "fallback" : many && I.repairMany != null ? "repairMany" : "repair";
      const t = key === "fallback" ? tabLine(item.code) : String(I[key] || "");   // fallback strings are selected deterministically; all tabs share the same one-line truncation rule
      const m = /^\*([^*]+)\*([\s\S]*)$/.exec(t), p = h("p", "rp-line rp-tab"), line = h("span", "rp-tab-text");   // the ONE intro tab (welcome.css .rp-tab): orange --help pill, dark ink, the duck, on both ladders
      if (key === "fallback") p.classList.add("rp-tab-short");
      if (m) line.append(h("em", null, m[1]), m[2]); else put(line, t);
      p.insertAdjacentHTML("afterbegin", '<svg class="icon wl-duck" aria-hidden="true" focusable="false"><use href="#i-duck"></use></svg>');
      p.append(line);
      return p;
    }
    function solvedEl() {                                                        // the problem, the answer filled in, the wrong try struck
      const box = h("div", "rp-solved"), a = h("p", "rp-a");
      if (item.stem) box.append(h("p", "rp-stem", item.stem));
      if (solved.wrong != null) { const d = h("del", "rp-wrong", solved.wrong); d.insertAdjacentHTML("beforeend", mark("i-x")); a.append(d, " "); }   // ui-v7: the red verdict chip
      a.append(h("span", "rp-ans", solved.answer));
      box.append(a);
      return box;
    }
    function draw() {
      if (solved && !full) el.dataset.solved = "";                              // the server revealed it (#33 A): the ladder goes neutral
      if (V7() && !full) { el.dataset.look = "step"; drawStep(); return save(); }
      const kids = [], intro = solved && !full ? null : introEl();
      if (intro && intro.textContent) kids.push(intro);
      if (solved) kids.push(solvedEl());
      const ol = h("ol", "rp-steps");
      for (const s of S) {
        const li = stepEl(s);
        if (s.hold && s.state === "active") {
          const w = dressHold(s, li, li.querySelector(s.hold.kind === "why" ? ".rp-why" : ".rp-val-ui"));
          li.querySelectorAll(".rp-miss").forEach(m => m.remove());
          if (w) li.append(hintEl([w.head, w.tail, w.why].filter(Boolean).join(" "), false));
        }
        ol.append(li);
      }
      kids.push(ol);
      const foot = h("div", "rp-foot");
      if (finished && !full) foot.append(h("p", "rp-done", doneLine()));
      if (full) {
        const nx = h("button", "rp-next", L().next || "Next");
        nx.type = "button"; nx.disabled = !!timer;
        nx.addEventListener("click", () => emit("repair_next", {}));
        foot.append(h("p", "rp-later", L().later || ""), nx);
      } else if (!finished && !welcome) {
        const sk = h("button", "rp-skip", L().skip || "Skip for now");
        sk.type = "button"; sk.addEventListener("click", () => emit("repair_skip", { variant }));
        foot.append(sk);
      }
      const held = heldStep();
      if (held) { const go = h("button", "rp-next rp-go", goLabel(held)); go.type = "button"; go.addEventListener("click", () => release(held)); foot.append(go); }
      kids.push(foot);
      el.replaceChildren(...kids);
      save();
    }
    function save() {
      if (welcome && o.onState && !gone) {                                        // V3: remember the guided-step position for a return
        try { o.onState({ steps: S.map(s => ({ id: s.st.id, state: s.state, ok: s.ok, val: s.val, why: s.why, auto: s.auto, skipped: s.skipped, miss: s.miss, missGone: !!s.missGone, hold: s.hold && !s.hold.pending ? s.hold : undefined })), whyOk, missed, autos }); } catch { /* best effort */ }
      }
    }

    if (full) {                                                                 // #36: the full card fills in the answer
      const a = S.find(s => s.st.id === "answer") || S[S.length - 1];
      if (a && o.answer != null) a.shown = String(o.answer);
      const ans = a ? shown(a) : "";
      if (ans) solved = { wrong: null, answer: ans };
    }
    if (full) timer = setTimeout(() => { timer = 0; const nx = el.querySelector(".rp-next"); if (nx) nx.disabled = false; }, STUDY_MS);
    advance(); draw(); drawn = true;
    if (el.dataset.look) document.fonts?.ready.then(() => { if (gone) return; fitStep(el); if (el.isConnected) makeRoom(); });
    return { el, destroy() { gone = true; clearTimeout(timer); watch && watch.disconnect(); root.visualViewport?.removeEventListener("resize", onView); el.closest("section.wl")?.style.removeProperty("margin-bottom"); el.remove(); } };
  }

  root.Repair = { mount, blankStep, TRIES, STUDY_MS };
})(window);
