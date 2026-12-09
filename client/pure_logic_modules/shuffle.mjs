/* shuffle.mjs: the seeded shuffle for an uploaded bank, used by app.js (MC choices); the question order is the queue below (nav.js).
   Same seed -> same order, so it survives a reload. Items with .lock keep their slot (MC "none of these"). */
export function shuffled(items, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const free = items.map((c, i) => c && c.lock ? -1 : i).filter(i => i >= 0), moved = free.map(i => items[i]);
  for (let i = moved.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [moved[i], moved[j]] = [moved[j], moved[i]]; }
  const out = [...items];
  free.forEach((i, k) => { out[i] = moved[k]; });
  return out;
}
/* a random id kept in this browser under key; newSeed() replaces it. Storage blocked -> the fixed fallback */
export function seed(key, fallback) {
  try { let s = localStorage.getItem(key); if (!s) { s = newSeed(key); } return s; }
  catch { return fallback; }
}
export function newSeed(key) {
  const s = Math.random().toString(36).slice(2);
  try { localStorage.setItem(key, s); } catch { /* blocked: this page only */ }
  return s;
}
export const family = code => code.replace(/_(.).*/, "_$1");   // the topic fallback: prefix + first suffix letter (CSCI26_C2A -> CSCI26_C)

/* ---------- the queue (docs/design/plans/QUEUE.md, D49/D56-D64): a hidden, Spotify-like play order, one per bank ----------
   State st = { v, salt, pos, seen: { CODE: { n, right, miss, last, wait, gapIdx, owe, first, redeem, retry, f } }, hist, at }.
   pos = showings so far (the next slot is pos + 1). Pure: qPick / qShow / qAnswer read and write only st, so the same state gives
   the same pick (tests), and a JSON round trip (localStorage) changes nothing. */
export const GAPS = [3, 8, 20];   // a missed question comes back after 3, then 8, then 20 other questions (D58)
export const FAR = 30;            // a right first pick: this many others before it may come back
export const SKIP = 8;            // shown, never answered (Next): it comes back like a second miss, owing nothing
export const NEAR = 3;            // never the same code within 3 slots
export const PULL = 4;            // every 4th slot pulls the least-seen topic (D59)
export const FAMGAP = 3;          // never a card whose family (famOf) was served in the last 3 slots (Tony Nov 5: Exam-3 twists of one question)
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
/* family spacing, ONE helper for qPick and ramp. famOf(code) -> the family key (nav.js familyOf), or null/undefined = off.
   famFree: the cands whose family was not served in the last FAMGAP slots (a review slot counts, a repeat too); [] when all are blocked,
   so the caller falls back to its old pick (never a dead end). famLess: breadth over depth, the family with fewer serves first. */
export function famFree(st, cands, famOf) {
  if (!famOf) return cands;
  const hot = new Set();
  for (const c in st.seen) { const s = st.seen[c]; if (s.last != null && s.last > st.pos - FAMGAP) hot.add(famOf(c)); }
  return hot.size ? cands.filter(c => !hot.has(famOf(c))) : cands;
}
export function famLess(st, famOf) {
  if (!famOf) return () => 0;
  const n = new Map();
  for (const c in st.seen) { const f = famOf(c); n.set(f, (n.get(f) || 0) + (st.seen[c].n || 0)); }
  return (a, b) => (n.get(famOf(a)) || 0) - (n.get(famOf(b)) || 0);
}
export function qNew(salt = "") { return { v: 1, salt: String(salt), pos: 0, seen: {}, hist: [], at: -1 }; }
/* the first open of a bank under the queue: the marks already saved (server or this browser) become history, so no progress is
   lost. A right one rests FAR away; a miss owes a Redeem: the first after a warm-up of NEAR fresh questions, the rest one per PULL. */
