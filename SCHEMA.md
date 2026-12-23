# SCHEMA: problems.json (the one file)

> **Render standard = the OpenUI Lang plan.** Runbook: brain `projects/calc/_files/sprint-render-v2/SPRINT.md` (plan: `projects/calc/topics/openui-render-arch-plan-2026-10-18.md`). No new view/widget format.

Everything lives in **one file: `problems.json`**. It holds every problem, answer, wrong answer and hint.
This document is the only schema. The JSON Schemas below are machine-read by the tests (`tests/schemas.mjs` pulls the fenced block after each `<!-- schema: ... -->` marker), so edit them here and nowhere else.

How the file is used:
- **Server** (`serve.py`): reads `problems.json` next to it (or the path given as its 2nd argument). Edit or replace the file and the next request sees it (no restart). The browser never gets the file: `GET /p/<CODE>.json` returns only the public part (`code`, `type`, `var`, `body`, `choices`), and `POST /check` grades on the server.
- **Upload** (the page's upload button, or the picker when the server is down): pick a `problems.json` and every problem in it is loaded at once. Grading then runs in the browser from that file.

Validate before every commit:

```
cd tests && npm install && npm test
```

## File shape

```json
{
  "v": 1,
  "problems": [
    { "code": "CALC1_T6B", "type": "num", "body": [ ... ], "answer": "12", "wrong": [ ... ], "nudge": "QUACK. ..." },
    { "code": "CALC1_X2P", "type": "mc",  "body": [ ... ], "choices": [ ... ], "correct": "b", "wrong": [ ... ] }
  ]
}
```

A bank file may add a `"bank"` flag (optional): the bank's id, `BANK_` + 3–6 of `A-Z0-9`, e.g. `"bank": "BANK_BEAR"`. A file that uses only the built-in code prefixes never needs it. A file that contains any custom-prefix code must carry a valid flag whose name matches that prefix (see Codes). A hosted bank's id is its file name (`banks/BANK_XXX.json`); an uploaded bank's id is this field, and the upload's file name is never read.

A bank file may add a `"profile"` (optional): `subject` (physics.mechanics | physics.em | discrete | cs), `audience` (one sentence:
who the students are; it replaces the default Fresno physics line in Cluck's prompts), `format` (`math` (default: the LaTeX reply
rules) | `prose`: no equations, so words stay plain sentences and a key term or the answer is **bold**; serve.py appends the override
to Cluck's per-bank block), `skill_domains` (["algebra"]), `kits` (visual kits that fit: author/kits/). No profile = today's behavior.

A bank file may add a `"burst_gap_s"` (optional, top level next to `profile`): a number, 60 to 600, the minimum seconds between two full-screen reward bursts in that bank (sugar mode; a level up always bursts). Absent = 15 s, today's behavior. Anything else (a string, a number outside 60-600) is ignored as if absent. Dead-easy items (`saccharine.dead`) never burst and never touch the gap. serve.py sends it in `GET /b/<code>.json` only when set; app.js passes it to `Rewards.gap()`.

Keep problems in any order: the page shuffles the list per browser (design/NAV.md), so file order is never shown. Codes must be unique (tests enforce it).

## Version table
`v` is the file's schema version: `1` (the oldest) or a date as an 8-digit integer, `yyyymmdd` (e.g. `20261022`). Bigger = newer; no `v` counts as `1`.
Each dated version is one row: what it requires, the check that proves it, and the sunset for banks older than it. Before the sunset an
older bank still loads, with a banner on its question list: "BANK_X must be updated by 2026-11-05". From the sunset (Pacific date) it does
not load, and opening it shows that same line instead (serve.py `bank_notice`, `today`; app.js; codes.mjs `bankNotice`). `STEM_TODAY=yyyy-mm-dd` pins that clock; tests/run-all.sh pins 2026-10-23 so the v:1 test banks survive the sunset. problems.json is
not a bank and is never dropped. To move a bank up, follow design/BANK-MIGRATION.md. Never change a row; fix a mistake with a new row.

| `v` | Requires | Check | Sunset for older banks |
|---|---|---|---|
| `20261022` | `form` on every `num` item and every `num` part (and the slip gate, design/HANDOFF-slips-v2.md rule 7) | `python3 tools/slips.py --strict` | `2026-11-05` |
| `20261118` | `ask` on every problem: `body` = the situation only, `ask` = the question only (no bunching either way). Checker-only for now: `serve.CUTOFF` / `SUNSET` stay on the `20261022` row, so no bank is dropped or bannered for this row. | `python3 tools/bank_tools/bankcheck.py` (B-ASK) | none yet |
| `20261119` | a human `title` on every problem: 2 to 6 words, `$math$` allowed, not a slug (see the `title` row). Older banks only warn (stderr), so no deploy goes red for them. | `node tools/bank_tools/schema-check.mjs` | none yet |
| `20261123` | a `starter` on every problem (see the `starter` row): the one chip Cluck shows before the first try. Older banks only warn (stderr), so no deploy goes red for them. | `node tools/bank_tools/schema-check.mjs` | none yet |
| `20261207` | the `twin` key on every problem, `twin_topic` on every twin, at most 3 twins per template, no two linked-less mc items with the same key (see "Twins"). Older banks are unchanged. | `python3 tools/bank_tools/bankcheck.py` (B-TWIN), `node tools/bank_tools/schema-check.mjs` | none yet |
| `20261222` | every wrong tap has its own reason: wrong mc choices (including pick all) have a non-empty `wrong[].hint`; wrong repair options and `why` chips have a `miss` line; no filler or copied line in one group (see "Reasons for wrong taps"). Older banks are unchanged. | `node tools/bank_tools/schema-check.mjs` | none yet |

## Content rule (Tony, standing)
- MINIMAL. Textbook language. State the givens and the ask, nothing else.
- No table unless the data is a table (e.g. a limit table of x vs f(x)). Givens go in the sentence.
- No bold/emphasis, no chatty lead-ins, no restating what the figure shows.
- Units in the ask: "Find the stretch of the spring, in $\\text{m}$."

## Codes
- Format is `PREFIX_SUFFIX` (underscore: it joins words, so one double-tap on a phone selects the whole code; the page still accepts `-` or a space and normalizes to `_`). Built-in prefixes: `CALC1` (calculus), `PHYS` (physics), `CSCI26` (discrete math), `PSY` (psychology). They work in every file, flagged or not.
- **Custom prefixes:** 3–6 of `A-Z0-9`, starting with a letter, never a built-in and never a reserved word (`BANK`, `DIET`, `SUGAR`, `ADMIN`, `UNADMIN`: the code box eats the last four, `BANK` is the bank id). A custom prefix **equals the bank flag minus `BANK_`**: `BEAR_QAA` belongs to `"bank": "BANK_BEAR"`. A code alone therefore names its bank, so a shared link on a device without it says `BEAR_QAA needs BANK_BEAR`. A file with custom-prefix codes and no valid flag (or a flag that names another prefix) loads without those codes and says why; its built-in-prefix codes still load. One custom prefix per bank (built-ins may be mixed in).
- The suffix is 3 characters, A–Z and 0–9 (the page accepts 3–6). Don't use O/0 or I/1 (an authoring rule, the page does not refuse them).
- **A suffix must be unique across the four built-in prefixes** (the tests enforce this), and unique within a custom prefix.
- The lengths and word lists live in one place, `codes.mjs`; the patterns below are generated from it and a test keeps them equal.

## One problem
| key | for | meaning | served to the browser |
|---|---|---|---|
| `code` | all | `CALC1_K4M` | yes |
| `title` | all, required from `v` 20261119 | a HUMAN title, 2 to 6 words (≤ 60 chars), `$math$` allowed, never the answer, never a slug, and NO author code anywhere in it (exam / question / homework / chapter tags such as `X3`, `Q4`, `Q1(a)`, `HW11 #8`, `Ch7`: a student does not know them; `titleCodes` in `titles.mjs`). An Exam 4 title may instead start with the student-facing exam-question prefix `Q1 · ` (Q + the real question number 1–99, space, U+00B7, space): it is kept on the card and is not an author code, the rules then read the rest, and the 60-char cap is the whole title string, prefix included; `schema-check.mjs` strips it first, and no other shape (`Q01`, `q1`, `Q1:`, `Q1 -`) is the prefix. The app drops a `CODE: label` prefix when it shows an old title, and shows no title when a code is left. The card shows it big; the question list shows it as plain text. Good: `Rectangle: $I_x, I_y, I_z$`, `Ferris wheel: halfway point`, `Spring stretch under load`, `Q1 · First law: internal energy change`. Bad (slugs): `X3 Q4 twin rectangle Ix Iy Iz`, `ch7_card_1`, `Ch7 card 1`, `Title`, `Q4`. No title, or a slug-like one, shows NO big title (client/pure_logic_modules/titles.mjs `isSlugTitle`); the list then uses the first sentence of the question | yes |
| `starter` | all but parts, required from `v` 20261123 | ONE chip text shown in the Cluck box before the student's first try: a question in the student's voice, specific to THIS item, 3 to 9 words (≤ 60 chars). Good: `Why does the torque use sin here?`. Never a number from the answer, a choice letter or value (`(b)`, `choice b`), the answer, or a formula that solves it (schema-check.mjs fails a leak). Tapping it sends the text as a chat question with `starter: true`; the server answers live and does NOT count it against CHAT_TURNS (serve.py `note-chat`), only when it is the first chat turn and no try is recorded. Not on `parts` | yes |
| `tag` | all, optional | the physics idea the item drills, one of `momentum`, `energy`, `forces`, `signs`, `circular`, `rotation`, `units`: pops pick their lines by it (Tony #29.4). Not `topic`, which names the bank `topics` entry whose `tol` the item inherits | yes |
| `type` | all | `num` one value · `expr` a function of `var` · `text` a word/phrase/code typed exactly · `mc` pick one choice · `multi` 2–4 answer boxes, each graded on its own · `proof` a free-written answer (a definition, a proof), graded by Cluck against a reference (see "Proof items") | yes |
| `body` | all | array of blocks, stacked top to bottom in any order and repeatable | yes |
| `how` | `text`, `multi` (required); others optional | **how to type the answer**, shown right above the answer box: "Type TRUE or FALSE.", "Two decimals, in the order asked.", "Type the condition, like `if (x && y)`." | yes |
| `var` | `expr` | defaults to `x`. For physics, use `t`. | yes |
| `choices` | `mc` | 2–8 `{ "id": "a", "md": "$9$", "lock"?: true }`. Up to 7 are shown (A–G, keys 1–7). `lock` pins a choice to its slot ("none of these", DNE). | yes |
| `shuffle` | `mc` | default `true`: choices are shuffled once per browser (same order on every reload; locked ones stay put). `false`: authored order (rarely wanted: leave it out; a converted problem never sets it just to keep its order). | yes |
| `choice_style` | `mc`, optional | `"text"` (default) or `"math"`: how the single-choice tiles look (MCX-1). `text` = a bento grid of EQUAL tiles (2 columns, 1 on a phone when a choice would wrap to 3+ lines), words left-aligned, a short last row centred, the dim letter in its own column at the words' size. `math` = the bento: tiles side by side where every option fits, content centred, the letter top-left. Pick `math` when most choices are KaTeX formulas (`tools/bank_tools/mc_style.py` classifies: more than half of the choices hold `$`), else leave it out or `text`. Pick-all (`pick: "all"`) takes the same field and the same two looks (MCX-4, Tony Nov 28); its square tick box sits in the right column. A pick-all item of sentences with a number or two inside (CSCI26_A8F) is set `text` by hand even though most choices hold `$`. Public (the browser needs it), carries no key. | yes |
| `parts` | `multi` | the boxes, in order: `{ "label"?: "A", "prompt"?: "...", "type": "num" \| "expr" \| "text", "answer", "accept"?, "tol"?, "points"?, "var"?, "wrong"?, "unit"? }`. Labels default to A, B, C, D. `prompt` is the sub-question for that box (next row). 2–4 boxes. A part may instead be `"type": "mc"` with the mc fields (`choices`, `correct`, `wrong`, `shuffle`, `pick`, `miss`, `fix`; `how` on pick all only), the same rules as a top-level `mc`; a multi with an mc part may have up to 26 parts, since each part is loaded as its own mc question (code + A, B, C..., `unfold`). | label + prompt + type only |
| `parts[].prompt` | `multi`, optional | the sub-question for that box: `md` string or array of lines, same format as a `text` block (markdown, `$..$` KaTeX). The page shows it as **a)**, **b)**, **c)**, **d)** with its own box beside it (phone: box under it), each box with its own submit arrow. Put the shared givens in `body` and each question in its part's `prompt`. A part without a `prompt` is just its "a)" and its box. Keep `how` for typing instructions, not questions. | yes |
| `answer` | `num`, `expr`, `text` | `num`/`expr`: math.js string, or exactly `"dne"`. `text`: the exact answer text. | **no** |
| `accept` | `text` | other spellings that also count (`["T", "true"]`) | **no** |
| `points` | `expr` | at least 3 sample values of `var`, inside the domain | **no** |
| `tol` | `num`, `expr` | relative tolerance: right when \|typed − answer\| ≤ tol × \|answer\|. Child over parent (WebAssign-style): this question's `tol` > its topic's `tol` (the question's `topic` names an entry of the bank's top-level `topics`: `{"kin": {"tol": 0.01, "tol_why": "..."}}`) > the bank's `tol` (top level, next to `v`) > `0.02` for `num` (WebAssign's default) / `1e-6` for `expr` and a hard-mode fix box. A zero answer is absolute: \|typed\| ≤ 1e-9. Right to 3 s.f. still counts. `wrong` matches and repeats use the question's `tol` or `1e-6`. Slips use their own window, `SLIP_WIN` (slips.py / slips.mjs: within 0.5% of the slip or equal at 3 s.f.; Tony D2), never the grading tol. | **no** |
| `tol_why` | with `tol` (question or bank) | one line: why this window fits the question and the topic quizzed ("counting: an off-by-one is the error"). `python3 tools/tol.py --write` writes `tol: 1e-4` with its own line on a definitive key (the wiggle test: g 9.8/9.81, π 3.14/3.1416, each decimal datum ±1 in its last digit leave the key unchanged; integers and fractions are exact, the 5 in 5! is 5). A form that is not definitive and has no author `tol` at any level gets the nested-wiggle tol with `tol_src: "auto"`: every student rounding profile (each rounding site kept or at 3 s.f., g 9.8/9.81, π 3.14/3.1416, the final at 3 or 4 s.f.) gives E, the worst miss 3 s.f. does not already pass; tol = min(cap, max(0.5%, 1.25 E)), cap = min(2%, half the gap to the nearest one-change slip). An author `tol` at question, topic or bank level beats auto. `tools/tol.py` and `tools/slips.py` warn (never fail) on a bank with num units and no `tol` at any level, and on an integer key with integer-only inputs and no `tol`; tol.py also warns CAP, CANCEL, NONLINEAR, FALLBACK and SF2 (a 2 s.f. student misses the tol: report only). Every warning prints and appends one JSONL line `{ts, bank, item, kind, tol, E, E2, top_site, note}` to `--log PATH` (tol.py default: brain `projects/calc/_files/tol-warnings.jsonl` when that dir exists, else `./tol-warnings.jsonl`; `--no-log` prints only; slips.py logs only with `--log`). Why a rule at all: the old window `tol*max(1,|answer|)` was absolute below 1, so 0 was right for 0.00624. | **no** |
| `correct` | `mc` | id of the right choice (`pick: "all"`: a list of 1+ ids; with `grid`: 0+ ids, `[]` = none of the rows) | **no** |
| `grid` | `mc` with `pick: "all"`, optional | `true` = a quiz grid (design/CHOOSE-ALL.md §2b, e.g. rows "Good base case" / "Good inductive step"): any set may be the key, the empty set and every row included; 2 rows are fine; tries are TWO (not the 2-choice ONE); the repair answer step offers one chip per set. Off = the usual choose-all rules | yes |
| `wrong` | all but `multi` (required for `mc`; `multi` puts them in each part) | known wrong answers, each with an error type and Cluck's hint (below) | **no** |
| `nudge` | all but `mc` | Cluck's hint for a wrong answer that matches nothing in `wrong` | **no** |
| `noob` | all, optional | `{ "tier": 1 \| 2 \| 3 }`: the noob ramp's author tier (see "Repair ladder, noob tier, welcome, twins") | yes |
| `welcome` | all, optional | `true` on the bank's one welcome Q1 | yes |
| `unit` | `num`, a `num` part of a `multi`; optional | the answer's unit, KaTeX-safe text, at most 16 characters: `"m/s^2"`, `"10^4 kg·m^2/s"`, `"°C"`, `"%"`; `""` = unitless. Tony, Oct 29: "every answer shall show the units". Schema only for now (the display is W132); not on `expr`, `text`, `mc` or their parts | not yet (no display) |
| `twist` | all, optional | `true` = a twist of a real exam question; the app shows a Twist chip in the question header, and the first twist on a device a one-time toast (todo 133, W133). Not on a part | yes, only as `true` |
| `twin` | all; optional before `v` 20261207, required (the key must be present) from it | `"a"` (same question, new numbers) or `"b"` (the twisted one): a twin of `parent_template`. `null` = not a twin (a template, or a lone item). Never `"tpl"`. See "Twins" | yes |
| `parent_template` | with `twin` | the code of the twin's template item, in the same bank. See "Twins" | yes |
| `twin_topic` | on every twin from `v` 20261207 | plain text, 1 to 40 chars: WHAT differs in this twin, e.g. `"New scenario"`. Twins of one kind (`a` or `b`) in one family share the same text. See "Twins" | yes |
| `exam_q` | all, optional | integer 1–20: the item's Practice Exam position. A non-twin item with `exam_q` counts as that position's template (shuffle.mjs `isTpl`, the night-before mock, families met) even when its title says twin or twist | yes |
| `proof` | `proof` (required) | the key of a proof item: `reference`, `keys`, `hint` (see "Proof items") | **no** |
| `repair` | all, optional | the repair ladder `{ steps, alt? }`, served by `GET /repair/<code>` after a recorded wrong try (`alt` only after a twin miss) | **no** |
| `vary` | `mc`, optional | 1-3 alternate number sets for a redo: `[{ body, choices, wrong?, saccharine? }]`. Each set is the item's `body` and `choices` with new givens (same choice ids; `correct` stays the item's), its own `wrong` hints and `saccharine` `{ key, tip?, slip? }`. Built by the brain bank builder (BANK_P3X, `vary_p3x.py`); the server does not read it yet. It holds keys (`wrong`, `saccharine.key`), so it is never in `PUBLIC` | **no** |

**Never put the answer in `body`, a graph's `alt`, `title`, `how`, a part's `prompt`, a choice's text beyond the choice itself, or a hint.**

