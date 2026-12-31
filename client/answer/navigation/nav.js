// ===== CODEMAP HEADER (comment only, no logic). Map of all files: CODEMAP.md at the repo root. =====
// FILE: nav.js
// WHAT: Prev / Next and the questions list (ES module). Also turns TeX into plain text for titles and Copy.
// START HERE: Next/Prev order -> §queue, §go; the question list -> §list-marks; a title or plain-text copy bug -> §titles, §tex-plain; mock night -> §mock.
// FIND A SECTION: grep -n "== §<name> ==" nav.js   (names below; line numbers are never kept)
// SECTIONS (in file order):
//   §bank-link    ?bank= link parsing
//   §titles       problem title as plain text
//   §tex-plain    TeX to grader-exact plain text
//   §nav-state    nav state: bank, mock, night
//   §queue        one queue per bank
//   §list-marks   done marks in the list
//   §list-ui      ui-v7 list: group tabs, entry move (flag off skips it)
//   §go           Prev/Next press
//   §mock         night-before mock
//   §ios-back     iOS Back
// RELATED:
//   app.js       imports this; owns the drill
//   offline.js   offline question list
//   shuffle.mjs  seeded order, mock list
//   nav.css      styles
// ===== END CODEMAP HEADER =====
/* nav.js: Prev / Next and the questions list (docs/design/NAV.md).
   The list: the open practice bank (window.stemBank, docs/design/BANK.md), else an uploaded problems.json
   (window.stemOffline.codes()). Neither: no list (codes are the gate), so the nav stays hidden.
   Next plays a hidden queue (shuffle.mjs qPick, docs/design/plans/QUEUE.md): fresh topics first, a miss back after 3 / 8 / 20 others,
   one queue per bank in localStorage stem-q-<bank>. Prev / Next first walk the questions already shown (history). No queue UI (D57).
   The list button says the bank code. Hooks: app.js fires "drill:problem" { code } after every load and "drill:answer"
   { code, right } after every graded pick. Navigation goes through location.hash, which app.js follows.
   The front door (DESIGN-v3 §1, Tony #2-#4): the front bank is the one "/" opens (serve.py's "last" for a new browser); serve.py FRONT
   is the one source, its payload says "front": the bar title (window.stemBank.front). Its bar says only that title, and Next plays the
   noob ramp (shuffle.mjs ramp) until "Shuffle" (the queue above). */
import { listTree, glue, family, twinGate, redoPick, twinPaid, qNew, qPick, qShow, qAnswer, qMigrate, qLoad, qSave, deadOpen, deadLead, ramp, rampAnswer, familyOf, skipAhead, mockList, familiesMet, mockNew, mockNext, mockAnswer, mockOn, mockNight, MOCK_NIGHTS_ON, NEAR } from "../../pure_logic_modules/shuffle.mjs";
import { isBankId, bareBank } from "../../pure_logic_modules/codes.mjs";
import { cardTitle } from "../../pure_logic_modules/titles.mjs";
// == §bank-link ==
/* ?bank=P2X or ?bank=BANK_P2X (the instructor's link) -> that bank code, else null */
export function deepBank(search) {
  const s = String(new URLSearchParams(search).get("bank") || "").trim().toUpperCase();
  return isBankId(s) ? s : (bareBank(s) || {}).code || null;
}
/* the rest rule, measured on the whole deck: a code still inside its wait (a right first pick sets FAR,
   shuffle.mjs: "a right first pick: this many others before it may come back"; a miss GAPS, a skip SKIP)
   must not be served again yet. Lanes that pick from a subset (a ramp review, a topic pull) measure
   their gaps on the subset, so §queue re-picks without the resting codes. capN = deck size - 1. */