export function qMigrate(st, codes, markOf) {
  let k = 0;                                                     // old misses come back one per PULL slots (4, 8, 12...), not back to back
  for (const c of codes) {
    const m = markOf(c);
    if (!m || (!m.x && m.done !== "correct" && m.done !== "out")) continue;
    const ok = m.done === "correct" && !m.x;
    st.seen[c] = { n: 1, right: ok ? 1 : 0, miss: ok ? 0 : 1, last: 0, wait: ok ? FAR : NEAR + PULL * k++, gapIdx: ok ? 0 : 1, owe: !ok, first: ok ? "right" : "wrong", redeem: false, retry: 0, f: 0 };
  }
  return st;
}
/* the next slot's pick from pool (the bank's real questions, snacks left out), topicOf(code) -> topic.
   Returns { code, redeem, why } or null for an empty pool. Tiers: a due miss (earliest first) > the 4th-slot topic pull > the
   best score among the due > the soonest due. Never a code shown in the last NEAR slots; a tiny bank caps every gap at n - 1. */
export function qPick(st, pool, topicOf = family, famOf = null) {
  const n = pool.length;
  if (!n) return null;
  const t = st.pos + 1, cap = Math.max(0, n - 1), near = Math.min(NEAR, cap);
  const S = c => st.seen[c];
  const due = c => { const s = S(c); return !s || !s.n || s.last == null ? 0 : s.last + Math.min(s.wait ?? SKIP, cap) + 1; };
  const avg = new Map(), size = new Map();
  for (const c of pool) { const k = topicOf(c), s = S(c); size.set(k, (size.get(k) || 0) + 1); avg.set(k, (avg.get(k) || 0) + (s ? s.n : 0)); }
  for (const [k, v] of avg) avg.set(k, v / size.get(k));
  const most = Math.max(...avg.values());
  const score = c => { const s = S(c) || {}; return (most - avg.get(topicOf(c))) + (s.n ? 0 : 1) + 0.5 * (s.miss || 0) - 0.5 * (s.right || 0); };
  const tie = c => hash(st.salt + c), less = famLess(st, famOf);
  const best = (a, b) => score(b) - score(a) || less(a, b) || tie(a) - tie(b);
  const soon = (a, b) => due(a) - due(b) || best(a, b);
  const free = pool.filter(c => { const s = S(c); return !s || s.last == null || t - s.last > near; });
  const apart = famFree(st, free.length ? free : pool, famOf);      // no card of a family served in the last FAMGAP slots; none left -> the old pick
  const live = apart.length ? apart : free.length ? free : pool;
  const ready = live.filter(c => due(c) <= t);
  const out = (code, why) => ({ code, redeem: !!(S(code) && S(code).owe), again: !!(S(code) && S(code).n), why });   // again: a re-showing (graded fresh)
  const owes = c => !!(S(c) && S(c).owe);
  const owed = ready.filter(owes).sort(soon);
  /* no two redos back to back (Tony Oct 19): the last slot was a Redeem and a non-owed question is ready -> the due miss waits
     ONE slot (the gap is a minimum, D58). Only when its wait is under the tiny-bank cap, so wait + 1 still fits n - 1; only redos
     left -> they go in due order */
  const prev = Object.values(st.seen).some(s => s.last === st.pos && s.redeem), rest = ready.filter(c => !owes(c));
  const hold = prev && rest.length > 0 && owed.length > 0 && (S(owed[0]).wait ?? SKIP) < cap;
  if (owed.length && !hold) return out(owed[0], "miss");
  const pick = hold ? live.filter(c => !owes(c)) : live;           // held: the topic pull and the score skip the owed ones too
  if (t % PULL === 0) {
    const tops = [...new Set(pick.map(topicOf))].sort((a, b) => avg.get(a) - avg.get(b) || hash(st.salt + a) - hash(st.salt + b));
    const inT = pick.filter(c => topicOf(c) === tops[0]), r = inT.filter(c => due(c) <= t);
    return out((r.length ? r.sort(best) : inT.sort(soon))[0], "topic");
  }
  if (hold) return out(rest.sort(best)[0], "score");
  if (ready.length) return out(ready.sort(best)[0], "score");
  return out([...live].sort(soon)[0], "soonest");
}
/* todo 121 (live served PHYS_C3Z, the `a` twin of PHYS_WYS, to a fresh device): the deck (ramp / qPick pool) holds back an `a` / `b`
   twin (parent_template) until its template has a graded miss (seen[tpl].miss). A twin whose template is not in the deck plays.
   The night-before mock keeps its own twin pick (mockList). TQ-E9D561: holding the twin back only until the miss was not enough —
   it could re-enter the deck as a fresh pick on the very next slot, right behind the wrong question. It now also waits out the
   first redo gap: admitted only once GAPS[0] other questions have been shown since the template's last showing (`now` = the
   latest last in seen = st.pos, qShow stamps every showing). */
