/* toast.js: the one toast component (docs/design/TOAST.md round 5; Tony #38 pick d1, shadcn / Sonner style). Sets window.stemToast.
   d1: no icon; the words and a progress bar share one left edge; a close button centred on the right; the bar ends in an 8px finish dot.
   Anchored in the question area (Tony: "I'm looking at the question first"), never in the top bar: 12px under its anchor, and it
   scrolls with it. It never covers a live control (W88 r4): it shows only when it fits between the pinned bar and the
   viewport's foot under its anchor and covers no live control (no clamping to the foot, where the duck, the
   Scratchpad button and the dock live; never on Check / Next / a choice), else it waits
   until the student scrolls there; it steps aside while Cluck's duck is up or Cluck is open. A toast with `until` (a time stamp) that
   cannot show by then is dropped (the start line). In: a 200 ms slide, then the bar fills from `from` to `to` over 600 ms while the number counts.
   It waits for the reward FX to finish (html.fx-busy / an .fx-ov overlay) so it is the last thing that happens. One at a time: a queue.
   4 s on screen, paused while the pointer rests on it or the tab is hidden; the close button (or Escape while focus is on it) closes it.
   Sharp words (Tony, Windows laptop: blurry stickers): at rest the card has no transform and no running animation (`backwards`, never
   `both`), and it sits on whole px, so its text keeps subpixel AA.
   Today: the stage lines (rewards/engine.js), and the notes (note() below, todo 112): the old #toast's kinds, its look and element.
   show({ text, num: [from, to], from, to, at, ms, until }): text may hold "{#}", the number that counts from num[0] to num[1]; from / to are
   the bar's fill (0..1); at = the anchor element or a function returning it.
   The short toast (W133, todo 133: the twist toast): bar: false = no progress bar (a line, not a count); action: { label, run } = one
   outlined .btn under the words (never .btn-go), a tap runs it and closes the toast; clear = a selector of boxes it must never lie on
   although they take no tap (the twist toast: the answer area #q, the ladder in it, Next); onshow() = called once it is on screen.
   A float toast yields at once (the X's close): a pointerdown in a `clear` box, or a page scroll over 48 px since it showed. */
