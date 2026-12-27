/* cluckbtn.js: the ONE Ask Cluck button (CLUCK-BTN, Tony Nov 14; brain ui-v7-decisions.md, RESEARCH.md option A). BEHIND html.ui-v7: flag off = this file adds nothing.
   One button at the top right of every question card (#problem: all types, multi-part and MC included). It replaces every old entry (popover chip, verdict-slot duck, strip drawer chip,
   "Explain my mistake" chip, the "Cluck lives in Ask Cluck" toast); cluck.js draws none of them under the flag. Look (ICK5-CLUCK-TR): a tangerine squircle, duck line icon, floated at the card's top right so the question text wraps around it (qcard.css §ick5-tr); the same element FLIPs into the phone proof box and back (mount).
   States (aria-disabled, never the disabled attribute, never pointer-events:none; RESEARCH option A #141d36 / #7a8aae, no raise):
     off   = no key / diet / out of asks / not a Cluck question -> "Cluck isn't available here."   (hover on desktop, tap on a phone, Enter / Space: a note from the toast family)
     ready = a press does what the old chip did (cluck.js window.stemCluckAsk.enter). Before the first try too (Nov 22: the old "first" state, its badge and its note are gone):
             the press opens Cluck on the starter chip and the locked strip (desktop: the always-open box takes the focus; phone: the sheet opens)
   disabled -> ready: the fill sweeps in left to right, 240 ms ease-out (a scaleX layer); reduced motion = instant (cluckbtn.css).
   Emphasis (CLUCK-EMPHASIS): window.stemCluckBtn.sheen(why) plays once, whenever something happens where an old entry used to appear:
     reply (Cluck's reply finished, sheet closed) = duck HEAD SHAKE · right (steps unlocked) = duck NOD · every other = blue-tinted (--action) SHEEN: wrong (a wrong try unlocked Cluck), out (out of tries, app.js cueChip) ·
     Jev: jev-s6 (help-avoidance nudge), jev-stuck (the "stuck? ask me" duck), jev-open-help (the "Let me help you" modal opened the panel). Disabled -> ready also ends with a small spring hop of the duck (.cb-hop). Only while ready; none with reduced motion; no halo, no whole-chip nudge.
   Reads cluck.js through window.stemCluckAsk { state, enter }; writes <html class="cluck-ready"> (app.css keeps the orange "Cluck has help here" dot on it). */