export function twinGate(codes, itemOf, seen = {}) {
  const has = new Set(codes);
  let now = 0; for (const c in seen) { const l = seen[c] && seen[c].last; if (l != null && l > now) now = l; }
  return codes.filter(c => {
    const t = (itemOf(c) || {}).parent_template; if (!t || !has.has(t)) return true;
    const s = seen[t]; return !!(s && s.miss) && (s.last == null || now - s.last >= GAPS[0]);
  });
}
/* SCHEMA.md "Twins", the redo rule. p = qPick's pick; deck = the playable codes (twinGate'd, file order); cur = the code on screen.
   A redo (p.redeem: a miss that is owed) of a family member (template, or a twin by itemOf(code).parent_template) serves an UNSEEN member
   of its family instead (an unseen twin before the template again); none unseen -> the least recently seen member. Never cur when the
   family has another member. Pure: the result carries `from` (the owing code), the caller pays the debt (twinPaid) when the showing starts.
   TQ-E9D561: the substitution keeps the origin's own spacing — qPick's fallback lanes (topic pull / soonest) can hand back an owed
   code before its wait is out, and substituting its twin then served the twin right behind the wrong question. While fewer than
   (the capped) wait others have been shown since the origin's last showing, the pick stands as picked. */
export function redoPick(st, p, deck, itemOf, cur = null) {
  if (!p || !p.redeem) return p;
  const root = c => (itemOf(c) || {}).parent_template || c, r = root(p.code), S = c => st.seen[c];
  const cand = deck.filter(c => root(c) === r && c !== cur);
  if (!cand.length || !deck.some(c => root(c) === r && c !== p.code)) return p;   // a lone item: served as picked
  const os = S(p.code);
  if (os && os.last != null && st.pos + 1 - os.last - 1 < Math.min(os.wait ?? SKIP, Math.max(0, deck.length - 1))) return p;
  const unseen = cand.filter(c => !(S(c) && S(c).n));
  const last = c => (S(c) && S(c).last != null ? S(c).last : -1);
  const code = unseen.length ? unseen[0] : cand.map((c, i) => [c, i]).sort((a, b) => last(a[0]) - last(b[0]) || a[1] - b[1])[0][0];
  return code === p.code ? p : { ...p, code, from: p.code, again: !!(S(code) && S(code).n), why: "twin" };
}
/* TQ-2FDA67: a twin stood in for this owed redo and its showing is starting (nav.js shown calls this with the pick's `from`):
   the debt is paid, and the original goes back into the normal shuffle pile — it rests FAR like a right first pick (and its
   miss gaps start over), instead of staying due at its old miss gap and resurfacing right behind its own twin. */
export function twinPaid(st, from) { const s = st.seen[from]; if (s) { s.owe = false; s.wait = FAR; s.gapIdx = 0; } return st; }
/* SCHEMA.md "Twins", the tree list (nav.js). codes = the list's codes in file order; itemOf(c) = the bank item; seen = st.seen.
   -> [{ c }] a plain row, or [{ c, fam: { kids, kinds, all } }] a family root (the template + its SEEN twins; unseen twins have NO row):
   kids = [{ c, letter }] the seen twins by first-served order (seen[c].f = the serve counter at the first showing; a record without
   f, an old one, sorts after them, then file order), letter = a / b / c by that rank, so the first twin served is always "a" and a
   letter never changes once given; kinds = null (fewer than 2 kinds seen: leaves sit straight under the root) or [{ topic, kids }] by
   `twin` kind, in first-served order; all = root + seen twins, file order (for the root mark). A twin whose template is not in codes
   stays a plain row. Nothing here counts or names an unseen twin. */
