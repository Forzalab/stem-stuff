/* verdict_card.js: Cluck verdict card (locked spec 2026-12-20; mock panel-v22.html = geometry truth).
   App-wide UI primitive, on by default; ?vc=0 / localStorage stem-verdict-card=0 turns it off.
   No edit to verdict-v7.css; tests/verdict-card.pw.mjs opens its strip geometry pages with ?vc=0 and has one card-on fold step; ducks = the mock's drawn mallard (new set TQ-2FB1C9 is LATER).
   All script-set lengths are measured or multiplied by rootFontSize / 16; CSS is rem only. */
const P = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
const I = {
  x: `<svg viewBox="0 0 24 24" ${P} stroke-width="3.2"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  ok: `<svg viewBox="0 0 24 24" ${P} stroke-width="3.2"><path class="vc-draw" style="--len:22" d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" ${P} stroke-width="2.8"><rect x="5" y="11" width="14" height="9" rx="3"/><path class="sh" d="M8.5 11V8a3.5 3.5 0 017 0v3"/></svg>`,
  dots: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="10" width="4" height="4" rx="1"/><rect x="10" y="10" width="4" height="4" rx="1"/><rect x="17" y="10" width="4" height="4" rx="1"/></svg>`,
  max2: `<svg viewBox="0 0 24 24" ${P} stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`,
  expand: `<svg viewBox="0 0 24 24" ${P} stroke-width="2"><path d="m15 15 6 6m-6-12 6-6M21 16v5h-5M21 8V3h-5M3 16v5h5M3 21l6-6M3 8V3h5M9 9 3 3"/></svg>`,
  full: `<svg viewBox="0 0 24 24" ${P} stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect width="10" height="8" x="7" y="8" rx="1"/></svg>`,
  max: `<svg viewBox="0 0 24 24" ${P} stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>`,
  min2: `<svg viewBox="0 0 24 24" ${P} stroke-width="2"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>`,
};
const STEPS = [['W = −∫ P dV', ''], ['= −nRT ln(V₂/V₁)', ''], ['= −(1.00)(8.314)(300) ln 2', ''], ['<b>= +1729 J</b>', 'x'], ['ΔU = 0, so Q = −W', ''], ['<span>Q = −1.73 kJ</span>', 'y']];
const BAD = 3, HIT = 5, RH = 32; // RH must equal .vc-row height (2rem = 32px at 16px root) in verdict_card.css; the note crop uses RH/16 rem
export const STATES = {
  long: { id: 'long', name: 'Long answer · wrong', k: 'wrong', h: '−1.73', unit: 'kJ', used: 1, max: 3, one: 'Check your <b>step 4</b>', long: 1, eye: 'look' },
  short: { id: 'short', name: 'Short answer · wrong', k: 'wrong', h: '<span class="vc-bad" role="img" aria-label="plus"><svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18"/></svg></span>12.6', unit: 'kJ', used: 2, max: 3, one: 'Check your <b>sign</b>', eye: 'x' },
  last: { id: 'last', name: 'Out of tries', k: 'out', h: '8.4', unit: 'kJ', used: 3, max: 3, one: 'No <b>tries</b> left', eye: 'flat' },
  right: { id: 'right', name: 'Right', k: 'right', h: '−12.6', unit: 'kJ', used: 2, max: 3, one: 'You got it <b>right</b>', eye: 'happy' },
  unit: { id: 'unit', name: 'Unit wrong', k: 'wrong', h: '−12.6', unit: '<span class="vc-bad">J</span>', used: 1, max: 3, one: 'Check your <b>unit</b>', eye: 'x' },
  mc: { id: 'mc', name: 'Multiple choice · wrong', k: 'wrong', hint: 'Is the pressure constant on this path?', used: 1, max: 2, one: 'You picked <b>B · isobaric</b>', eye: 'x' },
  parts: { id: 'parts', name: 'Multi-part · one part wrong', k: 'wrong', h: '2<span class="vc-u">of 3</span>', unit: '', used: 1, max: 3, one: 'Check your <b>part b</b>', eye: 'look', parts: ['a', 'b', 'c'], badPart: 1 },
  pending: { id: 'pending', name: 'Checking (pending)', k: 'pending', h: '−12.6', unit: 'kJ', used: 1, max: 3, one: '<b>Checking</b> your answer<span class="vc-el" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>', eye: 'look' },
};
const EYES = {
  x: '<path class="s" d="M57 31l10 10M67 31L57 41"/>',
  flat: '<path class="s" d="M56 38h12"/>',
  happy: '<path class="s" d="M56 38q6-9 12 0"/>',
  look: '<circle cx="60" cy="38" r="4.5" style="fill:var(--vc-k)" class="pup"/><path class="s" d="M54 27l12-3"/>',
};
const GL = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  right: '<path d="M20 6 9 17l-5-5"/>',
};
const U = () => { const r = parseFloat(getComputedStyle(document.documentElement).fontSize); return Number.isFinite(r) && r > 0 ? r / 16 : 1; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUM_RE = /^([+\-\u2212\u2013])?((?:\d+(?:\.\d*)?|\.\d+)(?:\/(?:\d+(?:\.\d*)?|\.\d+)|[eE][+\-]?\d+)?)$/;
const numHTML = v => { const t = String(v == null ? '' : v).trim(), m = NUM_RE.exec(t); if (!m) return esc(t); return (m[1] && /[-\u2212\u2013]/.test(m[1]) ? '\u2212' : (m[1] || '')) + esc(m[2]); };
const unitOf = (p, part) => p.type === 'multi' && part != null ? String(p.parts?.[part]?.unit ?? '') : String(p.unit ?? '');
const unitHTML = u => esc(String(u == null ? '' : u)).replace(/\^(-?\d+)/g, '<sup>$1</sup>');
const signBadge = sign => `<span class="vc-bad" role="img" aria-label="${sign}"><svg viewBox="0 0 24 24"><path d="${sign === 'minus' ? 'M3 12h18' : 'M12 3v18M3 12h18'}"/></svg></span>`;
/* == §answer-text == what the card says for an answer, by type (TQ-394497): a number as before, typed text as typed, a choice by its letter. */
const MATH_H = 33 / 16;   // rem: tallest formula in the small line
let md = null;   // the app's one text + formula drawing (app.js md), set by initApp on the drill page; importing it here would boot the app in the lab
const noDraw = s => s.includes('$') && (!md || typeof katex === 'undefined');   // no drawing = no formula, never its source
const choiceHTML = src => {   // a choice for the small line; '' when it is not one line of text and formulas
  const t = Array.isArray(src) ? src.join('\n') : String(src ?? '');
  if (!t || noDraw(t) || /^\s*\|/m.test(t)) return '';
  const h = md ? md(t, true) : esc(t);
  return /<(pre|table|figure|div|p|ul|ol|br|h\d)\b|katex-display/.test(h) ? '' : h;
};
const letterOf = (prob, id, rec) => document.querySelector(`#q .opt[data-id="${CSS.escape(String(id))}"]`)?.dataset.l   // the letter on screen now (uploaded files shuffle there)
  || rec || String.fromCharCode(65 + (prob.choices || []).findIndex(c => c.id === id));
const typeOf = (prob, part) => prob.type === 'multi' && part != null ? prob.parts?.[part]?.type || 'num' : prob.type;
/* fitHero fits every hero to the card; .vc-a = one that is not a number (words wrap); letter = what stands there when a formula cannot. */
const ansHTML = (html, letter) => `<span class="vc-a">${html}</span>${letter ? `<span class="vc-let" hidden>${letter}</span>` : ''}`;
const typed = v => { const t = String(v ?? '').trim(); return NUM_RE.test(t) ? numHTML(t) : ansHTML(esc(t)); };
export function answerOf(prob, last) {   // { h: the hero (spec 2026-12-20 §3: the answer), letters, pick: what follows the letter in the small line }
  const type = typeOf(prob, last.part);
  if (type === 'text' || type === 'proof') return { h: ansHTML(esc(String(last.a ?? '').trim())) };
  if (type !== 'mc') return { h: typed(last.a) };
  const many = prob.pick === 'all', rec = [].concat(last.l ?? []);
  const letters = [].concat(last.c ?? []).map((id, i) => letterOf(prob, id, rec[i])).sort().join(', ') || (many ? 'none' : '');
  const choice = !many && (prob.choices || []).find(c => c.id === last.c), text = choice ? choiceHTML(choice.md || choice.text) : '';
  return { h: letters === 'none' ? 'None' : text ? ansHTML(text, esc(letters)) : esc(letters), letters: esc(letters), pick: text ? `<span class="vc-pick"> · ${text}</span>` : '' };
}
/* A drawn formula is whole or absent, in the hero and in the small line. Plain text ends with an ellipsis. */
const tallest = el => Math.max(0, ...[...el.querySelectorAll('.katex-html .strut')].map(x => x.getBoundingClientRect().height));
/* == §shorten == the hero has three sizes: normal, one step lower (.vc-low) and, for an answer as typed only, a middle one under it (.vc-mid). An answer that does not fit at normal size tries, by measured room (TQ-600B36, TQ-1477F8):
   the same value in fewer signs; as typed, then fewer signs, one step lower; as typed at the middle size; a choice's words go to the small line; "…" for digits left
   away. The unit never leaves the number's side. Each move or cut is tried at normal size, then lower. A cut is used only when its full text stands whole in the small line. */
const SCI_RE = /^([+\-\u2212\u2013]?)(\d+\.?\d*|\.\d+)(?:[eE]([+\-]?\d+)|\s*[*x\u00d7]\s*10\^\(?([+\-]?\d+)\)?)?$/;
const PICK_MIN = 5;   // rem: this much of a choice's words is seen in the small line, else the words stay in the hero
function numOf(t) {   // { sg, int, fr, d: meaningful digits, x: power of ten of the first one, lead: zeros before it, e: typed with a power }; null = not a number, or 0
  const m = SCI_RE.exec(t); if (!m) return null;
  const [int, fr = ''] = m[2].split('.'), all = int + fr, lead = all.search(/[1-9]/); if (lead < 0) return null;
  let d = all.slice(lead); const e = m[3] ?? m[4];
  if (!m[2].includes('.')) d = d.replace(/0+$/, '');   // end zeros of a whole number only give its size; after a point they carry meaning
  const x = int.length - 1 - lead + Number(e || 0); if (!Number.isSafeInteger(x)) return null;   // a power this long has no shorter form: it stays as typed
  return { sg: m[1], int, fr, d, lead, x, e: e != null };
}
const mant = d => d[0] + (d.length > 1 ? '.' + d.slice(1) : '');
function exactForms(t) {   // 0.00001230 = 1.230e-5; letters keep their commas (A, C, D)
  const v = numOf(t), f = v && `${v.sg}${mant(v.d)}e${v.x}`;
  return f && f.length < t.length ? [f] : [];
}
function cutForms(t) {   // his own form as long as 3 meaningful digits fit, else the power of ten; digits are left away, never rounded
  const v = numOf(t); if (!v) return [];
  const own = [], pow = [], from = v.int.length - v.lead;   // meaningful digits before the point
  for (let n = Math.min(v.d.length - 1, 14); n >= 3; n--) {
    if (!v.e && v.fr && n > from) own.push(`${v.sg}${v.int || '0'}.${v.fr.slice(0, n - from)}\u2026`);
    pow.push(`${v.sg}${mant(v.d.slice(0, n))}\u2026e${v.x}`);
  }
  return [...own, ...pow];
}
const typedMath = t => /[*^/=+()]/.test(t) && !/[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(t);   // not a sentence
/* The forms of one hero, best first: { n: its text, L: the choice's letter stands big, s: html the small line adds, k: 1 = one step lower, 2 = middle size }. */
function formsOf({ t, html, sign, choice, math, words }) {
  const down = f => ({ ...f, k: 1 }), both = fs => [...fs, ...fs.map(down)], typedLow = down({}), typedMid = { k: 2 };
  if (choice) return [typedLow, ...both([{ L: 1, s: html }])];
  if (math || words) return [typedLow, typedMid];
  const up = exactForms(t).map(n => ({ n })), cuts = cutForms(t).map(n => ({ n, s: sign + html }));
  return [...up, typedLow, ...up.map(down), typedMid, ...both(cuts)];
}
const say = el => { const c = el.cloneNode(true); c.querySelectorAll('sup').forEach(x => { x.textContent = '^' + x.textContent; }); return c.textContent.trim(); };
function unshort(hero) {   // back to the answer as typed
  const o = hero._vcShort; if (!o) return;
  hero._vcShort = null; o.at.innerHTML = o.html; o.down?.remove();
  if (o.a) o.a.hidden = false; if (o.spare) o.spare.hidden = true;
  if (o.num) o.num.replaceWith(...o.num.childNodes);
  hero.removeAttribute('role'); hero.removeAttribute('aria-label');
}
function shorten(hero, a, spare, math, fits) {
  const unit = [...hero.children].filter(x => x.matches('.vc-u')).at(-1), line = hero.parentElement.querySelector('.vc-one > span'); if (!unit || !line) return false;
  let at = a || hero.querySelector('.vc-sw'), num = null;
  if (!at) { const t = [...hero.childNodes].find(x => x.nodeType === 3 && x.data.trim()); if (!t) return false; at = num = document.createElement('span'); t.replaceWith(at); at.append(t); }
  const html = at.innerHTML, t = at.textContent.trim(), bad = hero.querySelector(':scope > .vc-bad')?.getAttribute('aria-label') || '', base = hero.className;
  const forms = formsOf({ t, html, sign: bad && (bad === 'minus' ? '\u2212' : '+'), choice: !!spare, math, words: !!a && !typedMath(t) });
  for (const f of forms) {
    const o = hero._vcShort = { at, html, a, spare, num: null };
    hero.classList.toggle('vc-low', f.k === 1); hero.classList.toggle('vc-mid', f.k === 2); if (f.n != null) at.textContent = f.n;
    if (f.L) { a.hidden = true; spare.hidden = false; }
    if (f.s) { o.down = document.createElement('span'); o.down.className = 'vc-pick'; if (f.L) o.down.dataset.l = 1; o.down.innerHTML = ` \u00b7 ${f.s}`; line.append(o.down); }
    let ok = fits();
    if (ok && f.L) { fitPick(hero.closest('.vc-card'), o.down); const r = o.down.getBoundingClientRect(); ok = !o.down.hidden && line.getBoundingClientRect().right - r.left >= Math.min(PICK_MIN * 16 * U(), r.width - 1) && line.offsetHeight <= parseFloat(getComputedStyle(line).lineHeight) + 1; }   // a tall formula never pushes the hero down
    else if (ok && f.s) ok = line.scrollWidth <= line.clientWidth;
    if (ok && f.n == null && !f.L) { hero._vcShort = null; num?.replaceWith(...num.childNodes); return true; }   // as typed, lower: nothing rewritten
    if (ok) { o.num = num; if (!math) { hero.setAttribute('role', 'img'); hero.setAttribute('aria-label', f.L ? `${spare.textContent}: ${t}` : `${bad} ${t} ${say(unit)}`.trim()); } return true; }
    unshort(hero); hero.className = base;
  }
  num?.replaceWith(...num.childNodes); return false;
}
/* The hero, by measured room: one line at normal size; else §shorten (the only other size is one step lower); else the answer as typed, at the middle size, on as many lines as
   it needs (.vc-wrap; nothing is lost). Over 3 such lines it is too long to be a hero: the mock's hint style instead (words in 2 lines, a number or an answer with a unit whole).
   A typed formula breaks before + - * /; after an opening bracket only when those breaks do not fit. A drawn formula that would stick out gives the letter. */
const OP_RE = /(?<![\^*/+\-\u2212([{=]\s*|\d\.?[eE])(?=[+\-*/\u2212])/, BREAK_RE = new RegExp(`(?<=[([{])|${OP_RE.source}`);
function fitHero(hero) {
  const base = hero._vcBase || (hero._vcBase = hero.className);
  unshort(hero); hero.className = base;
  if (hero._vcTyped != null) { hero.innerHTML = hero._vcTyped; hero._vcTyped = null; }
  const a = hero.querySelector('.vc-a'), spare = hero.querySelector('.vc-let'), math = !!a && !!a.querySelector('.katex');
  if (a) a.hidden = false; if (spare) spare.hidden = true;
  const line = parseFloat(getComputedStyle(hero).lineHeight);
  const fits = () => (!a || a.scrollWidth <= a.clientWidth + 1) && hero.scrollWidth <= hero.clientWidth + (a ? 1 : 0) && hero.offsetHeight <= line + 1;
  if (fits() || shorten(hero, a, spare, math, fits)) return;
  hero.classList.add('vc-mid', 'vc-wrap');
  const wide = () => hero.scrollWidth > hero.clientWidth + 1, long = () => hero.offsetHeight > 3.5 * parseFloat(getComputedStyle(hero).lineHeight);
  const words = math && a.cloneNode(true); words && words.querySelectorAll('.katex').forEach(x => x.remove());   // a formula alone does not wrap: letter
  if (math) { if (words.textContent.trim() && !wide() && !long()) return; }
  else {
    const typed = hero._vcTyped = hero.innerHTML;
    const cut = re => {
      hero.innerHTML = typed;
      const at = re && hero.querySelector('.vc-a');
      if (at) at.innerHTML = at.textContent.split(re).map(x => { const t = x.trimEnd(); return `<span class="vc-nb">${esc(t)}</span>${x.slice(t.length)}`; }).join('<wbr>');
      keepUnit(hero);
      return !wide() && !long();
    };
    if (a && typedMath(a.textContent) ? cut(OP_RE) || cut(BREAK_RE) : cut()) return;
    if (wide()) { hero.classList.add('vc-any'); if (cut()) return; }   // one piece is wider than the card
    hero.innerHTML = typed;
  }
  hero.className = 'vc-hint vc-ans' + (!a || hero.querySelector('.vc-u')?.textContent ? ' vc-whole' : '');
  if (!math) return;
  if (words.textContent.trim() && hero.scrollHeight <= hero.clientHeight + 1 && hero.scrollWidth <= hero.clientWidth + 1) return;
  hero.className = base; hero.querySelector('.vc-a').hidden = true; if (spare) spare.hidden = false;
}
/* A unit that would stand alone on a line takes the last sign down with it. */
function keepUnit(hero) {
  const u = hero.querySelector(':scope > .vc-u'); if (!u?.textContent) return;
  const walk = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT); let t = null;
  for (let n; (n = walk.nextNode());) if (!u.contains(n) && n.data.trim()) t = n;
  if (!t) return;
  const end = t.data.trimEnd().length, r = document.createRange(); r.setStart(t, end - 1); r.setEnd(t, end);
  const q = r.getBoundingClientRect(); if (u.getBoundingClientRect().top < q.top + .75 * q.height) return;
  const keep = document.createElement('span'); keep.className = 'vc-nb'; keep.append(t.splitText(end - 1)); t.parentNode.insertBefore(keep, t.nextSibling); keep.append(u);
}
/* The small line's choice may hold a formula up to 33px when the card gets no higher for it. Beside a big letter (data-l) words may end in the line's ellipsis; each formula stands whole. */
function fitPick(card, p) {
  p.hidden = false;
  if (!p.querySelector('.katex')) return;
  const line = p.closest('.vc-one > span');
  const end = line.getBoundingClientRect().right - parseFloat(getComputedStyle(document.documentElement).fontSize);   // 1rem: the ellipsis never bites a formula
  const cut = p.dataset.l ? [...p.querySelectorAll('.katex')].some(k => k.getBoundingClientRect().right > end) : line.scrollWidth > line.clientWidth + 1;
  if (tallest(p) > MATH_H * 16 * U() + .5 || cut) { p.hidden = true; return; }
  const h = card.offsetHeight; p.hidden = true;
  if (h <= card.offsetHeight + .5) p.hidden = false;
}
/* Once when the card is first laid out and when its width changes. A ResizeObserver runs before the paint, so the first painted
   frame has the final size; while KaTeX fonts still load, the formulas stay unseen and are fitted again when they are in. */
export function fitCard(card) {
  if (!card.offsetWidth) return;
  const run = () => { card.querySelectorAll('.vc-hero, .vc-ans').forEach(fitHero); card.querySelectorAll('.vc-pick').forEach(p => fitPick(card, p)); };
  run();
  if (document.fonts?.status !== 'loading') return;
  if (card.querySelector('.katex')) card.classList.add('vc-wait');
  document.fonts.ready.then(() => { run(); card.classList.remove('vc-wait'); });
}
const one = s => `<div class="vc-one"><span>${s.one || ''}</span></div>`;
const parts = s => { if (!s.parts) return ''; const gl = st => st === 'x' ? GL.x : st === 'ok' ? GL.right : '', cl = st => st === 'x' ? 'vc-x' : st === 'ok' ? 'vc-okp' : 'vc-none'; return `<div class="vc-parts">${s.parts.map((p, i) => { const st = s.status ? (s.status[i] || 'none') : (i === s.badPart ? 'x' : 'ok'), g = gl(st), said = st === 'x' ? 'wrong' : st === 'ok' ? 'right' : 'not tried yet'; return `<i class="${cl(st)}" role="img" aria-label="part ${p}: ${said}">${g ? `<svg viewBox="0 0 24 24" ${P} stroke-width="2.5">${g}</svg>` : ''}${p}</i>`; }).join('')}</div>`; };
const H = s => { if (s.hint) return `<div class="vc-hint${/class="katex/.test(s.hint) ? ' vc-math' : ''}">${s.hint}</div>`; if (!s.h && !s.unit) return ''; const u = s.unit || '', ub = /class="[^"]*\bvc-bad\b/.test(u); const ans = String(s.h).startsWith('<span class="vc-a">'), sweep = s.k === 'pending';
  return `<div class="vc-hero${ans ? ' vc-ans' : ''}">${sweep && ans ? s.h.replace('"vc-a"', '"vc-a vc-sw"') : sweep ? `<span class="vc-sw">${s.h}</span>` : s.h}<span class="vc-u${ub ? ' vc-ub' : ''}">${u}</span></div>`; };
const duck = s => `<svg class="vc-dk" viewBox="0 0 104 104" aria-hidden="true"><g class="vc-dk-all"><ellipse class="f" cx="46" cy="76" rx="38" ry="25"/><path class="ch" d="M84 76a38 25 0 0 1-19 21.6C58 90 56 76 60 60c10 1 20 6 24 16z"/><path class="w" d="M22 74q16 14 34 0"/><g class="vc-dk-head"><path class="cl2" d="M42 54q20 16 41 3"/><circle class="f hd" cx="62" cy="40" r="25"/><path class="q" d="M84 36l18 6-18 8z"/><g class="vc-dk-eye">${EYES[s.eye] || EYES.x}</g></g></g></svg>`;
const track = () => {
  const y = i => i * RH + RH / 2, n = STEPS.length;
  return `<svg class="vc-trk" style="width:2.5rem;height:${n * RH / 16}rem" viewBox="0 0 40 ${n * RH}"><path class="l" d="M20 ${y(0)}V${y(n - 1)}"/>${STEPS.map((_, i) => i === BAD || i === HIT ? '' : `<circle class="d" cx="20" cy="${y(i)}" r="3"/>`).join('')}
  <path class="a vc-draw" style="--len:${y(HIT) - y(BAD) + 20}" d="M20 ${y(BAD) + 12}V${y(HIT) - 12}m-5 -6l5 7 5-7"/>
  <rect class="bx" x="8" y="${y(BAD) - 12}" width="24" height="24" rx="6"/><path class="xx" d="M15.5 ${y(BAD) - 4.5}l9 9M24.5 ${y(BAD) - 4.5}l-9 9"/>
  <rect class="bx2" x="14" y="${y(HIT) - 6}" width="12" height="12" rx="4"/></svg>`;
};
const rows = () => `<div class="vc-rows">${track()}${STEPS.map(([t, c], i) => `<div class="vc-row${c ? ' vc-' + c : ''}" style="animation-delay:${i * 40}ms">${t}</div>`).join('')}</div>`;
const note = (ic = 'max2', corner) => `<div class="vc-note${corner ? ' vc-corner' : ''}"><div class="vc-win"><div style="margin-top:${-(BAD - 1) * RH / 16}rem">${rows()}</div></div><button type="button" class="vc-more" aria-label="Expand my working">${corner ? '' : 'Expand '}${I[ic]}</button></div>`;
const ov = (s) => `<div class="vc-ovw"><div class="vc-ov vc-shut" style="--w0:${((BAD - 1) * RH) / 16}rem"><div class="vc-top"><div>${one(s)}${H(s)}</div></div>${rows()}<button type="button" class="vc-cl" aria-label="Collapse">Collapse ${I.min2}</button></div></div>`;
const cardHTML = s => `<article class="vc-card vc-root vc-vB vc-k-${s.k}${s.long ? ' vc-vInp' : ''}${s.corner ? ' vc-vCorner' : ''}"${s.id ? ` data-vc-state="${esc(s.id)}"` : ''}><div class="vc-bd"><div class="vc-top"><div>${one(s)}${H(s)}</div>${duck(s)}</div>${s.long ? note(s.icon || 'max2', s.corner) : ''}${parts(s)}</div>${s.long ? ov(s) : ''}</article>`;

export function normState(state) {
  if (typeof state === 'string') state = STATES[state] || {};
  const s = Object.assign({ k: 'wrong', eye: 'x', h: '', unit: '', used: 1, max: 1, one: 'Check your <b>answer</b>' }, state || {});
  if (!s.id && state && state.id) s.id = state.id;
  return s;
}
export function createCard(state) {
  const t = document.createElement('template');
  t.innerHTML = cardHTML(normState(state));
  const el = t.content.firstElementChild;
  let w = 0;   // the width of the last fit; a closed panel is 0 and is fitted when it first shows
  if (el.querySelector('.vc-pick, .vc-hero') && typeof ResizeObserver === 'function') new ResizeObserver(([e]) => { if (e.contentRect.width && e.contentRect.width !== w) { w = e.contentRect.width; fitCard(el); } }).observe(el);
  return el;
}

/* one document-level click handler for Expand / Collapse / click-outside */
let globalBound = false;
function ensureGlobal() {
  if (globalBound || typeof document === 'undefined') return;
  globalBound = true;
  document.addEventListener('click', e => {
    const m = e.target.closest && e.target.closest('.vc-more'), c = e.target.closest && e.target.closest('.vc-cl');
    if (!m && !c) {
      const oc = document.querySelector('.vc-card.vc-open');
      if (oc && !(e.target.closest && e.target.closest('.vc-ov'))) oc.querySelector('.vc-cl')?.click();
      return;
    }
    const card = (m || c).closest('.vc-card'); if (!card) return;
    const w = card.querySelector('.vc-ovw'), o = w.firstChild, R = o.querySelector('.vc-rows');
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    clearTimeout(w._t);
    if (m) {
      card.classList.add('vc-lift'); w.style.opacity = 0;
      if (card.classList.contains('vc-vInp')) {
        const n = card.querySelector('.vc-note'), u = U();
        w.style.left = (n.offsetLeft - 8 * u) + 'px';
        w.style.width = (n.offsetWidth + 16 * u) + 'px';
        w.style.top = (n.querySelector('.vc-row').getBoundingClientRect().top - card.getBoundingClientRect().top - 6 * u) + 'px';
        R.classList.remove('vc-go'); R.style.transform = 'none'; R.style.marginTop = '0';
        w.style.display = 'grid';
        R.style.marginTop = (n.querySelector('.vc-row').getBoundingClientRect().top - R.querySelector('.vc-row').getBoundingClientRect().top) + 'px';
      }
      w.style.display = 'grid';
      o.style.clipPath = hole(card); R.style.transform = off(card); o.getBoundingClientRect();
      card.classList.add('vc-open'); w.style.opacity = 1; R.classList.add('vc-go'); o.classList.remove('vc-shut');
      o.style.clipPath = 'inset(0 0 0 0 round 0)'; R.style.transform = 'none';
    } else {
      const t = off(card); R.getBoundingClientRect(); R.classList.add('vc-go'); o.classList.add('vc-shut'); R.style.transform = t; o.style.clipPath = hole(card);
      w._t = setTimeout(() => {
        card.classList.remove('vc-open'); w.style.opacity = 0;
        w._t = setTimeout(() => { w.style.display = 'none'; card.classList.remove('vc-lift'); }, RM ? 0 : 200);
      }, RM ? 0 : 430);
    }
  });
}
const hole = card => {
  const o = card.querySelector('.vc-ov').getBoundingClientRect(), r = card.querySelector('.vc-note').getBoundingClientRect();
  return `inset(${r.top - o.top}px ${o.right - r.right}px ${Math.max(0, o.bottom - r.bottom)}px ${r.left - o.left}px round ${parseFloat(getComputedStyle(card.querySelector('.vc-ov')).borderTopLeftRadius) || 12 * U()}px)`; // radius read from CSS (.vc-ov .75rem); 12*U() is only the fallback
};
const off = card => {
  const R = card.querySelector('.vc-ov .vc-rows');
  R.classList.remove('vc-go'); R.style.transform = 'none';
  const a = card.querySelector('.vc-note .vc-row').getBoundingClientRect(), b = R.querySelector('.vc-row').getBoundingClientRect();
  return `translate(${a.left - b.left}px,${a.top - b.top}px)`;
};

/* sticky stack + roll up, generic over any scroll container (lab stream or Cluck .cl-bd) */
export function mountStream(scroller, opts = {}) {
  ensureGlobal();
  const container = opts.container || scroller;
  container.classList.add('vc-stack');
  let ST = null, RAF = 0, zi = opts.z || 0, viewMO = null;
  const slotList = () => [...container.querySelectorAll(':scope > .vc-slot')];
  /* Class names the CSS uses instead of :has(.vc-slot) / :has(.wview): no per-page :has selector
     work when there is no card (keeps the Ask Cluck / sheet smokes off a style-invalidation cost).
     Put them on the outer .cl, not .cl-bd: ask-glass watches .cl-bd attributes as a content change
     (dirty), while .cl class changes are only its cheap state check. */
  const root = scroller.closest('.cl') || scroller;
  const syncView = () => root.classList.toggle('vc-wview', !!scroller.querySelector('.wview'));
  const syncSlots = () => {
    const has = slotList().length > 0;
    root.classList.toggle('vc-slots', has);
    if (has) {
      syncView();
      if (!viewMO) { viewMO = new MutationObserver(syncView); viewMO.observe(scroller, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); }   // observe() returns undefined: keep the observer itself so it is made once and can disconnect
    } else {
      root.classList.remove('vc-wview');
      viewMO?.disconnect(); viewMO = null;
    }
  };
  const resetWrap = w => {
    const c = w.firstElementChild;
    if (c) {
      c.style.clipPath = ''; c.style.transform = '';
      const n = c.querySelector('.vc-note'); if (n) n.style.opacity = '';
    }
    w.classList.remove('vc-stuck');
    w.style.removeProperty('--vc-d'); w.style.removeProperty('--vc-ty'); w.style.removeProperty('--vc-cut');
    w.style.clipPath = 'none'; w.style.visibility = ''; w.style.translate = '';
  };
  /* TQ-B6618D: the newest question wins. It pushes every older card up and off, like the next section title in a list
     (one shift for all, so the stack keeps its shape). Measured on what is painted, not on base[]: CSS may hold a card
     that update() does not call stuck. A held card newer than the question is in front: the stack stays as it is. */
  function pushOut(wraps, stuck = [], cut = []) {
    wraps.forEach(w => w.style.translate = '');
    // TQ-A1B0C1: a turn that begins with its card pushes like a question: the card of a reply under a kept one
    let card = container.querySelector(':scope > .msg.cl-old ~ .msg:not(.cl-old)');
    while (card && !card.classList.contains('vc-slot')) card = card.previousElementSibling;
    const me = [...container.querySelectorAll(':scope > .cl-thread > .msg.me')].at(-1);
    const q = card && !(me && card.compareDocumentPosition(me) & Node.DOCUMENT_POSITION_FOLLOWING) ? card : me;
    if (!q?.getClientRects().length) return;
    const older = wraps.map(w => !!(w.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (q !== card && stuck.some(i => !older[i])) return;
    const limit = q.getBoundingClientRect().top - 16 * U(); // 1rem of air: the card's shadow stays off the question
    const over = Math.max(0, ...wraps.map((w, i) => older[i] ? w.firstElementChild.getBoundingClientRect().bottom - (cut[i] || 0) - limit : 0));
    if (over > 0) wraps.forEach((w, i) => { if (older[i]) w.style.translate = `0 ${(-over).toFixed(3)}px`; });
  }
  /* what stands above each card: the nearest earlier shown sibling that is no card (a reply, the chips) and its bottom, in scroll coordinates */
  const marksOf = (wraps, sr) => wraps.map(w => {
    let e = w.previousElementSibling;
    while (e && (e.classList.contains('vc-slot') || !e.getClientRects().length)) e = e.previousElementSibling;
    return { e, y: e ? e.getBoundingClientRect().bottom - sr.top + scroller.scrollTop : 0 };
  });
  /* the list grew: move each cached place by what the thing above the card moved, with no new measure of the cards (that cost 40 ms a line on a slow phone).
     Nothing above any card moved (a chat reply under them all) = no write. Another thing above a card now = measure again */
  function grown() {
    if (!ST) return;
    const now = marksOf(ST.wraps, scroller.getBoundingClientRect()), old = ST.marks;
    if (now.some((m, i) => m.e !== old[i].e)) return refresh();
    const by = now.map((m, i) => m.y - old[i].y);
    if (by.every(d => Math.abs(d) <= .5)) return;
    by.forEach((d, i) => ST.base[i] += d); ST.marks = now; update();
  }
  function update() {
    if (!ST) return;
    const u = U(), { stream, wraps, base, top } = ST, S = stream.scrollTop;
    if (S <= 0) {
      wraps.forEach(resetWrap);
      const sr = stream.getBoundingClientRect();
      wraps.forEach((w, i) => base[i] = w.getBoundingClientRect().top - sr.top);
      ST.marks = marksOf(wraps, sr);                                       // new places, new marks: grown() must not add the same move twice
    }
    const H = wraps.map(w => w.offsetHeight), stuck = [], cut = [];
    for (let i = 0; i < wraps.length; i++) if (base[i] - S <= top + .01) stuck.push(i);
    if (!stuck.length) { wraps.forEach(resetWrap); pushOut(wraps); return; }
    wraps.forEach((w, i) => {
      const c = w.firstElementChild, n = c.querySelector('.vc-note'); let sh = 0;
      if (n && stuck.includes(i) && !c.classList.contains('vc-lift')) {
        const head = n.offsetTop + 4 * u, max = H[i] - head, past = S - (base[i] - top);
        sh = Math.max(0, Math.min(max, past));
        n.style.opacity = Math.max(0, Math.min(1, (max - sh) / (32 * u))).toFixed(3);
      } else if (n) n.style.opacity = '';
      H[i] -= sh; cut[i] = sh;
      w.style.setProperty('--vc-cut', (sh > .5 ? sh : 0) + 'px');   // the ground under a faded card ends where the card does
      c.style.clipPath = sh > .5 ? `inset(0 0 ${sh}px 0 round ${parseFloat(getComputedStyle(c).borderTopLeftRadius) || 16 * u}px)` : ''; // radius read from CSS (.vc-card 1rem)
      c.style.transform = '';
    });
    const f = stuck[stuck.length - 1], RM = matchMedia('(prefers-reduced-motion: reduce)').matches, next = f + 1;
    let p = 0;
    if (!RM && next < wraps.length) {
      const dist = (base[next] - S) - top, span = H[f];
      if (dist > 0 && dist < span) p = Math.max(0, Math.min(1, (span - dist) / span));
      p = 1 - (1 - p) * (1 - p);
    }
    const Hn = next < wraps.length ? H[next] : H[f], frontH = H[f] + p * (Hn - H[f]), poses = [];
    for (const i of stuck) {
      const d = RM ? (f - i) : (f - i) + p, s = 1 - .06 * d, offy = (d <= 1 ? 12 * d : 10 * d + 2) * u, ty = frontH + offy - H[i] * s;
      poses[i] = { d, s, ty };
    }
    for (let k = 0; k < stuck.length; k++) {
      const i = stuck[k], q = poses[i], w = wraps[i]; let clip = 0;
      if (k === stuck.length - 1) clip = Math.max(0, -q.ty / q.s);
      else {
        const j = stuck[k + 1], pq = poses[j], predBottom = top + pq.ty + H[j] * pq.s;
        clip = Math.max(0, (predBottom - (top + q.ty)) / q.s);
      }
      w.classList.add('vc-stuck');
      w.style.setProperty('--vc-d', (+q.d.toFixed(4)).toString());
      w.style.setProperty('--vc-ty', q.ty.toFixed(3) + 'px');
      w.style.clipPath = clip > 0.01 ? `inset(${clip.toFixed(3)}px 0 0 0)` : 'none';
      w.style.visibility = q.d >= 3 - 1e-6 ? 'hidden' : '';
    }
    wraps.forEach((w, i) => { if (!stuck.includes(i)) resetWrap(w); });
    pushOut(wraps, stuck, cut);
  }
  function refresh() {
    if (RAF) cancelAnimationFrame(RAF); RAF = 0;
    const wraps = slotList();
    if (!wraps.length) { ST = null; return; }
    // TQ-6CAE22: a closed panel has no sizes (all 0 = every card "stuck"). Keep nothing; the observer below measures at the open
    if (!scroller.clientHeight || !wraps[0].offsetHeight) { ST = null; return; }
    wraps.forEach(resetWrap);
    wraps.forEach(w => w.style.position = 'static'); // base = each card's own place in the flow, also when the box is scrolled
    const sr = scroller.getBoundingClientRect();
    const base = wraps.map(w => w.getBoundingClientRect().top - sr.top + scroller.scrollTop);
    wraps.forEach(w => w.style.position = '');
    const top = parseFloat(getComputedStyle(wraps[0]).top) || 8 * U(); // fallback only; the real value is .vc-slot top (.5rem) in verdict_card.css
    /* TQ-3D636A: a list too short for a held card and 1.5rem under it (one line of the reply, the middle of Try again) holds none: the cards
       scroll away like text, or the card lies on Cluck's reply and on its Try again at every scroll place. A card with a note counts as rolled up */
    const held = Math.max(...wraps.map(w => { const n = w.querySelector('.vc-note'); return n ? Math.min(w.offsetHeight, n.offsetTop + 4 * U()) : w.offsetHeight; }));
    const cs = getComputedStyle(scroller), y = e => { let t = 0; for (; e && e !== root; e = e.offsetParent) t += e.offsetTop; return t; };   // layout places: a sheet that moves does not count
    const ask = root.querySelector('.cl-fi'), end = ask?.offsetHeight ? y(ask) - y(scroller) : scroller.clientHeight - (parseFloat(cs.paddingBottom) || 0);   // to the ask bar: the list's bottom padding also holds the pills' and the arrow's seat
    const flow = end - (parseFloat(cs.paddingTop) || 0) - top - held < 24 * U();
    if (container.classList.contains('vc-flow') !== flow) container.classList.toggle('vc-flow', flow);
    if (flow) { ST = null; return; }
    ST = { stream: scroller, wraps, base, top, marks: marksOf(wraps, sr) };
    update();
  }
  function add(state, o = {}) {
    const slot = document.createElement('div');
    slot.className = 'vc-slot';
    slot.style.setProperty('--vc-zi', String(o.zi != null ? o.zi : ++zi));
    slot.append(createCard(state));
    if (o.after && o.after.parentNode === container) o.after.after(slot); else if (o.before && o.before.parentNode === container) container.insertBefore(slot, o.before); else container.insertBefore(slot, container.querySelector(':scope > .cl-pin-rs'));
    syncSlots();
    refresh();
    return slot;
  }
  function clear() {
    slotList().forEach(s => s.remove());
    syncSlots();
    ST = null;
  }
  function remove(slot) {
    if (!slot) return;
    slot.remove();
    syncSlots();
    refresh();
  }
  const onScroll = () => {
    if (!ST || ST.stream !== scroller || RAF) return;
    RAF = requestAnimationFrame(() => { RAF = 0; update(); });
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', refresh);
  document.fonts?.ready.then(refresh).catch(() => {});
  // every open and size change of the box (button, header, rotation, sheet height), before its first paint; not per scroll
  // and every growth of the list: a reply typed above a card moves its place, and a stale place cut a strip out of that reply
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(refresh).observe(scroller);
    if (container !== scroller) new ResizeObserver(grown).observe(container);
  }
  refresh();
  return { add, refresh, clear, update, remove, slots: slotList, get st() { return ST; } };
}

/* flag: default ON (Tony 2026-12-21); ?vc=0 turns it off and remembers, ?vc=1 turns it back on (same pattern as fx.js stem-ui) */
export function flagOn() {
  const q = new URLSearchParams(location.search).get('vc'), asked = q === '1' || q === '0';
  try {
    if (asked) localStorage.setItem('stem-verdict-card', q);
    return (asked ? q : localStorage.getItem('stem-verdict-card')) !== '0';
  } catch { return q !== '0'; }   // storage blocked or full: the address still decides, else on
}

/* best-effort app state from one graded try; unknown error family = Check your answer */
function maxTriesOf(p) {
  return p.tries ?? (p.type === 'proof' ? 3 : p.type === 'mc' && !p.grid && (p.choices || []).filter(c => !c.hidden).length === 2 ? 1 : 2);
}
const partKey = x => x.part ?? null;
function hintEntry(S, tr) {
  const hs = Array.isArray(S.hints) ? S.hints : [];
  return hs.find(h => h && h.t === tr.t && partKey(h) === partKey(tr));
}
/* the sentence the hint box showed for this try (app.js record() keeps it on the try's S.hints entry); a repeated answer has
   no entry of its own and reads the first one's. None (ladder, old record) = '' */
function hintShown(S, i, tr, tries) {
  const said = t => JSON.stringify([t.a, t.c, t.f]);
  for (let j = i; j >= 0; j--) {
    const p = tries[j], h = p && partKey(p) === partKey(tr) && said(p) === said(tr) && hintEntry(S, p);
    if (h) return String(h.h || '');
  }
  return '';
}
function errorKind(S, i, tr, tries) {
  const own = hintEntry(S, tr);
  if (own && own.kind) return own.kind;
  const raw = String(tr.a == null ? '' : tr.a).trim();
  if (!raw) return '';
  for (let j = i - 1; j >= 0; j--) {
    const p = tries[j];
    if (!p || (p.v !== 'wrong' && p.v !== 'locked') || partKey(p) !== partKey(tr) || String(p.a == null ? '' : p.a).trim() !== raw) continue;
    const h = hintEntry(S, p);
    if (h && h.kind) return h.kind;
  }
  return '';
}
function stateFromTry(S, last, triesLeft, i = S.tries.length - 1, tries = S.tries) {
  const prob = S.prob;
  if (!last) return null;
  const ans = answerOf(prob, last);
  if (last.v === 'correct') {
    return { id: 'right', k: 'right', h: ans.h, unit: unitHTML(unitOf(prob, last.part)), one: 'You got it <b>right</b>', eye: 'happy' };
  }
  if (last.v === 'wrong' || last.v === 'locked') {
    if (triesLeft === 0) {
      const picked = prob.type === 'mc' && prob.pick !== 'all' ? `You picked <b>${ans.letters || 'none'}</b> · ` : '';   // choose-all: the hero shows the letters; with 4 of them this line is cut at 360
      return { id: 'last', k: 'out', h: ans.h, unit: unitHTML(unitOf(prob, last.part)), one: `${picked}No <b>tries</b> left`, eye: 'flat' };
    }
    if (prob.type === 'mc') {
      const t = (hintShown(S, i, last, tries) || 'Check your answer').replace(/^QUACK\.?\s*/i, '');
      return { id: 'mc', k: 'wrong', hint: noDraw(t) ? 'Check your answer' : md ? md(t, true) : esc(t), one: `You picked <b>${ans.letters}${ans.pick}</b>`, eye: 'x' };
    }
    if (prob.type === 'multi' && last.part != null) {
      const n = (prob.parts || S.parts || []).length || 1, status = Array.from({ length: n }, (_, p) => {
        let st = 'none';
        for (let j = 0; j <= i && j < tries.length; j++) {
          const t = tries[j];
          if (t.part == null || +t.part !== p) continue;
          if (t.v === 'correct') st = 'ok'; else if (t.v === 'wrong' || t.v === 'locked') st = 'x';
        }
        return st;
      });
      const right = status.filter(x => x === 'ok').length, names = status.map((_, p) => esc(prob.parts?.[p]?.label || String.fromCharCode(97 + p)));   // app.js names a part the same way
      return { id: 'wrong', k: 'wrong', h: `${right}<span class="vc-u">of ${n}</span>`, unit: '', one: `Check your <b>part ${names[last.part || 0]}</b>`, eye: 'look', parts: names, status };
    }
    const raw = String(last.a == null ? '' : last.a).trim(), kind = errorKind(S, i, last, tries), unit = unitOf(prob, null);
    if (kind === 'sign') {
      const m = NUM_RE.exec(raw);
      if (m) return { id: 'wrong', k: 'wrong', h: `${signBadge(m[1] && /[-\u2212\u2013]/.test(m[1]) ? 'minus' : 'plus')}${esc(m[2])}`, unit: unitHTML(unit), one: 'Check your <b>sign</b>', eye: 'x' };
      return { id: 'wrong', k: 'wrong', h: ans.h, unit: unitHTML(unit), one: 'Check your <b>sign</b>', eye: 'x' };
    }
    if (kind === 'units' || kind === 'unit') {
      return { id: 'wrong', k: 'wrong', h: ans.h, unit: unit ? `<span class="vc-bad">${unitHTML(unit)}</span>` : '', one: 'Check your <b>unit</b>', eye: 'x' };
    }
    return { id: 'wrong', k: 'wrong', h: ans.h, unit: unitHTML(unit), one: 'Check your <b>answer</b>', eye: 'x' };
  }
  return null;
}
/* Tries left of the try's own part (or single question) right after try i; the card only asks "0 or not".
   Not S.triesLeft: that is the last graded part's number, and a restored multi never sets it.
   A closed part takes no more answers, so a wrong try with a later one had at least 1 left. The last one: the app's own
   record (app.js saveDone: x = wrong tries used, a repeated answer costs none). No record: count the different wrong answers. */
function triesLeftAfter(S, i) {
  const t = S.tries[i], graded = x => x.v === 'correct' || x.v === 'wrong' || x.v === 'locked', own = x => graded(x) && partKey(x) === partKey(t);
  if (t.v === 'locked') return 0;
  if (S.tries.slice(i + 1).some(own)) return 1;
  const max = maxTriesOf(S.prob), rec = window.stemOffline?.doneGet?.(S.code), u = rec?.units?.[t.part ?? 0];
  if (u) return u.done === 'out' ? 0 : Math.max(0, max - u.x);
  const wrong = new Set(S.tries.slice(0, i + 1).filter(x => own(x) && x.v === 'wrong').map(x => JSON.stringify([typeof x.a === 'string' ? x.a.trim() : x.a, x.c, x.f])));
  return Math.max(0, max - wrong.size);
}
function statesFromDrill() {
  const S = window.__drill && window.__drill.state;
  if (!S || !S.prob || !Array.isArray(S.tries) || !S.tries.length) return [];
  return S.tries.map((t, i) => stateFromTry(S, t, triesLeftAfter(S, i), i, S.tries));
}

let appStarted = false;
export async function initApp() {
  if (appStarted || typeof document === 'undefined') return;
  appStarted = true;
  if (!flagOn()) return;
  document.documentElement.classList.add('vc-on');   // card on: CSS hides Cluck's plain try status line (.cl-st)
  if (window.__drill) md = (await import("../../answer/drill_core/app.js")).md;   // already loaded there; syncCards() below reads the state, so no event is lost
  /* In-box Ask Cluck tap: cluckbtn.js blurs, then opens two rAFs later; shell.js closes the proof
     split in a 0 ms focusout timer and cluckbtn's sync is a following rAF. If the timer misses the
     first frame, act() opens while the button is still .cb-inbox. Re-sync in the next task (our
     timer queues after the focusout/mutation ones because this runs on the click bubble phase). */
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('#cluckBtn.cb-inbox');
    if (b) setTimeout(() => { if (b.classList.contains('cb-inbox')) { try { window.stemCluckBtn?.sync?.(); } catch { /* other build */ } } }, 0);
  });
  let stream = null, pending = [], zi = 0, syncedCode = null, drawn = [], slots = [], pend = null, cycleOn = false, pendDone = false;   // by try: drawn = what its card says, slots = the card
  /* Card k stands above reply k and the chat turns sent after try k (order keys as cluck.js clKey). Cards stay direct
     children of #clTabEP, and a card mounting after the chat paint moves no turn. */
  const placeOpts = i => {
    const flow = document.querySelector('#cluck #clTabEP'), o = { zi: ++zi };
    let cards = 0, after = null;
    for (const el of flow ? flow.children : []) {
      const k = +(el.dataset.k || 0);
      const key = el.classList.contains('vc-slot') ? 3 * ++cards - 1 : el.classList.contains('cl-thread') ? 3 * k + 1
        : el.classList.contains('msg') ? 3 * k : el.classList.contains('cl-starters') ? 0 : null;
      if (key == null) continue;
      if (key > 3 * (i + 1) - 1) break;
      after = el;
    }
    if (after) o.after = after;
    return o;
  };
  const addCard = (st, s, i) => st.add(s, placeOpts(i));
  const ensure = () => {
    if (stream) return stream;
    // Mount in the reply pane #clTabEP, not .cl-thread (what Cluck's idle->wish/new-question reset
    // clears) and not its first .msg (clHist folds an older .msg into history when a later Compare
    // reply lands in .cl-thread, hiding the cards with it). Direct children of the pane are outside
    // clHist's fold and clReset's clears; drill:problem sync clears them for a new question.
    const scroller = document.querySelector('#cluck .cl-bd');
    const flow = document.querySelector('#cluck #clTabEP');
    if (!scroller || !flow) return null;
    stream = mountStream(scroller, { container: flow });
    pending.splice(0).forEach(({ s, i }) => { slots[i] = addCard(stream, s, i); });
    return stream;
  };
  /* One card per graded try, and it says what the state says. Drawn on drill:answer, on drill:problem (a reload or a question
     restore, after the saved tries are painted) and on drill:repaint (the server sync changed the tries or the tries left, with
     no answer). A card whose words are the same is left alone; a changed one is drawn again in its own slot. */
  const forget = () => { pending = []; drawn = []; slots = []; if (pend) { const ps = pend.slot; pend = null; if (!stream) ps?.remove(); } if (stream) stream.clear(); };
  const drop = i => { pending = pending.filter(x => x.i !== i); if (slots[i]) { if (stream) stream.remove(slots[i]); else slots[i].remove(); } slots[i] = null; };
  const syncCards = () => {
    const S = window.__drill && window.__drill.state;
    if (!S || !S.prob) return;
    if (S.code !== syncedCode) { syncedCode = S.code; forget(); }
    const states = statesFromDrill(), keys = states.map(s => JSON.stringify(s));
    for (let i = keys.length; i < drawn.length; i++) drop(i);
    let redrawn = false;
    states.forEach((s, i) => {
      if (keys[i] === drawn[i]) return;
      if (!s) { drop(i); return; }
      const st = ensure();
      if (pend && pend.code === S.code && pend.i === i) {   // the Checking card's slot takes the result
        if (pend.slot.isConnected) { slots[i] = pend.slot; pend = null; } else removePend();
      }
      if (slots[i]?.isConnected) {
        slots[i].replaceChildren(createCard(s));
        redrawn = true;
      }
      else if (st) slots[i] = addCard(st, s, i);
      else { pending = pending.filter(x => x.i !== i); pending.push({ s, i }); }
    });
    drawn = keys; slots.length = keys.length;
    if (redrawn) stream?.refresh();
  };
  const panelOpen = () => { try { if (typeof window.stemCluckOpen === 'function') return !!window.stemCluckOpen(); } catch { /* other build */ } const el = document.querySelector('#cluck'); return !!el && !el.hidden; };
  const pendingState = () => {
    const S = window.__drill && window.__drill.state; if (!S || !S.prob) return null;
    const p = S.prob; if (p.type === 'proof' || p.type === 'mc' || p.fix || document.querySelector('#q .ff.fix')) return null;
    let v = '', part = null;
    if (p.type === 'multi') {
      const row = document.querySelector('#q .mparts .part.g-on'); if (!row) return null;
      const i = Number(row.dataset.i), u = p.parts?.[i]; if (!u) return null;
      if (!['num', 'expr', 'text'].includes(u.type || 'num')) return null;
      const el = row.querySelector('.ff .ans'); if (!el) return null;
      v = String(el.value == null ? '' : el.value).trim(); part = i;
    } else if (['num', 'expr', 'text'].includes(p.type)) {
      const el = document.querySelector('#ff .ans'); if (!el) return null;
      v = String(el.value == null ? '' : el.value).trim();
    } else return null;
    if (!v) return null;
    return { id: 'pending', k: 'pending', h: typeOf(p, part) === 'text' ? ansHTML(esc(v)) : typed(v), unit: unitHTML(unitOf(p, part)), one: '<b>Checking</b> your answer<span class="vc-el" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>', eye: 'look' };
  };
  function removePend() {
    if (!pend) return; const slot = pend.slot; pend = null;
    if (stream) stream.remove(slot); else slot?.remove();
  }
  function syncPending() {
    const on = document.documentElement.classList.contains('grading');
    if (on !== cycleOn) { cycleOn = on; removePend(); pendDone = false; }
    if (!on) { removePend(); return; }
    if (pendDone || pend || !panelOpen()) return;
    const st = ensure(); if (!st) return;
    const state = pendingState(); if (!state) return;
    const S = window.__drill && window.__drill.state; if (!S || !S.prob) return;
    const i = Array.isArray(S.tries) ? S.tries.length : 0;
    pend = { slot: addCard(st, state, i), i, code: S.code };
  }
  new MutationObserver(() => { ensure(); syncPending(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  new MutationObserver(() => syncPending()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  addEventListener('drill:answer', () => { if (document.documentElement.classList.contains('grading')) { cycleOn = true; pendDone = true; } syncCards(); });
  addEventListener('drill:problem', () => { pendDone = false; forget(); syncCards(); });
  addEventListener('drill:repaint', syncCards);
  ensure();
  syncCards();
  syncPending();
}
initApp();
