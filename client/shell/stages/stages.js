/* 160 PR-B "tool call theater" (client half; the server half is serve.py "stage events"): while Cluck works, the wait shows ONE status line
   (G1): the current stage's gerund while it runs, the last stage's past tense when the reply is whole, or the slow line on a failure.
   Stage UI is app chrome (plain DOM), not Cluck's reply: the reply text stays what the server sent, minus the event lines.
   Stages.feed(state, chunk) -> { text, events }: the pure line splitter; state = { buf: "" }, one per request. A staged body is
     "\x1e"+JSON+"\n" lines among the text; an event may follow text with no newline; a line cut by a chunk waits for its newline; a half line
     at the very end is dropped, never shown. Without a "\x1e" the text is the chunk, byte for byte.
   Stages.make({ host, cap, initial }) -> a tracker: .event(ev) .quiet() .finish(ok) .stop() .paint() .seen. host() returns the element to paint in (null = nothing
     is open: it paints when asked again, so a sheet opened later shows the state so far); cap = the seconds limit shown as "4s / 25s"
     (the proof Check only); initial = the stage shown before any event (default "write" for Cluck, "read" for the proof Check). */
(() => {
  const RS = "\x1e";
  function feed(s, chunk) {
    let b = s.buf + chunk, text = "";
    const events = [];
    for (;;) {
      const i = b.indexOf(RS);
      if (i < 0) { text += b; b = ""; break; }
      text += b.slice(0, i);
      const j = b.indexOf("\n", i);
      if (j < 0) { b = b.slice(i); break; }
      try { events.push(JSON.parse(b.slice(i + 1, j))); } catch { /* a garbled event line: dropped */ }
      b = b.slice(j + 1);
    }
    s.buf = b;
    return { text, events };
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const secs = ms => Math.max(0, Math.floor(ms / 1000));
  /* the status line never shows an ellipsis (G1): existing stage lines keep their words, only the trailing "…" is dropped */
  const clean = s => String(s).replace(/(?:\s*(?:…|\.{3}))+\s*$/, "");
  function make({ host = () => null, cap = 0, initial = "write" } = {}) {
    const L = window.STAGE_LINES || {}, rows = [], st = { rows, seen: true, state: "run", t0: Date.now(), timer: 0 };
    const pair = (stage, n) => {
      const l = L[stage] || [[stage, stage]];
      if (typeof l === "string") return [l, l];
      const p = l[Math.min(n, l.length - 1)];
      return Array.isArray(p) ? p : [stage, stage];
    };
    const init = pair(initial, 0);
    const status = () => {
      if (st.state === "fail") return clean(L.fail || "Cluck is slow, try again");
      const last = rows.at(-1), active = rows.findLast(r => !r.t1);
      if (st.state === "ok") return clean(last ? pair(last.stage, last.n)[1] : init[1]);
      if (active) return clean(pair(active.stage, active.n)[0]);
      if (last) return clean(pair(last.stage, last.n)[1]);
      return clean(init[0]);
    };
    const html = now => {
      const running = st.state === "run" && st.still == null, text = running || st.state !== "run" ? status() : st.still;
      const chip = cap && running ? `<span class="stg-tmr">${secs(now - st.t0)}s / ${cap}s</span>` : "";
      return `<div class="stg-line" data-state="${st.state}"><span class="stg-tx${running ? " stg-run" : ""}">${esc(text)}</span>${chip}</div>`;
    };
    st.paint = () => {
      if (!st.seen || st.state === "stop") return;
      const h = host(); if (!h) return;
      const s = html(Date.now());
      if (h._stg !== s) h.innerHTML = h._stg = s;
      h.dataset.state = st.state;
    };
    const halt = () => { clearInterval(st.timer); st.timer = 0; };
    st.event = ev => {
      if (!ev || !ev.stage) return;
      const now = Date.now();
      if (ev.at === "start") rows.push({ stage: ev.stage, n: rows.filter(r => r.stage === ev.stage).length, t0: now, t1: 0 });
      else { const r = rows.findLast(r => r.stage === ev.stage && !r.t1); if (r) r.t1 = now; }
      st.seen = true;
      st.paint();
    };
    st.quiet = () => {                                      // the first word is on screen (Cluck, ui-v7): the sweep stops and the line reads its past tense while the reply types; finish() still ends it
      if (st.state !== "run" || st.still != null) return;
      const last = rows.at(-1);
      st.still = clean(last ? pair(last.stage, last.n)[1] : init[1]);
      st.paint();
    };
    st.finish = ok => {                                     // ok = the reply (or the JSON) really arrived; anything else = the slow line
      if (st.state !== "run") return;
      const now = Date.now();
      st.state = ok ? "ok" : "fail";
      if (ok) for (const r of rows) r.t1 ||= now;
      halt(); st.paint();
    };
    st.stop = () => { halt(); if (st.state === "stop") return; st.state = "stop"; const h = st.seen && host(); if (h) h.innerHTML = h._stg = ""; };   // the student left: nothing stays
    if (cap) st.timer = setInterval(() => (st.state === "run" ? st.paint() : halt()), 100);
    st.paint();
    return st;
  }
  window.Stages = { feed, make };
})();