export function listTree(codes, itemOf, seen = {}) {
  const has = new Set(codes), twinsOf = new Map(), isKid = c => { const p = itemOf(c) || {}; return !!p.parent_template && has.has(p.parent_template); };
  for (const c of codes) if (isKid(c)) { const t = itemOf(c).parent_template; twinsOf.set(t, [...(twinsOf.get(t) || []), c]); }
  const out = [];
  for (const c of codes) {
    if (isKid(c)) continue;
    const tw = twinsOf.get(c);
    if (!tw) { out.push({ c }); continue; }
    const shown = tw.filter(k => seen[k] && seen[k].n > 0), rank = k => (seen[k].f == null ? Infinity : seen[k].f);
    const kids = shown.map(k => ({ c: k }))
      .sort((a, b) => (rank(a.c) - rank(b.c)) || (tw.indexOf(a.c) - tw.indexOf(b.c)))
      .map((k, i) => ({ c: k.c, letter: "abc"[i] || "?" }));
    const kinds = [];
    for (const k of kids) {
      const p = itemOf(k.c), key = p.twin || "";
      let g = kinds.find(x => x.key === key);
      if (!g) { g = { key, topic: p.twin_topic || "", kids: [] }; kinds.push(g); }
      g.kids.push(k);
    }
    out.push({ c, fam: kids.length ? { kids, kinds: kinds.length > 1 ? kinds.map(({ topic, kids }) => ({ topic, kids })) : null, all: [c, ...shown] } : null });
  }
  return out;
}
/* a showing starts: the slot moves on; its first pick is still to come. redeem = it came back owing a miss (D60/D61 data flag).
   from = the owed code a twin stands in for (redoPick): the showing is its review, so it rests FAR from this slot and owes nothing. */
export function qShow(st, code, from = null) {
  st.pos += 1;
  const s = st.seen[code] || (st.seen[code] = { n: 0, right: 0, miss: 0, last: null, wait: null, gapIdx: 0, owe: false, first: null, redeem: false, retry: 0, f: st.pos });
  s.n += 1; s.last = st.pos; s.first = null; s.redeem = !!s.owe;   // f stays: the serve counter at the first showing (listTree's letters)
  s.wait = SKIP;                                                 // until a first pick lands
  if (from && from !== code && st.seen[from]) { const f = st.seen[from]; f.owe = false; f.wait = FAR; f.last = st.pos; }
  return st;
}
/* a graded pick on code. ONLY the first pick of a showing moves the queue: right -> rest FAR, the gaps start over; wrong -> back
   after GAPS[gapIdx] others, and the next miss waits longer. A later pick (a retry-right after the ghost) is logged, nothing else.
   Returns true when it moved the queue. */