(function (g) {
  "use strict";
  var D = g.document, H = D.documentElement, btn = null, pend = null, nav = 0, why = null, raf = 0, enabledAt = 0, sheenT = 0, endT = 0;
  var MSG = { off: "Cluck isn't available here." };
  var on = function () { return H.classList.contains("ui-v7"); };
  var reduced = function () { try { return g.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  var ask = function () { return g.stemCluckAsk || null; };
  var state = function () { var a = ask(); try { return a ? a.state() : "off"; } catch (e) { return "off"; } };

  function build() {
    btn = D.createElement("button");
    btn.type = "button"; btn.id = "cluckBtn"; btn.className = "cluckbtn";
    btn.setAttribute("aria-label", "Ask Cluck");                 // ICK3 C7: the proof typing slot clips the label, so the name is explicit
    btn.setAttribute("aria-describedby", "cluckWhy");
    btn.innerHTML = '<svg class="cb-duck" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-duck-line"/></svg><span class="cb-t">Ask Cluck</span>';
    why = D.createElement("span"); why.id = "cluckWhy"; why.className = "sr-only";
    btn.append(why);
    btn.addEventListener("click", press);
    btn.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse" && locked()) tell(); });   // desktop: hover; a phone has no hover, its tap is the click
    
  }
  var locked = function () { return !!btn && btn.getAttribute("aria-disabled") === "true"; };
  function tell() {
    var T = g.stemToast, st = btn && btn.getAttribute("data-st");
    if (T && T.note && st && MSG[st]) T.note({ text: MSG[st], at: btn, ms: 2400, prefer: "under" });
  }
  function press(e) {
    if (pend) { e.preventDefault(); return; }
    /* DUCK-INBOX-STUCK (Tony Nov 18): in the proof typing box the tap focused the button, which sits inside #work, so app.js proofTyping() kept the
       typing split (and the keyboard-gone exit never fired: the textarea had no focus to lose). The lock note popped by the keyboard, Cluck opened under
       the split. Now an in-box tap leaves typing mode first (blur: the button goes back to the card), then acts from the card:
       it waits until the button has left the box (at most 30 frames), then two frames more, because anchor() in qcard.js moves a short question
       one frame after the button landed and clTop reads that place (TQ-28CF8F: the sheet stood 62 px too high). One open per tap: pend. */
    if (btn.classList.contains("cb-inbox")) {
      e.preventDefault();
      var f = D.activeElement; if (f && f.blur) f.blur();
      var me = pend = {}, left = 30;
      (function gone() {
        if (pend !== me) return;                         // the question changed (drill:problem sets pend to null)
        if (btn.classList.contains("cb-inbox") && left--) { requestAnimationFrame(gone); return; }
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          if (pend !== me) return;
          pend = null;
          var n = nav, back = function () { var a = D.activeElement; return !!(a && a.closest && a.closest("#q .ff.proof") && !btn.contains(a)); };   // the student went back into the box
          if (back()) return;
          if (!locked()) { act(); return; }
          Promise.all(btn.getAnimations().map(function (x) { return x.finished.catch(function () {}); })).then(function () { if (n === nav && !back()) act(); });   // the note is placed from the button's box: after the FLIP, on the same question
        }); });
      })();
      return;
    }
    if (locked()) e.preventDefault();
    act();
  }
  function act() {
    if (locked()) { tell(); return; }
    var a = ask(); if (a) a.enter();
  }
  /* ICK3 C7 (Tony Nov 18): while a proof box is in TYPING mode the one button moves into the box, just left of the Check key (verdict-v7.css §proof-v7).
     The phone proof split only (html.mt + .proof-split, shell.js proofTyping); a desktop keeps the button on the card (a focus-driven move there raced the brainrot player's focus steal).
     Same element, so the off/ready state, the lock note and the window.stemCluckAsk action are the edge tab's own: nothing is copied. */
  function proofBox() {
    var b = D.querySelector("#q .ff.proof");
    if (!b || !on()) return null;
    return H.classList.contains("mt") && H.classList.contains("proof-split") ? b : null;
  }
  function mount() {
    var h = D.getElementById("problem");
    if (!h) return null;
    if (!btn) build();
    var box = proofBox(), want = box || h;
    if (btn.parentNode !== want) {
      /* ICK5-CLUCK-TR FLIP: the button morphs between the card's top right and the proof box's slot instead of teleporting: measure, move, measure, play the
         inverse offset back to zero (240 ms). Only a move of the already-mounted button; reduced motion and a zero box (display:none, first paint) = no animation. */
      var flip = btn.isConnected && !reduced(), r0 = flip ? btn.getBoundingClientRect() : null;
      if (box) { box.appendChild(btn); btn.classList.add("cb-inbox"); }
      else { h.insertBefore(btn, h.firstChild); btn.classList.remove("cb-inbox"); }
      if (flip) {
        var r1 = btn.getBoundingClientRect();
        if (r0.width && r0.height && r1.width && r1.height) btn.animate([
          { transformOrigin: "0 0", transform: "translate(" + (r0.left - r1.left) + "px, " + (r0.top - r1.top) + "px) scale(" + (r0.width / r1.width) + ", " + (r0.height / r1.height) + ")" },
          { transformOrigin: "0 0", transform: "none" }
        ], { duration: 240, easing: "cubic-bezier(.32,.72,0,1)" });
      }
    } else if (want === h && h.firstElementChild !== btn) h.insertBefore(btn, h.firstElementChild);   // ICK5: qcard.js ghost()/rowAlign() insert their own first child; a FLOAT only wraps from the first line, so the button goes back to the front (guarded: no DOM write when it already is)
    return btn;
  }
  function sync() {
    raf = 0;
    if (!on()) { if (btn && btn.isConnected) btn.remove(); H.classList.remove("cluck-ready"); return; }
    var b = mount(); if (!b) return;
    var st = state(), was = b.getAttribute("data-st");
    if (was !== st) {
      b.setAttribute("data-st", st);
      if (st === "ready") { b.removeAttribute("aria-disabled"); enabledAt = Date.now(); if (was && !reduced()) hop(b); } else b.setAttribute("aria-disabled", "true");
      why.textContent = MSG[st] || "";
    }
    H.classList.toggle("cluck-ready", st === "ready");
  }
  function hop(b) { b.classList.remove("cb-hop"); void b.offsetWidth; b.classList.add("cb-hop"); setTimeout(function () { b.classList.remove("cb-hop"); }, 800); }
  function later() { if (!raf) raf = requestAnimationFrame(sync); }
  var KIND = { reply: "cb-shake", right: "cb-nod" };    // CLUCK-EMPHASIS: reply ready = duck head shake, steps unlocked = duck nod, every other trigger = the tinted sheen
  function sheen(reason) {
    if (!on() || !btn || reduced() || state() !== "ready") return;
    sync();
    var cls = KIND[reason] || "cb-sheen", duck = cls !== "cb-sheen";
    clearTimeout(sheenT);
    sheenT = setTimeout(function () {                     // just unlocked: the fill sweeps in (and the duck hops) first, then the emphasis plays
      if (!btn || locked()) return;
      btn.classList.remove("cb-sheen", "cb-shake", "cb-nod"); void btn.offsetWidth; btn.classList.add(cls); btn.dataset.sheen = reason || "";
      clearTimeout(endT); endT = setTimeout(function () { if (btn) btn.classList.remove("cb-sheen", "cb-shake", "cb-nod"); }, 1100);   // animationend does not fire if the media query flips mid-play
    }, Math.max(0, (duck ? 760 : 260) - (Date.now() - enabledAt)));
  }
  function start() {
    if (!on()) return;
    var root = D.getElementById("freezeIn") || D.body;
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) if (!btn || !btn.contains(recs[i].target)) { later(); return; }
    }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
    var drop = function () { pend = null; nav++; later(); }; g.addEventListener("drill:problem", drop); g.addEventListener("drill:bank", drop);
    new MutationObserver(later).observe(H, { attributes: true, attributeFilter: ["class"] });   // ICK3 C7: the phone's proof split (html.mt)
    later();
  }
  g.stemCluckBtn = { sync: function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } sync(); }, sheen: sheen, get el() { return btn; } };   // public sync is immediate: callers like finishWelcome read the button in the same task #ans appears (no next-frame race); later() still coalesces observer bursts
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