## Converting a worksheet (rules)
- **One number** → `num`. **A formula** → `expr`.
- **A fixed set of options** → `mc` with exactly those options, no filler:
  - TRUE / FALSE → **2 choices**. T / F / MAYBE → **3 choices**. MODUS PONENS / MODUS TOLLENS / NEITHER → 3. Four named options → 4. Five or more → 5–8.
  - Only 2 choices means only ONE try (see Grading), so keep a third choice only if it names a real error.
  - Every non-correct choice still needs its `wrong` entry (error + hint).
- **A typed answer that can be made binary** (like the gate-chain XOR question: "which if statement...", "greater than .5?") **becomes a 2-choice `mc`**, not a `num`/`text`. Word the question so the two choices are the two live answers, and give the wrong one an error type + hint.
- **A free word, phrase, symbol or code line** (□¬P, `if (!a || b)`) → `text`, with `how` saying exactly what to type and in what form (symbols: say how to type them on a keyboard, e.g. "Type `[]` for □, `<>` for ◇, `~` for ¬", and list those spellings in `accept`).
- **Several answers to one question** ("write both, in that order") → one `multi` problem, one part per blank, in the worksheet's order. Never split it into separate problems. Put the shared givens in `body` and each blank's question in that part's `prompt` (a, b, c...); `how` stays for typing instructions. Each part picks its own type. A part that is a choice (`mc`, `pick: "all"` too) is loaded as its own `mc` question in the multi's place: code + `A`, `B`, `C`... (so the multi's code suffix must be 5 characters or fewer), the shared `body` then the part's `prompt` (codes.mjs / serve.py `unfold`). An uploaded `multi` part with no typed `answer` is skipped ("Loaded N, skipped M").
- Prove mode `fix.how` is the fix box's **placeholder**: 20 characters at most, abbreviations fine ("≥4 sigfigs, no unit", "in x, * ^, no unit", "up / same / down"). It must fit the box on a 375px phone.
- A worksheet's strict **form** rule (".2", not "0.2") → a `text` part, with the form in `how`. `num` accepts every equal value.
- Keep the worksheet's wording. Put the needed rule lines (fuzzy NOT/AND/OR, what □ means) in the body of the problems that need them.

## Grading (server `POST /check`, or in the browser for an uploaded file)
- **Tries by choice count** (Tony, locked): a 2-choice `mc` gets **ONE** try (one wrong answer locks it); an `mc` with 3 or more shown choices gets **TWO**; `num`/`expr`/`text` get TWO; a `multi` gets TWO **per part**; a `proof` gets **THREE** Checks (Tony, Oct 27); a `grid` choose-all gets TWO even with 2 rows (its 2 rows make 4 answers). There is no separate T/F type: TRUE/FALSE is a 2-choice `mc`. `serve.py` `max_tries()` and `app.js` `maxTries()` are the same rule (tests pin both). A repeat of the same wrong answer, or text that can't be read, does not count.
- `mc`: the answer is the choice id. `num`/`expr`: the typed value must equal `answer` within `tol` **or to 3 significant figures** (Tony, Oct 3; the prompt asks for at least 4. $15.59$ counts for $9\sqrt3$; `expr`: at every point in `points`); `dne` matches only `"dne"` / "does not exist".
- `text`: compared after lower-casing and removing all spaces, against `answer` and every `accept` entry. So `if(!a||b)` = `if (!a || b)`, `modus tollens` = `MODUS TOLLENS`.
- `multi`: **each part is graded alone.** `POST /check` takes `{ code, part: i, answer }` (`i` = 0 for a, 1 for b...) and the reply carries `part: i`. Each part has its own tries (the `num`/`expr`/`text` rule: TWO), its own repeat check and its own lockout, keyed by (browser, code, part): a part locks by itself when its tries run out and never locks the others. The old whole-set body `{ parts: [...] }` is not accepted (`invalid`). Every box has its own inline submit arrow, off while that box is empty; Enter in a box submits that box. A right part turns green and read-only; a wrong part shows the hint of the first of *its own* `wrong` entries it matched, else the problem `nudge`, else the default nudge. The problem is finished when every part is right or locked, and counts as correct only if every part is right.
- A wrong answer gets the hint of the first `wrong` entry it matches (`re` entries first, then `match`), else `nudge`, else a default nudge.
- Reply: `{ "verdict": "correct" | "wrong" | "invalid" | "locked", "triesLeft": 1, "gen": 7, "error"?: "sign", "hint"?: "QUACK. ...", "families"?: ["op-swap", "sign"] }`. `families` is on a `correct` reply only: the item's distractor error families, sorted, no choice map (J6 trap_beaten; on device, never sent on to analytics). The answer is never sent, with ONE exception (T19, Tony Oct 12): in SUGAR mode only, the reply that shuts a question out of tries (and any later `locked` reply, and `/state` for it) carries `correct` (mc: the right id, pick all: the ids, num: the value to 4 figures, text/expr: the authored answer; a multi: that part's). Never before lockout, never in diet (serve.py `answer_of`, `dispatch`; app.js `gradeLocal` for an upload). The page shows it as the green right row / an "Answer" line, and a revealed question pays 0 XP and stays a miss. Also sugar only: a pick-all `wrong` reply whose ticks are all right carries `kept` (the ticked ids, sorted; never an unticked one, never alongside a false tick), so the page can keep those rows (design/CHOOSE-ALL.md §4).
- `GET /state/<CODE>` (same cookie): `{ "wrong": 1, "done": false, "gen": 7 }`. Tries live in `tries.json` and survive a restart; `gen` lets the page tell a hand reset from a lost file (design/DONE.md).
- Shuffle: the server seeds it from the browser's cookie + the code; an uploaded file seeds it from a random id kept in this browser. Letters A–G follow the shown order; the answer sent is always the choice id.

## Proof items (W107, Tony Oct 27)
A `proof` item is a free-write box graded by Cluck against `reference` (Tony, Nov 8: no fixed base / assume / prove rows; made for psych flashcards: write the answer to a term or definition prompt, graded on meaning, casual, not wording; a written proof works the same). The page shows one tall text box (Enter is a new line) and Check; after a Check, ONE verdict chip under the box (`correct` / `partly there` / `not yet`) and Cluck's one hint line.

```json
{ "code": "PSY8_SCHEMA", "type": "proof", "body": [ { "type": "text", "md": "What is a **schema**?" } ], "how": "Say it in your own words.",
  "proof": { "reference": "A schema is a mental frame of what we know about a thing. It helps us sort new facts.",
             "keys": ["mental frame"], "hint": "QUACK. What does your mind use to sort new facts?" } }
```

- Grading is **casual**: `POST /check {code, answer}` sends the answer to Cluck's grader (`serve.py` `proof_grade` / `proof_judge`: ONE JSON-schema call, OpenRouter with zero data retention, the answer fenced in a random tag, e-mail / phone shapes blanked, outside the tries lock). It returns `correct`, `partial` or `wrong` plus a hint; meaning counts, wording, form and notation never do. `correct` = right; `partial` and `wrong` both spend a try.
- Optional item flag `"grade": "lenient"` (server only): extra-credit tone. The grader awards `correct` for genuine engagement that uses at least one course concept roughly right, `partial` for on-topic with no real concept, `wrong` only for off-topic or empty; wording, grammar, length and missed `must` ideas never fail it (a missed idea only shapes the hint). No flag = the default grading above.
- Optional `must` (in `proof`, 3-4 short ideas, server only): grading uses them instead of judging the whole against the reference: `correct` if all are hit, `partial` if some, `wrong` if none; the hint is for the first one missed and is swapped for the authored one if it states a `must` text verbatim. Optional `len: { "sentences": [5, 6] }` (on the item, public, SOFT): the page counts sentences under the box and shows a gentle note when outside the range, Check still works, and the grader is told the target but never fails on length alone.
- Reply: `{ verdict, grade, triesLeft, gen, hint? }`. `verdict` is `correct` or `wrong` (a `partial` is a `wrong` verdict with `grade: "partial"`, so tries work as for every item). `hint` is the grader's line, unless it leaks one of `keys`, trips the leak guard, or reads above Flesch-Kincaid grade 5 (the words after the `QUACK.` tag): then the item's own `hint`, else a plain default. The same answer again (spaces and case aside) is a `repeat`: no try, no call. `busy` (with `why`: `off` no key, `hourly` the shared Cluck cap, `upstream` / `budget` a failure with its `inc` code) never uses a try. Sugar lockout carries `correct` = the reference (T19); diet never does.
- Proof items never serve an authored repair ladder (answers would leak; Tony Nov 6): `GET /repair/<code>` is 404 for them and `has_repair` is never set.
- **Generated ladder** (`STEM_PROOF_LADDER=1`, off by default): on a miss, the SAME grader call also writes 2-4 fill-in steps from THIS student's answer (`serve.py` `PROOF_LADDER_SCHEMA`, `proof_ladder_ok`). The reply gains `repair: { gen: true, att, steps: [{ id, label, kind, ask, var, opts }] }` (`att` = the wrong-try count; no `ok` ever). Step kinds are `num` (a number), `expr` (an expression in `var`, one of n, k, m, graded at three points) and `pick` (2-4 `opts`, one option id). Each step is checked before it ships and dropped if bad (an `expr` answer must also match a side of an `=` in the reference proof); fewer than 2 survivors = no ladder. The expected answers are kept server-side for **1 hour** (Upstash `stem:pl:<sid hash>:<code>:<att>`, an in-process dict without KV), one set per miss. `POST /repair/<code>/check {value, step, att}` answers `{ ok }` only (404 `expired` when the keys are gone or are not this browser's; 400 invalid; not a try). Any LLM, parse or store failure = Cluck's message alone. The app (`genLadder`) mounts the steps with no GET.
- `reference`, `keys` and `hint` never leave the server. The answer text never goes in a log or incident line; telemetry's owner-device `typed` field is null for a proof. An uploaded file cannot grade a proof on the device (`busy`, `why: "upload"`).
- Authoring: every student-facing line (the reference, the hint) reads at Flesch-Kincaid grade 5 or below (Tony: grade 2 to 5; `serve.fk_grade`). Every item ships a full reference that a second pass has checked (sympy for any algebra).

## Wrong answers and hints
Author in this order:
1. **Vet the choices first.** Write the correct answer. Build each MC distractor (and each known freeform wrong answer) from a named error type. No filler distractors: if you can't name the mistake, replace the choice (or use fewer choices).
2. **Then write one hint per wrong answer** in Cluck's voice: starts `QUACK.`, one pointed question or action that names the error, never the answer, about 25 words max.

`wrong` entry: `{ "choice": "a" }` (mc) or `{ "match": "4" }` (`num`/`expr`: a value, equal within `tol`; `text`: text, compared like the answer) or `{ "re": "^dne$" }` (case-insensitive regex on the typed text), plus `"error"` and `"hint"`.
MC: exactly one `wrong` entry per distractor (tests enforce it).