export function qAnswer(st, code, right, { spam = false } = {}) {
  const s = st.seen[code];
  if (!s || s.last == null) return false;
  if (s.first) { s.retry = (s.retry || 0) + 1; if (right) s.retryRight = (s.retryRight || 0) + 1; return false; }
  if (spam && !right) { s.first = "spam"; s.spam = (s.spam || 0) + 1; return false; }   // a wrong guess in under 2 s (nav.js): logged, the showing counts as a skip; a fast RIGHT pick counts (a Redeem gets paid off)
  s.first = right ? "right" : "wrong";
  if (right) { s.right += 1; s.owe = false; s.gapIdx = 0; s.wait = FAR; }
  else { s.miss += 1; s.owe = true; s.wait = GAPS[s.gapIdx]; s.gapIdx = Math.min(s.gapIdx + 1, GAPS.length - 1); }
  return true;
}
/* what a fresh queue with this salt plays when every showing is skipped (tests pin a salt, like they pinned the old seed) */
export function qFresh(codes, salt, topicOf = family) {
  const st = qNew(salt), out = [];
  for (let i = 0; i < codes.length; i++) { const p = qPick(st, codes, topicOf); qShow(st, p.code); out.push(p.code); }
  return out;
}
/* per bank, never mixed (D64): localStorage stem-q-<bank>. A broken or blocked store reads as a fresh queue. */
export const qKey = bank => "stem-q-" + bank;
export function qLoad(bank, store = globalThis.localStorage) {
  try { const st = JSON.parse(store.getItem(qKey(bank))); if (st && st.v === 1 && st.seen && Number.isInteger(st.pos)) return st; } catch { /* blocked or broken */ }
  return null;
}
export function qSave(bank, st, store = globalThis.localStorage) { try { store.setItem(qKey(bank), JSON.stringify(st)); } catch { /* blocked: this page only */ } }
/* dead-easy (T28, sugar; saccharine.dead): P2, a fresh bank opens with 1-2 of them; P1, one goes before SOME snacks (DEAD_LEAD %, a fixed
   draw per snack and queue salt, so a reload agrees). Each returns the next unseen dead-easy code in deads, or null. */
export const DEAD_LEAD = 40;
export function deadOpen(st, deads) {
  const k = 1 + (hash(st.salt + ":open") & 1), fresh = st.pos === 0 && !Object.keys(st.seen).length;
  return st.pos < k && (fresh || deads.includes(st.hist[0]?.c)) ? deads.find(c => !st.seen[c]) || null : null;
}
export function deadLead(st, deads, snack) {
  return hash(st.salt + ":lead:" + snack) % 100 < DEAD_LEAD ? deads.find(c => !st.seen[c]) || null : null;
}
/* ---------- the noob ramp (DESIGN-v3 §2, Tony #25.6): a first-timer's order; "Shuffle" stays qPick ----------
   tierOf(code) -> 0 for a dead-easy, else the author's noob.tier 1|2|3. The opener (deadOpen) goes first, then new codes from
   st.ramp.tier (the nearest tier, easier first, once that one is spent) in a fixed salt order. From slot REVIEW_FROM, every
   REVIEW_EVERY-th slot re-shows a seen one (qPick over them, so a due miss goes first). Every new one seen -> qPick takes over.
   The gate (rampAnswer, on a first pick only: when qAnswer returned true): RAMP_UP clean ones at the tier -> up one; a 1st miss
   resets the clean count only, a 2nd miss IN A ROW -> down one (floor 1) and the run starts over; a clean one ends the run
   (PLAN §6.6, Oct 26). Pure like qPick; st.ramp {tier, clean, miss} rides along in the saved queue (an old one without miss = 0). */
