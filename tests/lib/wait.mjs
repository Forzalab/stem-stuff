/* CI-ARCH B2 WAIT-HELPERS: wait on STATE, not on time (a slow runner stretches every sleep's race; ci-arch-plan Vision 5).
   Every helper has an explicit timeout and throws with what it waited for. */

/* settled: no finite animation runs (in the page, or under `sel`) and two painted frames have passed.
   Infinite animations (spinners, pulses) never end, so they never block. */
export async function settled(page, sel = null, { timeout = 5000 } = {}) {
  await page.waitForFunction(s => {
    const els = s ? [...document.querySelectorAll(s)] : null;
    const anims = els ? els.flatMap(e => e.getAnimations({ subtree: true })) : document.getAnimations();
    /* done = not "running", OR infinite (never ends), OR past its end: WebKit can leave a finished (pseudo-element) transition in playState
       "running", e.g. the .cl::before 0.9 s ember fade (target = aside#cluck): desk-layout@1 on the webkit job since #641. */
    return !anims.some(a => { const end = a.effect?.getComputedTiming().endTime;
      return a.playState === "running" && a.effect?.getTiming().iterations !== Infinity && Number.isFinite(end) && !((a.currentTime ?? 0) >= end); });
  }, sel, { timeout }).catch(async e => {
    /* WEBKIT-T0 probe: each running entry sampled twice, 500 ms apart (same Animation objects, kept on window). t=currentTime st=startTime
       pd=pending. startTime changes between samples = restarted by a style write; st=null + pd=1 both times = start never resolved.
       The 500 ms wait is on the Node side and each evaluate is capped at 3 s: a page whose timers never fire (webkit desk-layout@1 hung
       the job 20 min with an in-page setTimeout) must still throw, never hang. */
    const cap = (p, v) => Promise.race([p.catch(() => v), new Promise(z => setTimeout(() => z(v), 3000))]);
    const one = await cap(page.evaluate(s => { const r = v => v == null ? "null" : Math.round(v);
      window.__wkProbe = (s ? [...document.querySelectorAll(s)].flatMap(x => x.getAnimations({ subtree: true })) : document.getAnimations())
        .filter(a => a.playState === "running").slice(0, 8);
      /* WEBKIT-RESTART probe: who writes to the running animations' targets in the 500 ms window (attr name / childList / text, per node) */
      const m = window.__wkMut = {}, key = n => n.nodeType === 1 ? n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (n.classList?.length ? "." + [...n.classList].slice(0, 3).join(".") : "") : "#text";
      window.__wkObs?.disconnect(); window.__wkObs = new MutationObserver(rs => rs.forEach(r => { const k = `${r.type === "attributes" ? "attr:" + r.attributeName : r.type}@${key(r.type === "characterData" ? r.target.parentNode || r.target : r.target)}`; m[k] = (m[k] || 0) + 1; }));
      [...new Set(window.__wkProbe.map(a => a.effect?.target).filter(Boolean))].slice(0, 3).forEach(t => window.__wkObs.observe(t, { attributes: true, childList: true, characterData: true, subtree: true }));
      window.__wkObs.observe(document.documentElement, { attributes: true });
      return window.__wkProbe.map(a => `t=${r(a.currentTime)} st=${r(a.startTime)} pd=${a.pending ? 1 : 0}`); }, sel), ["probe1 timed out"]);
    await new Promise(z => setTimeout(z, 500));
    const left = await cap(page.evaluate(one => { const r = v => v == null ? "null" : Math.round(v);
      return (window.__wkProbe || []).map((a, i) => { const t = a.effect?.target, ti = a.effect?.getComputedTiming() || {}; return `${a.animationName || a.transitionProperty || a.constructor.name}@${t ? t.tagName.toLowerCase() + (t.id ? "#" + t.id : "") + (t.classList?.length ? "." + [...t.classList].join(".") : "") : "?"}${a.effect?.pseudoElement || ""} it=${a.effect?.getTiming().iterations} end=${ti.endTime} [${one[i]}] -> [t=${r(a.currentTime)} st=${r(a.startTime)} pd=${a.pending ? 1 : 0}] ps=${a.playState} rm=${matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0}`; }); }, one), [`probe2 timed out; probe1: ${one}`]);
    const mut = await cap(page.evaluate(() => { window.__wkObs?.disconnect(); const m = window.__wkMut || {};
      return `wrun=${document.querySelectorAll(".wrun").length} html=${document.documentElement.className} ` + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}x${v}`).join(" "); }), "mut timed out");
    throw new Error(`settled(${sel || "page"}): an animation still ran after ${timeout} ms (${e.message.split("\n")[0]}) running: ${JSON.stringify(left)} writes(500ms): ${mut}`); });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/* vtHook: count document.startViewTransition calls (pattern from flow.pw.mjs). vtDone(n) waits until more than n started and
   none is still running. Call vtHook before the action. */
export async function vtHook(page) {
  await page.evaluate(() => { window.__vtN = 0; if (window.__vtHooked) return; window.__vtHooked = true; window.__vt = 0;
    if (!document.startViewTransition) return;
    const st = document.startViewTransition.bind(document);
    document.startViewTransition = cb => { const t = st(cb); window.__vt++; window.__vtN++; t.finished.finally(() => window.__vt--); return t; }; });
  return { vtN: () => page.evaluate(() => window.__vtN),
    vtDone: (n, { timeout = 5000 } = {}) => page.waitForFunction(n => window.__vtN > n && !window.__vt, n, { timeout }) };
}

/* onEvent: arm BEFORE the action, await after. The app fires drill:problem { code } / drill:answer / drill:bank / drill:pb on
   window (app.js). Resolves with the event's detail. */
export async function onEvent(page, name, { timeout = 8000 } = {}) {
  const key = `__ev_${name.replace(/\W/g, "_")}_${Math.random().toString(36).slice(2)}`;
  await page.evaluate(([n, k]) => { window[k] = { hit: false }; addEventListener(n, e => { window[k] = { hit: true, detail: e.detail ?? null }; }, { once: true }); }, [name, key]);
  return () => page.waitForFunction(k => window[k].hit && window[k], key, { timeout })
    .then(h => h.jsonValue()).then(v => v.detail)
    .catch(e => { throw new Error(`onEvent(${name}): not fired in ${timeout} ms (${e.message.split("\n")[0]})`); });
}

/* rectStable: `sel`'s box has not moved or resized for `frames` painted frames in a row (web fonts / late reflow nudge a field a few px
   after load; an assert that reads the box once and compares it to a later read races that). Reads exactly what such an assert reads.
   `sel` may be a selector list: every box must hold still (an assert comparing two boxes races either one moving). */
export async function rectStable(page, sel, { frames = 15, timeout = 8000 } = {}) {
  const sels = Array.isArray(sel) ? sel : [sel];
  /* fresh count per call (E-TEST-07, as still() in easy.pw.mjs): a stale __rs from the last call on the same
     selector already had n >= frames, so a moved-and-returned box resolved on the first poll of this call */
  await page.evaluate(() => { window.__rs = null; });
  await page.waitForFunction(([ss, n]) => {
    const rs = ss.map(s => document.querySelector(s)?.getBoundingClientRect());
    if (rs.some(r => !r)) return false;
    const k = rs.map(r => [r.x, r.y, r.width, r.height].join()).join("|");
    const id = ss.join("|"); const w = window.__rs || (window.__rs = {});
    if (w.s !== id || w.k !== k) { w.s = id; w.k = k; w.n = 0; } else w.n++;
    return w.n >= n;
  }, [sels, frames], { polling: "raf", timeout })
    .catch(e => { throw new Error(`rectStable(${sels.join(",")}): still moving after ${timeout} ms (${e.message.split("\n")[0]})`); });
}

/* rects: read several boxes in ONE page turn (FLAKE2B atomic rect read). Two separate Playwright boundingBox() calls are two CDP
   round-trips; under CPU load/throttle a reflow lands between them and the pair never coexisted, so "a inside b" can fail on a
   healthy page. One evaluate reads every rect against the same layout. Null for a missing or not-laid-out box (rewards.pw.mjs pattern). */
export async function rects(page, sels) {
  return page.evaluate(ss => ss.map(q => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.getBoundingClientRect().toJSON() : null; }), sels);
}