**Slips from the formula** (`num`, optional `form`): write the answer as one plain-number expression in `form` (`"form": "1/((4/3)^2+(1/3)^2+(2/3)^2)"`; tests check it equals `answer`). Its syntax is numbers, `+ - * / ^` (or `**`), brackets, `pi` and `sin cos tan asin acos atan sqrt exp log ln abs`: no implicit `*`, no `deg`, no other names (both slip engines refuse them). A literal with a `.` or an `e` (`2.0`, `1e3`) is a decimal, so it never counts as the exact factor in `distribute`. The grader sees only the typed number. After the `wrong` entries miss and before `nudge`, a typed value that sits on a slip of `form` (within `SLIP_WIN`, 0.5%, or to 3 s.f.) gets that family's fixed hint (`FAMILY_HINT`; names the family only; never prints a number or the answer; may point to a place: with `SLIP_TIE` on, a value two families share gets the plain nudge plus a `spot` line naming where in the form, e.g. "the bottom of the fraction"), in both modes and on the device for an upload. The slips are the 10 families of `slips.py` (`slips.FAMILIES`, in hint priority: `distribute` first, where −(b+c) → −b+c, the minus on the first term only), one change at a time. `python3 tools/slips.py banks/BANK_X.json` lists every slip value with no `wrong` entry (`MISSING`). Give a value a hand-written `wrong` entry when it needs a better hint (it wins), or list it in `ignore_slips` to stop its family hint. A slip that lands on the answer itself can't be told apart by number: the checker prints it as `SAME`. `--strict` exits 1 on a gate failure. For a bank with `v` ≥ `20261022` the gate is: a `num` item or part with no `form`, a slip equal to the answer (`SAME`), two families on one value (`CLASH`), or a `form` that does not equal `answer`; `MISSING` (a slip with no `wrong` entry) is only reported there, since the grader matches slips at runtime. An older bank is checked only where it has `form`, and there it fails on `form` ≠ `answer`, a `SAME`, or any `MISSING` slip. `tools/ship.sh` runs `--strict` (and this file's `problems` schema) on every bank it deploys: one failure, no deploy. The report also prints one coverage line per bank (num units, with `form`, folded) and a `FOLDED` row for a `form` whose slips are whole-answer only; neither is a gate failure.

**Slip scaling risk (Tony, Oct 23: ask Tony first).** The grader sees one number. Every extra slip candidate is another way for a random wrong answer to match by luck and get a wrong hint. Stop and ask Tony before any change that adds candidates:
- a new family in `slips.FAMILIES`;
- more positions or variants inside a family (more `units` powers, more `factor` values, every-term `distribute`);
- stacking (k ≥ 2, slips on slips);
- a wider `close()` window.

Bench (brain `projects/calc/_files/research-slips-bench-2026-10-23.md`, 31 forms, median / p90):

| k | candidates per form | false match | stack named right |
|---|---|---|---|
| 1 | ~15 | 0.4% / 0.9% | 100% |
| 2 | ~180 | 2.1% / 3.8% | 78% |
| 3 | ~1900 | 7.8% / 13.3% | 37% |

Candidates grow about linearly with families at k = 1 and about with their square at k = 2. A 3 s.f. answer has 900 values per decade, so candidates near that count saturate. Short forms are worst: `12/(100+200+300)` reaches 27% at k = 2. `close()` used `tol*max(1,|b|)`, an absolute window when `|answer| < 1` (14.8% false match at k = 1 for 0.4286); it is relative now (tolerance 1b). Storing the trees more compactly (shared subtrees, e-graphs) saves time, but the number of distinct values, and with it the false match rate, stays the same. With the proposal, bring the bench delta (false match %, ms per form). Design notes: `projects/calc/_files/research-slips-diagnosis-2026-10-23.md`.

Hint check (tests): a hint fails only if it contains the answer **and** the problem's body doesn't already show that text (answers of 1 character are skipped: too common).

Error types: `sign`, `op-swap`, `order-ops`, `arithmetic`, `algebra`, `off-by-factor`, `units`, `deg-rad`, `chain-rule`, `product-rule`, `quotient-rule`, `power-rule`, `limit-plug`, `domain`, `components`, `misread`, `fallacy`, `quantifier`, `negation`, `counting`, `off-by-one`, `format`, `other`. Add to the enum (in the schema below) rather than overusing `other`.

## Blocks
- Text: `{ "type": "text", "md": "..." }` or `"md": ["line", "", "line"]`.
  - Full GFM markdown: **bold**, lists, tables with `:---:` alignment.
  - `$..$` is inline math and `$$..$$` is display math.
  - Raw HTML is escaped. Images are ignored.
  - Prefer the array form for tables. Put a blank line (`""`) before a table.
- Graph: `{ "type": "graph", "kind": "cartesian" | "scene" | "bars" | "circuit" | "network", "alt": "...", ... }`.
  - `alt` is one sentence describing the figure. Screen readers read it and the Copy button copies it.

## JSON escaping (most common bug)
- Double every backslash: `"\\frac{1}{2}"`, `"\\vec F"`, `"30^\\circ"`.
- A TeX line break `\\` becomes `"\\\\"`.
- A literal dollar sign is `"\\$"`.
  - **Money eats text.** Any two bare `$` in one string pair up as inline math, money included: `"Paid $1 liars ... $20 liars"` renders the words between them as math, and both `$` vanish.
  - Fix: write every money `$` as `\\$` in the JSON: `"Paid \\$1 liars ... \\$20 liars"`.
  - Check before committing: `grep -nE '[^\\]\$[0-9][0-9.,]* +[A-Za-z]' problems.json banks/*.json` (a `$`, a number, a space, a word). Every match is a bare money sign; math like `$13$` is skipped.
  - Known, left as is: `banks/BANK_PSY6.json` (the Festinger & Carlsmith choices).
- Derivatives use dot notation: `\\dot{y}` (project rule).

## math.js (answers and graph expressions)
- Write `^` for powers and `*` for multiplication. Implicit multiplication like `4x` works, but explicit is safer.
- `ln` and `log` both mean natural log.
- Names that work: `e`, `pi`, `sqrt()`, `abs()`, `sin(30 deg)`.
- Numbers in graphs may be strings: `"pi/3"`.
- Check a physics answer by writing it as a formula, for example `"2.0*9.8*sin(25 deg)/150"`, with `tol: 0.01`.
- The server grades with **sympy** (`deploy.sh` installs it). It reads the same syntax, but only these tokens get through: numbers, `+ - * / ^`, parentheses, implicit multiplication (`2x`, `3pi`), `pi`, `e`, `deg`, `sqrt abs exp ln log log10 sin cos tan asin acos atan sec csc cot sinh cosh tanh`. Stick to these in `answer`, `match` and `points`.

## Colors, labels, anchors
- `color` is a token name only: `c1` (blue, main), `c2` (orange), `c3` (violet), `ink`, `muted`, `ok`, `bad`, `mark`, or a palette hue `sky`, `amber`, `orange`, `violet`, `pink`, `cyan` (Tailwind-style; W163). Never hex. A scene `force` with no `color` gets its own palette hue automatically (deterministic, keyed by its label, no green or red), so each force reads as its own color; set `color` only to override. `ok` / `bad` mean right / wrong: use them for that only.
- `label` is plain text with optional `$..$`. Keep it to **6 labels or fewer per graph**.
- `anchor` says which side of the point the label sits on: `n ne e se s sw w nw c`.
- `dash: true` draws a dashed line. Use it for asymptotes, guides and "ghost" forces. A force acting on the body is always solid; dashed forces are only ones NOT acting on it (a force whose `at` is a `body` mark's `at` must not be dashed; tests enforce this).

## kind: cartesian (calc plots, and x-t, v-t, a-t graphs)
The axes are in world units, with y up.

```json
{ "type": "graph", "kind": "cartesian", "alt": "...",
  "x": { "min": -1, "max": 5, "label": "$x$" }, "y": { "min": -1, "max": 5, "label": "$y$" },
  "grid": true, "axes": true, "equal": false, "marks": [ ... ] }
```

Axis options:
- `step` sets the tick spacing. `0` means no ticks, and leaving it out means automatic.
- `ticks: [{ "at": "pi", "label": "$\\pi$" }]` gives custom tick labels.

Set `equal: true` for geometry, angles and arcs. For a pure vector diagram, set `axes: false, grid: false, equal: true`.

| mark | keys |
|---|---|
| `fn` | `y` (expression in x), `domain?` [a,b], `labelAt?` x |
| `param` | `x`, `y` (expressions in t), `t` [a,b]. A curve x = g(y) is `param` with `x:"g(t)", y:"t"`. |
| `shade` | `f`, `g` (default `"0"`), `from`, `to`, `var` x or y. It shades between f and g. |
| `tangent` | `of` (expression), `at` x, `len?`, `point?` |
| `vline` / `hline` | `x` / `y`. Add `dash` for an asymptote. |
| `point` | `at` [x,y]. Add `open: true` for a hole. |
| `seg`, `arrow` | `from`, `to`. `arrow` also takes `both?`. |
| `arc` | `at`, `r`, `from`, `to` (degrees CCW from +x), `arrow?` |
| `poly` | `pts` (at least 3), `fill?` |
| `text` | `at`, `text` |
| `right` | `at` (the corner), `from`, `to` (a point on each ray), `size?` | a right-angle square at the corner |
| `dim` | `from`, `to`, `label`, `side?` l/r (default l, seen walking from→to) | a dimension line set off the segment, end ticks, the label at its middle |
| `angle` | `at` (the vertex), `from`, `to` (a point on each ray), `label`, `r?` | an arc for the smaller angle between the rays, the label on the bisector |
| `circle` | `c` [x,y], `r`, `fill?` | a circle (the same as `arc` 0 to 360) |

The four geometry marks (`right`, `dim`, `angle`, `circle`) also work in a scene. Their labels count toward a live figure's 6-label cap, and a number in a `dim` or `angle` label must be a given, never the answer. Use `equal: true` in cartesian so the right angle looks square.

## kind: scene (every physics diagram)
Scenes use world units (meters are fine), y up and a 1:1 scale. The picture auto-fits, so there is no frame to set.

Angles are degrees counterclockwise from +x. A `force` can have a tilted `frame`: with `"frame": 30`, angle 0 means up a 30° slope, 90 means the outward normal and 180 means down the slope.

| mark | keys | draws |
|---|---|---|
| `body` | `at` (center), `shape` box/dot/disk/ring/rod, `w`,`h` (box, rod), `r` (dot, disk, ring), `angle`, `fill` | blocks, masses, pucks, wheels, rods |
| `spring` | `from`, `to`, `coils`, `width` | a zigzag coil. The same coils stretch or squeeze with the length. |
| `pulley` | `at`, `r`, `mount?` [x,y] | a wheel and axle. `mount` draws a bracket to the ceiling or wall. |
| `rope` | `pts` (at least 2) | strings and ropes (a polyline) |
| `surface` | `from`, `to`, `side` right/left | a hatched ground, wall or ceiling. `side` is the hatch side seen walking from→to. |
| `incline` | `at` (the vertex with the angle), `base`, `angle`, `flip?` | a ramp triangle and its angle arc. The label is the angle. |
| `force` | `at`, `angle`, `len`, `frame?` | a force arrow starting at `at` |
| `path` | `pts`, or `fn` + `domain`, or `x`,`y`,`t`; `arrow?` | trajectories, loops and motion paths |
| `pivot` | `at`, `size?` | a hinge triangle (rods, torque, pendulums) |
| `axes` | `at`, `angle`, `len?`, `x?`, `y?` | a small tilted coordinate cross |
| `point`, `seg`, `arrow`, `arc`, `poly`, `text`, `right`, `dim`, `angle`, `circle` | same as cartesian | |

Placing a box on a slope: the slope unit vector is u = (cos θ, sin θ) and the normal is n = (−sin θ, cos θ). A box that is d along the slope, with height h, has its center at d·u + (h/2)·n. Set the box's `angle: θ`. Put the forces' `at` at that center.

Recipes (sketches, not full files):
- **Pendulum.** `surface` ceiling, `pivot` at the top, `rope` from the pivot to the bob, `body` dot, `arc` for θ with `dash`, then forces T and mg.
- **Atwood machine.** `surface` ceiling, `pulley` with `mount`, two `rope`s hanging down from the rim, two `body` boxes.
- **Circular motion.** `arc` from 0 to 360 with `dash` for the path, `body` dot on it, `force` for velocity (tangent) and for acceleration (toward the center).
- **Projectile.** `surface` ground, then `path` with `x: "v0*cos(40 deg)*t"`, `y: "v0*sin(40 deg)*t - 4.9t^2"` (write numbers in place of v0), then velocity `force`s at a few points.
- **Spring and mass.** `surface` wall with `side`, `spring` from the wall to the block face, `body` box, `surface` floor.
- **Torque.** `body` rod, `pivot` at one end, `force` at the other end, `arc` for the angle.
- **Collision.** Two scenes stacked (before, then after) with a text block between them.

## kind: bars (energy bar charts, LOL diagrams)
```json
{ "type": "graph", "kind": "bars", "alt": "...", "unit": "J", "min": -2, "max": 10,
  "groups": [ { "label": "initial", "bars": [ { "label": "$K$", "value": 0 }, { "label": "$U_g$", "value": 8, "color": "c2" } ] },
              { "label": "final",   "bars": [ { "label": "$K$", "value": 8, "color": "c1" }, { "label": "$U_g$", "value": 0 } ] } ] }
```
Values can be negative. A value of 0 draws no bar body: an open point in the bar's colour sits on the zero line. `unit` gets its own row above the top tick label. Ticks are 1-2-5 steps from zero; when `min` is below zero the step drops far enough to show a negative tick (`min: -2` shows -2, 0, 2 ... 10).

## kind: circuit (logic gates)
```json
{ "type": "graph", "kind": "circuit", "alt": "...",
  "inputs": ["a", "b", { "name": "c", "value": 1 }],
  "gates": [ { "id": "g1", "op": "and", "in": ["a", "b"] },
             { "id": "g2", "op": "not", "in": ["c"] },
             { "id": "g3", "op": "xor", "in": ["g1", "g2"], "label": "G3" } ],
  "outputs": [ { "from": "g3", "label": "$Q$" } ] }
```
The page lays it out: inputs on the left in the order written, each gate one column right of its latest input, outputs on the right. Wires are drawn square, with a dot where one wire branches.

| op | inputs | draws | C++ |
|---|---|---|---|
| `and` / `nand` | 2–4 | flat back, round front (nand: + bubble) | `a && b` / `!(a && b)` |
| `or` / `nor` | 2–4 | curved back, pointed front (nor: + bubble) | `a \|\| b` / `!(a \|\| b)` |
| `xor` / `xnor` | 2–4 | OR with a second back curve (xnor: + bubble) | `a ^ b` / `!(a ^ b)` |
| `not` / `buf` | exactly 1 | triangle (not: + bubble) | `!a` / `a` |

- Kerney writes `^` for XOR (C++ bitwise XOR, fine on `bool`). Say so in the body when a problem needs it; `^` binds tighter than `&&` and `||`.
- Names (`inputs`, gate `id`) are letters, digits and `_`, starting with a letter. A one-letter name is drawn as math ($a$); `x1` as $x_1$.
- `label` on a gate is a small name above it (G1, G2...). An output's `label` is drawn at its end in blue; it defaults to its gate's label, else the id.
- An input can carry `value: 0 | 1`, shown as a small orange "= 1" after its name. **Outputs never carry a value** (that would be the answer).
- Escape hatches, only when the automatic layout reads badly: `col` (integer ≥ 1) pushes a gate to a later column; `row` (≥ 0, 1 row = 1.4 gate heights, 0 = the first input's row) pins its height.
- Up to 8 gates look clean on a phone. Each label counts toward the 6-label limit (input names do not).
- Tests check the wiring: unique names, every `in`/`from` is a known name, no loop, every gate reaches an output.

## kind: network (graph theory: vertices and edges, trees)
```json
{ "type": "graph", "kind": "network", "alt": "...",
  "directed": false, "layout": "circle",
  "nodes": ["a", "b", { "id": "c", "color": "c2" }, "d"],
  "edges": [ { "from": "a", "to": "b" }, { "from": "a", "to": "b" },
             { "from": "b", "to": "c", "w": 4 },
             { "from": "c", "to": "c" },
             { "from": "c", "to": "d", "dash": true } ] }
```
One shape covers every graph Rosen ch. 10–11 needs. Same shape as Graphviz / NetworkX / vis-network: a `directed` flag, a node list, an edge list of `from`/`to`.

| want | write |
|---|---|
| simple graph | each pair at most once, no `from == to` |
| multigraph | the same pair twice or more (drawn as bows) |
| pseudograph | add a loop: `from == to` |
| directed graph | `"directed": true` (every edge gets an arrowhead, `from` → `to`) |
| weighted graph | `w` on each edge (a number, drawn mid-edge) |
| K_n, C_n | `layout: "circle"` (the default): nodes in the order written, first at the top, clockwise |
| tree, rooted tree | `layout: "tree"`, `root`. Children go left to right in edge order. |
| bipartite, grid, Q_3, anything else | `layout: "free"`, `at: [x, y]` on every node (y up, auto-fit, 1:1) |
| two graphs (isomorphism) | two network blocks |

- `nodes`: 1–12. A string is the id; an object adds `label` (drawn in place of the id), `color`, `at`. Ids follow the circuit name rule; `v1` is drawn as $v_1$.
- `edges`: up to 30. `w` (weight) or `label` (wins over `w`), `color`, `dash`.
- Node ids and `w` do not count toward the 6-label limit. `label` does.
- **Never color or dash the answer** (the asked path, coloring, spanning tree, matching). Color only what the problem gives.
- Tests check: unique ids, every `from`/`to` is a node, `free` ⇒ every node has `at`, `tree` ⇒ the edges form a tree hanging off `root`.

## Live figures (Cluck, Claude path only)
Cluck's reply may carry ONE figure made live by the model, as data: a fenced block, a line ```` ```fig ````, one line of JSON, a line ```` ``` ````. The JSON is a graph block of this file, nothing else (no SVG, HTML or JS, ever). `livefig.py` checks it on the server before a byte of it reaches the page; any failure drops the block silently and the text still streams.
- **When:** every `/explain` and `/chat` reply on the Claude path (Tony, Oct 17: live figures are Cluck's mainstay where a picture helps). An authored figure stays on the question; the live one sits in Cluck's message. The OpenRouter path never gets the instructions and strips any fence. `CLUCK_LIVE_FIGS=0` turns it off (the same strip).
- **Schema:** valid against `#/$defs/graph` in the problems schema below (`livefig.py` reads this file at runtime; it is in the Vercel bundle; missing = no figure passes).
- **Whitelist:** kinds `cartesian`, `scene`, `bars`, `network` (no `circuit`). Cartesian marks `fn shade vline hline point seg arrow arc poly text`; scene marks `body spring pulley rope surface incline force pivot point seg arrow arc text` (no `param`, `tangent`, `path`). `fn`/`shade` expressions: digits, letters, `+ - * / ^ ( ) . ,` only.
- **Caps:** JSON ≤ 3000 chars, ≤ 12 marks, ≤ 6 labels (every `label`, `text`, axis label, tick, bar and group label), ≤ 12 points per poly/rope, ≤ 8 nodes, ≤ 16 edges, ≤ 3 groups of ≤ 4 bars, alt ≤ 200 chars; every number finite, |v| ≤ 10000. A force at a body's center is never dashed.
- **Numbers (same rule as the text: only from the KEY):** a number in a `label`, `text`, `alt`, `unit`, bar `value`, edge `w` or an expression must appear in the question text, its shown choices, its sheet formulas or the KEY (0–10 always pass). Positions and sizes are free layout.
- **No leak:** none of those numbers may equal, to 3 significant figures, the hidden unknown (`answer`, the right choice(s), a `\boxed{}` in the KEY) unless the question text itself shows it. Label the unknown with its symbol: `$v_f = ?$`.
- **Stream:** the server holds a fence until it closes and sends the checked block whole (re-serialized, one line); only the first good one per reply. The page (`app.js` `wishHTML` / `wishFigs`) shows nothing for an open fence and draws a closed one with `Graph.render`, alt text on error.
- Tests: `tests/test_livefig.py`, `tests/livefig.test.mjs` (Ajv agrees), `tests/livefig.pw.mjs`; fixtures `tests/fixtures/livefig.json`.

## Views (render v2: OpenUI Lang, profile "stem")
Not live yet (P0 skeleton). A view is OpenUI Lang source built from the library below; engines compute every checkable value, the server gate decides what may show. Tests: `tests/test_views.py`, `tests/views.test.mjs` (Ajv compiles the schema).

**Slots (`$t.<id>`, views plan Oct 20).** Any student-facing string may be the whole literal `"$t.<id>"` (id `^[a-z][a-z0-9_]{0,31}$`); the words come later in a `t` map, `{id: text}`, passed to the renderer (`render(src, mount, {t})`). views.js fills each slot from `t`; an id `t` lacks paints as an outlined empty box `<span class="vw-tslot" data-slot="<id>">`, which a later Playwright step measures. Caps apply to the filled text, not the ref; oui.py takes a slot wherever a string is allowed and `aiw.lint_view_strings` passes it (its fill is linted). `views/registry.json` `slot` holds the convention; each component's `words` gives every student-facing prop a UI `role` (button, label, heading, body, chip; shadcn naming) and a `wordClass` (verb_phrase, noun_phrase, adj, sentence); `slot.not_words` lists the string props that carry data, not words.

**Measure (`tools/measure_slots.mjs`, step 3).** `node tools/measure_slots.mjs <view.oui> --out <dir> [--width 390] [--base <url>]` paints the view on the lab page (`try/views-demo.html`, its demo views swapped for one mount; no `--base` starts `serve.py` itself) with no `t` map, so every slot is a `.vw-tslot[data-slot]` box labelled by its id, and writes `slots.png` plus `slots.json` `{width, rows}`, one row per slot `{id, component, prop, role, wordClass, box:{x,y,w,h}, lines, maxChars}`. component + prop come from the parsed program (the element whose prop holds the literal `$t.<id>`; inline elements and list items keep their owner's prop), role + wordClass from the registry `words`. `box` is the content box of the element the filled text sits in (the slot's nearest non-inline parent); when that element is content-sized (a pill or chip that grows with its label) its width is the width the layout lets it grow to, probed with a long label, so maxChars never depends on the slot id's length. `lines`: body = ceil(prop maxLength / chars per line), heading = 2 when that parent wraps, button / label / chip = 1. `maxChars` = floor(box width / average char width) × lines, capped by the prop's maxLength; the char width is canvas `measureText` of an English sentence in the parent's computed font. A slot with no registry role exits 1. Test: `tests/measure-slots.pw.mjs` (360 / 390 / 1280, incl. the A–D regression: a choice button sized for "a)" gets a budget far under a phrase).
<!-- views:begin (generated by tools/client_generators/gen_views.py from views/registry.json; do not edit) -->
Library 0.2.0, profile `stem`. Source: `views/registry.json`; regenerate with `python3 tools/client_generators/gen_views.py`. Outputs: `views/library.json` (shipping components only), `views/prompt/*.md`, `views/checkers.json`, this block. Args show caps: `string≤N` characters, `[]≤N` items. No look props (F3); look = CSS by cascade.

Marks (the only state words): `cur`, `done`, `front`, `rec`, `idle`, `tree`, `seen`, `skip`, `k1`, `k2`, `k3`. Banned prop names: `color`, `colour`, `size`, `icon`, `style`, `class`, `className`, `bg`, `background`, `width`, `height`, `font`, `theme`, `variant`. `answer` or `key` may name a prop only as `Predict.answer`, a required key reference (`^key\.[A-Za-z0-9_.-]+$`), never a literal.

| Ref | Allowed stages | What |
|---|---|---|
| `given.*` | pre, wrong, post | item givens (given.m, given.v0) |
| `fig.*` | pre, wrong, post | item figures (fig0, fig1) |
| `wrong.*` | wrong, post | the picked distractor: wrong.error tag, wrong.text |
| `key.*` | post | hidden answer values (key.v1); the gate drops any key ref, or literal equal to a key value, outside post |

| Component | Layer | Kind | Ships | Args | Checker |
|---|---|---|---|---|---|
| View | L0 | layout | P1.1 | `View(children: Component[]≤6)` |  |
| Head | L0 | layout | P1.1 | `Head(title: string≤60, sub?: string≤140)` |  |
| Text | L0 | layout | P1.1 | `Text(text: string≤400)` |  |
| Legend | L0 | layout | P1.1 | `Legend(items: string≤32[]≤8)` |  |
| Table | L0 | layout | P1.1 | `Table(head: string≤24[]≤5, rows: string≤40[]≤5[]≤12)` |  |
| Tug | L1 | interaction | P1.1 | `Tug(rows: string≤110[]≤6, of?: string≤24, alt?: string≤120, net?: string≤24)` |  |
| Flip | L1 | interaction | P1.1 | `Flip(rows: string≤40[]≤3[]≤4, alt?: string≤120)` |  |
| Math | L0 | domain | planned | `Math(tex: string≤200)` | symbolic.simplify |
| Chips | L0 | layout | planned | `Chips(items: string≤32[]≤8)` |  |
| Callout | L1 | layout | P1.1 | `Callout(tag: string≤24, text: string≤400)` |  |
| Steps | L1 | interaction | P1.1 | `Steps(fig?: Graph | Geometry | Doodle, steps: Step[]≤8, front?: string≤32, head?: string≤24[]≤5)` |  |
| Step | L1 | layout | P1.1 | `Step(cap: string≤140, nodes?: string≤200, edges?: string≤300, tags?: string≤200, labels?: string≤40[]≤12, front?: string≤8[]≤8, rows?: string≤40[]≤5[]≤12, tex?: string≤120, lit?: string≤120, title?: string≤40, hide?: string≤120, say?: string≤40[]≤4, fig?: Graph | Geometry | Doodle)` |  |
| Hints | L1 | interaction | P1.1 | `Hints(hints: string≤200[]≤3)` |  |
| Predict | L1 | interaction | P1.1 | `Predict(tag?: string≤24, q: string≤140, choices: string≤24[]≤5, struck?: string≤24[]≤4, tries?: number, answer: key.<id>)` |  |
| Reveal | L1 | interaction | P1.1 | `Reveal(lock: string≤80, body?: Component[]≤4)` |  |
| Answer | L1 | layout | P1.1 | `Answer(value: string≤40, text?: string≤140)` |  |
| Doodle | L1 | layout | P1.1 | `Doodle(kind: "duck" | "heart" | "star" | "spark", text?: string≤80)` |  |
| Diagram | L1 | layout | P1.1 | `Diagram(source: string≤1600, alt: string≤160, emphasis?: string≤64[]≤6, data?: object)` |  |
| Compare | L1 | layout | planned | `Compare(children: Component[]≤2)` |  |
| Slider | L1 | interaction | planned | `Slider(value: any, min: number, max: number, step?: number, label?: string≤40)` |  |
| Choice | L1 | interaction | planned | `Choice(q: string≤140, options: string≤60[]≤3)` |  |
| Assume | L1 | interaction | planned | `Assume(text: string≤80, alts?: string≤60[]≤3)` |  |
| MatchQuiz | L1 | interaction | planned | `MatchQuiz(pairs: string≤80[]≤2[]≤6)` | text.term_cards |
| ITable | L1 | domain | planned | `ITable(kind: "kmap" | "truth" | "matrix" | "dp", spec: any)` | logic.truth_table |
| Graph | L2 | domain | P1.1 | `Graph(nodes: string≤600, edges: string≤600, cols?: string≤200, marks?: string≤400, layer?: string≤120, tone?: string≤120)` | graph.trace |
| Geometry | L1 | layout | P1.1 | `Geometry(pts: string≤240, marks: string≤80[]≤16, alt?: string≤160)` |  |
| FlowNet | L2 | domain | planned | `FlowNet(flow: any)` | graph.maxflow |
| Plot | L2 | domain | planned | `Plot(data: any)` | numeric.sample |
| Riemann | L2 | domain | planned | `Riemann(data: any)` | numeric.riemann |
| FBD | L2 | domain | planned | `FBD(data: any)` | vectors.resolve |
| Timeline | L2 | domain | planned | `Timeline(data: any)` | sequence.timeline |

| Recipe | Stages | Length | Components |
|---|---|---|---|
| hint-line | pre, wrong | S | Hints |
| misconception | wrong | S | Callout, Chips, Table |
| predict-reveal | pre, wrong, post | S | Predict, Reveal, Callout |
| steps | wrong, post | M | Steps, Step, Graph, Legend, Table |
| twin-compare | pre, wrong, post | M | Compare, Steps, Step, Graph, Legend |
| slider-explore | pre, post | M | Slider, Plot, Riemann |
| concept-match | pre, wrong, post | M | Callout, MatchQuiz, Table |
| answer-table | post | S | Answer, Table, Chips |

| Engine | Ships | Tools |
|---|---|---|
| graph | P0.3 | graph.trace, graph.maxflow, graph.coloring, graph.mst |
| symbolic | P0.3 | symbolic.simplify, symbolic.integrate, symbolic.derivative, symbolic.solve, symbolic.series_test |
| numeric | planned | numeric.sample, numeric.riemann, numeric.partial_sums |
| units | planned | units.convert, units.dimension_check, units.sig_figs |
| vectors | planned | vectors.resolve, vectors.triangle |
| logic | planned | logic.kmap_groups, logic.truth_table, logic.dp_table |
| stats | planned | stats.distribution, stats.sample_stats |
| sequence | planned | sequence.order, sequence.timeline |
| text | planned | text.term_cards, text.distinction |

<!-- schema: views -->
```json
{
  "description": "An item's views[]: authored OpenUI Lang views, one per stage (render v2 P3.1 wires it into problems).",
  "type": "array",
  "items": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "stage",
      "recipe",
      "src"
    ],
    "properties": {
      "stage": {
        "type": "string",
        "pattern": "^(pre|post|wrong:[A-Za-z0-9_-]+)$"
      },
      "recipe": {
        "enum": [
          "hint-line",
          "misconception",
          "predict-reveal",
          "steps",
          "twin-compare",
          "slider-explore",
          "concept-match",
          "answer-table"
        ]
      },
      "src": {
        "type": "string",
        "minLength": 1
      },
      "lib": {
        "type": "string",
        "description": "library version the view was checked against"
      }
    }
  }
}
```
<!-- views:end -->

**Copy gate (`copy-words`, `copy_gate.py`).** Runs on a view's student-facing strings (`{slot_id: text}`). Every issue names its slot. `fk`: the Flesch-Kincaid grade of the whole view text, joined with one sentence per slot after TeX and numbers-with-units are stripped, must be 2–4. Under 20 words the score is noise, so the check is skipped. `jargon`: no word or 2–3-gram from `views/allow/<course>-black.json`. `overflow`: no slot is longer than its character budget. `aiw`: no blocking `aiw.lint_view_strings` finding. The blacklist comes from `python3 tools/jargon.py`, which reads the sources in `views/allow/sources.json`. Provenance is set by file extension: `.json` and `.md` count as AI, every other type counts as human. A term is blacklisted when it is not common English (`views/allow/common-en.txt`, top 5000, wordfreq data, CC-BY-SA-4.0), appears 3 or more times in AI sources, and appears at most once in human sources. Tests: `tests/test_copy_gate.py`, `tests/test_jargon.py`.

## Checklist before commit
1. `cd tests && npm test` passes. It checks the schema, unique codes and suffixes, that answers and `match` values evaluate, that TeX renders, that graph math compiles, the label count, MC distractor coverage, and that no hint states the answer.
2. Open `/#<CODE>` locally. The figure reads correctly, no labels overlap, and the width is fine on a phone.
3. The answer is nowhere in the body, `alt` or a hint.
4. A bank: `python3 tools/bank_tools/bankcheck.py <bank.json>` has no FAIL (it loads on the server and follows this schema; docs/design/BANKCHECK.md).

## Examples (all in `problems.json`)
- `CALC1_T6B`: markdown table + limit, with known wrong answers and a nudge
- `CALC1_A9R`: text + cartesian shaded region + text
- `CALC1_X2P`: multiple choice, one hint per distractor
- `PHYS_F3N`: text + incline FBD scene + text
- `PHYS_S2K`: text + incline and spring scene
- `CSCI26_L3G`: text + logic circuit, multiple choice of C++ `if` statements
- `CSCI26_G3H`: text + network (pseudograph: parallel edges, a loop), two-part degree count
- `CSCI26_G2T`: text + network, `layout: "tree"`, leaves and height

## JSON Schema: problems.json

<!-- schema: problems -->
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "problems.json: the whole problem bank in one file",
  "type": "object",
  "required": ["v", "problems"],
  "additionalProperties": false,
  "properties": {"v": {"anyOf": [{"const": 1}, {"type": "integer", "minimum": 20000101, "maximum": 99991231}], "description": "1 (oldest) or yyyymmdd: the Version table row this file meets"}, "problems": {"type": "array", "minItems": 1, "items": {"$ref": "#/$defs/problem"}},
    "tol": {"type": "number", "exclusiveMinimum": 0, "maximum": 0.05, "description": "optional bank tol (tolerance 1b): every num/expr unit without its own tol uses it; absent = 2% num / 1e-6 expr"},
    "tol_why": {"type": "string", "minLength": 1, "description": "one line: why the bank tol fits this course"},
    "topics": {"type": "object", "description": "optional topic tols (tolerance 1b, todo 32): topic id -> {tol, tol_why}; a problem's topic names one. Child over parent: question > topic > bank > default",
      "propertyNames": {"pattern": "^[a-z][a-z0-9_-]{0,31}$"},
      "additionalProperties": {"type": "object", "required": ["tol", "tol_why"], "additionalProperties": false, "properties": {
        "tol": {"type": "number", "exclusiveMinimum": 0, "maximum": 0.05}, "tol_why": {"type": "string", "minLength": 1}}}},
    "bank": {"type": "string", "pattern": "^BANK_[A-Z0-9]{3,6}$", "description": "optional bank flag, the bank's id: required exactly when the file uses a custom code prefix, which must equal this minus BANK_ (codes.mjs)"},
    "burst_gap_s": {"type": "number", "minimum": 60, "maximum": 600, "description": "optional, per bank file (T22): minimum seconds between two reward bursts; absent = 15"},
    "profile": {"type": "object", "additionalProperties": false, "description": "optional, per bank file (gen-UI step 5): who it is for and which visual kits fit; serve.py puts audience into Cluck's prompts",
      "properties": {"subject": {"enum": ["physics.mechanics", "physics.em", "discrete", "cs"]},
        "audience": {"type": "string", "minLength": 10, "maxLength": 300},
        "format": {"enum": ["math", "prose"], "description": "optional reply format for this bank: math (default, the LaTeX rules) or prose (no equations: words stay plain, a key term or the answer is **bold**)"},
        "skill_domains": {"type": "array", "uniqueItems": true, "items": {"enum": ["algebra"]}},
        "kits": {"type": "array", "uniqueItems": true, "items": {"enum": ["mechanics", "energy-bars", "graph-search"]}}}}},
  "$defs": {
    "num": {"type": ["number", "string"], "minLength": 1, "description": "Number, or math.js constant expression like \"pi/3\""},
    "skills": {"type": "array", "minItems": 1, "maxItems": 6, "uniqueItems": true, "items": {"type": "string", "pattern": "^[a-z][a-z0-9_]{2,31}$"}, "description": "server only: the algebra skills this question needs, ids from skills.json (SCHEMA.md 'Skills'); a split row's list replaces its parent's"},
    "pt": {"type": "array", "prefixItems": [{"$ref": "#/$defs/num"}, {"$ref": "#/$defs/num"}], "items": false, "minItems": 2},
    "range": {"$ref": "#/$defs/pt"},
    "expr": {"type": "string", "minLength": 1, "description": "math.js expression in x (fn/shade/tangent) or t (param)"},
    "label": {"type": "string", "minLength": 1, "maxLength": 80, "description": "Plain text with optional $..$ KaTeX"},
    "color": {"enum": ["c1", "c2", "c3", "ink", "muted", "ok", "bad", "mark", "sky", "amber", "orange", "violet", "pink", "cyan"], "description": "Token name; never hex. A scene force with no color (or c1 / c2 / c3, which a force always ignored) gets its own palette hue automatically (sky amber orange violet pink cyan; no green or red), keyed by its label: leave it off"},
    "anchor": {"enum": ["c", "n", "ne", "e", "se", "s", "sw", "w", "nw"], "description": "Which side of the point the label sits on"},
    "md": {"oneOf": [{"type": "string", "minLength": 1}, {"type": "array", "minItems": 1, "items": {"type": "string"}, "description": "Lines, joined with \\n"}]},
    "text": {"type": "object", "required": ["type", "md"], "additionalProperties": false, "properties": {"type": {"const": "text"}, "md": {"$ref": "#/$defs/md"}}},
    "graph": {"type": "object", "required": ["kind"], "description": "Graph block", "properties": {"kind": {"enum": ["cartesian", "scene", "bars", "circuit", "network"]}}, "allOf": [{"if": {"properties": {"kind": {"const": "cartesian"}}}, "then": {"$ref": "#/$defs/kind_cartesian"}}, {"if": {"properties": {"kind": {"const": "scene"}}}, "then": {"$ref": "#/$defs/kind_scene"}}, {"if": {"properties": {"kind": {"const": "bars"}}}, "then": {"$ref": "#/$defs/kind_bars"}}, {"if": {"properties": {"kind": {"const": "circuit"}}}, "then": {"$ref": "#/$defs/kind_circuit"}}, {"if": {"properties": {"kind": {"const": "network"}}}, "then": {"$ref": "#/$defs/kind_network"}}]},
    "block": {"type": "object", "required": ["type"], "properties": {"type": {"enum": ["text", "graph"]}}, "allOf": [{"if": {"properties": {"type": {"const": "text"}}}, "then": {"$ref": "#/$defs/text"}}, {"if": {"properties": {"type": {"const": "graph"}}}, "then": {"$ref": "#/$defs/graph"}}]},
    "layer": {"enum": [1, 2, 3], "default": 1, "description": "Emphasis layer (semantic, not style; figures only): 1 = what the question asks about (default), 2 = given forces / values, 3 = implied or context. Never put layer 2 or 3 on tone=bad (red stays layer 1). Drawn as the mark's own hue at shade step N (app.css --fig-<hue>-1..3), never opacity."},
    "cmark": {"type": "object", "required": ["mark"], "description": "Cartesian mark", "properties": {"mark": {"enum": ["fn", "param", "shade", "tangent", "vline", "hline", "point", "seg", "arrow", "arc", "poly", "text", "right", "dim", "angle", "circle"]}}, "allOf": [{"if": {"properties": {"mark": {"const": "fn"}}}, "then": {"$ref": "#/$defs/c_fn"}}, {"if": {"properties": {"mark": {"const": "param"}}}, "then": {"$ref": "#/$defs/c_param"}}, {"if": {"properties": {"mark": {"const": "shade"}}}, "then": {"$ref": "#/$defs/c_shade"}}, {"if": {"properties": {"mark": {"const": "tangent"}}}, "then": {"$ref": "#/$defs/c_tangent"}}, {"if": {"properties": {"mark": {"const": "vline"}}}, "then": {"$ref": "#/$defs/c_vline"}}, {"if": {"properties": {"mark": {"const": "hline"}}}, "then": {"$ref": "#/$defs/c_hline"}}, {"if": {"properties": {"mark": {"const": "point"}}}, "then": {"$ref": "#/$defs/c_point"}}, {"if": {"properties": {"mark": {"const": "seg"}}}, "then": {"$ref": "#/$defs/c_seg"}}, {"if": {"properties": {"mark": {"const": "arrow"}}}, "then": {"$ref": "#/$defs/c_arrow"}}, {"if": {"properties": {"mark": {"const": "arc"}}}, "then": {"$ref": "#/$defs/c_arc"}}, {"if": {"properties": {"mark": {"const": "poly"}}}, "then": {"$ref": "#/$defs/c_poly"}}, {"if": {"properties": {"mark": {"const": "text"}}}, "then": {"$ref": "#/$defs/c_text"}}, {"if": {"properties": {"mark": {"const": "right"}}}, "then": {"$ref": "#/$defs/c_right"}}, {"if": {"properties": {"mark": {"const": "dim"}}}, "then": {"$ref": "#/$defs/c_dim"}}, {"if": {"properties": {"mark": {"const": "angle"}}}, "then": {"$ref": "#/$defs/c_angle"}}, {"if": {"properties": {"mark": {"const": "circle"}}}, "then": {"$ref": "#/$defs/c_circle"}}]},
    "smark": {"type": "object", "required": ["mark"], "description": "Scene mark", "properties": {"mark": {"enum": ["body", "spring", "pulley", "rope", "surface", "incline", "force", "path", "pivot", "axes", "point", "seg", "arrow", "arc", "poly", "text", "right", "dim", "angle", "circle"]}}, "allOf": [{"if": {"properties": {"mark": {"const": "body"}}}, "then": {"$ref": "#/$defs/s_body"}}, {"if": {"properties": {"mark": {"const": "spring"}}}, "then": {"$ref": "#/$defs/s_spring"}}, {"if": {"properties": {"mark": {"const": "pulley"}}}, "then": {"$ref": "#/$defs/s_pulley"}}, {"if": {"properties": {"mark": {"const": "rope"}}}, "then": {"$ref": "#/$defs/s_rope"}}, {"if": {"properties": {"mark": {"const": "surface"}}}, "then": {"$ref": "#/$defs/s_surface"}}, {"if": {"properties": {"mark": {"const": "incline"}}}, "then": {"$ref": "#/$defs/s_incline"}}, {"if": {"properties": {"mark": {"const": "force"}}}, "then": {"$ref": "#/$defs/s_force"}}, {"if": {"properties": {"mark": {"const": "path"}}}, "then": {"$ref": "#/$defs/s_path"}}, {"if": {"properties": {"mark": {"const": "pivot"}}}, "then": {"$ref": "#/$defs/s_pivot"}}, {"if": {"properties": {"mark": {"const": "axes"}}}, "then": {"$ref": "#/$defs/s_axes"}}, {"if": {"properties": {"mark": {"const": "point"}}}, "then": {"$ref": "#/$defs/s_point"}}, {"if": {"properties": {"mark": {"const": "seg"}}}, "then": {"$ref": "#/$defs/s_seg"}}, {"if": {"properties": {"mark": {"const": "arrow"}}}, "then": {"$ref": "#/$defs/s_arrow"}}, {"if": {"properties": {"mark": {"const": "arc"}}}, "then": {"$ref": "#/$defs/s_arc"}}, {"if": {"properties": {"mark": {"const": "poly"}}}, "then": {"$ref": "#/$defs/s_poly"}}, {"if": {"properties": {"mark": {"const": "text"}}}, "then": {"$ref": "#/$defs/s_text"}}, {"if": {"properties": {"mark": {"const": "right"}}}, "then": {"$ref": "#/$defs/s_right"}}, {"if": {"properties": {"mark": {"const": "dim"}}}, "then": {"$ref": "#/$defs/s_dim"}}, {"if": {"properties": {"mark": {"const": "angle"}}}, "then": {"$ref": "#/$defs/s_angle"}}, {"if": {"properties": {"mark": {"const": "circle"}}}, "then": {"$ref": "#/$defs/s_circle"}}]},
    "kind_cartesian": {"type": "object", "required": ["type", "kind", "alt", "x", "y", "marks"], "additionalProperties": false, "properties": {"type": {"const": "graph"}, "kind": {"const": "cartesian"}, "alt": {"type": "string", "minLength": 10, "description": "One sentence describing the figure. Must NOT give away the answer. Screen readers + copy bundle."}, "x": {"type": "object", "required": ["min", "max"], "additionalProperties": false, "properties": {"min": {"$ref": "#/$defs/num"}, "max": {"$ref": "#/$defs/num"}, "step": {"type": "number", "minimum": 0, "description": "Tick spacing. 0 = no ticks. Omit = auto."}, "label": {"$ref": "#/$defs/label"}, "ticks": {"type": "array", "items": {"type": "object", "required": ["at", "label"], "additionalProperties": false, "properties": {"at": {"$ref": "#/$defs/num"}, "label": {"$ref": "#/$defs/label"}}}}}}, "y": {"type": "object", "required": ["min", "max"], "additionalProperties": false, "properties": {"min": {"$ref": "#/$defs/num"}, "max": {"$ref": "#/$defs/num"}, "step": {"type": "number", "minimum": 0, "description": "Tick spacing. 0 = no ticks. Omit = auto."}, "label": {"$ref": "#/$defs/label"}, "ticks": {"type": "array", "items": {"type": "object", "required": ["at", "label"], "additionalProperties": false, "properties": {"at": {"$ref": "#/$defs/num"}, "label": {"$ref": "#/$defs/label"}}}}}}, "axes": {"type": "boolean", "default": true}, "grid": {"type": "boolean", "default": true}, "equal": {"type": "boolean", "default": false, "description": "1:1 scale. Needed for true angles/arcs."}, "marks": {"type": "array", "minItems": 1, "items": {"$ref": "#/$defs/cmark"}}}},
    "kind_scene": {"type": "object", "required": ["type", "kind", "alt", "marks"], "additionalProperties": false, "properties": {"type": {"const": "graph"}, "kind": {"const": "scene"}, "alt": {"type": "string", "minLength": 10, "description": "One sentence describing the figure. Must NOT give away the answer. Screen readers + copy bundle."}, "marks": {"type": "array", "minItems": 1, "items": {"$ref": "#/$defs/smark"}}}},
    "kind_bars": {"type": "object", "required": ["type", "kind", "alt", "groups"], "additionalProperties": false, "properties": {"type": {"const": "graph"}, "kind": {"const": "bars"}, "alt": {"type": "string", "minLength": 10, "description": "One sentence describing the figure. Must NOT give away the answer. Screen readers + copy bundle."}, "min": {"type": "number"}, "max": {"type": "number"}, "unit": {"$ref": "#/$defs/label"}, "groups": {"type": "array", "minItems": 1, "items": {"type": "object", "required": ["label", "bars"], "additionalProperties": false, "properties": {"label": {"$ref": "#/$defs/label"}, "bars": {"type": "array", "minItems": 1, "items": {"type": "object", "required": ["label", "value"], "additionalProperties": false, "properties": {"label": {"$ref": "#/$defs/label"}, "value": {"type": "number"}, "color": {"$ref": "#/$defs/color"}}}}}}}}},
    "sym": {"type": "string", "pattern": "^[A-Za-z][A-Za-z0-9_]*$", "maxLength": 12, "description": "Circuit input name, gate id, or network node id"},
    "kind_circuit": {"type": "object", "required": ["type", "kind", "alt", "inputs", "gates", "outputs"], "additionalProperties": false, "properties": {"type": {"const": "graph"}, "kind": {"const": "circuit"}, "alt": {"type": "string", "minLength": 10, "description": "One sentence describing the figure. Must NOT give away the answer. Screen readers + copy bundle."}, "inputs": {"type": "array", "minItems": 1, "maxItems": 8, "items": {"oneOf": [{"$ref": "#/$defs/sym"}, {"type": "object", "required": ["name"], "additionalProperties": false, "properties": {"name": {"$ref": "#/$defs/sym"}, "value": {"enum": [0, 1], "description": "Shown as a small c2 tag \"= 1\" beside the name"}}}]}, "description": "Drawn top to bottom in this order"}, "gates": {"type": "array", "minItems": 1, "maxItems": 16, "items": {"type": "object", "required": ["id", "op", "in"], "additionalProperties": false, "properties": {"id": {"$ref": "#/$defs/sym"}, "op": {"enum": ["and", "or", "not", "xor", "nand", "nor", "xnor", "buf"]}, "in": {"type": "array", "items": {"$ref": "#/$defs/sym"}, "description": "Input names or gate ids"}, "label": {"$ref": "#/$defs/label"}, "col": {"type": "integer", "minimum": 1, "description": "Escape hatch: force a later column"}, "row": {"type": "number", "minimum": 0, "description": "Escape hatch: pin the row (1 row = 1.4 gate heights)"}}, "if": {"properties": {"op": {"enum": ["not", "buf"]}}}, "then": {"properties": {"in": {"minItems": 1, "maxItems": 1}}}, "else": {"properties": {"in": {"minItems": 2, "maxItems": 4}}}}}, "outputs": {"type": "array", "minItems": 1, "maxItems": 4, "items": {"type": "object", "required": ["from"], "additionalProperties": false, "properties": {"from": {"$ref": "#/$defs/sym"}, "label": {"$ref": "#/$defs/label"}}}}}},
    "kind_network": {"type": "object", "required": ["type", "kind", "alt", "nodes", "edges"], "additionalProperties": false, "properties": {"type": {"const": "graph"}, "kind": {"const": "network"}, "alt": {"type": "string", "minLength": 10, "description": "One sentence describing the figure. Must NOT give away the answer. Screen readers + copy bundle."}, "directed": {"type": "boolean", "default": false, "description": "Arrowhead on every edge, from -> to"}, "layout": {"enum": ["circle", "tree", "free"], "default": "circle", "description": "circle: nodes on a circle in the order written, first at the top, clockwise. tree: layered down from root. free: every node's at"}, "root": {"$ref": "#/$defs/sym", "description": "Top node of a tree layout"}, "nodes": {"type": "array", "minItems": 1, "maxItems": 12, "items": {"oneOf": [{"$ref": "#/$defs/sym"}, {"type": "object", "required": ["id"], "additionalProperties": false, "properties": {"layer": {"$ref": "#/$defs/layer"}, "id": {"$ref": "#/$defs/sym"}, "label": {"$ref": "#/$defs/label", "description": "Drawn in the node in place of the id"}, "color": {"$ref": "#/$defs/color"}, "at": {"$ref": "#/$defs/pt", "description": "World position, y up (layout free)"}}}]}}, "edges": {"type": "array", "maxItems": 30, "items": {"type": "object", "required": ["from", "to"], "additionalProperties": false, "properties": {"layer": {"$ref": "#/$defs/layer"}, "from": {"$ref": "#/$defs/sym"}, "to": {"$ref": "#/$defs/sym"}, "w": {"type": "number", "description": "Edge weight, drawn mid-edge; not counted as a label"}, "label": {"$ref": "#/$defs/label", "description": "Drawn mid-edge in place of w"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean"}}}}}, "if": {"properties": {"layout": {"const": "tree"}}, "required": ["layout"]}, "then": {"required": ["root"]}},
    "c_fn": {"type": "object", "required": ["mark", "y"], "additionalProperties": false, "properties": {"mark": {"const": "fn"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "y": {"$ref": "#/$defs/expr"}, "domain": {"$ref": "#/$defs/range"}, "labelAt": {"$ref": "#/$defs/num"}}},
    "c_param": {"type": "object", "required": ["mark", "x", "y", "t"], "additionalProperties": false, "properties": {"mark": {"const": "param"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "x": {"$ref": "#/$defs/expr"}, "y": {"$ref": "#/$defs/expr"}, "t": {"$ref": "#/$defs/range"}, "labelAt": {"$ref": "#/$defs/num"}}},
    "c_shade": {"type": "object", "required": ["mark", "f", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "shade"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "f": {"$ref": "#/$defs/expr"}, "g": {"$ref": "#/$defs/expr", "default": "0"}, "from": {"$ref": "#/$defs/num"}, "to": {"$ref": "#/$defs/num"}, "var": {"enum": ["x", "y"], "default": "x", "description": "y: f and g are x = f(y), shade between them for y in [from, to]"}}},
    "c_tangent": {"type": "object", "required": ["mark", "of", "at"], "additionalProperties": false, "properties": {"mark": {"const": "tangent"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "of": {"$ref": "#/$defs/expr"}, "at": {"$ref": "#/$defs/num"}, "len": {"type": "number", "exclusiveMinimum": 0}, "point": {"type": "boolean", "default": true}}},
    "c_vline": {"type": "object", "required": ["mark", "x"], "additionalProperties": false, "properties": {"mark": {"const": "vline"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "x": {"$ref": "#/$defs/num"}}},
    "c_hline": {"type": "object", "required": ["mark", "y"], "additionalProperties": false, "properties": {"mark": {"const": "hline"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "y": {"$ref": "#/$defs/num"}}},
    "c_point": {"type": "object", "required": ["mark", "at"], "additionalProperties": false, "properties": {"mark": {"const": "point"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "open": {"type": "boolean", "default": false}}},
    "c_seg": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "seg"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}}},
    "c_arrow": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "arrow"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "both": {"type": "boolean", "default": false}}},
    "c_arc": {"type": "object", "required": ["mark", "at", "r", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "arc"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0}, "from": {"type": "number", "description": "Degrees, counterclockwise from +x"}, "to": {"type": "number", "description": "Degrees, counterclockwise from +x"}, "arrow": {"type": "boolean", "default": false, "description": "Arrowhead at the 'to' end (rotation sense)"}}},
    "c_right": {"type": "object", "required": ["mark", "at", "from", "to"], "additionalProperties": false, "description": "Right-angle mark: a small square at the corner at, between the rays to from and to", "properties": {"mark": {"const": "right"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "size": {"type": "number", "exclusiveMinimum": 0, "description": "Side of the square in world units (default: 12 px)"}}},
    "c_dim": {"type": "object", "required": ["mark", "from", "to", "label"], "additionalProperties": false, "description": "Dimension line: offset from the segment from-to, end ticks, the label at its middle", "properties": {"mark": {"const": "dim"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "side": {"enum": ["l", "r"], "default": "l", "description": "Offset side seen walking from to to"}}},
    "c_angle": {"type": "object", "required": ["mark", "at", "from", "to", "label"], "additionalProperties": false, "description": "Angle mark: an arc at the vertex at between the rays to from and to (the smaller angle), the label on the bisector", "properties": {"mark": {"const": "angle"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0, "description": "Arc radius in world units (default: 22 px)"}}},
    "c_circle": {"type": "object", "required": ["mark", "c", "r"], "additionalProperties": false, "description": "Circle shorthand: the same as arc 0 to 360", "properties": {"mark": {"const": "circle"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "c": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0}, "fill": {"type": "boolean", "default": false}}},
    "c_poly": {"type": "object", "required": ["mark", "pts"], "additionalProperties": false, "properties": {"mark": {"const": "poly"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "pts": {"type": "array", "minItems": 3, "items": {"$ref": "#/$defs/pt"}}, "fill": {"type": "boolean", "default": false}}},
    "c_text": {"type": "object", "required": ["mark", "at", "text"], "additionalProperties": false, "properties": {"mark": {"const": "text"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "text": {"$ref": "#/$defs/label"}}},
    "s_body": {"type": "object", "required": ["mark", "at", "shape"], "additionalProperties": false, "properties": {"mark": {"const": "body"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "shape": {"enum": ["box", "dot", "disk", "ring", "rod"]}, "w": {"type": "number", "exclusiveMinimum": 0}, "h": {"type": "number", "exclusiveMinimum": 0}, "r": {"type": "number", "exclusiveMinimum": 0}, "angle": {"type": "number", "description": "Degrees, counterclockwise from +x", "default": 0}, "fill": {"type": "boolean", "default": true}}},
    "s_spring": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "spring"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "coils": {"type": "integer", "minimum": 3, "maximum": 30, "default": 8}, "width": {"type": "number", "exclusiveMinimum": 0, "default": 0.3}}},
    "s_pulley": {"type": "object", "required": ["mark", "at", "r"], "additionalProperties": false, "properties": {"mark": {"const": "pulley"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0}, "mount": {"$ref": "#/$defs/pt", "description": "Draws a bracket from the axle to this point (ceiling/wall). Omit for a movable pulley."}}},
    "s_rope": {"type": "object", "required": ["mark", "pts"], "additionalProperties": false, "properties": {"mark": {"const": "rope"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "pts": {"type": "array", "minItems": 2, "items": {"$ref": "#/$defs/pt"}}}},
    "s_surface": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "surface"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "side": {"enum": ["right", "left"], "default": "right", "description": "Hatch side, looking from 'from' to 'to'. Floor drawn left→right: right = hatch below."}}},
    "s_incline": {"type": "object", "required": ["mark", "at", "base", "angle"], "additionalProperties": false, "properties": {"mark": {"const": "incline"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt", "description": "Vertex holding the angle"}, "base": {"type": "number", "exclusiveMinimum": 0}, "angle": {"type": "number", "exclusiveMinimum": 0, "exclusiveMaximum": 90}, "flip": {"type": "boolean", "default": false, "description": "Rise to the left instead of the right"}}},
    "s_force": {"type": "object", "required": ["mark", "at", "angle", "len"], "additionalProperties": false, "properties": {"mark": {"const": "force"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "angle": {"type": "number", "description": "Degrees, counterclockwise from +x"}, "len": {"type": "number", "exclusiveMinimum": 0}, "frame": {"type": "number", "default": 0, "description": "Basis rotation in degrees; angle is measured in this tilted frame (e.g. 30 = incline axes)"}}},
    "s_path": {"type": "object", "required": ["mark"], "additionalProperties": false, "properties": {"mark": {"const": "path"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "pts": {"type": "array", "minItems": 2, "items": {"$ref": "#/$defs/pt"}}, "x": {"$ref": "#/$defs/expr"}, "y": {"$ref": "#/$defs/expr"}, "t": {"$ref": "#/$defs/range"}, "domain": {"$ref": "#/$defs/range"}, "fn": {"$ref": "#/$defs/expr"}, "labelAt": {"$ref": "#/$defs/num"}, "arrow": {"type": "boolean", "default": false, "description": "Arrowhead at the end"}}, "oneOf": [{"required": ["pts"]}, {"required": ["fn", "domain"]}, {"required": ["x", "y", "t"]}]},
    "s_pivot": {"type": "object", "required": ["mark", "at"], "additionalProperties": false, "properties": {"mark": {"const": "pivot"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "size": {"type": "number", "exclusiveMinimum": 0}}},
    "s_axes": {"type": "object", "required": ["mark", "at"], "additionalProperties": false, "properties": {"mark": {"const": "axes"}, "layer": {"$ref": "#/$defs/layer"}, "at": {"$ref": "#/$defs/pt"}, "angle": {"type": "number", "description": "Degrees, counterclockwise from +x", "default": 0}, "len": {"type": "number", "exclusiveMinimum": 0}, "x": {"$ref": "#/$defs/label"}, "y": {"$ref": "#/$defs/label"}}},
    "s_point": {"type": "object", "required": ["mark", "at"], "additionalProperties": false, "properties": {"mark": {"const": "point"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "open": {"type": "boolean", "default": false}}},
    "s_seg": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "seg"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}}},
    "s_arrow": {"type": "object", "required": ["mark", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "arrow"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "both": {"type": "boolean", "default": false}}},
    "s_arc": {"type": "object", "required": ["mark", "at", "r", "from", "to"], "additionalProperties": false, "properties": {"mark": {"const": "arc"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0}, "from": {"type": "number", "description": "Degrees, counterclockwise from +x"}, "to": {"type": "number", "description": "Degrees, counterclockwise from +x"}, "arrow": {"type": "boolean", "default": false, "description": "Arrowhead at the 'to' end (rotation sense)"}}},
    "s_right": {"type": "object", "required": ["mark", "at", "from", "to"], "additionalProperties": false, "description": "Right-angle mark: a small square at the corner at, between the rays to from and to", "properties": {"mark": {"const": "right"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "size": {"type": "number", "exclusiveMinimum": 0, "description": "Side of the square in world units (default: 12 px)"}}},
    "s_dim": {"type": "object", "required": ["mark", "from", "to", "label"], "additionalProperties": false, "description": "Dimension line: offset from the segment from-to, end ticks, the label at its middle", "properties": {"mark": {"const": "dim"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "side": {"enum": ["l", "r"], "default": "l", "description": "Offset side seen walking from to to"}}},
    "s_angle": {"type": "object", "required": ["mark", "at", "from", "to", "label"], "additionalProperties": false, "description": "Angle mark: an arc at the vertex at between the rays to from and to (the smaller angle), the label on the bisector", "properties": {"mark": {"const": "angle"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "from": {"$ref": "#/$defs/pt"}, "to": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0, "description": "Arc radius in world units (default: 22 px)"}}},
    "s_circle": {"type": "object", "required": ["mark", "c", "r"], "additionalProperties": false, "description": "Circle shorthand: the same as arc 0 to 360", "properties": {"mark": {"const": "circle"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "c": {"$ref": "#/$defs/pt"}, "r": {"type": "number", "exclusiveMinimum": 0}, "fill": {"type": "boolean", "default": false}}},
    "s_poly": {"type": "object", "required": ["mark", "pts"], "additionalProperties": false, "properties": {"mark": {"const": "poly"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "pts": {"type": "array", "minItems": 3, "items": {"$ref": "#/$defs/pt"}}, "fill": {"type": "boolean", "default": false}}},
    "s_text": {"type": "object", "required": ["mark", "at", "text"], "additionalProperties": false, "properties": {"mark": {"const": "text"}, "layer": {"$ref": "#/$defs/layer"}, "color": {"$ref": "#/$defs/color"}, "dash": {"type": "boolean", "default": false}, "label": {"$ref": "#/$defs/label"}, "anchor": {"$ref": "#/$defs/anchor"}, "at": {"$ref": "#/$defs/pt"}, "text": {"$ref": "#/$defs/label"}}},
    "error": {"enum": ["sign", "op-swap", "order-ops", "arithmetic", "algebra", "off-by-factor", "units", "deg-rad", "chain-rule", "product-rule", "quotient-rule", "power-rule", "limit-plug", "domain", "components", "misread", "incomplete", "other", "fallacy", "quantifier", "negation", "counting", "off-by-one", "format"]},
    "cluck": {"type": "string", "pattern": "^(QUACK|Quack)\\.", "maxLength": 300, "description": "Cluck voice: starts with QUACK., one question/action, never the answer"},
    "proofkey": {"type": "object", "required": ["reference"], "additionalProperties": false,
      "description": "a proof item's key (W107, reworked Nov 8; server only): Cluck's grader reads reference; keys and hint guard what the student sees",
      "properties": {
        "reference": {"$ref": "#/$defs/md", "description": "the reference answer (a definition, or a full proof), plain words at Flesch-Kincaid grade 2-5 + $..$: Cluck grades on its meaning; shown (sugar) once the 3 Checks are used"},
        "keys": {"type": "array", "items": {"type": "string", "minLength": 2}, "description": "words or algebra that must not leak (e.g. (k+1)(3k+4)): a grader hint that holds one is swapped for the authored hint"},
        "hint": {"$ref": "#/$defs/cluck", "description": "one optional authored Cluck hint (FK grade 2-5): used when the grader's own hint is missing, leaks a key, or reads above grade 5"},
        "must": {"type": "array", "minItems": 1, "maxItems": 4, "items": {"type": "string", "minLength": 3, "maxLength": 200}, "description": "optional 3-4 must-hit ideas: correct when the answer hits all, partial when some, wrong when none; the hint aims at the first one missed and never states it"},
        "rubric": {"description": "legacy (pre Nov 8), ignored"},
        "hints": {"description": "legacy (pre Nov 8), ignored"}}},
    "choice": {"type": "object", "required": ["id", "md"], "additionalProperties": false, "properties": {"id": {"type": "string", "pattern": "^[a-z]$"}, "md": {"$ref": "#/$defs/md"}, "lock": {"type": "boolean", "default": false, "description": "Pin to its authored slot (none of these / DNE)"}}},
    "wrong": {"type": "object", "required": ["error", "hint"], "additionalProperties": false, "properties": {"choice": {"type": "string", "pattern": "^[a-z]$"}, "match": {"type": "string", "minLength": 1}, "re": {"type": "string", "minLength": 1}, "error": {"$ref": "#/$defs/error"}, "hint": {"$ref": "#/$defs/cluck"}, "fix": {"$ref": "#/$defs/fixkey"}}, "oneOf": [{"required": ["choice"]}, {"required": ["match"]}, {"required": ["re"]}]},
    "fixkey": {"type": "object", "required": ["answer"], "additionalProperties": false, "description": "mc pick all + fix: the corrected value for this false choice (private). Type and var come from the problem fix.", "properties": {"answer": {"type": "string", "minLength": 1}, "accept": {"type": "array", "items": {"type": "string", "minLength": 1}}, "tol": {"type": "number", "exclusiveMinimum": 0, "maximum": 0.05}, "tol_why": {"type": "string", "minLength": 1}, "tol_src": {"const": "auto"}, "points": {"type": "array", "minItems": 3, "items": {"type": "number"}}, "wrong": {"type": "array", "items": {"$ref": "#/$defs/wrong"}}}},
    "mc_pick": {"description": "an mc's pick rules (a problem, or a multi's mc part): pick all needs miss and a correct list; how only on pick all", "allOf": [
        {
          "if": {"properties": {"pick": {"const": "all"}}, "required": ["pick"]},
          "then": {"required": ["miss"], "properties": {"type": {"const": "mc"}, "correct": {"type": "array"}}},
          "else": {"properties": {"miss": false, "fix": false, "correct": {"type": "string"}}}
        },
        {
          "if": {"properties": {"type": {"const": "mc"}}, "not": {"properties": {"pick": {"const": "all"}}, "required": ["pick"]}},
          "then": {"properties": {"how": false}}
        },
        {
          "if": {"not": {"properties": {"grid": {"const": true}}, "required": ["grid"]}},
          "then": {"properties": {"correct": {"minItems": 1}}},
          "else": {"required": ["pick"], "properties": {"pick": {"const": "all"}, "fix": false}}
        }]},
    "mcpart": {"type": "object", "required": ["type", "choices", "correct", "wrong"], "additionalProperties": false,
      "description": "a multi part that is a choice: loaded as its own mc question, code + A, B, C... (codes.mjs / serve.py unfold); its fields are the mc problem's",
      "properties": {"label": {"$ref": "#/$defs/part/properties/label"}, "prompt": {"$ref": "#/$defs/part/properties/prompt"}, "type": {"const": "mc"},
        "how": {"$ref": "#/$defs/problem/properties/how"}, "choices": {"$ref": "#/$defs/problem/properties/choices"}, "shuffle": {"$ref": "#/$defs/problem/properties/shuffle"},
        "pick": {"$ref": "#/$defs/problem/properties/pick"}, "correct": {"$ref": "#/$defs/problem/properties/correct"}, "fix": {"$ref": "#/$defs/problem/properties/fix"},
        "miss": {"$ref": "#/$defs/problem/properties/miss"}, "wrong": {"$ref": "#/$defs/problem/properties/wrong"}},
      "allOf": [{"$ref": "#/$defs/mc_pick"}]},
    "rsteps": {"type": "array", "minItems": 3, "maxItems": 5, "items": {"$ref": "#/$defs/rstep"}, "description": "a repair ladder: 3-5 steps, the last one id answer (repairFaults)"},
    "rstep": {"type": "object", "required": ["id", "label", "kind"], "additionalProperties": false,
      "description": "one repair step (SCHEMA.md \"Repair ladder\"); per-kind fields and ok are cross-checked by repairFaults",
      "properties": {
        "id": {"type": "string", "pattern": "^[a-z][a-z0-9_]{0,23}$", "description": "unique in its ladder; the last step is answer"},
        "label": {"type": "string", "minLength": 1, "maxLength": 60, "description": "what the step does, no digits (twins share the ladder, so no numbers)"},
        "kind": {"enum": ["pick", "sheet", "num", "fill", "expr"]},
        "opts": {"type": "array", "minItems": 2, "maxItems": 4, "items": {"oneOf": [{"$ref": "#/$defs/choice"}, {"type": "string", "minLength": 1, "maxLength": 12}]}, "description": "pick: choices {id, md}; fill: the chips for the blank (strings)"},
        "pool": {"type": "array", "minItems": 2, "maxItems": 4, "uniqueItems": true, "items": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$"}, "description": "sheet: formula-sheet.json row ids shown as chips"},
        "tex": {"type": "string", "minLength": 1, "maxLength": 200, "description": "fill: the formula in LaTeX, no $, with exactly one ▢ (the blank)"},
        "ok": {"type": "string", "minLength": 1, "description": "the right pick id / sheet id / fill chip / num value (math.js). Only the answer step may leave it out: then the item's own key grades it"},
        "tol": {"type": "number", "exclusiveMinimum": 0, "maximum": 0.05, "description": "num: relative tolerance; absent = the item's tol rule"},
        "miss": {"type": "object", "minProperties": 1, "additionalProperties": {"type": "string", "minLength": 3, "maxLength": 160}, "description": "wrong opt -> one fixed line"},
        "fam": {"anyOf": [{"$ref": "#/$defs/error"}, {"enum": ["distribute", "drop", "reciprocal", "power", "factor", "dream", "trig", "g"]}], "description": "the error type or slip family (slips.mjs FAMILIES; tests keep the two lists equal) this step catches; needs why"},
        "why": {"type": "object", "required": ["q", "opts", "ok"], "additionalProperties": false, "description": "the principle prompt: 3 chips, distractors from the family's misconceptions (human-checked)",
          "properties": {"q": {"type": "string", "minLength": 3, "maxLength": 80}, "opts": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string", "minLength": 1, "maxLength": 80}}, "ok": {"type": "integer", "minimum": 0, "maximum": 2},
            "miss": {"type": "object", "minProperties": 1, "propertyNames": {"enum": ["0", "1", "2"]}, "additionalProperties": {"type": "string", "minLength": 3, "maxLength": 160}, "description": "wrong chip index -> one fixed line (todo 76: why a welcome tap on that chip is wrong; never the right chip)"}}}}},
    "problem": {
      "type": "object",
      "required": [
        "code",
        "type",
        "body"
      ],
      "additionalProperties": false,
      "properties": {
        "code": {
          "type": "string",
          "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)_)[A-Z][A-Z0-9]{2,5}_[A-Z0-9]{3,6}$"
        },
        "topic": {
          "type": "string",
          "pattern": "^[a-z][a-z0-9_-]{0,31}$",
          "description": "optional: the bank topics entry whose tol this question (its parts and fix) inherits when it has no tol of its own"
        },
        "tag": {
          "enum": ["momentum", "energy", "forces", "signs", "circular", "rotation", "units"],
          "description": "optional: the physics idea this item drills; pops pick their lines by it (Tony #29.4). Not topic (the tol topic)"
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 60,
          "description": "Human title, 2 to 6 words, $math$ allowed, never a slug or the answer. An Exam 4 title may start with the exam-question prefix \"Q1 · \"; the 60-char cap is the whole title, prefix included. Required from v 20261119 (schema-check.mjs, not this schema: older banks must still validate)."
        },
        "starter": {
          "type": "string",
          "minLength": 1,
          "maxLength": 60,
          "description": "The one starter chip, 3 to 9 words, a question in the student's voice, no answer leak. Required from v 20261123 (schema-check.mjs, not this schema: older banks must still validate)."
        },
        "type": {
          "enum": [
            "num",
            "expr",
            "text",
            "mc",
            "multi",
            "proof"
          ]
        },
        "grade": {"const": "lenient", "description": "proof only, optional (server only): extra-credit free writing, graded like a casual GE class: correct for real engagement with at least one course concept roughly right, partial when on topic with no real concept, wrong only when off topic or empty; wording, grammar, length and missed must ideas never lower it"},
        "len": {"type": "object", "required": ["sentences"], "additionalProperties": false, "description": "proof only, optional, SOFT: a sentence counter under the box and a gentle note outside the range; Check always works; the grader is told the target but never fails an answer on length alone",
          "properties": {"sentences": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "integer", "minimum": 1, "maximum": 50}}}},
        "proof": {
          "$ref": "#/$defs/proofkey",
          "description": "proof only (server only): the reference answer Cluck grades against, the leak keys and one optional hint"
        },
        "var": {
          "type": "string",
          "pattern": "^[a-z]$",
          "default": "x",
          "description": "expr only: the variable in answer"
        },
        "body": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/$defs/block"
          }
        },
        "ask": {
          "type": "string",
          "minLength": 3,
          "description": "optional, the question itself: Markdown like a text block (plain text + $..$ + `code`), one or two sentences that ASK (\"Using the Master Theorem, compute the running time.\"). `body` is then only the situation (givens, code, figures), with no question in it. The card shows `ask` as the bold lead under the setup; with `ask` set nothing from `body` is promoted. No `ask` = the old rule: the last sentence of the last `body` paragraph is the lead. Required from v 20261118 (bankcheck B-ASK). Never a tick instruction in `ask` or `body` (\"Tick each one\", \"Check all that apply\", \"Choose all that are...\"): the grey `how` line (or the page default for a grid) says how to answer (Tony Nov 17; bankcheck B-TICK from v 20261118)."
        },
        "how": {
          "type": "string",
          "minLength": 3,
          "maxLength": 120,
          "description": "text/multi: how to type the answer, shown right above the answer box. Plain text + $..$ + `code`."
        },
        "saccharine": {
          "type": "object",
          "additionalProperties": false,
          "description": "SUGAR mode layer (design/EASY.md schema v2). The problem's own fields are the DIET question, untouched. Server only except title, tip and the formula rows from part. A problem without it is diet-only (BANK_PSY6).",
          "properties": {
            "title": {"type": "string", "minLength": 3, "maxLength": 120, "description": "\"Practice Exam 2, Question X: [condition changed]\" (or \"Practice Exam 2, Question X\" when unchanged)"},
            "tip": {"type": "string", "minLength": 3, "maxLength": 160, "description": "one 'what to do' line on top: plain statements, never a question; plain text + $..$"},
            "part": {"type": "array", "items": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$"}, "description": "formula-sheet.json row ids, in order of use: the formula card"},
            "ladder": {"type": "object", "additionalProperties": false, "minProperties": 1,
              "description": "the formula card's thinking ladder (Tony, Oct 21): `part` rows are the big pieces; `mid` pieces pop inside their row, one per Jev hit, then `arrows` chain the rows, one per later hit. Reveal order = mid in order, then arrows in order. Needs `part`; every id must be in `part` (tests/schema.test.mjs ladderFaults)",
              "properties": {
                "mid": {"type": "array", "minItems": 1, "maxItems": 6, "description": "middle pieces, in the order they pop",
                  "items": {"type": "object", "required": ["of", "tex"], "additionalProperties": false, "properties": {
                    "of": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$", "description": "the `part` row this piece pops inside"},
                    "tex": {"type": "string", "minLength": 1, "maxLength": 120, "description": "one relation in LaTeX, no $ (like formula-sheet.json tex): a step, never the final number, never the answer's letter"},
                    "use": {"type": "string", "minLength": 1, "maxLength": 160, "description": "optional \"Use it for\": where this kind of relation applies, named with concrete cases; shows under the piece when it pops"},
                    "why": {"type": "string", "minLength": 1, "maxLength": 160, "description": "optional \"Why this\": why this step, compact math written out; shows under the piece when it pops"}}}},
                "arrows": {"type": "array", "minItems": 1, "maxItems": 7, "description": "chain arrows between neighbouring `part` rows, in the order they pop",
                  "items": {"type": "object", "required": ["from", "to"], "additionalProperties": false, "properties": {
                    "from": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$"},
                    "to": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$", "description": "the next `part` row after `from`"}}}}}},
            "key": {"type": "string", "minLength": 3, "description": "server only: the full presolved solution, plain text + LaTeX; Cluck paraphrases it"},
            "slip": {"type": "object", "additionalProperties": {"type": "string", "minLength": 3}, "description": "server only: choice id -> the slip that gives it"},
            "skills": {"$ref": "#/$defs/skills"},
            "note": {"type": "object", "additionalProperties": {"type": "object"}, "description": "server only: choice id -> the hidden NOTE for that wrong pick, written with the key (design/CLUCK-NOTE.md \"Cache\"); a single wrong pick with one skips the live NOTE call"},
            "narration": {"type": "string", "minLength": 3, "maxLength": 700, "description": "the voiceover after a wrong answer: plain spoken words, no $ or LaTeX, numbers and units spelled as said, <= 90 words"},
            "hide": {"type": "boolean", "description": "true: left out of sugar (sugar v2 prune)"},
            "split": {"type": "array", "minItems": 1, "description": "sugar: a choose-all becomes one True/False question per row, in its place (serve.py sub_problem)",
              "items": {"type": "object", "required": ["sub", "stem", "answer"], "additionalProperties": false, "properties": {
                "sub": {"type": "string", "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)_)[A-Z][A-Z0-9]{2,5}_[A-Z0-9]{3,7}$"}, "stem": {"type": "string", "minLength": 3},
                "choices": {"type": "array", "minItems": 2, "maxItems": 8, "items": {"$ref": "#/$defs/choice"}, "description": "a row with its own choices: an mc (answer = a choice id); none = True/False"},
                "answer": {"type": ["string", "boolean"], "description": "\"true\" / \"false\" (True/False row) or the right choice id"},
                "slip": {"oneOf": [{"type": "string", "minLength": 3}, {"type": "object", "additionalProperties": {"type": "string", "minLength": 3}}], "description": "the wrong pick's slip (True/False), or choice id -> slip"},
                "note": {"type": "object", "additionalProperties": {"type": "object"}, "description": "choice id -> the NOTE for that wrong pick (as saccharine.note)"},
                "skills": {"$ref": "#/$defs/skills"},
                "tip": {"type": "string", "minLength": 3, "maxLength": 200},
                "narration": {"type": "string", "minLength": 3, "maxLength": 700}}}},
            "snack": {"type": "boolean", "description": "a very easy twin of a Practice Exam question (design/REWARDS-WIRING.md); goes with top-level sugar_only"},
            "dead": {"type": "boolean", "description": "a dead-easy warm-up (T28): Bloom 1 fact pick or one-step plug-in, 3 obvious choices (L0); goes with top-level sugar_only"},
            "before": {"type": "string", "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)_)[A-Z][A-Z0-9]{2,5}_[A-Z0-9]{3,7}$", "description": "snack: the code (or split sub code) it is served right before"},
            "original": {"type": "object", "required": ["body"], "additionalProperties": false, "description": "snack: the original question and its worked solution, shown beside it (sugar side panel)",
              "properties": {"q": {"type": "integer", "minimum": 1}, "body": {"type": "array", "minItems": 1, "items": {"$ref": "#/$defs/block"}},
                "solution": {"type": "array", "items": {"type": "string", "minLength": 1}, "description": "worked lines, plain text + $..$, the original's numbers"}}}
          }
        },
        "sugar_only": {"type": "boolean", "description": "true: a sugar-only item (a snack). Diet never sees it: bank list, p/, /check, /state, /narrate, /explain"},
        "noob": {"type": "object", "required": ["tier"], "additionalProperties": false, "description": "noob ramp (DESIGN-v3 §1): author tier, 1 easy, 2 medium, 3 hard; shuffle.mjs ramp reads it",
          "properties": {"tier": {"enum": [1, 2, 3]}}},
        "welcome": {"const": true, "description": "the bank's welcome Q1 (DESIGN-v3 §2): at most one per bank, needs repair (welcome.js renders it through repair.js)"},
        "unit": {"type": "string", "maxLength": 16, "description": "num only: the answer's unit, KaTeX-safe text (\"m/s^2\", \"10^4 kg·m^2/s\", \"°C\", \"%\"); \"\" = unitless. Schema only for now: the display is W132"},
        "twist": {"type": "boolean", "description": "a twist of a real exam question; the app shows a Twist chip (todo 133)"},
        "exam_q": {"type": "integer", "minimum": 1, "maximum": 20, "description": "the item's Practice Exam position (1..20): shuffle.mjs examQ / isTpl read it before the title"},
        "twin": {"enum": ["a", "b", null], "description": "a twin of parent_template: a = same question, new numbers; b = the twisted one; null = not a twin. A twin needs parent_template. Required (key present) from v 20261207 (bankcheck B-TWIN)"},
        "twin_topic": {"type": "string", "minLength": 1, "maxLength": 40, "description": "twin only: WHAT differs, plain text; twins of one kind in one family share it (bankcheck B-TWIN)"},
        "parent_template": {"type": "string", "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)_)[A-Z][A-Z0-9]{2,5}_[A-Z0-9]{3,6}$", "description": "twin: the code of its template item in this bank (not a twin, carries repair); one a and one b per template"},
        "repair": {"type": "object", "required": ["steps"], "additionalProperties": false, "description": "server only: the repair ladder (SCHEMA.md \"Repair ladder\"); GET /repair/<code> after a recorded wrong try",
          "properties": {"steps": {"$ref": "#/$defs/rsteps"},
            "alt": {"type": "object", "required": ["steps"], "additionalProperties": false, "description": "server only: the other-representation ladder (units/sanity or diagram), served only after a twin miss",
              "properties": {"steps": {"$ref": "#/$defs/rsteps"}}}}},
        "vary": {"type": "array", "minItems": 1, "maxItems": 3, "description": "mc only: alternate number sets for a redo (SCHEMA.md \"vary\"). Server only: public() never sends it",
          "items": {"type": "object", "required": ["body", "choices"], "additionalProperties": false, "description": "one overlay: the item's body and choices with new givens. Choice ids and `correct` never change (the item's own `correct` stands)",
            "properties": {
              "body": {"$ref": "#/$defs/problem/properties/body"},
              "choices": {"$ref": "#/$defs/problem/properties/choices"},
              "wrong": {"$ref": "#/$defs/problem/properties/wrong"},
              "saccharine": {"type": "object", "required": ["key"], "additionalProperties": false, "description": "the set's own solution layer; same fields as the item's saccharine",
                "properties": {"key": {"$ref": "#/$defs/problem/properties/saccharine/properties/key"}, "tip": {"$ref": "#/$defs/problem/properties/saccharine/properties/tip"}, "slip": {"$ref": "#/$defs/problem/properties/saccharine/properties/slip"}}}}}},
        "tip": {
          "type": "string",
          "minLength": 3,
          "maxLength": 160,
          "description": "LEGACY flat form of saccharine.tip (read until the banks move to the block)."
        },
        "part": {
          "type": "array",
          "items": {"type": "string", "pattern": "^[A-Z][A-Z0-9_]{1,15}$"},
          "description": "LEGACY flat form of saccharine.part."
        },
        "key": {
          "type": "string",
          "minLength": 3,
          "description": "LEGACY flat form of saccharine.key (server only)."
        },
        "slip": {
          "type": "object",
          "additionalProperties": {"type": "string", "minLength": 3},
          "description": "LEGACY flat form of saccharine.slip (server only)."
        },
        "choices": {
          "type": "array",
          "minItems": 2,
          "maxItems": 8,
          "items": {
            "$ref": "#/$defs/choice"
          }
        },
        "shuffle": {
          "type": "boolean",
          "default": true,
          "description": "mc: shuffle choices per browser (locked ones keep their slot). false = authored order."
        },
        "choice_style": {
          "enum": ["text", "math"],
          "default": "text",
          "description": "mc, optional (MCX-1): how the single-choice tiles look. text (default) = a bento grid of equal tiles (2 columns; 1 when a choice would wrap to 3+ lines), words left-aligned, a short last row centred, the dim letter at the words' size in its own column. math = the bento: tiles side by side where they fit, content centred, the letter top-left. Pick-all takes the same field (MCX-4); its tick box sits in the right column."
        },
        "parts": {
          "type": "array",
          "minItems": 2,
          "maxItems": 26,
          "items": {
            "if": {"properties": {"type": {"const": "mc"}}, "required": ["type"]},
            "then": {"$ref": "#/$defs/mcpart"},
            "else": {"$ref": "#/$defs/part"}
          },
          "description": "multi: the answer boxes, in order (2-4; up to 26 when a part is an mc: unfold makes one mc question per part)"
        },
        "form": {
          "type": "string",
          "minLength": 1,
          "description": "num (server only): the answer as one expression of plain numbers, e.g. 1/((4/3)^2+(1/3)^2+(2/3)^2). Must equal answer. The 10 slip families of slips.py are derived from it (runtime hints + tools/slips.py)"
        },
        "ignore_slips": {
          "type": "array",
          "items": {"type": "string", "minLength": 1},
          "description": "num (server only): slip values that get no family hint and need no wrong entry (exempt from SAME and CLASH)"
        },
        "answer": {
          "type": "string",
          "minLength": 1,
          "description": "math.js syntax (ln ok, e^(-6), pi, sqrt(), sin(30 deg)) or exactly \"dne\""
        },
        "accept": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "description": "text: other spellings that also count as correct"
        },
        "points": {
          "type": "array",
          "minItems": 3,
          "items": {
            "type": "number"
          },
          "description": "expr only: sample values of var"
        },
        "tol": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 0.05,
          "description": "Relative tolerance. Default 0.02 for num, 1e-06 for expr. Zero key: absolute 1e-9."
        },
        "tol_why": {
          "type": "string",
          "minLength": 1,
          "description": "One line: why this tol fits the question and topic (author), or the wiggle test's line (tools/tol.py)."
        },
        "tol_src": {
          "const": "auto",
          "description": "tools/tol.py --write's nested-wiggle tol (re-computed on each run); absent = an author tol (or the wiggle test's 1e-4). An author tol at any level beats auto."
        },
        "pick": {
          "enum": [
            "one",
            "all"
          ],
          "default": "one",
          "description": "mc only. all = checkboxes, the ticked set is graded all or nothing (design/CHOOSE-ALL.md)"
        },
        "correct": {
          "oneOf": [
            {
              "type": "string",
              "pattern": "^[a-z]$"
            },
            {
              "type": "array",
              "minItems": 0,
              "uniqueItems": true,
              "items": {
                "type": "string",
                "pattern": "^[a-z]$"
              }
            }
          ],
          "description": "mc: id of the right choice (pick all: every right id, 1+; a grid: 0+, [] = none of them)"
        },
        "grid": {
          "const": true,
          "description": "pick all only, opt-in: a quiz grid (design/CHOOSE-ALL.md §2b). Any set may be the key: [] (none), one row, or every row; 2+ rows; tries as 3+ choices (two)"
        },
        "fix": {
          "type": "object",
          "required": ["type"],
          "additionalProperties": false,
          "properties": {"type": {"enum": ["num", "expr", "text"]}, "how": {"type": "string", "minLength": 3, "maxLength": 20, "description": "the fix box placeholder: 20 characters at most so it fits a 375px phone"}, "var": {"type": "string", "pattern": "^[a-z]$"}},
          "description": "mc pick all, prove mode (public): every X'd row needs a typed fix of this type; each false choice's wrong entry holds its fix answer"
        },
        "miss": {
          "$ref": "#/$defs/cluck",
          "description": "mc pick all: hint when every tick is right but a right choice is missing. Never names it."
        },
        "wrong": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/wrong"
          },
          "description": "Known wrong answers -> error type + Cluck hint"
        },
        "nudge": {
          "$ref": "#/$defs/cluck",
          "description": "freeform: hint for a wrong answer that matches nothing"
        }
      },
      "allOf": [
        {
          "if": {
            "properties": {
              "type": {
                "const": "mc"
              }
            }
          },
          "then": {
            "required": [
              "choices",
              "correct",
              "wrong"
            ],
            "properties": {
              "answer": false,
              "points": false,
              "tol": false,
              "var": false,
              "nudge": false,
              "parts": false,
              "accept": false
            }
          }
        },
        {"$ref": "#/$defs/mc_pick"},
        {
          "if": {"not": {"properties": {"parts": {"contains": {"properties": {"type": {"const": "mc"}}, "required": ["type"]}}}}},
          "then": {"properties": {"parts": {"maxItems": 4}}}
        },
        {
          "if": {"not": {"properties": {"type": {"const": "mc"}}}},
          "then": {"properties": {"pick": false, "choice_style": false}}
        },
        {
          "if": {"not": {"properties": {"type": {"const": "num"}}}},
          "then": {"properties": {"unit": false}}
        },
        {
          "if": {"properties": {"type": {"const": "proof"}}, "required": ["type"]},
          "then": {"required": ["proof", "how"], "properties": {"answer": false, "accept": false, "choices": false, "correct": false, "parts": false, "points": false,
            "tol": false, "var": false, "shuffle": false, "wrong": false, "nudge": false, "form": false}},
          "else": {"properties": {"proof": false, "len": false, "grade": false}}
        },
        {
          "if": {
            "properties": {
              "type": {
                "const": "num"
              }
            }
          },
          "then": {
            "required": [
              "answer"
            ],
            "properties": {
              "choices": false,
              "correct": false,
              "points": false,
              "var": false,
              "parts": false,
              "shuffle": false,
              "accept": false
            }
          }
        },
        {
          "if": {
            "properties": {
              "type": {
                "const": "expr"
              }
            }
          },
          "then": {
            "required": [
              "answer",
              "points"
            ],
            "properties": {
              "choices": false,
              "correct": false,
              "parts": false,
              "shuffle": false,
              "accept": false
            }
          }
        },
        {
          "if": {
            "properties": {
              "type": {
                "const": "text"
              }
            }
          },
          "then": {
            "required": [
              "answer",
              "how"
            ],
            "properties": {
              "choices": false,
              "correct": false,
              "points": false,
              "tol": false,
              "var": false,
              "parts": false,
              "shuffle": false
            }
          }
        },
        {
          "if": {
            "properties": {
              "type": {
                "const": "multi"
              }
            }
          },
          "then": {
            "required": [
              "parts",
              "how"
            ],
            "properties": {
              "choices": false,
              "correct": false,
              "answer": false,
              "points": false,
              "tol": false,
              "var": false,
              "accept": false,
              "shuffle": false,
              "wrong": false
            }
          }
        }
      ]
    },
    "part": {
      "type": "object",
      "required": [
        "type",
        "answer"
      ],
      "additionalProperties": false,
      "properties": {
          "form": {
            "type": "string",
            "minLength": 1,
            "description": "num (server only): the answer as one expression of plain numbers, e.g. 1/((4/3)^2+(1/3)^2+(2/3)^2). Must equal answer. The 10 slip families of slips.py are derived from it (runtime hints + tools/slips.py)"
          },
          "ignore_slips": {
            "type": "array",
            "items": {"type": "string", "minLength": 1},
            "description": "num (server only): slip values that get no family hint and need no wrong entry (exempt from SAME and CLASH)"
          },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12,
          "description": "Shown in the box; default A, B, C, D"
        },
        "prompt": {
          "$ref": "#/$defs/md",
          "description": "The sub-question for this box, shown next to it as \"a)\", \"b)\"... Markdown + $..$ KaTeX, same as a text block. Not for typing instructions: those go in the problem's how."
        },
        "type": {
          "enum": [
            "num",
            "expr",
            "text"
          ]
        },
        "answer": {
          "type": "string",
          "minLength": 1
        },
        "accept": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "description": "text: other spellings that also count as correct"
        },
        "points": {
          "type": "array",
          "minItems": 3,
          "items": {
            "type": "number"
          },
          "description": "expr only: sample values of var"
        },
        "tol": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 0.05,
          "description": "Relative tolerance. Default 0.02 for num, 1e-06 for expr. Zero key: absolute 1e-9."
        },
        "tol_why": {
          "type": "string",
          "minLength": 1,
          "description": "One line: why this tol fits the question and topic (author), or the wiggle test's line (tools/tol.py)."
        },
        "tol_src": {
          "const": "auto",
          "description": "tools/tol.py --write's nested-wiggle tol (re-computed on each run); absent = an author tol (or the wiggle test's 1e-4). An author tol at any level beats auto."
        },
        "var": {
          "type": "string",
          "pattern": "^[a-z]$",
          "default": "x",
          "description": "expr only: the variable in answer"
        },
        "wrong": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/wrong"
          }
        },
        "unit": {"type": "string", "maxLength": 16, "description": "num part only: the answer's unit, KaTeX-safe text (\"m/s^2\", \"10^4 kg·m^2/s\", \"°C\", \"%\"); \"\" = unitless. Schema only for now: the display is W132"}
      },
      "allOf": [
        {
          "if": {"not": {"properties": {"type": {"const": "num"}}}},
          "then": {"properties": {"unit": false}}
        },
        {
          "if": {
            "properties": {
              "type": {
                "const": "expr"
              }
            }
          },
          "then": {
            "required": [
              "points"
            ]
          }
        }
      ]
    }
  }
}
```

## Skills (skills.json): the algebra a question needs

Many students in these gen-ed courses are shaky on algebra (Tony, Oct 5). Each question can list the algebra skills it needs in `saccharine.skills` (1 to 6 ids, most important first). The ids come from `skills.json`, the one catalog. A catalog entry has an `id`, a `family`, the `idea` in plain words (no calculus), the usual `slip`, and the `visual` move that teaches it. Cluck's prompt gets the ideas, so he explains the skill along with the physics. The live figures (brain `topics/cluck-visual-plan.md`) target the same ids.

Rules:
- List only skills a student must use on THIS question, not every skill in the chapter.
- A missing skill goes into `skills.json` first. Tests fail on an unknown id.
- `skills` is server only (inside `saccharine`), like `key` and `slip`.

<!-- schema: skills -->
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "skills.json: the algebra skill catalog",
  "type": "object",
  "required": ["v", "families", "skills"],
  "additionalProperties": false,
  "properties": {
    "v": {"const": 1},
    "about": {"type": "string"},
    "families": {"type": "object", "minProperties": 1, "additionalProperties": {"type": "string", "minLength": 3}, "propertyNames": {"pattern": "^[a-z][a-z0-9_]{1,15}$"}},
    "skills": {"type": "array", "minItems": 1, "items": {"type": "object", "required": ["id", "family", "idea", "slip", "visual"], "additionalProperties": false, "properties": {
      "id": {"type": "string", "pattern": "^[a-z][a-z0-9_]{2,31}$"},
      "family": {"type": "string"},
      "idea": {"type": "string", "minLength": 10, "maxLength": 240, "description": "plain words, no calculus"},
      "slip": {"type": "string", "minLength": 10, "maxLength": 200, "description": "the usual mistake"},
      "visual": {"type": "string", "minLength": 10, "maxLength": 200, "description": "the visual move that teaches it"}}}}
  }
}
```

## JSON Schema: scene (the visual language)
One visual, data only: params, derive (math.js over params and `t`), marks / symbols, handles, knobs, timeline, trace, reveal.
The 10 concepts are in `design/VISUAL-LANGUAGE.md` §3. Each wrong pick's goal (SEE → SAY, the predict-observe-explain prompt) is in
`design/VISUAL-GOALS.md`. The enums are closed. `reveal.after: "interact"` = after the student moves the scene (Tony, Oct 6: the value only after interaction).
`tests/scene.test.mjs` also checks what a schema can't: every expression compiles in math.js and names only params, derives, `t` and math.js functions;
handles, knobs, keyframes and the drive bind real params; reveal and trace name real mark ids.

<!-- schema: scene -->
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "stem-stuff scene (v1): the data-only visual language of design/VISUAL-LANGUAGE.md §3. Goals: design/VISUAL-GOALS.md",
  "type": "object",
  "required": [
    "v",
    "marks"
  ],
  "additionalProperties": false,
  "properties": {
    "v": {
      "const": 1
    },
    "goal": {
      "type": "object",
      "description": "why this visual exists (VISUAL-GOALS.md): a wrong pick's slip, SEE -> SAY, the POE prediction",
      "required": [
        "see",
        "say"
      ],
      "additionalProperties": false,
      "properties": {
        "pick": {
          "type": "string",
          "pattern": "^[a-z]$"
        },
        "slip": {
          "type": "string",
          "minLength": 1
        },
        "skill": {
          "type": "string",
          "pattern": "^[a-z_]+$"
        },
        "see": {
          "type": "string",
          "minLength": 1
        },
        "say": {
          "type": "string",
          "minLength": 1
        },
        "predict": {
          "type": "string",
          "minLength": 1
        },
        "approach": {
          "const": "poe"
        }
      }
    },
    "view": {
      "type": "object",
      "required": [
        "x",
        "y"
      ],
      "additionalProperties": false,
      "properties": {
        "x": {
          "$ref": "#/$defs/range"
        },
        "y": {
          "$ref": "#/$defs/range"
        }
      }
    },
    "params": {
      "type": "object",
      "propertyNames": {
        "$ref": "#/$defs/name"
      },
      "additionalProperties": {
        "type": "object",
        "required": [
          "min",
          "max",
          "init"
        ],
        "additionalProperties": false,
        "properties": {
          "min": {
            "type": "number"
          },
          "max": {
            "type": "number"
          },
          "step": {
            "type": "number",
            "exclusiveMinimum": 0
          },
          "init": {
            "type": "number"
          },
          "unit": {
            "type": "string",
            "maxLength": 12
          }
        }
      }
    },
    "derive": {
      "type": "object",
      "propertyNames": {
        "$ref": "#/$defs/name"
      },
      "additionalProperties": {
        "type": "string",
        "minLength": 1
      }
    },
    "marks": {
      "type": "array",
      "minItems": 1,
      "items": {
        "$ref": "#/$defs/mark"
      }
    },
    "handles": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "bind",
          "on",
          "constraint"
        ],
        "additionalProperties": false,
        "properties": {
          "bind": {
            "$ref": "#/$defs/name"
          },
          "on": {
            "type": "string",
            "pattern": "^[A-Za-z_][A-Za-z0-9_]*(\\.[a-z]+)?$"
          },
          "constraint": {
            "type": "string",
            "pattern": "^(free|onX|onY|onPath:[A-Za-z_][A-Za-z0-9_]*|radial:\\[-?[0-9.]+,-?[0-9.]+\\])$"
          },
          "snap": {
            "type": "number",
            "exclusiveMinimum": 0
          }
        }
      }
    },
    "knobs": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "bind",
          "kind"
        ],
        "additionalProperties": false,
        "properties": {
          "bind": {
            "$ref": "#/$defs/name"
          },
          "kind": {
            "enum": [
              "slider",
              "stepper",
              "toggle",
              "select"
            ]
          },
          "label": {
            "type": "string"
          },
          "options": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "minItems": 2
          }
        }
      }
    },
    "timeline": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "keys": {
          "type": "array",
          "items": {
            "type": "object",
            "required": [
              "at",
              "set"
            ],
            "additionalProperties": false,
            "properties": {
              "at": {
                "type": "number",
                "minimum": 0
              },
              "set": {
                "type": "object",
                "propertyNames": {
                  "$ref": "#/$defs/name"
                },
                "additionalProperties": {
                  "type": "number"
                }
              },
              "ease": {
                "$ref": "#/$defs/ease"
              }
            }
          }
        },
        "drive": {
          "type": "object",
          "required": [
            "param",
            "from",
            "to",
            "dur"
          ],
          "additionalProperties": false,
          "properties": {
            "param": {
              "$ref": "#/$defs/name"
            },
            "from": {
              "$ref": "#/$defs/val"
            },
            "to": {
              "$ref": "#/$defs/val"
            },
            "dur": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 20000
            },
            "ease": {
              "$ref": "#/$defs/ease"
            }
          }
        },
        "stepMs": {
          "type": "number",
          "minimum": 100,
          "maximum": 5000
        },
        "ease": {
          "$ref": "#/$defs/ease"
        },
        "controls": {
          "type": "array",
          "items": {
            "enum": [
              "prev",
              "play",
              "next",
              "reset"
            ]
          },
          "uniqueItems": true
        }
      }
    },
    "trace": {
      "type": "array",
      "maxItems": 200,
      "items": {
        "type": "object",
        "required": [
          "op",
          "args"
        ],
        "additionalProperties": false,
        "properties": {
          "op": {
            "enum": [
              "visit",
              "mark",
              "unmark",
              "swap",
              "set",
              "push",
              "pop",
              "highlightEdge",
              "enqueue",
              "dequeue",
              "gateOut"
            ]
          },
          "args": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": [
                "string",
                "number",
                "boolean"
              ]
            }
          },
          "note": {
            "type": "string"
          }
        }
      }
    },
    "reveal": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "after",
          "show"
        ],
        "additionalProperties": false,
        "properties": {
          "after": {
            "type": "string",
            "pattern": "^(answer|interact|step:[0-9]+|param:.+)$"
          },
          "show": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": "string"
            }
          }
        }
      }
    }
  },
  "$defs": {
    "name": {
      "type": "string",
      "pattern": "^[A-Za-z_][A-Za-z0-9_]*$"
    },
    "range": {
      "type": "array",
      "prefixItems": [
        {
          "type": "number"
        },
        {
          "type": "number"
        }
      ],
      "items": false,
      "minItems": 2
    },
    "ease": {
      "enum": [
        "linear",
        "inOut",
        "out",
        "step"
      ]
    },
    "val": {
      "oneOf": [
        {
          "type": "number"
        },
        {
          "type": "string",
          "pattern": "^="
        }
      ]
    },
    "mark": {
      "type": "object",
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/name"
        },
        "mark": {
          "enum": [
            "fn",
            "param",
            "shade",
            "tangent",
            "vline",
            "hline",
            "point",
            "seg",
            "line",
            "arrow",
            "arc",
            "poly",
            "path",
            "rect",
            "circle",
            "text",
            "tex",
            "node",
            "edge",
            "bar",
            "body",
            "spring",
            "pulley",
            "rope",
            "surface",
            "incline",
            "force",
            "pivot",
            "axes"
          ]
        },
        "sym": {
          "enum": [
            "block",
            "cart",
            "ball",
            "spring",
            "pulley",
            "incline",
            "ground",
            "vector",
            "gate:AND",
            "gate:OR",
            "gate:NOT",
            "gate:XOR",
            "state",
            "arrayCell",
            "stackFrame"
          ]
        }
      },
      "oneOf": [
        {
          "required": [
            "mark"
          ],
          "not": {
            "required": [
              "sym"
            ]
          }
        },
        {
          "required": [
            "sym"
          ],
          "not": {
            "required": [
              "mark"
            ]
          }
        }
      ]
    }
  }
}
```

## JSON Schema: Copy button payload
What the Copy button puts on the clipboard (details: `copy/COPY-PAYLOAD.md`).

<!-- schema: copy -->
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "stem-stuff Copy button payload (v1). See copy/COPY-PAYLOAD.md",
  "type": "object",
  "required": [
    "v",
    "code",
    "subject",
    "start",
    "copied",
    "final",
    "tries",
    "hints",
    "explain",
    "hist"
  ],
  "additionalProperties": false,
  "properties": {
    "v": {
      "const": 1,
      "description": "payload schema version"
    },
    "code": {
      "type": "string",
      "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)_)[A-Z][A-Z0-9]{2,5}_[A-Z0-9]{3,6}$"
    },
    "subject": {
      "type": "string",
      "pattern": "^(?!(?:BANK|DIET|SUGAR|ADMIN|UNADMIN)$)[A-Z][A-Z0-9]{2,5}$"
    },
    "start": {
      "$ref": "#/$defs/iso",
      "description": "when the problem was opened; every t is seconds after this"
    },
    "copied": {
      "$ref": "#/$defs/iso"
    },
    "final": {
      "description": "last try, or null if none",
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "required": [
            "a",
            "v"
          ],
          "additionalProperties": false,
          "properties": {
            "a": {
              "type": "string"
            },
            "l": {
              "$ref": "#/$defs/letter"
            },
            "part": {
              "type": "integer",
              "minimum": 0,
              "maximum": 3,
              "description": "multi: which part (0 = a) this try was for"
            },
            "v": {
              "$ref": "#/$defs/verdict"
            }
          }
        }
      ]
    },
    "tries": {
      "type": "array",
      "maxItems": 200,
      "items": {
        "type": "object",
        "required": [
          "t",
          "a",
          "v"
        ],
        "additionalProperties": false,
        "properties": {
          "t": {
            "$ref": "#/$defs/t"
          },
          "a": {
            "type": "string",
            "maxLength": 500,
            "description": "what was typed; MC: the choice text"
          },
          "c": {
            "type": "string",
            "pattern": "^[a-z]$",
            "description": "MC choice id"
          },
          "l": {
            "$ref": "#/$defs/letter"
          },
          "part": {
            "type": "integer",
            "minimum": 0,
            "maximum": 3,
            "description": "multi: which part (0 = a) this try was for"
          },
          "v": {
            "$ref": "#/$defs/verdict"
          }
        }
      }
    },
    "hints": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "object",
        "required": [
          "t",
          "n",
          "kind"
        ],
        "additionalProperties": false,
        "properties": {
          "t": {
            "$ref": "#/$defs/t"
          },
          "part": {
            "type": "integer",
            "minimum": 0,
            "maximum": 3,
            "description": "multi: which part (0 = a) the hint was for; n then counts that part's wrong tries"
          },
          "n": {
            "type": "integer",
            "minimum": 1
          },
          "kind": {
            "type": "string",
            "pattern": "^[a-z]+(-[a-z]+)*$",
            "description": "error type from MC.md section 6, or nudge, or spot (a SLIP_TIE collision hint that points to a place)"
          }
        }
      }
    },
    "explain": {
      "type": "string"
    },
    "hist": {
      "type": "object",
      "required": [
        "n",
        "kept",
        "edits"
      ],
      "additionalProperties": false,
      "properties": {
        "n": {
          "type": "integer",
          "minimum": 0,
          "description": "distinct snapshots recorded"
        },
        "kept": {
          "type": "integer",
          "minimum": 0,
          "description": "snapshots kept after thinning"
        },
        "edits": {
          "type": "array",
          "maxItems": 120,
          "items": {
            "type": "object",
            "required": [
              "t",
              "at",
              "del",
              "ins"
            ],
            "additionalProperties": false,
            "properties": {
              "t": {
                "$ref": "#/$defs/t"
              },
              "at": {
                "type": "integer",
                "minimum": 0
              },
              "del": {
                "type": "integer",
                "minimum": 0
              },
              "ins": {
                "type": "string"
              }
            }
          }
        }
      }
    }
  },
  "$defs": {
    "iso": {
      "type": "string",
      "pattern": "^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(\\.\\d+)?Z$"
    },
    "t": {
      "type": "number",
      "minimum": 0
    },
    "letter": {
      "enum": [
        "A",
        "B",
        "C",
        "D",
        "E"
      ]
    },
    "verdict": {
      "enum": [
        "correct",
        "wrong",
        "invalid",
        "locked",
        "egg",
        "pending"
      ],
      "description": "pending: recorded before server grading exists (no POST /check yet)"
    }
  }
}
```