export const RAMP_UP = 2;         // TUNABLE: clean first picks at a tier to move up
export const REVIEW_FROM = 4;     // TUNABLE: the first re-injection slot
export const REVIEW_EVERY = 5;    // TUNABLE: then one every this many slots
const gate = st => st.ramp || (st.ramp = { tier: 1, clean: 0 });
export function ramp(st, pool, tierOf, famOf = null) {
  const od = deadOpen(st, pool.filter(c => !tierOf(c)));
  if (od) return { code: od, redeem: false, again: false, why: "open" };
  const real = pool.filter(c => tierOf(c)), t = st.pos + 1, tier = st.ramp ? st.ramp.tier : 1, S = c => st.seen[c];
  if (t >= REVIEW_FROM && (t - REVIEW_FROM) % REVIEW_EVERY === 0) {
    const back = famFree(st, real.filter(c => S(c) && S(c).n && S(c).last < st.pos), famOf);   // never the one just shown, nor a family served in the last FAMGAP slots
    if (back.length) return { ...qPick(st, back, family, famOf), why: "review" };
  }
  const d = c => Math.abs(tierOf(c) - tier);
  const less = famLess(st, famOf);
  const byTier = (a, b) => less(a, b) || d(a) - d(b) || tierOf(a) - tierOf(b) || hash(st.salt + a) - hash(st.salt + b);
  const all = real.filter(c => !(S(c) && S(c).n)), fresh = famFree(st, all, famOf).sort(byTier);
  if (fresh.length) return { code: fresh[0], redeem: false, again: false, why: "tier" };
  const p = qPick(st, real.length ? real : pool, family, famOf);   // every new one is in a hot family: a seen one of another family, else the old pick
  return all.length && !famFree(st, [p.code], famOf).length ? { code: all.sort(byTier)[0], redeem: false, again: false, why: "tier" } : p;
}
export function rampAnswer(st, code, right, tierOf) {
  const r = gate(st), k = tierOf(code);
  if (!k) return r.tier;                                         // a dead-easy is a warm-up, not a gate pass
  if (!right) { r.clean = 0; r.miss = (r.miss || 0) + 1; if (r.miss >= 2) { r.tier = Math.max(1, r.tier - 1); r.miss = 0; } return r.tier; }
  r.miss = 0;
  if (k >= r.tier && ++r.clean >= RAMP_UP) { r.tier = Math.min(3, r.tier + 1); r.clean = 0; }   // a review of an easier one moves nothing
  return r.tier;
}
/* "Skip this question": up one tier now (cap 3), the clean count starts over */
export function skipAhead(st) { const r = gate(st); r.tier = Math.min(3, r.tier + 1); r.clean = 0; return st; }
/* snacks (sugar, docs/design/REWARDS-WIRING.md: main's fixed "snack, real, real"): each snack goes right before the code it twists
   (beforeOf(code) -> that code, or null for a real). Several snacks with one target keep their order; a snack whose target is not in
   the list stays where it is. The question list runs it, so a snack row sits right above its real. */
export function glue(order, beforeOf) {
  const live = new Set(order.filter(c => !beforeOf(c))), by = new Map();
  const moves = c => { const b = beforeOf(c); return !!b && live.has(b); };
  for (const c of order) if (moves(c)) { const b = beforeOf(c); by.set(b, [...(by.get(b) || []), c]); }
  return order.flatMap(c => moves(c) ? [] : [...(by.get(c) || []), c]);
}
/* ---------- the night-before mock (W103b, PLAN §6.9): the PE3 questions in exam order, one try each, then the misses ----------
   mockList(items, salt): one code per exam position, in order. The position: the item's exam_q, else its title's "X3 Q<n>" (today's
   BANK_P3X; a range "X3 Q10-11" is no position). A template = no twin / parent_template and no "twin" / "twist" in its title. A template
   with twins (SCHEMA.md twin a|b + parent_template) plays one of them, picked by hash(salt + n) so a reload agrees; none -> itself.
   st.mock = mockNew(list) rides in the saved queue (additive, like st.ramp): { list, at, res: { CODE: right }, miss, back, done }. */
export const examQ = p => Number.isInteger(p.exam_q) ? p.exam_q : +((/^X3 Q(\d{1,2})\b(?!-)/.exec(p.title || "") || [])[1] || 0);
/* the Exam-3 family key (Tony Nov 5): famOf(itemOf, topicOf) -> code -> "X3Q<n>" (the item's examQ, else its parent_template's).
   Else a twin takes its template's topic (a twin code can have another prefix), else topicOf(code). */