export function qResting(st, code, capN) {
  const s = st && st.seen && st.seen[code];
  if (!s || s.last == null || !s.n) return false;
  const cap = Math.max(0, capN | 0), others = st.pos + 1 - s.last - 1;
  return others < Math.max(Math.min(s.wait ?? 0, cap), Math.min(NEAR, cap));
}
const MAX = 60;
const SPAM_MS = 2000;                                               // a pick faster than this is a guess (Fable fix 4)
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// == §titles ==
/* ---------- titles: problem.title, else the first paragraph of the first text block as plain text ---------- */
const SYM = { mu: "μ", pi: "π", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", omega: "ω", lambda: "λ",
  sigma: "σ", rho: "ρ", phi: "φ", tau: "τ", epsilon: "ε", varepsilon: "ε", cdot: "·", times: "×", div: "÷", le: "≤", leq: "≤",
  ge: "≥", geq: "≥", ne: "≠", neq: "≠", infty: "∞", to: "→", approx: "≈", pm: "±", circ: "°", degree: "°", ldots: "…", dots: "…",
  cap: "∩", cup: "∪", setminus: "∖", subseteq: "⊆", subset: "⊂", in: "∈", notin: "∉", emptyset: "∅", forall: "∀", exists: "∃",
  neg: "¬", lnot: "¬", land: "∧", wedge: "∧", lor: "∨", vee: "∨", oplus: "⊕", rightarrow: "→", Rightarrow: "⇒", leftrightarrow: "↔",
  therefore: "∴", Box: "□", Diamond: "◇", square: "□", lozenge: "◇", vert: "|", mid: "|" };
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
const wrap = x => /^[\w.]+$/.test(x) ? x : `(${x})`;
export function texText(src) {
  let s = String(src);
  s = s.replace(/\^\s*\{?\\circ\}?/g, "°");
  for (let i = 0; i < 4; i++) {                                    // innermost first, so nesting unwinds
    s = s.replace(/\\(?:text|mathrm|mathbf|mathit|textbf|operatorname)\s*\{([^{}]*)\}/g, "$1")
         .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${wrap(a)}/${wrap(b)}`)
         .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a) => `√${wrap(a)}`);
  }
  s = s.replace(/\^\s*\{(-?\d+)\}|\^(\d)/g, (_, a, b) => [...(a ?? b)].map(c => SUP[c]).join(""))
       .replace(/\\(left|right)\b/g, "")
       .replace(/\\[,;: ]|~/g, " ").replace(/\\!/g, "")
       .replace(/\\([{}])/g, "$1")
       .replace(/\\([A-Za-z]+)/g, (_, n) => SYM[n] ?? n)
       .replace(/[{}]/g, "").replace(/_/g, "");
  return s.replace(/\s+/g, " ").trim();
}
// == §tex-plain ==
/* ---------- TeX to grader-exact plain text (copy, Tony's answers for todo 108) ----------
   What a student would type into the answer box (serve.py to_python): (1/2)*m*v^2, sqrt(x^2 + 16), 2*pi*r, e^(-x/2), 3.2e-3.
   Spaces around = + binary - and relations; none around * / ^. Implicit products get "*", names (sin, sqrt, pi) never split.
   Past the grader's grammar: ASCII best effort (v_0, vec(F), mu, <=, !=, 30 deg, dx/dt, lim(x->inf) f, int(0, 3) f dx).
   aligned / cases rows: one per line. Units in \text stay text (3.2 m/s). texText above stays the display (Unicode) form. */
const PN = { alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", epsilon: "epsilon", varepsilon: "epsilon", zeta: "zeta", eta: "eta",
  theta: "theta", vartheta: "theta", iota: "iota", kappa: "kappa", lambda: "lambda", mu: "mu", nu: "nu", xi: "xi", pi: "pi", varpi: "pi", rho: "rho",
  varrho: "rho", sigma: "sigma", varsigma: "sigma", tau: "tau", upsilon: "upsilon", phi: "phi", varphi: "phi", chi: "chi", psi: "psi", omega: "omega",
  Gamma: "Gamma", Theta: "Theta", Lambda: "Lambda", Xi: "Xi", Pi: "Pi", Sigma: "Sigma", Phi: "Phi", Psi: "Psi", Omega: "Omega",
  infty: "inf", hbar: "hbar", ell: "l", partial: "d", emptyset: "{}", varnothing: "{}" };
const PO = { le: "<=", leq: "<=", ge: ">=", geq: ">=", ne: "!=", neq: "!=", approx: "~=", sim: "~", simeq: "~=", equiv: "==", cong: "~=", propto: "~",
  pm: "+-", mp: "-+", to: "->", rightarrow: "->", longrightarrow: "->", Rightarrow: "=>", implies: "=>", Leftarrow: "<=", leftarrow: "<-", gets: "<-",
  leftrightarrow: "<->", Leftrightarrow: "<=>", iff: "<=>", mapsto: "->", in: "in", notin: "not in", subset: "subset", subseteq: "subseteq", supset: "supset",
  supseteq: "supseteq", cap: "cap", cup: "cup", setminus: "\\", wedge: "and", land: "and", vee: "or", lor: "or", oplus: "xor", mid: "|", vert: "|",
  parallel: "||", perp: "perp", ll: "<<", gg: ">>", lt: "<", gt: ">", bmod: "mod", ast: "*" };
const PW = { neg: "not", lnot: "not", forall: "for all", exists: "exists", therefore: "therefore", because: "because", Box: "[]", square: "[]",
  Diamond: "<>", lozenge: "<>", Delta: "Delta", nabla: "nabla" };   // prefix words: a space after (Delta x is one quantity, never Delta*x)
const PF = { sin: 1, cos: 1, tan: 1, sec: 1, csc: 1, cot: 1, sinh: 1, cosh: 1, tanh: 1, arcsin: "asin", arccos: "acos", arctan: "atan", ln: 1, log: 1, exp: 1,
  lg: "log10", det: 1, gcd: 1, max: 1, min: 1, sgn: 1, arg: 1, Pr: 1 };
const PL = { lim: 1, sum: 1, prod: 1, int: 1, iint: 1, oint: 1, limsup: 1, liminf: 1, sup: 1, inf: 1 };      // limits prefixes: name(range) body
const PA = { vec: "vec", overrightarrow: "vec", hat: "hat", widehat: "hat", bar: "bar", overline: "bar", tilde: "tilde", widetilde: "tilde", underline: "" };
const PTXT = new Set(["text", "textrm", "textit", "textbf", "textsf", "texttt", "mbox", "hbox", "textnormal", "textup"]);
const PSKIP = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "displaystyle", "textstyle",
  "scriptstyle", "limits", "nolimits", "quad", "qquad", "middle", "mathstrut", "strut", "nonumber", "notag", "boldsymbol", "bm", "mathbf", "mathit",
  "mathsf", "mathcal", "mathfrak", "mathscr", "mathbb", "mathtt", "rm", "bf", "it", "cal", "htmlClass", "color", "textcolor"]);
const BARE = ["arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sqrt", "sin", "cos", "tan", "sec", "csc", "cot", "exp", "log", "ln", "lim", "pi"];
const ATOM = /^[\w.]+$/;
const atomic = (s, lead) => { let d = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") d++; else if (c === ")") d--; else if (!d && /[ +\-*/=<>,]/.test(c) && !(lead && i === 0 && c === "-")) return false; } return true; };
const oneParen = s => { if (s[0] !== "(") return false; let d = 0; for (let i = 0; i < s.length; i++) { d += s[i] === "(" ? 1 : s[i] === ")" ? -1 : 0; if (!d) return i === s.length - 1; } return false; };
const wrapP = (s, lead) => (atomic(s, lead) || oneParen(s)) && s !== "" ? s : `(${s})`;
const isDiff = (n, d) => /^d(\^\d)?[A-Za-z]?$/.test(n) && /^d[A-Za-z](\^\d)?$/.test(d);   // d/dx, dy/dx, d^2y/dx^2

function texLex(src) {
  const t = [], s = String(src);
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "\\") {
      const m = /^\\([A-Za-z]+)\*?|^\\(.)/s.exec(s.slice(i));
      if (!m) { i++; continue; }
      i += m[0].length;
      const n = m[1];
      if (n && (PTXT.has(n) || n === "operatorname" || (n === "mathrm" && /^\s*\{[^{}]{2,}\}/.test(s.slice(i))))) {   // raw text: read its braces
        let j = s.indexOf("{", i), d = 0, k = j;
        if (j < 0 || s.slice(i, j).trim()) continue;
        for (; k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}" && !--d) break; }
        const raw = s.slice(j + 1, k).replace(/\\[,;: ]|~/g, " ").replace(/\\([%$&#_{}])/g, "$1").replace(/\\[A-Za-z]+\s*/g, "");
        t.push(n === "operatorname" ? { fn: raw.trim() } : { txt: raw }); i = k + 1; continue;
      }
      if (n === "begin" || n === "end") {
        const e = /^\s*\{([A-Za-z*]+)\}/.exec(s.slice(i)); if (!e) continue;
        i += e[0].length;
        if (n === "begin" && /^array/.test(e[1])) { const a = /^\s*\{[^{}]*\}/.exec(s.slice(i)); if (a) i += a[0].length; }
        t.push({ [n]: e[1].replace("*", "") }); continue;
      }
      t.push(n ? { c: n } : { c: m[2] === "\\" ? "\\\\" : m[2] }); continue;
    }
    const num = /^(?:\d+(?:\{,\}\d+)*(?:\.\d+)?|\.\d+)/.exec(s.slice(i));
    if (num) { t.push({ num: num[0].replace(/\{,\}/g, "") }); i += num[0].length; continue; }
    if (/[A-Za-z]/.test(c)) {
      const w = BARE.find(b => s.startsWith(b, i) && !/[A-Za-z]/.test(s[i + b.length] || ""));   // a bare "sin x": the name, never s*i*n
      if (w) { t.push(w === "pi" ? { c: "pi" } : { c: w === "sqrt" ? "sqrt" : w }); i += w.length; continue; }
      t.push({ v: c }); i++; continue;
    }
    t.push({ ch: c }); i++;
  }
  return t;
}

/* items: { k: "v" value | "f" fraction-like value (wrapped in a product) | "o" operator | "x" text (joined by a space) | "p" prefix (a space after) |
   "fn" function | "(" | ")" | "nl", t } */
function texParse(toks) {
  let i = 0, ints = 0;
  const env = [];
  const peek = () => toks[i];
  const arg = () => {                                           // one argument: a {group} or a single token
    const k = toks[i];
    if (!k) return [];
    if (k.ch === "{") { i++; return seq("}"); }
    if (k.ch === "}") return [];
    if (k.num && k.num.length > 1 && /^\d\d/.test(k.num)) { const d = k.num[0]; k.num = k.num.slice(1); return [{ k: "v", t: d }]; }   // \frac12, x^23: one digit
    return seq(null, 1);
  };
  const raw = () => {                                           // a subscript's plain letters (v_{max} is v_max, not v_m*a*x)
    const k = toks[i];
    if (k && k.ch === "{") {
      let j = i + 1, out = "";
      for (; toks[j] && (toks[j].v || toks[j].num); j++) out += toks[j].v || toks[j].num;
      if (out && toks[j] && toks[j].ch === "}") { i = j + 1; return out; }
    } else if (k && (k.v || k.num)) { i++; return (k.v || k.num); }
    return null;
  };
  const sub = () => { const r = raw(); if (r != null) return r; const s = render(arg(), true); return ATOM.test(s) ? s : `(${s})`; };
  function post(it) {                                           // ^ _ ' ! after an item
    for (;;) {
      const k = peek(); if (!k) return it;
      if (k.ch === "_") { i++; if (it.k === "p") it.lo = render(arg(), true).replace(/ /g, ""); else if (it.k === "fn") it.base = sub(); else it.t += "_" + sub(); continue; }
      if (k.ch === "^") {
        i++;
        const n = peek();
        if (n && (n.c === "circ" || n.c === "degree")) { i++; return [it, { k: "v", t: "deg", sp: 1 }]; }
        if (n && n.ch === "{" && toks[i + 1] && toks[i + 1].c === "circ" && toks[i + 2] && toks[i + 2].ch === "}") { i += 3; return [it, { k: "v", t: "deg", sp: 1 }]; }
        if (n && n.c === "prime") { i++; it.t += "'"; continue; }
        const e = render(arg(), true);
        if (it.k === "p") { it.hi = e.replace(/ /g, ""); continue; }
        if (it.k === "fn") { it.pow = e; continue; }
        it.t = (it.k === "f" ? `(${it.t})` : it.t) + "^" + (ATOM.test(e) ? e : `(${e})`); it.k = it.k === "f" ? "v" : it.k; continue;
      }
      if (k.ch === "'" || k.ch === "!") { i++; it.t += k.ch; continue; }
      return it;
    }
  }
  function one() {
    const k = toks[i++];
    if (k.num) return { k: "v", t: k.num };
    if (k.v) {
      if (ints && k.v === "d" && toks[i] && toks[i].v) { ints--; return { k: "x", t: "d" + toks[i++].v }; }
      return { k: "v", t: k.v };
    }
    if (k.txt != null) { const t = k.txt.replace(/\s+/g, " ").trim(); return t ? { k: "x", t } : null; }
    if (k.fn != null) return { k: "fn", t: k.fn };
    if (k.begin) {
      env.push(k.begin);
      return /matrix/.test(k.begin) ? { k: "(", t: "[" } : /cases|array/.test(k.begin) ? { k: "nl" } : null;
    }
    if (k.end) { env.pop(); return /matrix/.test(k.end) ? { k: ")", t: "]" } : /cases|array/.test(k.end) ? { k: "nl" } : null; }
    if (k.ch != null) {
      const c = k.ch, e = env[env.length - 1] || "";
      if (c === "{") {                                         // {x}^{2} (math.js toTex): the group takes the ^ / _ that follows
        const g = seq("}"), n = toks[i];
        if (g.length === 1) return g[0];
        return !g.length ? null : n && (n.ch === "^" || n.ch === "_") ? { k: "v", t: wrapP(render(g, true)) } : g;
      }
      if (c === "(" || c === "[") return { k: "(", t: c };
      if (c === ")" || c === "]") return { k: ")", t: c };
      if (c === "|") return { k: "|" };
      if (c === "&") return /cases|array/.test(e) ? { k: "o", t: ",", c: 1 } : /matrix/.test(e) ? { k: "o", t: ",", c: 1 } : null;
      if (c === "," || c === ";") return { k: "o", t: c, c: 1 };
      if (c === "*" || c === "/") return { k: "o", t: c };
      if (c === "~") return null;
      if ("=+-<>:".includes(c)) return { k: "o", t: c, s: 1 };
      if (c === ".") return { k: "v", t: ".", tail: 1 };
      return { k: "x", t: c };
    }
    const n = k.c;
    if (n === "\\\\") return /matrix/.test(env[env.length - 1] || "") ? { k: "o", t: ";", c: 1 } : { k: "nl" };
    if (n === "," || n === ";" || n === ":" || n === "!" || n === " " || n === ">") return null;
    if (n === "{" || n === "}") return { k: "x", t: n };
    if (n === "%" || n === "$" || n === "#" || n === "&" || n === "_") return { k: "v", t: n, tail: n === "%" };
    if (n === "|") return { k: "x", t: "||" };
    if (n === "lvert" || n === "lVert") return { k: "|", open: 1 };
    if (n === "rvert" || n === "rVert") return { k: "|", close: 1 };
    if (n === "langle") return { k: "(", t: "<" };
    if (n === "rangle") return { k: ")", t: ">" };
    if (n === "lbrace") return { k: "x", t: "{" };
    if (n === "rbrace") return { k: "x", t: "}" };
    if (n === "left" || n === "right") { if (toks[i] && toks[i].ch === ".") i++; return null; }
    if (PSKIP.has(n)) { if ((n === "color" || n === "textcolor" || n === "htmlClass") && toks[i] && toks[i].ch === "{") arg(); return null; }
    if (n === "frac" || n === "dfrac" || n === "tfrac" || n === "cfrac") {
      const a = render(arg(), true), b = render(arg(), true);
      if (isDiff(a.replace(/\*/g, ""), b.replace(/\*/g, ""))) { const s = `${a.replace(/\*/g, "")}/${b.replace(/\*/g, "")}`; return /^d(\^\d)?\//.test(s) ? { k: "p", t: s } : { k: "f", t: s }; }
      return { k: "f", t: `${wrapP(a, 1)}/${wrapP(b)}` };
    }
    if (n === "sqrt") {
      let root = null;
      if (toks[i] && toks[i].ch === "[") { i++; root = render(seq("]"), true); }
      const a = render(arg(), true);
      return root ? { k: "v", t: `${wrapP(a)}^(1/${root})` } : { k: "v", t: `sqrt(${a})` };
    }
    if (n === "binom" || n === "dbinom" || n === "tbinom") { const a = render(arg(), true), b = render(arg(), true); return { k: "v", t: `C(${a}, ${b})` }; }
    if (n === "pmod") return { k: "x", t: `(mod ${render(arg(), true)})` };
    if (n === "dot" || n === "ddot") { const a = render(arg(), true); return { k: "f", t: n === "dot" ? `d${a}/dt` : `d^2${a}/dt^2` }; }
    if (n in PA) { const a = render(arg(), true); return PA[n] ? { k: "v", t: `${PA[n]}(${a})` } : { k: "v", t: a }; }
    if (n === "times" || n === "cdot" || n === "ast") return { k: "o", t: "*" };
    if (n === "div") return { k: "o", t: "/" };
    if (n === "circ" || n === "degree") return { k: "v", t: "deg", sp: 1 };
    if (n === "prime") return { k: "v", t: "'", tail: 1 };
    if (n === "ldots" || n === "cdots" || n === "dots" || n === "dotsc" || n === "dotsb" || n === "vdots" || n === "ddots") return { k: "x", t: "..." };
    if (n in PW) return { k: "x", t: PW[n], pre: 1 };
    if (n in PO) return { k: "o", t: PO[n], s: 1 };
    if (n in PL) { if (/int/.test(n)) ints++; return { k: "p", t: n }; }
    if (n in PF) return { k: "fn", t: PF[n] === 1 ? n : PF[n] };
    if (n in PN) return PN[n] ? { k: "v", t: PN[n] } : null;
    return { k: "v", t: n };                                     // an unknown command: its name
  }
  function seq(stop, single) {
    const out = [];
    while (i < toks.length) {
      const k = toks[i];
      if (stop && k.ch === stop) { i++; break; }
      if (!stop && k.ch === "}") { if (single) break; i++; continue; }   // a stray "}" at the top
      let it = one();
      if (it == null) { if (single && out.length) break; continue; }
      if (Array.isArray(it)) { out.push(...it); if (single) break; continue; }
      if (!single) it = post(it);                                 // x_0^3: a one-token argument takes no ^ _ of its own
      if (Array.isArray(it)) out.push(...it); else out.push(it);
      if (single) break;
    }
    return out;
  }
  return seq(null);
}

const ends = it => it && (it.k === "v" || it.k === "f" || it.k === ")" || (it.k === "x" && !it.pre));
const starts = it => it && (it.k === "v" || it.k === "f" || it.k === "(" || it.k === "fn" || it.k === "p" || it.k === "x");
function texApply(items) {
  /* | pairs: an opening bar where a value can start, else it closes the last open one */
  let open = 0;
  items = items.map((it, j) => {
    if (it.k !== "|") return it;
    const prev = items[j - 1];
    const o = it.open || (!it.close && (!open || !ends(prev)));
    if (o) { open++; return { k: "(", t: "abs(", abs: 1 }; }
    open = Math.max(0, open - 1); return { k: ")", t: ")" };
  });
  const match = j => { let d = 0; for (let m = j; m < items.length; m++) { if (items[m].k === "(") d++; else if (items[m].k === ")" && !--d) return m; } return items.length - 1; };
  /* functions, right to left: sin x -> sin(x), sin^2 x -> sin(x)^2, log_2 x -> log(x)/log(2), ln|x| -> ln(abs(x)) */
  for (let j = items.length - 1; j >= 0; j--) {
    const f = items[j]; if (f.k !== "fn") continue;
    let e = j + 1, a;
    if (items[e] && items[e].k === "(") { const m = match(e); a = render(items.slice(e, m + 1), true); if (!items[e].abs && /^[([]/.test(a) && a.endsWith(")")) a = a.slice(1, -1); e = m + 1; }
    else { while (items[e] && (items[e].k === "v" || items[e].k === "f") && (e === j + 1 || !items[e].call)) e++; a = render(items.slice(j + 1, e), true); }
    let name = f.t, t;
    if (f.pow === "-1" && /^(sin|cos|tan)$/.test(name)) { name = "a" + name; f.pow = null; }
    if (!a) t = name;
    else if (f.base && f.base !== "10" && name === "log") t = `log(${a})/log(${f.base})`;
    else t = `${f.base === "10" && name === "log" ? "log10" : name}(${a})`;
    if (f.pow) t += "^" + (ATOM.test(f.pow) ? f.pow : `(${f.pow})`);
    items.splice(j, e - j, { k: f.base && f.base !== "10" && name === "log" ? "f" : "v", t, call: 1 });
  }
  /* prefixes: lim_{x->inf} -> lim(x->inf), int_0^3 -> int(0, 3), sum_{i=1}^n -> sum(i = 1, n) */
  return items.map(it => it.k === "p" && (it.lo != null || it.hi != null) ? { ...it, t: `${it.t}(${[it.lo, it.hi].filter(x => x != null).join(", ")})` } : it);
}

function render(items, inner) {
  items = texApply(items);
  const out = [];                                               // { s, it }
  let prev = null;
  const put = (s, it) => out.push({ s, it });
  for (const it of items) {
    if (it.k === "nl") { put("\n"); prev = null; continue; }
    if (it.k === "o") {
      const bin = ends(prev) || (prev && prev.k === "x");
      if (it.c) put(it.t + " ");
      else if (it.s && (it.t === "-" || it.t === "+") && !bin) put(prev && prev.k === "o" && prev.s ? " " + it.t : it.t);   // unary: -x
      else if (it.s) put(prev ? ` ${it.t} ` : `${it.t} `);
      else put(it.t);
      prev = it; continue;
    }
    if (it.tail) { put(it.t, it); prev = { k: "v" }; continue; }   // . % ' after anything, no gap
    if (prev && ends(prev) && starts(it)) {
      if (it.sp || prev.k === "x" || it.k === "x" || it.k === "p") put(" ");
      else if (it.k === "(" && /^[fghFGP]'*$/.test(prev.t || "")) { /* f(x): a function's call */ }
      else put("*", { star: 1 });
    } else if (prev && (prev.k === "p" || prev.pre) && it.k !== ")") put(" ");
    else if (prev && prev.k === "o" && prev.s && it.k === "x") { /* "= text": the operator's own space */ }
    put(it.t ?? "", it);
    prev = it;
  }
  /* a fraction next to * or / is wrapped: (1/2)*m*v^2 */
  const near = j => [out[j - 1], out[j + 1]].some(n => n && /^[*/]$/.test(n.s));
  let s = out.map((x, j) => x.it && x.it.k === "f" && near(j) ? `(${x.s})` : x.s).join("");
  s = s.replace(/[ \t]+/g, " ").replace(/ +([,;)\]])/g, "$1").replace(/([([]) +/g, "$1").replace(/ *\n */g, "\n");
  return inner ? s.replace(/\n/g, " ").trim() : s.split("\n").map(l => l.trim()).filter(Boolean).join("\n");
}

export function texPlain(tex) {
  const s = String(tex ?? "").replace(/(\d+(?:\.\d+)?)\s*\\(?:times|cdot)\s*10\s*\^\s*(?:\{\s*([-+]?\d+)\s*\}|(\d))/g, (_, m, a, b) => `${m}\\sci{e${(a ?? b).replace("+", "")}}`);
  const toks = texLex(s);
  /* \sci{e-3}: the joined scientific number, one value, so 3.2e-3 never reads as 3.2*e - 3 */
  for (let j = 0; j < toks.length; j++) {
    if (toks[j].c !== "sci") continue;
    let k = j + 2, e = "";
    for (; toks[k] && toks[k].ch !== "}"; k++) e += toks[k].v || toks[k].num || toks[k].ch || "";
    toks.splice(j - 1, k - j + 2, { num: toks[j - 1].num + e });
    j--;
  }
  return render(texParse(toks));
}
/* markdown marks out, TeX to plain text; "\$" is a literal dollar (same cut as app.js md()) */
export function plain(md) {
  const math = [];
  let s = String(md).replace(/\\\$/g, () => { math.push("$"); return `\u0001${math.length - 1}\u0002`; });
  s = s.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_, a, b) => { math.push(texText(a ?? b)); return `\u0001${math.length - 1}\u0002`; });
  s = s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")                   // links, images
       .replace(/`([^`]*)`/g, "$1")
       .replace(/(\*\*|__|\*|_|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")     // emphasis
       .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
       .replace(/<[^>]*>/g, "");
  return s.replace(/\u0001(\d+)\u0002/g, (_, i) => math[+i]).replace(/\s+/g, " ").trim();
}
export function clip(s, n = MAX) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1), sp = cut.lastIndexOf(" ");
  return (sp > n / 2 ? cut.slice(0, sp) : cut).replace(/[\s,.;:(—-]+$/, "") + "…";
}
/* the whole title as plain text, unclipped: a list row shows all of it (phone wraps it, wide ellipsizes in CSS) */
export function fullTitle(p) {
  if (!p) return "";
  const shown = cardTitle(p.title, p.code);                                                    // titles.mjs: no slug, no author code (X3 Q4) in a title
  if (shown) return plain(shown);   // a slug title (titles.mjs) falls through to the first paragraph; $math$ reads as plain text
  const b = (p.body || []).find(x => x && x.type === "text" && x.md);
  if (!b) return "";
  const para = [];
  for (const line of (Array.isArray(b.md) ? b.md.join("\n") : String(b.md)).split("\n")) {
    if (/^\s*\|/.test(line) || /^\s*\$\$\s*$/.test(line)) break;     // a table or a display block ends the title
    if (!line.trim()) { if (para.length) break; continue; }
    para.push(line.trim());
  }
  return plain(para.join(" "));
}
/* a row's spoken result, from the real try count (a proof has 3 tries, a 2-choice MC 1): "1 wrong, 2 tries left."
   a multi-part row has per-part tries, so an open one says wrong count + tries left; only done "out" says no tries left. */
export function triesSay(rec, max, multi = false) {
  if (rec.done === "correct") return " Correct.";
  if (rec.done === "out") return " No tries left.";
  if (multi) return ` ${rec.x} wrong, tries left.`;
  const left = max - rec.x;
  return left < 1 ? " No tries left." : ` ${rec.x} wrong, ${left} ${left === 1 ? "try" : "tries"} left.`;
}
export function titleOf(p) {
  if (!p) return "";
  const shown = cardTitle(p.title, p.code);                                                    // titles.mjs: no slug, no author code (X3 Q4) in a title
  if (shown) return clip(plain(shown));   // a slug title (titles.mjs) falls through to the first paragraph; $math$ reads as plain text
  return sentences(fullTitle(p));
}
/* too long: end at the last full sentence that fits, else cut at a word */
function sentences(s, n = MAX) {
  if (s.length <= n) return s;
  let end = -1;
  for (const m of s.matchAll(/[.?!](?=\s)/g)) { if (m.index >= n) break; end = m.index; }
  return end >= n / 3 ? s.slice(0, end + 1) : clip(s, n);
}

// == §nav-state ==
/* ---------- the nav ---------- */
/* a ?bank= link makes its bank this browser's live list (app.js stem-src, read on DOMContentLoaded, after this module ran); the query
   goes, so a later switch to another bank sticks on reload (the last bank is remembered: stem-src) */
if (typeof location !== "undefined" && deepBank(location.search)) {
  try { localStorage.setItem("stem-src", deepBank(location.search)); } catch { /* blocked: the default opens */ }
  const u = new URLSearchParams(location.search); u.delete("bank");
  history.replaceState(history.state, "", location.pathname + (String(u) ? "?" + u : "") + location.hash);
}
/* ?mock=1 (the night-before link, W103b) or a mock night (below): the front bank starts its mock once it is open (update); the query goes, so a reload resumes it */
let wantMock = false;
if (typeof location !== "undefined" && new URLSearchParams(location.search).get("mock") === "1") {
  wantMock = true;
  const u = new URLSearchParams(location.search); u.delete("mock");
  history.replaceState(history.state, "", location.pathname + (String(u) ? "?" + u : "") + location.hash);
}
/* the night (shuffle.mjs mockNight, W139): once per night per device (MOCK_NIGHT holds the night's key, set when it starts); storage
   blocked = it still starts, with no repeat guard. Not under automation (navigator.webdriver): a spec on a real clock never wanders into it */
const MOCK_NIGHT = "stem-mock-night";
let mockNightKey = null;
if (!wantMock && typeof navigator !== "undefined" && !navigator.webdriver) {
  const k = mockNight(new Date());
  let seen = null; try { seen = localStorage.getItem(MOCK_NIGHT); } catch { /* blocked: no guard */ }
  if (k && seen !== k) { wantMock = true; mockNightKey = k; }
}
if (typeof document !== "undefined" && document.getElementById("qnav")) init();

function init() {
  const $ = s => document.querySelector(s);
  const root = document.documentElement;
  const nav = $("#qnav"), btn = $("#qlistBtn"), name = $("#qlistName"), panel = $("#qlist"), list = panel.querySelector("ol"), prev = $("#qprev"), next = $("#qnext");
  const modes = $("#qmodes"), mix = $("#qmix"), skip = $("#qskip");
  const bank = () => window.stemBank && window.stemBank.code ? window.stemBank : null;
  const off = () => bank() || window.stemOffline;                    // the live list: get(c), codes()
  const rd = () => window.stemRedo || null;                          // a Redeem showing's own grading namespace (app.js)
  let codes = [], cur = null;
  const v7 = root.classList.contains("ui-v7");
  const entryEl = $("#entry"), entryHome = entryEl ? { parent: entryEl.parentNode, next: entryEl.nextSibling } : null;
  let qlhead = null, qGroups = null, qmeasure = null;
  let topN = 0, curIdx = -1, curG = -1, activeG = 0, groupSize = 0, groupKey = "";
  if (v7) {                                                         // shared DOM contract (ui-v7 only; flag off creates nothing)
    qlhead = document.createElement("div"); qlhead.className = "qlhead";
    qlhead.innerHTML = `<div class="qgrps" id="qGroups" role="tablist" aria-label="Question groups" hidden></div>`;
    panel.insertBefore(qlhead, modes);
    qGroups = qlhead.querySelector("#qGroups");
    qmeasure = document.createElement("span"); qmeasure.className = "qmeasure"; qmeasure.setAttribute("aria-hidden", "true");
    qmeasure.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;pointer-events:none;left:-9999px;top:0;";
    panel.appendChild(qmeasure);
  }
  const fold = new Map(), seenCur = new Set();                     // the tree list: root / kind key -> open (a root starts closed, a kind open)
  function mark(c) {                                                 // this browser's record first, else the bank's server mark
    const s = window.stemOffline, rec = s && s.doneGet ? s.doneGet(c) : null, b = bank();
    const m = rec || (b ? b.mark(c) : null);
    return b && rd() && rd().has(c) ? { ...m, again: true } : m;     // a re-showing: its old marks stay, faded, behind the history glyph (retry tag)
  }
  /* sugar snacks ride right before their real (docs/design/REWARDS-WIRING.md); a bank problem carries .before, an upload saccharine.before */
  const beforeOf = c => { const p = off() && off().get(c); return !p ? null : p.before || (p.saccharine && p.saccharine.snack && p.saccharine.before) || null; };
  const snack = c => { const p = off() && off().get(c); return !!p && !!(p.snack || (p.saccharine && p.saccharine.snack)); };
  const dead = c => { const p = off() && off().get(c); return !!p && !!(p.dead || (p.saccharine && p.saccharine.dead)); };   // T28 dead-easy: a sugar warm-up, placed by shuffle.mjs deadOpen / deadLead
  const all = () => { const o = off(); return (o && o.codes ? o.codes() : []).filter(c => !(window.stemHidden && window.stemHidden(c))); };
  const pool = () => all().filter(c => !snack(c) && !dead(c));                 // the queue plays the reals; a snack rides in front of its real
  const SEQ = new Set(["BANK_PSY8"]);   // Tony Nov 8: Next walks these banks in file order (flashcards, then MC), wrapping at the end; no queue
  const seqNext = () => { const b = bank(); if (!b || !SEQ.has(b.code)) return null; const cs = all(); if (!cs.length) return null; return cs[(cs.indexOf(cur) + 1) % cs.length]; };
  const deck = st => twinGate(pool(), c => off() && off().get(c), st.seen);   // todo 121: a twin waits for its template's miss (the mock uses pool)
  /* topic: the bank's topic / parent, else the sugar title's "Question N" (its variants A, B, C group: no near-repeats), else the code */
  const group = p => { const m = /^(.*?\bQuestion\s+\d+)\b/i.exec(String(p.title || (p.saccharine && p.saccharine.title) || "")); return m ? m[1] : null; };
  const topicOf = c => { const p = off() && off().get(c); return (p && (p.topic || p.parent || group(p))) || family(c); };
  const famOf = familyOf(c => off() && off().get(c), topicOf);       // the Exam-3 queue spacing key (shuffle.mjs famFree): exam question, else the topic
  /* noob mode (the front bank, until "Shuffle"): tier 0 = a dead-easy, else the author's noob.tier 1-3, untagged = 3 */
  const front = () => !!bank() && !!bank().front;
  const noob = () => front() && !Q().mix;
  const tierOf = c => { if (dead(c)) return 0; const p = off() && off().get(c), t = p && p.noob && p.noob.tier; return [1, 2, 3].includes(t) ? t : 3; };
  /* a returner (stem-noob-<bank>, set at the first answer; read once per page, so this visit's own opener plays out) skips the opener */
  const back = new Map();
  const returner = () => {
    const id = bank().code;
    if (!back.has(id)) { let v = false; try { v = !!localStorage.getItem("stem-noob-" + id); } catch { /* blocked */ } back.set(id, v); }
    return back.get(id);
  };
  const opener = deads => front() && returner() ? [] : deads;

// == §queue ==
  /* ---------- the queue: one per bank (D64), saved after every change; the first open migrates the saved marks ---------- */
  let q = null, qFor = "", pending = null;
  const inflight = new Map();                                       // code -> press record while its load is in flight
  let listDirty = false, listSig = "";                              // the closed list: rebuild lazily on open; structural changes rebuild at once (hidden list tests read rows)
  const sig0 = cs => cs.join("\u0001");
  function Q() {
    const id = bank() ? bank().code : "upload";
    if (q && qFor === id) return q;
    qFor = id; pending = null;
    q = qLoad(id);
    if (!q) { q = qMigrate(qNew(Math.random().toString(36).slice(2)), pool(), mark); qSave(id, q); }
    return q;
  }
  const save = () => { if (q) qSave(qFor, q); };
  /* a Redeem showing (D60/D61 data flag): the item carries redeem; app.js grades it fresh in round r, so the old lockout stays */
  function use(e) {
    const R = rd(); if (!R) return;
    if (e.r) R.set(e.c, e.r, e.redeem); else R.clear();
  }
  const copy = r => r && { ...r };
  function press(st, e) {                                            // reserve a press; copy state in case its load fails
    const rec = { st, from: e.from || null, codeBefore: copy(st.seen[e.c]), fromBefore: copy(st.seen[e.from]), thenBefore: st.then };
    inflight.set(e.c, rec); commit(st, e); rec.entry = st.hist[st.at];
  }
  function failed(rec) {                                             // its load failed: restore twin debt/count, keep the history slot
    const st = rec.st, entry = rec.entry; inflight.delete(entry.c); if (Q() !== st) return;
    if (rec.from) { rec.fromBefore ? st.seen[rec.from] = rec.fromBefore : delete st.seen[rec.from]; entry.from = rec.from; }
    rec.codeBefore ? st.seen[entry.c] = rec.codeBefore : delete st.seen[entry.c];
    if (st.then == null) st.then = rec.thenBefore; const i = st.hist.indexOf(entry); if (i>=0) { entry.held = true; if (st.at===i) st.at = Math.max(0,i-1); }
    save();
  }
  function commit(st, e) {                                           // reserve one showing now: queue + history + save
    if (e.from) twinPaid(st, e.from);                              // a twin stood in for this owed redo (shuffle.mjs redoPick): debt paid, miss gaps reset (TQ-2FDA67)
    qShow(st, e.c, e.from);                                          // the twin showing is the review: the original rests FAR measured from this slot (TQ-2FDA67)
    if (st.then === e.c) st.then = null;
    st.hist = st.hist.slice(0, st.at + 1).filter(h => !h.held || h.c !== e.c).concat([{ c: e.c, r: e.r, redeem: !!e.redeem }]).slice(-80);
    st.at = st.hist.length - 1;
    save();
  }
  function shown(code, fresh = false) {                              // a load: history, else a new showing (a pick, a list row, a typed code)
    const st = Q(), h = st.hist[st.at];
    if (!fresh && h && h.c === code) { pending = null; if (inflight.delete(code)) return;   // pressed Next: already paid
      if (h.held) { if (h.from) twinPaid(st, h.from); qShow(st, code, h.from || null); delete h.held; save(); } return; }   // held: pay once when shown
    const held = st.hist.find(x => x.held && x.c === code);
    const e = pending && pending.c === code ? pending : held || { c: code, r: rd() && rd().has(code) ? rd().get().n : 0, redeem: false };
    pending = null;
    commit(st, e);
  }
  /* the next item: forward through history first, then a real waiting behind its snack, then the queue's pick */
  /* the nearest history item in direction d that is still in the list (an older upload's codes are skipped), or -1 */
  function hop(st, d) {
    const live = new Set(all());
    for (let i = st.at + d; i >= 0 && i < st.hist.length; i += d) if (live.has(st.hist[i].c)) return i;
    return -1;
  }
  function upNext() {
    const st = Q();
    const fw = hop(st, 1);
    if (fw >= 0) return { e: st.hist[fw], step: fw };
    if (st.mock && !st.mock.done) {                                    // the night-before mock (W103b): its list, then its misses (before the dead-easy opener)
      const m = mockNext(st.mock); save();
      if (m && m.end) note(`Night-before mock: ${m.score} / ${m.of}`);   // COPY-PENDING (W103b) the score line
      if (m && m.code) {
        const k = mark(m.code), back = st.mock.miss !== null, again = back || !!(st.seen[m.code] && st.seen[m.code].n) || !!(k && (k.x || k.done === "correct" || k.done === "out"));
        return { e: { c: m.code, r: again ? Math.floor(Date.now() / 1000) : 0, redeem: !!(st.seen[m.code] && st.seen[m.code].owe) } };   // a closed card plays a fresh round
      }
    }
    const sq = seqNext();
    if (sq) return { e: { c: sq, r: st.seen[sq] && st.seen[sq].n ? Math.floor(Date.now() / 1000) : 0, redeem: false } };
    const deads = all().filter(dead), od = deadOpen(st, opener(deads));   // T28 P2: a fresh bank opens with 1-2 dead-easy
    if (od) return { e: { c: od, r: 0, redeem: false } };
    const live = new Set(deck(st));
    let code = null, redeem = false, from = null;
    if (st.then && live.has(st.then) && st.then !== cur) { code = st.then; redeem = !!(st.seen[code] && st.seen[code].owe); }
    else {
      const p0 = noob() ? ramp(st, [...live], tierOf, famOf) : qPick(st, [...live], topicOf, famOf);
      if (!p0) return null;
      let p = redoPick(st, p0, deck(st), c => off() && off().get(c), cur);   // SCHEMA.md "Twins": a redo serves an unseen twin, never the same item verbatim
      if (qResting(st, p.code, live.size - 1)) {   // a subset lane served a code still resting its wait: re-pick without the resting codes (all resting -> the pick stands)
        const alt = [...live].filter(c => !qResting(st, c, live.size - 1));
        if (alt.length) { const q0 = noob() ? ramp(st, alt, tierOf, famOf) : qPick(st, alt, topicOf, famOf); if (q0) p = redoPick(st, q0, alt, c => off() && off().get(c), cur); }
      }
      code = p.code; redeem = p.redeem; from = p.from;
    }
    const sn = all().find(c => snack(c) && beforeOf(c) === code && !st.seen[c]);   // a snack goes once, before its real's first showing
    if (sn && !(st.seen[code] && st.seen[code].n) && !(window.stemSkipSnack && window.stemSkipSnack())) {
      st.then = code;                                                 // T28 P1: at random a dead-easy first (not twice in a row: cur is then the dead-easy), the snack next
      return { e: { c: (!dead(cur) && deadLead(st, deads, sn)) || sn, r: 0, redeem: false } };
    }
    const again = !!(st.seen[code] && st.seen[code].n);           // any re-showing is a fresh round: never a closed card (rewards never pay twice)
    return { e: { c: code, r: again && code !== cur ? Math.floor(Date.now() / 1000) : 0, redeem, ...(from ? { from } : {}) } };
  }
  /* the first question of a bank or an upload (app.js openBank, offline.js first()): the queue's pick, but a fresh queue (nothing
     shown or saved yet) starts where the author starts, the first real question of the file */
  window.stemOrder = list => {
    const st = Q(), live = twinGate(list.filter(c => !snack(c) && !dead(c) && !(window.stemHidden && window.stemHidden(c))), c => off() && off().get(c), st.seen);
    const fresh = st.pos === 0 && !Object.keys(st.seen).length;
    const od = deadOpen(st, opener(list.filter(c => dead(c) && !(window.stemHidden && window.stemHidden(c)))));   // T28 P2: a fresh queue starts on a dead-easy
    let p = od ? { code: od } : !live.length ? null : noob() ? ramp(st, live, tierOf, famOf) : fresh ? { code: live[0] } : qPick(st, live, topicOf, famOf);
    if (p && !od && qResting(st, p.code, live.length - 1)) {   // the same rest rule as upNext (§queue)
      const alt = live.filter(c => !qResting(st, c, live.length - 1));
      if (alt.length) p = noob() ? ramp(st, alt, tierOf, famOf) : qPick(st, alt, topicOf, famOf);
    }
    return p ? [p.code, ...list.filter(c => c !== p.code)] : list;
  };
  /* the list (a jump index, not the queue): file order, Q1, Q2, ... as the bank JSON lists them (a second upload joins after the
     first; Tony, Oct 20); snacks right above their real. Next still plays the hidden queue. */
  function rows0(cs) {
    return glue(cs, beforeOf);
  }

  /* families met (todo 103 MUST 1, shuffle.mjs familiesMet): the HUD popover's count; a bank without families hands in of 0 = no row */
  const fams = () => { const o = off(), R = window.Rewards; if (R && R.families) R.families(o ? familiesMet(pool().map(c => ({ code: c, ...o.get(c) })), Q().seen) : null); };
  function update(code) {
    const wasCur = cur;
    cur = code;
    fams();
    const o = off(), cs = all();
    codes = cs.length ? rows0(cs) : [];
    const on = codes.length > 0;
    const file = !bank() && on && o.fileName ? o.fileName(cur) || o.fileName(codes[0]) || "" : "";
    name.textContent = bank() ? (front() ? bank().front : bank().code) : "Questions";   // which bank you are in, at a glance (Tony, Oct 5; docs/design/COPY-CTA.md); the front bank: its title only (Tony #4)
    modes.hidden = !front() || v7;                                  // Shuffle / Skip this question: the front bank's old-look list only (TQ-3A0941)
    if (front()) { $("#qmixTx").textContent = Q().mix ? "Start with easy ones" : "Shuffle"; $("#qmixIco").hidden = !!Q().mix; skip.hidden = !!Q().mix; }   // the label in its span, so the shuffle icon stays (shown with "Shuffle" only)
    btn.setAttribute("aria-label", "Question list");
    btn.title = bank() ? bank().code : file;                                // which bank or file: on hover, for Tony
    nav.hidden = !on;
    root.classList.toggle("qnav-on", on);
    if (!on) { close(false); return; }
    const st = Q(), focused = document.activeElement;
    const here = codes.includes(cur);                                // a server code typed after an upload: arrows off
    prev.disabled = !here || hop(st, -1) < 0;
    next.disabled = (!here && !bank()) || !pool().length;            // Next always works: the queue never runs dry, even from a code that is not in the bank (a direct link); after an upload a server code still turns the arrows off
    if (focused === prev || focused === next) {                      // never leave focus on a disabled arrow
      if (focused.disabled) (focused === prev ? next : prev).disabled ? btn.focus() : (focused === prev ? next : prev).focus();
    }
    const sig = sig0(codes);
    if (!panel.hidden) renderList(st, o, wasCur);
    else if (sig !== listSig || marks(mark(cur), o.get(cur)).html) renderList(st, o, wasCur);   // the rows changed, or this question carries a mark (just answered, or shown again): rebuild; a plain Next to a fresh one only marks dirty
    else { listDirty = true; markCur(); }
  }
  function markCur() {                                               // closed-list current-row patch: no innerHTML rebuild
    const old = list.querySelector('a[aria-current]');
    if (old && old.getAttribute("href") === "#" + cur) return;
    if (old) old.removeAttribute("aria-current");
    if (!cur) return;
    for (const a of list.querySelectorAll("a")) if (a.getAttribute("href") === "#" + cur) { a.setAttribute("aria-current", "true"); break; }
  }
  function renderList(st, o, wasCur) {
    /* one row = its number + one label, the whole title (owner, Oct 6). Twin families (SCHEMA.md "Twins", shuffle.mjs listTree) are a tree:
       the root keeps today's row (its number + title) behind a chevron that opens its SEEN twins (a / b / c, the mark at the right);
       a bank without twins is today's flat list, row for row */
    const row = (c, n, lead, mk = marks(mark(c), o.get(c)), extra = "") => {
      const t = fullTitle(o.get(c)) || c;                            // the whole title in the row: phone wraps it, wide ellipsizes it in CSS
      return `<a href="#${esc(c)}" title="${esc(t)}" aria-label="${lead === n ? n : n + lead}. ${esc(t)}.${mk.say}"${mk.gone ? ' class="gone"' : ""}${c === cur ? ' aria-current="true"' : ""}${extra}>` +
        `<span class="qn${lead === n ? "" : " qa"}" aria-hidden="true">${lead}</span><span class="qt" aria-hidden="true">${esc(t)}</span>${mk.html}</a>`;
    };
    const chev = (key, on, what) => `<button type="button" class="qchev" data-k="${esc(key)}" aria-expanded="${on}" aria-label="${esc(what)}"><svg class="ico" aria-hidden="true"><use href="#i-right"/></svg></button>`;
    const ends = (label, arrow) => v7 ? label + arrow : arrow + label;   // v7: the arrow closes the row; the old look keeps it in front
    const tree = listTree(codes, c => o.get(c), st.seen);
    const famRows = tree.filter(e => e.fam);
    if (famRows.length && !seenCur.has(cur)) { seenCur.clear(); seenCur.add(cur); const f = famRows.find(e => e.fam.all.includes(cur)); if (f) fold.set(f.c, true); }   // the family holding the item on screen opens, once per item (a later collapse stays)
    list.classList.toggle("qtree", famRows.length > 0);
    list.innerHTML = tree.map((e, k) => {
      const n = k + 1;
      if (!e.fam) return `<li>${row(e.c, n, n)}</li>`;
      const on = !!fold.get(e.c);
      const latest = e.fam.all.filter(c => { const r = mark(c); return r && (r.x || r.done !== "open"); })                    // the root mark = the latest attempt's result (tries rules: mark())
        .sort((a, b) => ((st.seen[a] || {}).last ?? -1) - ((st.seen[b] || {}).last ?? -1)).pop();
      const rm = latest ? { ...marks(mark(latest), o.get(latest)), gone: false } : { html: "", gone: false, say: "" };          // a family is never crossed out: it still has members to try
      const leaf = g => `<li>${row(g.c, n, g.letter, undefined, ` data-n="${n}"`)}</li>`;
      const kids = e.fam.kinds
        ? e.fam.kinds.map(g => { const key = e.c + "|" + g.topic, open = fold.get(key) !== false;
            return `<li class="qkind${open ? " open" : ""}"><div class="qkn">${ends(`<span class="qkt">${esc(g.topic)}</span>`, chev(key, open, g.topic))}</div><ul class="qkids"${open ? "" : " hidden"}>${g.kids.map(leaf).join("")}</ul></li>`; }).join("")
        : e.fam.kids.map(leaf).join("");
      return `<li class="qfam${on ? " open" : ""}"><div class="qrow">${ends(row(e.c, n, n, rm), chev(e.c, on, "Attempts of question " + n))}</div><ul class="qkids"${on ? "" : " hidden"}>${kids}</ul></li>`;
    }).join("");
    listSig = sig0(codes);
    listDirty = false;
    if (v7) {
      topN = list.children.length;
      qnW();
      entrySync();
      if (panel.hidden) clearGroups();
      else { layoutGroups(); if (wasCur !== cur && curG >= 0) activeG = curG; }
      applyGroups();                                                  // visibility after every render (groups after open/resize)
      updateFade();
    }
  }

// == §list-marks ==
  /* done marks (docs/design/DONE.md, variant A): one X per wrong try, a tick for correct, at the row's right edge.
     Crossed out + greyed only when it can't be answered any more (correct, or out of tries); still a link. */
  const ico = (id, cls) => `<svg class="ico ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  /* ui-v7: the x and the tick of the approved list mock (line 2.25); flag off keeps the sprite */
  const MARK = { "mk-x": "M7 7l10 10M17 7L7 17", "mk-ok": "M5 13l4 4L19 7" };
  const markIco = (id, cls) => v7 ? `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARK[cls]}" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ico(id, cls);
  const maxTriesOf = p => p ? (p.tries ?? (p.type === "proof" ? 3 : p.type === "mc" && !p.grid && (p.choices || []).length === 2 ? 1 : 2)) : 2;
  function marks(rec, p) {
    const multi = p?.type === "multi";
    const oneLeft = v7 && rec && !rec.again && rec.done === "open" && !multi && rec.x > 0 && maxTriesOf(p) - rec.x === 1;
    const left = oneLeft ? `<span class="mk-left" aria-hidden="true">1 left</span>` : "";
    if (rec && rec.again) return { html: `<span class="mk mk-again" aria-hidden="true">${left}${ico("i-back", "mk-back")}${markIco("i-x", "mk-x").repeat(rec.x || 0)}</span>`, gone: false, say: " Welcome back!" };
    if (!rec || (!rec.x && rec.done === "open")) return { html: "", gone: false, say: "" };
    const html = `<span class="mk" aria-hidden="true">${left}${markIco("i-x", "mk-x").repeat(rec.x || 0)}${rec.done === "correct" ? markIco("i-ok", "mk-ok") : ""}</span>`;
    const say = triesSay(rec, maxTriesOf(p), multi);
    return { html, gone: rec.done !== "open", say };
  }

// == §list-ui ==
  /* ui-v7 only: group tabs (wide desktop), entry move (wide, open). Every helper returns at once when the flag is off. */
  const LIST_SIZES = [30, 50, 100, 150, 200, 250, 500];
  const wideList = () => v7 && root.classList.contains("ui-v7") && !root.classList.contains("dock-bottom") && !root.classList.contains("start");
  const qnFixed = () => topN <= 99 ? "2.25rem" : topN <= 999 ? "3.25rem" : "4.25rem";
  /* TQ-9ED632: the number column hugs the widest visible number on every width (gap from row left <= 1rem); tree keeps the mock's fixed cols */
  function qnW() {
    if (!v7 || !list) return;
    if (list.classList.contains("qtree")) { list.style.setProperty("--qn-w", qnFixed()); return; }
    let top = 1;
    for (const qn of list.querySelectorAll("li:not([hidden]) a .qn")) top = Math.max(top, +qn.textContent || 0);
    const label = String(top);
    const sample = list.querySelector("a .qn") || qmeasure;
    if (!sample) { list.style.setProperty("--qn-w", qnFixed()); return; }
    const cs = getComputedStyle(sample), probe = document.createElement("span");
    probe.textContent = label;
    probe.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;pointer-events:none;";
    probe.style.fontFamily = cs.fontFamily; probe.style.fontSize = "1.25rem"; probe.style.fontWeight = "750";
    probe.style.fontStyle = cs.fontStyle; probe.style.fontStretch = cs.fontStretch; probe.style.letterSpacing = "-0.01em";
    probe.style.fontVariantNumeric = "tabular-nums";
    document.body.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
    const col = Math.ceil((w / rem) * 64) / 64 + 0.4375;
    list.style.setProperty("--qn-w", `${col}rem`);
  }
  function entrySync() {                                             // #entry into .qlhead before #qGroups on wide+open, else back to its .dock place
    if (!v7 || !entryEl || !entryHome || !entryHome.parent) return;
    if (wideList() && !panel.hidden) {
      if (entryEl.parentNode !== qlhead || entryEl.nextSibling !== qGroups) qlhead.insertBefore(entryEl, qGroups);
    } else if (entryEl.parentNode === qlhead) {
      entryHome.parent.insertBefore(entryEl, entryHome.next && entryHome.next.parentNode === entryHome.parent ? entryHome.next : null);
    }
  }
  function findCurIdx() {
    const items = list.children;
    for (let i = 0; i < items.length; i++) if (items[i].querySelector('a[aria-current]')) return i;
    return -1;
  }
  function updateTabs() {
    if (!qGroups) return;
    const bs = qGroups.children;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i], on = i === activeG, here = i === curG;
      b.classList.toggle("on", on);
      b.classList.toggle("here", here);
      b.classList.toggle("cur", here);
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    }
  }
  function measureFont() {                                           // copy the real .qgrp computed font onto the hidden .qmeasure span
    if (!qmeasure || !qGroups) return;
    const probe = document.createElement("button");
    probe.type = "button"; probe.className = "qgrp"; probe.tabIndex = -1; probe.textContent = "1"; probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;visibility:hidden;left:-9999px;top:0;pointer-events:none;white-space:nowrap;";
    qGroups.appendChild(probe);
    const cs = getComputedStyle(probe), st = qmeasure.style;
    st.fontFamily = cs.fontFamily; st.fontSize = cs.fontSize; st.fontWeight = cs.fontWeight;
    st.fontStyle = cs.fontStyle; st.fontStretch = cs.fontStretch; st.fontVariant = cs.fontVariant;
    st.letterSpacing = cs.letterSpacing; st.wordSpacing = cs.wordSpacing;
    probe.remove();
  }
  function clearGroups() {
    groupSize = 0; curG = -1; qGroups.hidden = true; groupKey = "";
    if (qGroups.firstChild) qGroups.innerHTML = "";
  }
  function layoutGroups(follow = false) {                             // wide only: first candidate size that fits the well beside #entry
    if (!v7 || !qGroups) return;
    const px = v => parseFloat(v) || 0;
    if (panel.hidden || !wideList() || topN <= 30) { clearGroups(); return; }
    const ae = document.activeElement, fi = ae && ae.classList && ae.classList.contains("qgrp") ? +ae.dataset.g : -1;
    qGroups.hidden = true;                                           // measure the header without stale tabs
    const hcs = getComputedStyle(qlhead), hr = qlhead.getBoundingClientRect();
    const inner = hr.width - px(hcs.paddingLeft) - px(hcs.paddingRight) - px(hcs.borderLeftWidth) - px(hcs.borderRightWidth);
    const ew = entryEl && entryEl.parentNode === qlhead ? entryEl.getBoundingClientRect().width : 0;
    const gap = hcs.columnGap && hcs.columnGap !== "normal" ? px(hcs.columnGap) : 0;
    const well = inner - ew - gap;
    const rem = px(getComputedStyle(root).fontSize) || 16;
    measureFont();
    const cache = new Map();
    let chosen = 0, labels = null;
    if (well > 0) {
      for (const size of LIST_SIZES) {
        const gcount = Math.ceil(topN / size), ls = [];
        let maxW = 0;
        for (let g = 0; g < gcount; g++) {
          const s = g * size + 1, e = Math.min(topN, s + size - 1);
          const lab = s === e ? String(s) : `${s}\u2013${e}`;
          ls.push(lab);
          let w = cache.get(lab);
          if (w === undefined) { qmeasure.textContent = lab; w = qmeasure.getBoundingClientRect().width; cache.set(lab, w); }
          if (w > maxW) maxW = w;
        }
        const fit = gcount * (maxW + rem) + (gcount - 1) * 0.25 * rem;
        if (fit <= well - 0.5 * rem + 0.01) { chosen = size; labels = ls; break; }
      }
    }
    curIdx = findCurIdx();
    if (!chosen) { clearGroups(); return; }
    groupSize = chosen;
    curG = curIdx >= 0 ? Math.floor(curIdx / chosen) : -1;
    if (follow && curG >= 0) activeG = curG;
    activeG = Math.max(0, Math.min(labels.length - 1, activeG));
    const key = topN + "|" + chosen;
    if (key !== groupKey || qGroups.children.length !== labels.length) {   // rebuild only when size/N changes
      qGroups.innerHTML = labels.map((lab, i) => `<button type="button" class="qgrp" role="tab" data-g="${i}" aria-selected="false" tabindex="-1">${lab}</button>`).join("");
      groupKey = key;
    }
    qGroups.hidden = false;
    updateTabs();
    if (fi >= 0 && qGroups.children[fi]) qGroups.children[fi].focus({ preventScroll: true });
  }
  function applyGroups() {                                           // group filter only (no groups = all rows); clear any nested row hiding
    if (!v7) return;
    const items = list.children;
    if (groupSize > 0) {
      const gc = Math.ceil(topN / groupSize) || 1;
      activeG = Math.max(0, Math.min(gc - 1, activeG));
    }
    for (let k = 0; k < items.length; k++) {
      const li = items[k], kids = li.querySelector(".qkids");
      if (kids) for (const n of kids.querySelectorAll("li")) n.hidden = false;
      li.hidden = groupSize > 0 ? Math.floor(k / groupSize) !== activeG : false;
    }
    updateTabs();
    updateFade();
    qnW();
  }
  /* phone open: the bottom fade mask (CSS .fade-b on #qlist) only while rows are hidden below the fold.
     Wide, closed, keyboard up, content that fits, or scrolled to the end: no fade. */
  function updateFade() {
    if (!v7 || !panel) return;
    const more = v7 && root.classList.contains("dock-bottom") && root.classList.contains("ql-open") && !panel.hidden
      && !root.classList.contains("kbup")
      && panel.scrollHeight > panel.clientHeight + 1 && panel.scrollTop + panel.clientHeight < panel.scrollHeight - 1;
    panel.classList.toggle("fade-b", more);
  }
  function moveGroup(to) {
    const bs = qGroups.children, n = bs.length;
    if (n <= 0) return;
    activeG = ((to % n) + n) % n;
    updateTabs();
    applyGroups();
    panel.scrollTop = 0;
    updateFade();
    bs[activeG].focus({ preventScroll: true });
  }

  const rows = () => [...list.querySelectorAll("a")].filter(a => !a.closest(v7 ? "li[hidden], ul[hidden]" : "ul[hidden]"));   // a folded family's rows are out of the arrow walk
  function open() {
    if (!panel.hidden) return;
    panel.hidden = false;
    if (v7) { qnW(); entrySync(); }
    btn.setAttribute("aria-expanded", "true");
    if (listDirty && cur) renderList(Q(), off(), cur);               // lazy rebuild: the closed list was left alone while Next pressed
    showList(true);
    if (v7) { layoutGroups(true); applyGroups(); fit(); }             // measure after the entry moved and the panel is visible, then show the current group
    const r = rows();
    const a = r.find(x => x.hasAttribute("aria-current")) || r[0];   // the current row, if it is not folded away inside a hidden family
    if (!a) { updateFade(); return; }
    panel.scrollTop = Math.max(0, a.offsetTop - (panel.clientHeight - a.offsetHeight) / 2);
    a.focus({ preventScroll: true });
    updateFade();
  }
  function close(back) {
    panel.classList.remove("fade-b");
    if (panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    showList(false);
    if (v7) { clearGroups(); applyGroups(); entrySync(); updateFade(); }
    if (back) btn.focus();
  }
  /* the code box comes with the list (Tony, Oct 5 clutter pass C2 / C15): html.ql-open shows it (nav.css, app.css);
     app.js puts the phone's code bar up while it is open (drill:qlist) */
  function showList(on) {
    document.documentElement.classList.toggle("ql-open", on); dispatchEvent(new CustomEvent("drill:qlist", { detail: { open: on } }));
    if (on) fit();
  }
  /* phones (bar on top, code bar at the bottom): the list starts right under the nav row, over the XP strip, and runs down to the
     code bar's top edge (its pull-tab right under the list, no dead band), inside what the VISUAL viewport shows: the keyboard can
     come up for the code box and the list stays, shorter, scrolling inside itself. Wide desktop + ui-v7: the panel runs to the
     bottom of the viewport minus 16px (free height below its top). */
  const vv = window.visualViewport, dock = $(".dock");
  function fit() {
    if (panel.hidden) return;
    if (!root.classList.contains("dock-bottom") || root.classList.contains("start")) {
      panel.style.top = "";
      panel.style.maxHeight = wideList() ? Math.max(96, Math.floor(innerHeight - panel.getBoundingClientRect().top - 16)) + "px" : "";
      updateFade();
      return;
    }
    const gap = 8, bar = panel.offsetParent ? panel.offsetParent.getBoundingClientRect().top : 0;
    const top = Math.max(nav.getBoundingClientRect().bottom, vv ? vv.offsetTop : 0) + gap;
    let bottom = vv ? vv.offsetTop + vv.height : innerHeight;
    if (dock && dock.getClientRects().length) bottom = Math.min(bottom, dock.getBoundingClientRect().top);
    bottom -= 44;                                                     // the privacy link's 44px under the list, off the code bar (its pull-tab is part of .dock)
    panel.style.top = Math.round(top - bar) + "px";
    panel.style.maxHeight = Math.max(96, Math.floor(bottom - top)) + "px";
    root.style.setProperty("--ql-bottom", Math.round(panel.getBoundingClientRect().bottom) + "px");   // the privacy link sits under the list (index.html, G3)
    updateFade();
  }
  const refit = () => requestAnimationFrame(() => {                  // after app.js has moved the code bar onto the keyboard (layoutDock, --kb-bottom)
    if (v7) { if (!panel.hidden) qnW(); entrySync(); }
    fit();
    if (v7 && !panel.hidden) { layoutGroups(); applyGroups(); fit(); }
    updateFade();
  });
  if (vv) for (const ev of ["resize", "scroll"]) vv.addEventListener(ev, refit);
  addEventListener("resize", refit);
  panel.addEventListener("scroll", updateFade, { passive: true });
  function say(t) { const sr = $("#sr"); if (!sr) return; sr.textContent = ""; setTimeout(() => { sr.textContent = t; }, 30); }
// == §go ==
  /* a press that cannot move says why (app.js drill:note: a toast under Next); never a silent return (T16) */
  const note = text => { dispatchEvent(new CustomEvent("drill:note", { detail: { text } })); say(text); };
  function go(d) {
    const st = Q();
    let e = null;
    if (d < 0) { const b = hop(st, -1); if (b < 0) { note("Say hi to your first question, again."); return; } st.at = b; e = st.hist[b]; save(); }
    else {
      const n = upNext(); if (!n) { note("No more questions, no more eggs."); return; }
      e = n.e;
      if (n.step != null) { st.at = n.step; save(); } else press(st, e);   // reserve the queue slot on the press, not on the async load commit
    }
    close(false);
    use(e);
    const h = location.hash.slice(1), back = e.c === cur && h !== cur && codes.includes(h);   // back to the question still on screen while the next one loads: app.js drops that load
    if (e.c === cur && !back) {                                      // already on screen: a one-question list, the same code, a new showing (commit() already made it)
      update(cur); note("This is the only question here.");
      return;
    }
    if (location.hash === "#" + e.c) dispatchEvent(new HashChangeEvent("hashchange"));   // the hash is already there (that load failed or never ran): no event would come, so ask again
    else location.hash = e.c;                                        // app.js: hashchange -> load(c)
    if (back) update(cur);
    else if (hop(st, -1) >= 0) prev.disabled = false;                // the slot is taken on the press, so Prev works at once, not only after the load
    say(titleOf(off().get(e.c)) || e.c);
  }

  btn.addEventListener("click", () => { if (panel.hidden) open(); else close(false); });
  document.getElementById("entry")?.addEventListener("submit", () => close(false));   // a code typed in the list's box: you picked, the list goes
  if (v7) {
    qGroups.addEventListener("click", e => {                          // group tab: shows that group, keeps focus, stays open at the top
      const b = e.target.closest(".qgrp"); if (!b || groupSize <= 0) return;
      activeG = +b.dataset.g || 0;
      applyGroups();
      panel.scrollTop = 0;
      updateFade();
      b.focus({ preventScroll: true });
    });
  }
  btn.addEventListener("keydown", e => { if (e.key === "ArrowDown") { e.preventDefault(); open(); } });
  prev.addEventListener("click", () => go(-1));
  mix.addEventListener("click", () => { const st = Q(); st.mix = !st.mix; save(); update(cur); });   // the student switches the order (Tony #3)
  skip.addEventListener("click", () => { skipAhead(Q()); save(); go(1); });                           // strong starters: a tier up, and on
  const goNext = () => go(1);                                        // the ONE Next action: the bar's button and the cue Next in the card (app.js nextBtn, ui-v7) both run it
  next.addEventListener("click", goNext);
  window.stemNavNext = goNext;
// == §mock ==
  /* MOCK_NIGHTS_ON false: a mock a night started (its key stored) is done; a ?mock=1 mock (no key) goes on */
  function endNightMock() {
    let k = null; try { k = localStorage.getItem(MOCK_NIGHT); } catch { return; }
    if (!k) return;
    const st = Q(); if (st.mock && !st.mock.done) { st.mock.done = true; save(); }
    try { localStorage.removeItem(MOCK_NIGHT); } catch { /* blocked */ }
  }
  /* the night-before mock (W103b): the front bank's exam-order list (shuffle.mjs mockList), from its first question */
  let reload = null;                                                 // one same-code reload asked of app.js (stemMock.again)
  function startMock() {
    if (mockNightKey) { try { localStorage.setItem(MOCK_NIGHT, mockNightKey); } catch { /* blocked: no guard */ } mockNightKey = null; }
    const st = Q(), o = off();
    st.mock = mockNew(mockList(pool().map(c => ({ code: c, ...o.get(c) })), st.salt));
    st.hist = st.hist.slice(0, st.at + 1); save();                   // Next plays the mock, not the history ahead
    if (st.mock.list[0] && st.mock.list[0] === cur) {                // already on X3 Q1: a fresh showing of it in place (go(1) would say "only question")
      const n = upNext(); use(n.e); pending = n.e; shown(cur, true);
      reload = cur; dispatchEvent(new HashChangeEvent("hashchange")); return;   // app.js fromHash reloads it (stemMock.again) in its fresh round
    }
    go(1);
  }
  list.addEventListener("click", e => {
    const b = e.target.closest(".qchev");
    if (b) {                                                         // a chevron folds its node in place (no re-render: scroll and focus stay)
      const li = b.closest("li"), on = b.getAttribute("aria-expanded") !== "true";
      fold.set(b.dataset.k, on); b.setAttribute("aria-expanded", String(on)); li.classList.toggle("open", on); li.querySelector(":scope > ul").hidden = !on;
      return;
    }
    if (e.target.closest("a")) close(true);
  });   // the link itself navigates (#CODE)
  panel.addEventListener("keydown", e => {
    if (e.target.closest?.("#entry") && (e.key !== "Escape" || e.defaultPrevented)) return;   // the code box owns its keys; a handled Escape stays there
    if (v7 && e.target.closest?.(".qgrps") && groupSize > 0 && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
      const bs = qGroups.children, n = bs.length;                     // tabs: arrows move between groups (wrap); Home/End first/last
      if (!n) return;
      const t = e.target.closest?.(".qgrp");
      const base = t ? Math.max(0, Math.min(n - 1, +t.dataset.g || 0)) : activeG;
      let to;
      if (e.key === "ArrowLeft") to = base - 1;
      else if (e.key === "ArrowRight") to = base + 1;
      else if (e.key === "Home") to = 0;
      else to = n - 1;
      e.preventDefault();
      moveGroup(to);
      return;
    }
    if (e.key !== "Escape" && e.target.closest?.(".qgrps")) return;   // other keys on tabs do nothing here
    const r = rows(), i = r.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: r.length - 1 }[e.key];
    if (e.key === "Escape") { e.preventDefault(); close(true); }
    else if (to !== undefined && r.length) { e.preventDefault(); r[Math.max(0, Math.min(r.length - 1, to))].focus(); }
  });
  /* an outside tap closes it: the list floats over the page (Tony, Oct 6), so closing moves nothing under the pointer.
     Taps on its own bar row (the button, the code box) keep it open. Also: the button, Escape, a pick, Prev/Next. */
  document.addEventListener("pointerdown", e => {
    if (panel.hidden || e.target.closest("#qlist, #qlistBtn, #entry, .code-sug, #privacy")) return;   // #privacy: phones show it with the list (index.html, G3)
    close(false);
  });
  /* re-rank after every answer (D62): only the FIRST graded pick of a showing moves the queue; a retry is logged (shuffle.mjs) */
  addEventListener("drill:answer", e => {
    const d = e.detail || {};
    if (!d.code || d.code !== cur || !off()) return;
    const st = Q(), first = qAnswer(st, d.code, !!d.right, { spam: typeof d.ms === "number" && d.ms < SPAM_MS });   // a guess in under 2 s: logged, no weight
    mockAnswer(st.mock, d.code, !!d.right);
    if (first && noob()) rampAnswer(st, d.code, !!d.right, tierOf);   // the ramp's gate counts first picks only
    if (first) fams();
    if (front()) try { localStorage.setItem("stem-noob-" + bank().code, "1"); } catch { /* blocked */ }
    save();
  });
  addEventListener("drill:problem", e => { const c = e.detail && e.detail.code; if (c && all().includes(c)) shown(c);
    if (!MOCK_NIGHTS_ON && !wantMock && off() && front()) endNightMock();   // nights off: a night mock left running ends here (normal tries from this question)
    update(c);
    if (wantMock && front()) { wantMock = false; setTimeout(startMock); } });   // ?mock=1 or the night: once the first question has opened, so app.js's first load never overwrites the mock's hash
  addEventListener("drill:stay", e => {                              // app.js dropped a load: the open question stays, so the queue stands on it again
    const c = e.detail && e.detail.code, st = Q(), h = st.hist[st.at], b = hop(st, -1);
    if (c && all().includes(c) && !(h && h.c === c) && b >= 0 && st.hist[b].c === c) { pending = null; st.at = b; save(); use(st.hist[b]); }
    if (c) update(c);
  });
  addEventListener("drill:fail", e => { const r = inflight.get(e.detail?.code), st = Q(); if (r && r.st === st) failed(r); });   // load failed
  addEventListener("drill:marks", () => { if (!nav.hidden) update(cur); });   // offline.js: a mark changed (the list ticks)
  addEventListener("drill:bank", () => update(cur));                         // a bank opened or left (app.js)
  const s = window.__drill && window.__drill.state;                   // a problem loaded before this module ran
  if (s) { if (all().includes(s.code)) shown(s.code); update(s.code); }
  window.stemMock = { on: () => !!cur && mockOn(Q().mock, cur), state: () => Q().mock || null, again: c => { const y = reload === c; reload = null; return y; } };   // app.js / peek.js / repair.js: the mock phase holds the hints
  window.stemQueue = { item: () => { const st = Q(); return st.hist[st.at] || null; }, state: () => Q(), mode: () => noob() ? "noob" : "mix" };   // tests + the Redeem chip later
}