## Formula ladder and the "?" docs (sugar; Tony, Oct 21)

`saccharine.ladder` turns the Key formulas card into a ladder: `{ "mid": [{ "of": "KE", "tex": "v_2 = v_1\\frac{r_1}{r_2}" }], "arrows": [{ "from": "TORQUE", "to": "L_IW" }] }`.
- Big pieces = the `part` rows; the card starts with only these. 
- A `mid` piece may carry `use` and `why` (Tony, Oct 23), each 1–160 chars: `use` ("Use it for") names where this kind of relation applies, in general, not this question ("Spin of things going around a center. Orbits, a ball on a string, people spinning on a rope."); `why` ("Why this") says why this step ("Two people spin. mvr for one + mvr for the other."). They show as two quiet labeled lines ("Use it for", "Why this") right under their piece, hidden until the piece pops. Only the newest piece keeps them open: when the next step pops, the older piece folds them behind an inline "why?" button that opens them in place (no hover tooltip). Authoring rules (brain feedback-specs-2026-10-21, "Tooltip authoring rules"): about grade-2 reading, 1–2 very short sentences; an abstract word gets concrete cases; compact math is written out (2mvr → mvr + mvr); every symbol named in words; never a final number, never a letter.
- `mid` pieces pop inside their `of` row, one per reveal, in order; then each `arrows` entry shows, one per reveal. When all are out the ladder is done.
- Rules, checked by `ladderFaults` in `tests/schema.test.mjs`: needs `part`; `of`, `from` and `to` are `part` ids; an arrow joins two NEIGHBOURS of `part` (`from` is the row right before `to`), no repeats; `tex` renders in KaTeX. Aim for `mid` about 70% of the steps (Tony: "reveals up to like 70%, then arrows").
- serve.py sends `ladder` to the browser in sugar only (`ladder()` drops entries `part` cannot show). app.js `window.stemLadder.step()` reveals the next piece (Jev, lane 4, calls it); without a caller nothing reveals.
- An arrow listed in `arrows` starts hidden; a chain link the ladder does not list stays drawn as today. A card without a `ladder` is unchanged.