export const familyOf = (itemOf, topicOf = family) => c => {
  const p = itemOf(c), tpl = p && p.parent_template ? itemOf(p.parent_template) : null;
  const n = p && (examQ(p) || (tpl ? examQ(tpl) : 0));
  return n ? "X3Q" + n : topicOf(tpl ? p.parent_template : c);
};
const isTpl = p => !p.twin && !p.parent_template && (Number.isInteger(p.exam_q) || !/\b(twin|twist)\b/i.test(p.title));
export function mockList(items, salt = "") {
  const twins = new Map(), at = new Map();
  for (const p of items) if (p.parent_template) twins.set(p.parent_template, [...(twins.get(p.parent_template) || []), p.code]);
  for (const p of items) {
    const n = examQ(p);
    if (n && isTpl(p) && !at.has(n)) at.set(n, p.code);
  }
  return [...at.keys()].sort((a, b) => a - b).map(n => {
    const t = at.get(n), tw = (twins.get(t) || []).sort();
    return tw.length ? tw[hash(salt + ":mock:" + n) % tw.length] : t;
  });
}
/* families met (todo 103 MUST 1, PLAN §6.7; lifts Tony #32 "some students loop on one Q"): familiesMet(items, seen) -> { met, of }.
   A family = one exam position, mockList's: the item's examQ, else its parent_template's. of = the bank's families (0: a bank without
   any, nothing to show). THE RULE: a family is met after a clean answer (seen[code].right > 0: a showing whose first graded pick was
   right, qAnswer) on one of its twins (anything not a template: twin / parent_template, or a "twin" / "twist" title). Until the bank
   has a twin for that family (today's BANK_P3X, mostly), a clean answer on the template itself meets it. Met stays met (right never drops). */
export function familiesMet(items, seen = {}) {
  const by = new Map(items.map(p => [p.code, p])), fam = new Map();
  for (const p of items) {
    const n = examQ(p) || (by.has(p.parent_template) ? examQ(by.get(p.parent_template)) : 0);
    if (!n) continue;
    const f = fam.get(n) || { twin: [], tpl: [] };
    (isTpl(p) ? f.tpl : f.twin).push(p.code);
    fam.set(n, f);
  }
  const ok = c => !!(seen[c] && seen[c].right > 0);
  let met = 0;
  for (const f of fam.values()) if ((f.twin.length ? f.twin : f.tpl).some(ok)) met++;
  return { met, of: fam.size };
}
/* the night-before mock starts by itself (W139, Tony Oct 31: no button) on a Sunday, Tuesday or Thursday NIGHT, device local time:
   18:00-03:59, the small hours counted to the evening before (Mon 01:00 = Sunday night). The night's key (its evening's date), else null */
export const MOCK_NIGHTS = [0, 2, 4], NIGHT_FROM = 18, NIGHT_TO = 4;
/* OFF (Tony, Nov 3 18:39: "we are in mock mode, so it only has one try. lets turn it off"): no night starts a mock; ?mock=1 still does.
   true = the nights above again (nav.js also ends a night mock left running while this is false) */
export const MOCK_NIGHTS_ON = false;
export function mockNight(d) {
  if (!MOCK_NIGHTS_ON) return null;
  const h = d.getHours();
  if (h >= NIGHT_TO && h < NIGHT_FROM) return null;
  const e = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (h < NIGHT_TO ? 1 : 0));
  return MOCK_NIGHTS.includes(e.getDay()) ? `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}` : null;
}
export const mockNew = list => ({ list: [...list], at: 0, res: {}, miss: null, back: 0, done: false });
/* the mock phase is on for code: no peek, no Cluck hint, no ladder, one try (app.js, peek.js, repair.js read it through nav.js) */
export const mockOn = (m, code) => !!m && !m.done && m.miss === null && m.list.includes(code);
/* a graded first pick in the mock phase; returns true when it counted */
export function mockAnswer(m, code, right) {
  if (!mockOn(m, code) || code in m.res) return false;
  m.res[code] = !!right;
  return true;
}
/* Next: { code, end } (end: the mock just ended, with its score / of), or null when it is all done (the normal queue takes over).
   Unanswered = a miss. The misses come back in exam order, with the normal flow. */
export function mockNext(m) {
  if (!m || m.done) return null;
  if (m.miss === null) {
    if (m.at < m.list.length) return { code: m.list[m.at++], end: false };
    m.miss = m.list.filter(c => m.res[c] !== true);
    const code = m.miss[m.back++] ?? null;
    if (!code) m.done = true;
    return { code, end: true, score: m.list.length - m.miss.length, of: m.list.length };
  }
  if (m.back < m.miss.length) return { code: m.miss[m.back++], end: false };
  m.done = true;
  return null;
}