(function (g) {
  'use strict';
  var d = g.document, el = null, q = [], cur = null, timer = 0, left = 0, since = 0, raf = 0, wait = 0, nEl = null, keyMo = null;
  var parked = null, restoreHold = 0;   // a sticky note preempted by another toast returns once when the line is empty
  var X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var reduced = function () { try { return g.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  var busy = function () { return d.documentElement.classList.contains('fx-busy') || !!d.querySelector('.fx-ov'); };
  /* Cluck himself (app.js window.stemCluckModal) or the lock-help modal owns the moment: the toast yields */
  var yields = function () { try { return !!(g.stemLockHelp && g.stemLockHelp.up) || !!(g.stemCluckModal && g.stemCluckModal()); } catch (e) { return false; } };

  function mount() {
    if (el && el.isConnected) return el;
    el = d.createElement('div');
    el.className = 'stoast';
    el.innerHTML = '<div class="stoast-b"><p class="stoast-t" aria-hidden="true"></p><span class="stoast-bar" aria-hidden="true"><i></i></span>' +
      '<span class="sr-only" role="status"></span></div>';
    d.body.appendChild(el);
    el.addEventListener('pointerenter', hold);
    el.addEventListener('pointerleave', go);
    el.addEventListener('animationend', function (e) {
      if (e.animationName === 'stoast-out' || e.animationName === 'stoast-fade-out') done();
      else if (e.animationName === 'stoast-curfew-pulse') el.classList.remove('stoast-pulse');
    });
    return el;
  }
  /* the close (every toast but the curfew: S2 leaves it no way out but the wait's end) */
  function xPut(o) {
    var b = el.querySelector('.stoast-x');
    if (o.kind === 'curfew') { if (b) b.remove(); return; }
    if (b) return;
    b = d.createElement('button'); b.type = 'button'; b.className = 'stoast-x'; b.setAttribute('aria-label', 'Close'); b.innerHTML = X;
    b.addEventListener('click', function () { hide(false, 'dismissed'); });   // (hide's arg would be the event otherwise)
    el.appendChild(b);
  }
  var anchor = function (o) { var a = typeof o.at === 'function' ? o.at() : o.at; return a && a.isConnected && a.getClientRects().length ? a : null; };
  /* the controls it must never cover (the overlap rule): anything that takes a tap.
     skip(e) -> true for the ones this toast may lie on (a note's own anchor, a dead kept row, the Next note's brainrot link) */
  var LIVE = 'button, a[href], input, textarea, [contenteditable], select, [role=button], .opt';
  /* -> the rects of the live controls under the box. A note (nEl, 2 s) is never in the stage toast's way; a note does count the
     stage toast's close button (stacked, never on top of each other) */
  function hits(x, y, w, h, skip, note) {
    var ls = d.querySelectorAll(LIVE), out = [];
    for (var i = 0; i < ls.length; i++) {
      var e = ls[i];
      if ((nEl && nEl.contains(e)) || (!note && el && el.contains(e)) || e.closest('[hidden], [inert]') || (skip && skip(e))) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.right <= x || r.left >= x + w || r.bottom <= y || r.top >= y + h) continue;
      /* [data-room]: unseen now, shown in place later (repair.js: a welcome step's "why" before its pick). A toast laid on it would have to move off it then */
      if (!e.closest('[data-room]') && (e.checkVisibility ? !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : !e.getClientRects().length)) continue;
      out.push(r);
    }
    return out;
  }
  /* TQ-CD0206 + TQ-A8FDD3 (Dec 19 handout E, default one rule): no toast lies over readable text — question/answer/hint/notes/Cluck reply
     line rects are obstacles like live controls. The toast's own words / the active note are excluded; CSS-hidden/decorative/sr-only text is ignored. */
  var TEXT_ROOTS = '#problem, #q .md, #fb .md, #work, .wtext';
  function textTop(x, y, w, h) {
    var best = Infinity, roots = d.querySelectorAll(TEXT_ROOTS);
    for (var i = 0; i < roots.length; i++) {
      var root = roots[i];
      if ((el && (root === el || el.contains(root))) || (nEl && (root === nEl || nEl.contains(root))) || root.closest('[hidden], [inert]')) continue;
      var tw = d.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
      while ((n = tw.nextNode())) {
        if (!/\S/.test(n.nodeValue || '')) continue;
        var p = n.parentElement;
        if (!p || (el && el.contains(p)) || (nEl && nEl.contains(p)) || p.closest('[hidden], [inert], .sr-only, [aria-hidden="true"], script, style, noscript')) continue;
        if (p.checkVisibility && !p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        var rg = d.createRange(); rg.selectNodeContents(n);
        var rs = rg.getClientRects();
        for (var j = 0; j < rs.length; j++) {
          var r = rs[j];
          if (r.width > 1 && r.height > 1 && r.right > x && r.left < x + w && r.bottom > y && r.top < y + h && r.top < best) best = r.top;
        }
      }
    }
    return best;
  }
  function textHit(x, y, w, h) { return textTop(x, y, w, h) < Infinity; }
  /* the open code-suggestion list (#codeSug, the code bar's dropdown): its li take no live-control selector, so place() would
     lay over it and eat the tap. Every toast avoids it like a `clear` box. */
  var sugHit = function (x, y, w, h) {
    var s = d.getElementById('codeSug');
    if (!s || s.hidden) return false;
    var r = s.getBoundingClientRect();
    return !(r.width < 2 || r.height < 2 || r.right <= x || r.left >= x + w || r.bottom <= y || r.top >= y + h);
  };
  var covers = function (x, y, w, h) {
    if (sugHit(x, y, w, h) || textHit(x, y, w, h)) return true;
    if (hits(x, y, w, h).length) return true;
    var cs = cur && cur.clear && !(cur.dock && desk()) ? d.querySelectorAll(cur.clear) : [];   // a docked toast on the desktop foot lies below the column: no clear needed
    for (var i = 0; i < cs.length; i++) {                                // `clear`: never on these boxes, tap or no tap (W133)
      var r = cs[i].getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.right <= x || r.left >= x + w || r.bottom <= y || r.top >= y + h) continue;
      return true;
    }
    return false;
  };
  /* desktop = the side layout (question column left, Explain + Notes right) on a screen tall enough for a foot; a landscape phone
     (844x390) is side too but has no foot to spare, so it stays a phone here */
  var desk = function () { var vv = g.visualViewport; return d.documentElement.classList.contains('side') && (vv ? vv.height : innerHeight) >= 500; };
  /* PHONE-TOAST-FLOAT: a float toast is the one that may lie over the question (never on a live control: floatAt), so it yields on the student's own gesture:
     a pointerdown in one of its `clear` boxes (capture only: the tap still reaches the tile) or a page scroll over 48 px since it showed (48, not 8: a small finger jiggle on a phone must not close it; the first 600 ms absorb the app's own verdict scroll).
     The listeners live only while that toast is up (fltSync from place(), fltOff from hide()/done()): no leak across toasts. */
  var fltOn = false, fltY = 0, fltAt = 0;
  function fltTap(e) {
    if (!cur || !el || el.dataset.side !== 'float' || !cur.clear) return;
    var cs = d.querySelectorAll(cur.clear);
    for (var i = 0; i < cs.length; i++) if (cs[i].contains(e.target)) { hide(false, 'dismissed'); return; }
  }
  function fltScroll() {
    if (!cur || !el || el.dataset.side !== 'float') { fltOff(); return; }
    if (cur.kind === 'curfew') return;                                  // S2: it never auto-hides while the wait runs
    var y = g.scrollY || g.pageYOffset || 0;
    if (Date.now() - fltAt < 600 && el.dataset.done !== '1') { fltY = y; return; }  // settle grace: the app's own verdict scroll beside the shake (hintFold smooth scroll, layoutFreeze restore) lands in the first 600ms while the count still runs — absorb it into the baseline; once the count lands (or 600ms passes) the student's scroll yields at 48px
    if (Math.abs(y - fltY) > 48) hide(false, 'dismissed'); // 48px scroll-out (was 8px): phone finger jiggle is not a dismissal
  }
  function fltOff() { if (!fltOn) return; fltOn = false; d.removeEventListener('pointerdown', fltTap, true); g.removeEventListener('scroll', fltScroll); }
  function fltSync() {
    if (!cur || !el || el.dataset.side !== 'float') { fltOff(); return; }
    if (fltOn) return;
    fltOn = true; fltY = g.scrollY || g.pageYOffset || 0; fltAt = Date.now(); // grace clock starts when the float arms
    d.addEventListener('pointerdown', fltTap, true);
    g.addEventListener('scroll', fltScroll, { passive: true });
  }
  /* -> true when it has a place, on screen, under the pinned bar, over no live control.
     Phone: 12px under its anchor; it scrolls with its anchor. Never over the anchor: that is the problem the student reads first (a
     short landscape phone, 844x390, put it on the question's own words), so with no room under it, it waits for a scroll (W88 r4).
     Desktop (img3, Tony Oct 28: "in prod the toast appears at NOT bottom-left"): bottom-left of the question column, on the viewport's
     foot, where it stays while the page scrolls. Under the answer box it lay mid-column on the Key formulas card (1440, 1366) or found
     no room at all (1280x720). A control at the foot (a long question, the brainrot corner): under its anchor, as on a phone. */
  function place() {
    if (!cur || !el) return false;
    var a = anchor(cur);
    if (!a) return false;
    var b = a.getBoundingClientRect(), cs = getComputedStyle(d.documentElement);
    var gut = parseFloat(cs.getPropertyValue('--gut')) || 16, vw = d.documentElement.clientWidth;
    var w = Math.round(Math.min(400, b.width, vw - 2 * gut));
    var was = el.classList.contains('on') && el.dataset.side === 'float' ? { y: parseFloat(el.style.top), w: parseFloat(el.style.width) } : null;
    el.style.width = w + 'px';
    var h = el.offsetHeight, bar = d.querySelector('.top'), barB = 0;
    if (bar && getComputedStyle(bar).position === 'sticky') barB = bar.getBoundingClientRect().bottom;
    var vv = g.visualViewport, foot = vv ? vv.offsetTop + vv.height : innerHeight, bottom = foot - 12;
    var x = Math.round(Math.min(Math.max(gut, b.left), vw - gut - w));
    var sides = cur.kind === 'curfew' ? ['under', 'foot', 'lift'] : cur.dock ? ['foot', 'lift'] : desk() ? ['foot', 'under'] : cur.row && d.documentElement.classList.contains('ui-v7') ? ['under', 'float'] : ['under'];   // PHONE-TOAST-FLOAT (Tony, Nov 15): the phone's justified bento fills to the foot, no room under #q: the row toast floats, off the tiles and the submit key (floatAt)   // dock (calc toast, ui-v7): the viewport's foot on a phone too, never under the anchor (it would lie on the question); no room there = it waits and `until` drops it   // the curfew (REVEAL-TRAY): under the hint card, else the foot; every side obeys `clear` + the live controls (no float exception); S2 keeps it queued/hidden while the wait runs, never dismissed
    for (var i = 0; i < sides.length; i++) {
      var y = Math.round(sides[i] === 'foot' ? foot - gut - h : sides[i] === 'lift' ? foot - gut - 48 - h : b.bottom + 12);   // lift: above the corner links (privacy, 44px) at the foot
      if (sides[i] === 'float') {
        var f = floatAt(x, w, foot, barB + 8, was);
        if (!f) continue;
        y = f.y; el.style.width = f.w + 'px';
      } else if (y < barB + 8 || y + h > bottom || covers(x, y, w, h)) continue;
      el.style.left = x + 'px'; el.style.top = y + 'px';               // whole px: the words stay on the pixel grid
      el.dataset.side = sides[i];
      fltSync();                                                       // PHONE-TOAST-FLOAT: only the float listens for its yield
      return true;
    }
    return false;
  }
  /* CLEAR-FLOAT: where a float goes -> { y, w }, or null = no free place. Never on a live control (the submit key, an answer). In order:
     the spot it has now, while that is free (no jitter); the viewport's foot; the foot beside the submit key, narrower; last, up over the
     question, 12 px above the highest control in the way. A `quiet` toast (the start line, a landmark) skips the last one: it waits for a scroll. */
  function floatAt(x, w, foot, top, was) {
    var qr = cur.quiet && d.getElementById('problem') && d.getElementById('problem').getBoundingClientRect();   // quiet: off the question's own card too
    var free = function (y, w, h) { return y >= top && !sugHit(x, y, w, h) && !textHit(x, y, w, h) && !hits(x, y, w, h).length && !(qr && qr.bottom > y && qr.top < y + h); };
    var size = function (w) { el.style.width = w + 'px'; return el.offsetHeight; };
    var h, y, k = d.querySelector('#q .send'), kr = k && k.getBoundingClientRect();
    if (was) { h = size(was.w); if (was.y + h <= foot && free(was.y, was.w, h)) return was; }
    h = size(w); y = Math.round(foot - 12 - h);
    if (free(y, w, h)) return { y: y, w: w };
    if (kr && kr.width && kr.left - 12 - x >= 240) {
      var kw = Math.floor(kr.left - 12 - x), kh = size(kw), ky = Math.round(foot - 12 - kh);
      if (kr.top < foot && free(ky, kw, kh)) return { y: ky, w: kw };
      size(w);
    }
    while (!cur.quiet && y >= top) {
      if (free(y, w, h)) return { y: y, w: w };
      var up = hits(x, y, w, h).map(function (r) { return r.top; });
      var tt = textTop(x, y, w, h); if (tt < Infinity) up.push(tt);
      if (sugHit(x, y, w, h)) up.push(d.getElementById('codeSug').getBoundingClientRect().top);
      y = Math.floor(Math.min.apply(null, up)) - 12 - h;
    }
    return null;
  }
  /* onClear(): the toast's own rect lies on one of its `clear` boxes (the float side is the one exception: floatAt keeps it off live controls only).
     A toast is never drawn on a clear box, so this bypasses the debounce below. */
  function onClear() {
    if (!cur || !el || el.dataset.side === 'float') return false; // float: it may lie on a clear box (the observer below still re-places it off the suggestion list)
    var r = el.getBoundingClientRect();
    if (sugHit(r.left, r.top, r.width, r.height)) return true;    // on the open suggestion list: at once, for every toast
    if (!cur.clear || (cur.dock && desk())) return false;
    var cs = d.querySelectorAll(cur.clear);
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i].getBoundingClientRect();
      if (c.width < 1 || c.height < 1 || c.right <= r.left || c.left >= r.right || c.bottom <= r.top || c.top >= r.bottom) continue;
      return true;
    }
    return false;
  }
  /* noRoom(): the one death test, shared by the follow tick and the clear-box observer below. yields() (Cluck/lock-help
     really owns the moment) hides at once, and so does onClear(); otherwise a missing place must fail 250 ms straight first:
     at verdict/shake time the layout churns for a few frames (the Cluck button's FLIP/hop sweep, wishPaint) and place() can
     transiently see no side, which used to kill the toast at ~120 ms beside the shake. A control really under it still hides
     it, ~250 ms later. */
  var failAt = 0;
  function noRoom() {
    if (yields()) { failAt = 0; return true; }
    if (place()) { failAt = 0; return false; }
    if (onClear()) return true;
    if (!failAt) failAt = Date.now();
    return Date.now() - failAt >= 250;
  }
  /* the curfew obeys the overlap rule too (REVEAL-TRAY: the hint card lands after a miss): a side with room, else hidden until
     one appears. Never dismissed: the wait keeps running, and the next tick / reflow shows it again. */
  function curfewFit() {
    if (!cur || cur.kind !== 'curfew' || !el || el.classList.contains('out')) return;
    if (place()) { if (!el.classList.contains('on')) el.classList.add('on'); }
    else el.classList.remove('on');
  }
  function hold() { if (left) { clearTimeout(timer); left = Math.max(800, left - (Date.now() - since)); } }
  function go() { if (left && cur) arm(left); }
  /* its own exit waits for the reward FX too (one blink: never two things moving at once, tests/blink-fx.pw.mjs) */
  var late = 0;
  function expire() { if (busy() && late++ < 32) { timer = setTimeout(expire, 250); return; } late = 0; hide(false, 'expired'); }   // at most 8 s more: a stuck fx-busy never pins it
  /* the toast's life = this timer (hover/focus holds it: hold() / go()); no countdown bar is drawn (ICK PR-A) */
  function arm(ms) {
    clearTimeout(timer); left = ms; since = Date.now(); timer = setTimeout(expire, ms); }
  /* the words into `t` with the number v: "Bold line\nsecond line" = a bold head, a break, the rest (BUG-COACHBOLD: count()'s put() used to rewrite it flat);
     o.bold = key words of the line, wrapped in b.stoast-k (the legendary card) */
  function render(t, o, v) {
    t.textContent = '';
    var text = String(o.text), parts = text.split('{#}'), head;
    var at = text.indexOf('\n'), hd = at > 0 ? text.slice(0, at) : '';
    if (hd && hd.indexOf('{#}') < 0) { head = d.createElement('b'); head.className = 'stoast-h'; head.textContent = hd; t.append(head, d.createElement('br')); parts = text.slice(at + 1).split('{#}'); }
    parts.forEach(function (s, k) {
      if (k) { var b = d.createElement('span'); b.className = 'stoast-n'; b.textContent = v; t.appendChild(b); }
      var i = o.bold ? s.indexOf(o.bold) : -1;
      if (i >= 0) { var key = d.createElement('b'); key.className = 'stoast-k'; key.textContent = o.bold; t.append(s.slice(0, i), key); s = s.slice(i + o.bold.length); }
      t.appendChild(d.createTextNode(s));
    });
  }
  function count(o) {
    var t = el.querySelector('.stoast-t'), bar = el.querySelector('.stoast-bar'), i = bar.querySelector('i'), n = o.num || [0, 0];
    var setP = function (v) { bar.style.setProperty('--p', v); i.style.setProperty('--p', v); };   // the row's segments read --p from the bar
    var put = function (v) { render(t, o, v); };   // the same renderer as next(): a stale tween never flattens the bold head
    i.style.transition = 'none'; setP(o.from || 0); void i.offsetWidth; i.style.transition = '';
    el.dataset.done = '0';
    var fin = function () { put(n[1]); setP(o.to || 0); el.dataset.done = '1'; };
    if (reduced()) { fin(); return; }
    put(n[0]);
    cancelAnimationFrame(raf);
    setTimeout(function () {                                             // after the 200 ms slide: fill + count, 600 ms
      if (!cur || cur !== o) return;
      setP(o.to || 0);
      var t0 = performance.now();
      (function step(tm) {
        if (cur !== o) return;
        var k = Math.min(1, Math.max(0, (tm - t0) / 600)), e = 1 - Math.pow(1 - k, 3);
        put(Math.round(n[0] + (n[1] - n[0]) * e));
        if (k < 1) raf = requestAnimationFrame(step); else fin();
      })(t0);
      setTimeout(function () { if (cur === o && el.dataset.done !== '1') { cancelAnimationFrame(raf); fin(); } }, 700);   // no frames (a background tab): land anyway
    }, 200);
  }
  function next() {
    if (cur) return;
    var fromPark = false;
    if (!q.length) {
      if (!parked || restoreHold) return;
      q.push(parked); parked = null; fromPark = true;
    }
    var o = q[0];
    if (busy()) {
      if (fromPark) parked = q.shift();
      clearTimeout(wait); wait = setTimeout(next, 250); return;  // after the FX: the toast is the last word
    }
    if (o.until && (o.kind === 'curfew' ? Date.now() >= o.until : Date.now() > o.until)) { q.shift(); next(); return; }   // stale (the start line after the student moved on; a curfew never shows at 0 s)
    if (yields() || !anchor(o)) {
      if (fromPark) parked = q.shift();
      clearTimeout(wait); wait = setTimeout(next, 250); return;
    }
    var v = o.kind === 'curfew' ? curfewLeft(o) : (o.num ? o.num[1] : '');
    if (o.kind === 'curfew' && v <= 0) { q.shift(); next(); return; }   // the wait has ended: never show "0s"
    cur = o; mount();
    el.classList.remove('out', 'on');
    el.style.width = '';
    rowPut(o);
    xPut(o);
    actionPut(o);
    render(el.querySelector('.stoast-t'), o, v);
    if (!place()) { if (fromPark) parked = q.shift(); else if (o.quiet) q.push(q.shift()); cur = null; actionPut({}); clearTimeout(wait); wait = setTimeout(next, 250); return; }   // no room under its anchor yet: wait for a scroll
    q.shift();
    el.querySelector('.sr-only').textContent = String(o.text).split('{#}').join(v);
    if (o.kind === 'curfew') { delete el.dataset.cbar; curfewBar(); } else count(o);
    el.classList.toggle('stoast-fin', o.kind !== 'curfew' && (o.to || 0) >= 1);
    place();
    void el.offsetWidth; el.classList.add('on'); openAt = Date.now();
    /* ROW5: a late repaint can insert Next / Check / Send in #q under a showing toast. Re-place before the next paint;
       if it cannot move off a live control, hide at once (no painted frame on a key). Only while the toast is on. */
    if (keyMo) { keyMo.disconnect(); keyMo = null; }
    var keyHost = d.getElementById('q');
    if (keyHost && g.MutationObserver) {
      keyMo = new g.MutationObserver(function () {
        if (cur !== o) { if (keyMo) keyMo.disconnect(); keyMo = null; return; }
        if (!el || !el.classList.contains('on') || el.classList.contains('out')) return;
        if (o.kind === 'curfew') { curfewFit(); return; }
        if (place()) return;
        var kr = el.getBoundingClientRect();
        if (hits(kr.left, kr.top, kr.width, kr.height).length) hide(true);
      });
      keyMo.observe(keyHost, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    }
    var follow = setInterval(function () {                               // the question may still be laying out under it
      if (cur !== o) { clearInterval(follow); if (mo) mo.disconnect(); return; }
      if (o.kind === 'curfew') { curfewFit(); return; }                  // S2: never auto-hides while the wait runs
      if (noRoom()) hide(true);                                          // scrolled out of its room, a control came under it, the duck rose or Cluck opened: quiet (one blink), but a missing place must fail 250 ms straight (shake-time churn is transient)
    }, 120);
    /* a `clear` box that fills while it shows (the hint card landing after a miss, REVEAL-TRAY Nov 3): re-placed before that frame paints, not at
       the next tick, so it is never drawn on it. The open suggestion list (#codeSug) is observed the same way for every toast. */
    if ((o.clear || d.getElementById('codeSug')) && g.MutationObserver) {
      var mo = new MutationObserver(function () { if (cur !== o) { mo.disconnect(); return; } if (o.kind === 'curfew') { curfewFit(); return; } if (noRoom()) hide(true); }); // a clear box / the suggestion list changed: shares noRoom() with the follow tick -- yields()/onClear() hide at once (never drawn over a real clear box), a pure place()-miss is held 250 ms via the shared failAt
      if (o.clear) d.querySelectorAll(o.clear).forEach(function (c) { mo.observe(c, { childList: true, subtree: true, characterData: true, attributes: true }); });   // attributes: a clear card moved under it after it showed (the tall stem's margin, BUG-TOAST-CALC 1280) must not be painted over
      var sug = d.getElementById('codeSug'); if (sug) mo.observe(sug, { childList: true, subtree: true, characterData: true, attributes: true }); // the list opening under the toast re-places it off the list before the tap can land on the toast
    }
    if (o.kind !== 'curfew') { if (o.sticky) left = 0; else arm(o.row && el.classList.contains('stoast-v7') ? Math.max(2500, 150 * (el.querySelector('.stoast-t').textContent + (el.querySelector('.stoast-s').hidden ? '' : el.querySelector('.stoast-s').textContent)).length) : (o.ms || 4000)); }   // PHONE-TOAST-FLOAT: a ui-v7 row toast lives max(2500ms, 150ms/character) (was max(150,...), too fast to read) of its words (title + sub); the drain bar reads the same --life
    else left = 0;                                                       // the curfew lives until the wait ends (S2), never on its own timer
    if (o.onshow) try { o.onshow(); } catch (e) { /* the caller's */ }
  }
  /* the row toast (html.ui-v7 only, DUCK-V8-TOAST / TOAST-GAP): o.row + o.duck (a mood: start, landmark, twist, cram, miss, late, legend) = the duck
     in an 80 px box on the left, the words start 12 px after it (toast.css ONE SLOT), the title (a long one wraps), an optional dim subtitle (o.sub), 5 capsules, a bare close.
     Flag off, or no o.row: the plain markup, untouched. */
  var PLAIN_B = '<p class="stoast-t" aria-hidden="true"></p><span class="stoast-bar" aria-hidden="true"><i></i></span><span class="sr-only" role="status"></span>';
  var ROW_B = '<p class="stoast-t" aria-hidden="true"></p><p class="stoast-s"></p><span class="stoast-bar" aria-hidden="true">' +
    [0, 1, 2, 3, 4].map(function (k) { return '<i style="--k:' + k + '"></i>'; }).join('') + '</span><span class="sr-only" role="status"></span>';
  function rowPut(o) {
    var row = !!o.row && d.documentElement.classList.contains('ui-v7'), was = el.classList.contains('stoast-v7');
    el.classList.toggle('stoast-v7', row);
    var duck = el.querySelector('.stoast-duck'), b = el.querySelector('.stoast-b');
    if (!row) {
      if (was) { if (duck) duck.remove(); b.innerHTML = PLAIN_B; }
      el.dataset.kind = o.kind || 'plain';
      return;
    }
    if (!duck) { duck = d.createElement('span'); duck.className = 'stoast-duck'; duck.setAttribute('aria-hidden', 'true'); duck.innerHTML = '<img alt="" width="80" height="80">'; el.insertBefore(duck, el.firstChild); }
    duck.querySelector('img').src = 'client/rewards/icons/duck8-' + (o.duck || 'start') + '.webp';
    if (!b.querySelector('.stoast-s')) b.innerHTML = ROW_B;
    el.dataset.kind = o.kind === 'curfew' ? 'curfew' : 'row';
    var sub = el.querySelector('.stoast-s'); sub.textContent = o.sub || ''; sub.hidden = !o.sub;
    /* the legendary drop's card (cls 'legend', toast.css .stoast-c-legend): "+50 XP" = a big number and a quiet unit; the text stays the same */
    var xp = o.cls === 'legend' && /^(\+\d+ )(XP)$/.exec(o.sub || '');
    if (xp) { sub.textContent = xp[1]; var u = d.createElement('span'); u.className = 'stoast-u'; u.textContent = xp[2]; sub.appendChild(u); }
  }
  /* the curfew's bar (S1/S6): .stoast-bar reads the one S.wait (until / t0); app.js calls curfewTick on each waitPaint (1 s), so reduced motion steps and there is no second timer. */
  function curfewBar() {
    if (!cur || cur.kind !== 'curfew' || !el) return;
    var b = el.querySelector('.stoast-bar'), i = b && b.querySelector('i'); if (!i) return;
    var span = Math.max(1, cur.until - cur.t0), v = Math.max(0, Math.min(1, (cur.until - Date.now()) / span));
    var setP = function (p) { b.style.setProperty('--p', p); i.style.setProperty('--p', p); };
    if (!el.dataset.cbar) { i.style.transition = 'none'; setP(v); void i.offsetWidth; el.dataset.cbar = '1'; }
    i.style.transition = reduced() ? 'none' : '';
    setP(v);
    el.dataset.done = '1';
  }
  /* the short toast's parts (W133): no bar, and at most one action button under the words */
  function actionPut(o) {
    el.classList.toggle('stoast-short', o.bar === false);
    clsPut(o);
    var old = el.querySelector('.stoast-a'); if (old) old.remove();
    if (!o.action || !o.action.label) return;
    var b = d.createElement('button'); b.type = 'button'; b.className = 'btn stoast-a'; b.textContent = o.action.label;
    b.addEventListener('click', function () { var run = o.action.run; hide(true); if (run) run(); });
    el.querySelector('.stoast-b').appendChild(b);
  }
  /* o.cls (calc toast, ui-v7): adds a scoped class stoast-c-<cls> (reset each toast) so a feature can style its own toast without editing toast.css. */
  function clsPut(o) { el.className = el.className.replace(/\s*stoast-c-\S+/g, '') + (o.cls ? ' stoast-c-' + o.cls : ''); }
  function done() { if (!el) return; fltOff(); failAt = 0; if (keyMo) { keyMo.disconnect(); keyMo = null; } el.classList.remove('on', 'out', 'stoast-pulse'); cur = null; actionPut({}); next(); } // failAt reset: the next toast gets its own 250 ms no-place window
  /* a sticky toast (the offline note) steps aside at once; it waits parked and next() brings it back once when the line empties (close/drop cancels). */
  function preempt(keep) {
    if (!cur || !cur.sticky) return;
    clearTimeout(timer); clearTimeout(wait); left = 0;
    fltOff(); failAt = 0;
    if (keyMo) { keyMo.disconnect(); keyMo = null; }
    if (keep !== false) parked = cur;
    cur = null;
    actionPut({});
    if (el) el.classList.remove('on', 'out', 'stoast-pulse');
  }
  /* drop(tag): remove one queued item, a parked sticky note, or the one on screen (the offline note when the server is back) */
  function drop(tag) {
    if (!tag) return;
    for (var i = q.length - 1; i >= 0; i--) if (q[i].tag === tag) q.splice(i, 1);
    if (parked && parked.tag === tag) parked = null;
    if (cur && cur.tag === tag) { clearTimeout(wait); hide(true, 'dropped'); }
  }
  function hide(quiet, why) {
    clearTimeout(timer); left = 0;
    fltOff();
    if (!cur || !el) return;
    if (cur.onend && why) { var oe = cur.onend; cur.onend = null; try { oe(why); } catch (e) { /* the caller's */ } }   // onend('dismissed' | 'expired'), once
    if (quiet || busy() || !el.classList.contains('on')) { done(); return; } // reduced motion still plays (toast.css fade-only .out, animationend -> done); quiet (one-blink/no-room) and busy (FX moving) stay instant
    el.classList.add('out');
  }
  function show(o) {
    if (!o || !o.text) return;
    if (o.sticky) parked = null;                                       // a new sticky note replaces a parked one
    q.push(o);
    if (cur && cur.sticky && cur !== o && el && !el.classList.contains('out')) preempt(!o.sticky);
    next();
  }

  d.addEventListener('keydown', function (e) {
    // only from inside the toast (its close button): a passive status line never eats the Escape that closes Cluck's sheet or an overlay
    if (e.key === 'Escape' && cur && cur.kind !== 'curfew' && el && el.classList.contains('on') && el.contains(d.activeElement)) { hide(); e.stopImmediatePropagation(); }
  }, true);
  /* a tap outside an open toast closes it (phone: no Escape, no hover). Capture phase, never preventDefault / stopPropagation: the tap
     still reaches the page. A pointerdown within 300 ms of the toast opening is the gesture that opened it (cluckbtn tell(), the twist chip): ignored.
     The same 300 ms looks forward too: the tap may be opening another toast (Next's note), so the close waits it out and steps aside if one
     opens (a stacked stage toast stays up beside the new note). */
  var openAt = 0, nOpenAt = 0, pdAt = 0, closeT = 0;
  d.addEventListener('pointerdown', function (e) {
    var t = Date.now(), n = e.target;
    var c = cur && cur.kind !== 'curfew' && el && el.classList.contains('on') && !el.classList.contains('out') && t - openAt > 300 && !el.contains(n);
    var k = nCur && nEl && nEl.classList.contains('on') && t - nOpenAt > 300 && !nEl.contains(n);
    if (!c && !k) return;
    clearTimeout(closeT); pdAt = t;
    closeT = setTimeout(function () {
      if (openAt > pdAt || nOpenAt > pdAt) return;                    // this gesture opened a toast/note: it keeps the one already up
      if (c && cur && el && el.classList.contains('on') && !el.classList.contains('out')) hide(false, 'dismissed');
      if (k && nCur && nEl && nEl.classList.contains('on')) noteHide();
    }, 300);
  }, true);
  /* ---------- notes (todo 112, Tony's picks Oct 28; W102 PLAN option A): the old #toast's kinds on this component ----------
     A note is a short line about one thing on screen, with a caret on it: the Scratchpad tip (A: above the button, caret down), the
     Next note ("the stacked one": under Next, beside a stage toast, not queued behind it), the kept choice (A: on the kept row's own
     words, caret left at its badge), the HUD tips and the pad-mode note (B: caret + a 44px X). It keeps the old #toast's look and its
     element (index.html #toast, app.css), 2 s (Tony, Oct 3), paused while the pointer rests on it or the tab is hidden; a tap anywhere
     on it (or the X, or Esc: app.js) closes it. One at a time: a new note replaces the old one at once.
     Cover rule strict (Tony, Oct 28): it never lies on a live control. Under its anchor, else above it; a control beside the caret
     narrows it (the words wrap) instead; no place = no note (note() -> false: the caller falls back or tries next time). It may lie on
     its own anchor, a dead (aria-disabled) control, and `allow` (the Next note: the brainrot link, Tony OK'd for its 2 s, and the level
     row: "COVER"). `clear`: what it must not lie on although it takes no tap (the Next note: the question card, the answer area).
     The caret always touches its anchor.
     `loose` (the "Copied" note, unchanged from prod): the old placement, which may cover a control.
     note({ text, at, x, ms, prefer: 'under' | 'above', allow, clear, loose }) -> true when it is on screen */
  var nCur = null, nT = 0, nLeft = 0, nSince = 0, footRoom = function () { return 0; };
  function nMount() {
    if (nEl && nEl.isConnected) return nEl;
    nEl = d.getElementById('toast');
    if (!nEl) { nEl = d.createElement('div'); nEl.id = 'toast'; nEl.setAttribute('role', 'status'); nEl.setAttribute('aria-live', 'polite'); d.body.appendChild(nEl); }
    nEl.addEventListener('click', function () { noteHide(); });          // a tap anywhere on it, the X too
    nEl.addEventListener('pointerenter', nHold);
    nEl.addEventListener('pointerleave', nGo);
    return nEl;
  }
  function nHold() { if (nLeft) { clearTimeout(nT); nLeft = Math.max(600, nLeft - (Date.now() - nSince)); } }
  function nGo() { if (nLeft && nCur) nArm(nLeft); }
  function nArm(ms) { clearTimeout(nT); nLeft = ms; nSince = Date.now(); nT = setTimeout(noteHide, ms); }
  function noteHide() { clearTimeout(nT); nLeft = 0; nCur = null; if (nEl) nEl.classList.remove('on'); }
  function noteAt() { return nCur && nEl && nEl.classList.contains('on') ? nCur.at : null; }
  /* -> true when the note has a place now (whole px: sharp words, TOAST.md round 5) */
  function notePlace() {
    var o = nCur, t = nEl;
    if (!o || !t) return false;
    var a = o.at;
    if (!a || !a.isConnected || !a.getClientRects().length) return false;  // its anchor went away (the button while the pad is open)
    var bar = d.querySelector('.top'), inBar = !!bar && bar.contains(a);
    var barB = bar && !inBar && getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : -Infinity;
    var b = a.getBoundingClientRect();
    if (b.bottom < barB) return false;                                     // scrolled under the pinned bar: no note pointing at the bar
    var mk = a.querySelector('.vk, .badge'), mr = mk && mk.getBoundingClientRect();
    var m = mr && mr.width ? mr : b, mx = m.left + m.width / 2;            // the caret: at the badge, else the anchor's centre
    var row = a.classList.contains('opt') && !!(mr && mr.width);          // on the kept row's words only beside a badge
    var gut = parseFloat(getComputedStyle(d.documentElement).getPropertyValue('--gut')) || 20, vw = d.documentElement.clientWidth;
    var skip = function (e) { return a.contains(e) || e.contains(a) || e.getAttribute('aria-disabled') === 'true' || (!!o.allow && e.matches(o.allow)); };
    /* the live controls under the box, plus `clear`: what it must not lie on although no tap goes there (the Next note: the question
       card and the answer area's words, the HUD's own pieces beside its empty tap layer) */
    var free = function (x, y, w, h) {
      if (o.loose) return [];
      var out = hits(x, y, w, h, skip, true), cs = o.clear ? d.querySelectorAll(o.clear) : [];
      for (var i = 0; i < cs.length; i++) {
        var r = cs[i].getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.right <= x || r.left >= x + w || r.bottom <= y || r.top >= y + h) continue;
        if (cs[i].checkVisibility && !cs[i].checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        out.push(r);
      }
      return out;
    };
    t.classList.toggle('row', row);
    if (row) {
      t.classList.remove('up');
      t.style.maxWidth = Math.max(120, b.right - m.right - 18) + 'px';
      var rx = Math.round(m.right + 12), ry = Math.round(b.top + b.height / 2 - t.offsetHeight / 2);
      if (free(rx, ry, t.offsetWidth, t.offsetHeight).length) return false;
      t.style.left = rx + 'px'; t.style.top = ry + 'px';
      return true;
    }
    var vv = g.visualViewport, top = (vv ? vv.offsetTop : 0) + 4, bottom = (vv ? vv.offsetTop + vv.height : innerHeight) - footRoom();
    if (barB > top) top = barB + 8;
    var right = mx > b.left + b.width / 2;                                 // which edge it lines up with: the anchor's side of the caret
    var sides = o.prefer === 'above' ? ['above', 'under'] : ['under', 'above'];
    if (o.loose) sides = [o.prefer === 'above' || b.bottom + 12 + t.offsetHeight > bottom ? 'above' : 'under'];   // the old rule
    for (var i = 0; i < sides.length; i++) {
      var lo = gut, hi = vw - gut, up = sides[i] === 'above';
      t.style.maxWidth = '';
      for (var k = 0; k < 4; k++) {
        var w = t.offsetWidth, h = t.offsetHeight;
        var x = Math.round(Math.min(Math.max(lo, right ? b.right - w : b.left), hi - w)), y = Math.round(up ? b.top - 12 - h : b.bottom + 12);
        if (!o.loose && (y < top || y + h > bottom)) break;
        var hit = free(x, y, w, h);
        if (!hit.length) {
          t.classList.toggle('up', up);
          t.style.left = x + 'px'; t.style.top = y + 'px';
          t.style.setProperty('--px', Math.max(18, Math.min(w - 18, mx - x)) + 'px');
          return true;
        }
        /* something beside the caret: keep clear of it and let the words wrap. Something right where the caret points: this side is
           out (the caret always touches its anchor: Tony, Oct 29, a note stepped 70px down from Next "looks buggy") */
        for (var j = 0; j < hit.length; j++) {
          if (hit[j].right <= mx - 18) lo = Math.max(lo, Math.ceil(hit[j].right) + 8);
          else if (hit[j].left >= mx + 18) hi = Math.min(hi, Math.floor(hit[j].left) - 8);
          else lo = Infinity;
        }
        if (hi - lo < 160 || mx < lo + 18 || mx > hi - 18) break;
        t.style.maxWidth = 'min(26rem, ' + (hi - lo) + 'px)';
      }
    }
    t.style.maxWidth = '';
    return false;
  }
  function note(o) {
    if (!o || !o.text || !o.at) return false;
    nMount();
    clearTimeout(nT); nLeft = 0;
    nEl.classList.remove('on', 'up', 'row');
    nEl.textContent = '';
    var s = d.createElement('span'); s.className = 'toast-t'; s.textContent = o.text; nEl.appendChild(s);
    nEl.classList.toggle('has-x', !!o.x);
    if (o.x) { var b = d.createElement('button'); b.type = 'button'; b.className = 'toast-x'; b.setAttribute('aria-label', 'Close'); b.innerHTML = X; nEl.appendChild(b); }
    nCur = o;
    if (!notePlace()) { nCur = null; nEl.textContent = ''; nEl.classList.remove('has-x'); return false; }   // no place: nothing left behind to read
    void nEl.offsetWidth; nEl.classList.add('on'); nOpenAt = Date.now();
    nArm(o.ms || 2000);
    return true;
  }
  function noteFollow() { if (nCur && nEl && nEl.classList.contains('on') && !notePlace()) noteHide(); }   // scrolled out of its room: gone

  d.addEventListener('visibilitychange', function () { d.hidden ? (hold(), nHold()) : (go(), nGo()); });
  function reflow() { if (cur && cur.kind === 'curfew') curfewFit(); else place(); noteFollow(); }
  g.addEventListener('scroll', reflow, { passive: true });
  g.addEventListener('resize', reflow);

  /* the curfew (app.js curfewNudge, only on a blocked answer attempt): the duck row toast (duck8-late.webp under ui-v7) with
     "Retry after Xs, quack." (X live, ceil, never 0s), replacing any snack. No close; no tap / outside / scroll dismissal; no auto-hide.
     It still obeys the overlap rule (`clear` + live controls, REVEAL-TRAY): no side with room = hidden, shown again when one appears.
     The text and bar read the caller's S.wait on every waitPaint (curfewTick); this component keeps no countdown timer of its own. */
  function curfewLeft(o) { return Math.max(0, Math.ceil((o.until - Date.now()) / 1000)); }
  function curfewPaint(o) {
    if (!cur || cur !== o || !el) return;
    var n = curfewLeft(o);
    if (n <= 0) { curfewHide(); return; }
    render(el.querySelector('.stoast-t'), o, n);
    var sr = el.querySelector('.sr-only'); if (sr) sr.textContent = String(o.text).split('{#}').join(n);
    curfewBar();
  }
  function curfew(o) {
    if (!o || !o.text || typeof o.until !== 'number' || Date.now() >= o.until) return;
    var have = cur && cur.kind === 'curfew' ? cur : null, i;
    if (!have) for (i = 0; i < q.length; i++) if (q[i].kind === 'curfew') { have = q[i]; break; }
    if (have) {
      have.text = o.text; have.at = o.at; have.clear = o.clear; have.until = o.until; have.t0 = o.t0; have.row = o.row; have.duck = o.duck;
      if (have === cur) curfewPaint(have);
      return;
    }
    q.length = 0; clearTimeout(timer); left = 0;
    if (cur && cur.sticky && el && !el.classList.contains('out')) preempt(true);
    else if (el && cur) { restoreHold++; done(); restoreHold--; }   // the duck toast replaces any other snack (a parked sticky returns when it ends)
    show({ text: o.text, at: o.at, clear: o.clear, kind: 'curfew', until: o.until, t0: o.t0, row: o.row, duck: o.duck });
  }
  function curfewTick(w) {
    if (!w || typeof w.until !== 'number' || typeof w.t0 !== 'number') return;
    var o = cur && cur.kind === 'curfew' ? cur : null, i;
    if (!o) for (i = 0; i < q.length; i++) if (q[i].kind === 'curfew') { o = q[i]; break; }
    if (!o) return;
    o.until = w.until; o.t0 = w.t0;
    if (o === cur) curfewPaint(o);
  }
  /* the wait is over: the curfew goes AT ONCE, with no motion left to run (one blink: nothing may move beside the answer's own
     next frame). Its bar keeps a 600 ms transform tween from the last tick and a tap's pulse can still run; hidden is not gone
     (`visibility: hidden` keeps layout, and the motion specs count any running animation on an element with rects), so cancel the
     subtree's animations and take the bar straight to its end before the toast leaves. */
  function curfewHide() {
    q = q.filter(function (o) { return o.kind !== 'curfew'; });
    if (cur && cur.kind === 'curfew') {
      if (el) {
        try { el.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); }); } catch (e) { /* older engine: no subtree option */ }
        var i = el.querySelector('.stoast-bar i');
        if (i) { i.style.transition = 'none'; i.style.setProperty('--p', 0); }
      }
      hide(true, 'expired');
    }
  }
  function pulse() { if (el && cur && cur.kind === 'curfew') { el.classList.remove('stoast-pulse'); void el.offsetWidth; el.classList.add('stoast-pulse'); } }

  /* hide(): the one on screen goes now (the next queued one follows); clear(): it and the queue.
     note / noteAt / noteHide / notePlace: the notes (above); config({ foot }): the px the page's foot keeps (app.js: the dock) */
  g.stemToast = { show: show, hide: function () { clearTimeout(timer); left = 0; if (el && cur) done(); }, clear: function () { q.length = 0; parked = null; clearTimeout(timer); left = 0; if (el && cur) done(); }, place: place, desk: desk,
    note: note, noteAt: noteAt, noteHide: noteHide, notePlace: noteFollow, config: function (c) { if (c && typeof c.foot === 'function') footRoom = c.foot; },
    curfew: curfew, curfewTick: curfewTick, curfewHide: curfewHide, pulse: pulse, drop: drop };
})(window);