Each formula row on the card has a small "?" that opens a popover (popover.js, variant `doc`, design/POPOVER.md; tap only, built on open, removed on close, one at a time) from the sheet's `doc`; it shows the row's formula again, then `purpose` as its title, then the rest: `{ "purpose": "one plain line: what the formula is for", "sym": [{ "s": "v_x", "m": "<= 8 words", "u": "m/s" }], "when": "<= 15 words", "ex": "one line, numbers that check" }` (formula-sheet.json v3; serve.py `sheet()` passes `doc` through). A row without a `doc` has no "?". No AI. `purpose` (optional, Oct 23) is the title, above the symbols; it names its symbols in words. `purpose` follows the same tooltip authoring rules. `use`, `why` and `purpose`, when present, are non-empty strings (ladderFaults, docFaults).

## Repair ladder, noob tier, welcome, twins (DESIGN-v3 §1–3)

Five per-item fields, all optional, top level next to `saccharine`. The `problems` schema shapes them; `repairFaults` (tests/schemas.mjs) checks the rest. `node tools/schema-check.mjs` runs both on every bank; `--repair` adds the front-door bank's need: exactly one `welcome` item and `repair` on its templates. Fixture: `tests/fixtures/repair-p2x.json`.

**`noob`**: `"noob": { "tier": 2 }`. The noob ramp's author tier: 1 easy, 2 medium, 3 hard (shuffle.mjs `ramp`). Public.

**`welcome`**: `"welcome": true`. The bank's welcome Q1, shown first on a fresh open through repair.js in the `welcome` variant (welcome.js). At most one per bank. It needs a `repair` (its sub-steps). Public.

**`twin`, `parent_template`**: `"twin": "a", "parent_template": "PHYS_RPA"`. A redo twin of its template: `a` = same question, new numbers (opens after a repair); `b` = the twisted one (queued after the `a` twin wins). Every twin names its template; the template is in the same bank, is not a twin, and carries `repair`. At most one `a` and one `b` per template. `parent_template` only on a twin. Both public.

**`repair`** (server only: `public()` never sends it; `GET /repair/<code>` does, after a recorded wrong try, and `alt` only after a twin miss is recorded; the `welcome` item's before any try, since its ladder is the question). `public()` ships only `has_repair: true` (the item or its template has steps; the app sends GET /repair after a miss only then). Hand-written per template; twins use their template's ladder. The response adds `sheet` = `{id: tex}` for the formula-sheet ids its `sheet` steps offer.

```json
"repair": {
  "steps": [
    { "id": "given", "label": "Name the unknown", "kind": "pick", "opts": [{ "id": "a", "md": "$v_f$" }, { "id": "b", "md": "$m_2$" }], "ok": "a",
      "miss": { "b": "You already know $m_2$. Read the stem again." } },
    { "id": "sheet", "label": "Which line on the sheet?", "kind": "sheet", "pool": ["MOM_CONS", "KE", "IMPULSE"], "ok": "MOM_CONS",
      "miss": { "KE": "KE is energy, not momentum. These carts stick, so you need momentum conservation.", "IMPULSE": "Impulse is force times time. You need the total momentum before and after." } },
    { "id": "signs", "label": "Set the signs", "kind": "fill", "tex": "v_f=\\frac{m_1v_1 \\,▢\\, m_2v_2}{m_1+m_2}", "opts": ["+", "−", "×"], "ok": "−",
      "miss": { "+": "Adding both momenta as positive ignores that the carts move opposite ways. Give the second a minus.", "×": "Multiplying the terms is not momentum conservation. Add the momenta with the right signs." },
      "fam": "sign", "why": { "q": "Why a minus here?", "opts": ["the carts move opposite ways", "momentum is always negative", "a minus means slowing down"], "ok": 0,
        "miss": { "1": "Momentum is not always negative. Here the minus comes from the second cart's opposite direction.", "2": "A minus does not mean slowing down. It records which way the second cart moves." } } },
    { "id": "answer", "label": "Final answer", "kind": "num", "ok": "4/3", "tol": 0.02 }
  ],
  "alt": { "steps": [
    { "id": "units", "label": "Units of momentum", "kind": "pick", "opts": [{ "id": "a", "md": "$\\text{kg·m/s}$" }, { "id": "b", "md": "$\\text{kg·m/s}^2$" }], "ok": "a",
      "miss": { "b": "That is the unit of force. Momentum is mass times speed, so no square on the seconds." },
      "why": { "q": "Why these units?", "opts": ["mass times speed", "mass times acceleration", "force times time squared"], "ok": 0,
        "miss": { "1": "Mass times acceleration is force. Momentum uses speed, not acceleration.", "2": "Force times time squared is not momentum. Force times time is impulse." } } },
    { "id": "sanity", "label": "Faster or slower than the first cart?", "kind": "pick", "opts": [{ "id": "a", "md": "slower" }, { "id": "b", "md": "faster" }], "ok": "a",
      "miss": { "b": "The second cart moves opposite ways, so its momentum subtracts. The result is slower than the first cart." } },
    { "id": "answer", "label": "Final answer", "kind": "num", "ok": "4/3", "tol": 0.02 }
  ] }
}
```
- `steps` = the ladder shown after a miss; `alt` = the other representation (units/sanity check or a diagram) shown after a twin miss, never the same ladder twice. Both follow the step rules.
- A step: `id` (`a-z0-9_`, unique in its ladder), `label` (≤ 60 chars, **no digits**: twins share the ladder), `kind`, `ok`, and per kind: `pick` → `opts` 2–4 `{ id, md }`, `ok` = an opt id; `sheet` → `pool` 2–4 formula-sheet.json row ids, `ok` in `pool`; `fill` → `tex` (LaTeX, no `$`, exactly one `▢`) + `opts` 2–4 chip strings, `ok` = one of them; `num` → `ok` a math.js value, optional `tol`. `miss`: wrong opt → one fixed line. Required for every wrong option from `v` 20261222 (see "Reasons for wrong taps"); optional before it.
- **3–5 steps; the last `id` is `answer`.** Only `answer` may leave out `ok` (and a `pick` answer its `opts`): then the item's own key (`correct` / `answer`) and choices grade it, which is how a twin reuses its template's ladder.
- `fam`: the slip family (`slips.mjs` `FAMILIES`) or `wrong` error type this step catches; a miss in that family blanks this step. Every `fam` step has a `why`.
- `why`: `{ "q", "opts": [3 chips], "ok": index }`, the principle prompt; distractors come from that family's misconceptions and are human-checked. `miss`: wrong chip index (`"0"`..`"2"`) → one fixed line, shown in every ladder (`repair.js` `tryWhy`) instead of the generic hint. Required for every wrong chip from `v` 20261222; optional before it. Every ladder has at least one `why` (a ladder with no `fam` carries it on the step that asks "which principle?").

**Reach the key before the answer.** This rule holds for `steps` and `alt.steps`; it is advice for writers, not a code check.

Before the last `answer` step, the whole stack of solved lines plus the stem must make the key reachable: starting from the last solved line, one algebra step or one number plug-in gives the key, using only symbols the ladder or the stem names.
A law, a formula, or a link between two symbols that no line names is a new idea, so the key is not reachable.

Test it with a second reader who sees only the stem and the solved lines: if they get the key without a new idea, it passes.

- Bad example (ZJ8's physics, in symbols): the solved lines give $W_g=mg(d+x)\sin\theta$, height $L\sin\theta$ and $d=L-x$; the five choices are look-alike formulas for $d$, but no line links $L$ to $k$, $m$ and $g$.
- Good example: add $\frac{kx^2}{2}=mgL\sin\theta$; then $L=kx^2/(2mg\sin\theta)$ and $d=L-x$ give the key.

### Reasons for wrong taps

From `v` 20261222 every wrong option a student can tap has its own reason; older banks are unchanged. A tap is:
- an `mc` item or an `mc` part of a `multi` whose `correct` is one letter: every choice that is not `correct` has a `wrong[]` entry with that `choice` and a non-empty `hint`. Mc pick all (including `grid: true`) follows the same rule for every choice not in `correct`; the single `miss` string is already required by the schema.
- a repair step (`repair.steps` or `repair.alt.steps`) of kind `pick`, `fill` or `sheet`: every option (`opts` ids or strings; `pool` for `sheet`) that is not `ok` has `miss[option]`. A final `answer` step with no `opts` uses the item's own choices and is skipped; `num` and `expr` steps are typed, not tapped, and are skipped.
- a `why` of any step: every index that is not `ok` has `why.miss["<index>"]`.

`node tools/bank_tools/schema-check.mjs` fails a `v >= 20261222` bank on a missing line, a filler line, or a copied line. A line is filler when, after trimming, stripping one leading and one trailing `QUACK.` or `QUACK!` (any case), collapsing spaces and lowering case, it has fewer than 5 words or matches one of these whole lines (final `.` or `!` optional): `try again`, `not quite`, `look again`, `read it again`, `check your work`, `good try, read the question once more`, or `try again` followed only by `please`. A copied line is the same normalised line used for two wrong options of the same group (one question's choices, one step, one why); the later option fails. One fault per tap, first match wins: missing, then filler, then copy.

How to write one:
1. Say what went wrong with THIS option (the slip), in words a 12 year old reads.
2. Then the next move or the right idea.
3. One or two short sentences, at most 160 characters in step and `why` lines. Do not give the final answer.
4. Kind and a bit funny is fine (Cluck is a duck: `QUACK.`). Never blame the student.
5. Never filler: "Try again" is not a reason.

Two carts example (the `repair` above):
- Good (`given` option `b`): "You already know $m_2$ from the stem. The question asks for the final speed $v_f$."
- Good (`signs` option `+`): "The carts move opposite ways, so the second momentum is negative. Put a minus before $m_2v_2$."
- Bad (`signs` option `×`): "QUACK. Try again." It names no slip and gives no next move.

Example bank: BANK_P4X in the brain repo.

## Twins

A twin is a second item that asks about the same idea in a new way. After a miss, the redo serves a twin instead of the same item again. This section is the one place that documents twins.

**Fields.** `twin` is `"a"`, `"b"` or `null`. `"a"` and `"b"` are the two kinds of twin. `null` means this item is not a twin: it is a template, or a lone item with no twins. There is no `"tpl"` value, because it would break `shuffle.mjs` `isTpl` and `mockList`. An item "has twins" when other items point at it with `parent_template`. A twin also carries `parent_template` (the code of its template, in the same bank) and `twin_topic` (plain text, 1 to 40 chars, says WHAT differs, e.g. `"New scenario"`). All three fields are public; answers never are.

**Required from `v` 20261207.** From that version every problem has the `twin` key present (explicit `null` is fine). Older banks may leave it out. The old repair rules (template has `repair`, one `a` and one `b` per template) apply to older banks only.

**Family.** A family is one template plus 1 to 3 twins. Leaf letters a, b, c follow the order the twins were first served (not file order, not the `twin` kind). Twins of one kind in one family share the same `twin_topic`. The gate (below) fails a template with more than 3 twins.

**The gate** (`python3 tools/bank_tools/bankcheck.py`, code B-TWIN; `schema-check.mjs` runs the field shape). It applies only to banks with `v` >= 20261207. It fails on:
- a problem with no `twin` key;
- more than 3 twins for one template;
- a `parent_template` that is not in the bank (dangling), or is itself a twin;
- a twin with no `twin_topic`, or a different `twin_topic` from another twin of the same kind and family;
- two mc items that are not linked (not in one family) with 3 or more choices each and the same correct-choice text (trimmed, case-insensitive). Items with fewer than 3 choices are not scanned by this rule.

**The hold** (`shuffle.mjs` `twinGate`, todo 121). A twin is held back until its template has a graded miss on this device (`seen[tpl].miss`). This stays.

**The redo.** After a recorded miss on a family member (the lockout follows "Tries by choice count"), the next redo of that family serves an unseen member: an unseen twin INSTEAD of the template again. If every member is seen, it serves the least recently seen member. It never serves the same code twice in a row when the family has more than one member. The helper is `shuffle.mjs` `redoPick`. "Seen" means served to this browser at least once: the nav queue's `st.seen` entry (`n`, `last`, `miss`, saved by `qSave`). There is no new store.

**The question list (built; nav.js §queue update, shuffle.mjs `listTree`, nav.css `ol.qtree`).** A bank with twin families lists as a tree; a bank without twins is today's flat list, row for row. The root row is the template's own row (our question number where a folder icon would be, then its title), collapsed by default; a chevron at its left opens it, a tap on the row goes to the template. The family holding the active item opens by itself, once per item (a later collapse stays). Under the root, a node per kind is labelled with its `twin_topic`; with fewer than 2 kinds SEEN there is no kind node and the leaves sit straight under the root. Leaves are a, b, c by first-served order among the SEEN twins (`st.seen[code].f`, the serve counter at the first showing; the first twin served is always a, a letter never changes; not file order, not the `twin` value) with the twin's normal title and the tick or cross at the right of the row. Only SEEN members show (`st.seen[code].n > 0`): no row, no "+N", no count, no chevron while nothing is seen. The root mark is the latest attempt's result in the family (the member with the highest `seen.last` that has a mark); the root is never crossed out. A twin whose template is not in the list stays a plain row. No drag, no add button; v7 look (fills, no borders).

**Uploaded banks.** A student's own bank (`offline.js`) uses the same fields and the same redo, on the device. The gate is not run on upload.

**Authoring.** Twins are written at author time. No live generation at runtime. A second model should answer each new twin cold; a key mismatch goes to the author.
