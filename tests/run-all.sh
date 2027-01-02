#!/usr/bin/env bash
# Every test, one command, one verdict. Exit 0 = all green, 1 = something failed (its log is printed).
# usage: tests/run-all.sh [--quick] [--fast] [--shard N/M | SHARD=N/M] [--list] [--plan B L] [--affected <file>... [--report]]   (or SPECS="a b c" tests/run-all.sh)
#   --quick      unittest + npm test + the batch tooling smoke (~10 s, the pre-push set)
#   --fast       the worker pre-push loop: node unit tests + the cheapest strict one-page units (ticket 07).
#                The units are FAST_UNITS below, cheapest first; the run prints a `fast total` and must stay <60 s on CI.
#                Run it before every push instead of waiting on the full CI.
#   SHARD=1/2    run one slice so the halves can run at the same time (locally, or as the CI matrix jobs). No SHARD = everything, as before.
#                Shard 1 = unittest + npm + part of the .pw specs, shard 2 = the rest; the split is a fixed greedy deal by the rough
#                per-spec seconds in weight() below (new specs count 5), so it is the same on every machine and the halves end together. Together they run exactly the unsharded set. Each run has its own TMP, port and server,
#                so two shards can run side by side. (--quick with shard 2 has nothing to run.)
#   --list       print what this run would run (one name per line) and run nothing
#   --plan B L   print the CI matrix (one JSON line) and run nothing: the specs dealt into B blocks x L lanes by the same deal
#                as SHARD; each block's lanes are joined by '|'. unittest + npm are not in it (CI runs them in their own job).
#   SPECS="..."  run exactly these .pw specs (names, space-separated; a part like ux-flows@desk too) and nothing else: one CI lane.
# Needs: python3 + sympy, node + tests/node_modules (cd tests && npm ci), Playwright's Chromium for the .pw scripts.
# The .pw scripts take a base URL, except the ones that take a port and start their own server: the case arms that pass $(free_port), further down, are the list.
set -uo pipefail
cd "$(dirname "$0")/.."

quick=0; fast=0; list=0; plan=""; SHARD="${SHARD:-}"; SPECS="${SPECS:-}"
affected=0; report=0; affected_files=()
while [ $# -gt 0 ]; do
  case "$1" in
    --quick) quick=1 ;;
    --fast) fast=1 ;;
    --list) list=1 ;;
    --plan) plan="${2:-} ${3:-}"; shift 2 ;;
    --shard) shift; SHARD="${1:-}" ;;
    --shard=*) SHARD="${1#--shard=}" ;;
    --affected) affected=1 ;;
    --report) report=1 ;;
    -*) echo "unknown argument: $1" >&2; exit 2 ;;
    *) if [ "$affected" -eq 1 ]; then affected_files+=("$1"); else echo "unknown argument: $1" >&2; exit 2; fi ;;
  esac
  shift
done
[ "$report" -eq 1 ] && [ "$affected" -eq 0 ] && { echo "--report needs --affected <file>..." >&2; exit 2; }
sn=1; sm=1; lead=55   # lead: shard 1 also runs unittest + npm (CI median: unittest 50 s + npm 4 s)
if [ -n "$plan" ]; then
  read -r pb pl <<<"$plan"
  [[ "$pb" =~ ^[1-9][0-9]*$ && "$pl" =~ ^[1-9][0-9]*$ ]] || { echo "bad --plan '$plan' (want B L, e.g. 3 3)" >&2; exit 2; }
  sm=$((pb * pl)); lead=0
fi
plan_subset=0
[ -n "$plan" ] && [ -n "$SPECS" ] && plan_subset=1   # --plan SPECS subset; empty/unset = today's full plan (I6)
if [ -n "$SHARD" ]; then
  case "$SHARD" in
    [0-9]*/[0-9]*) sn="${SHARD%/*}"; sm="${SHARD#*/}" ;;
    *) echo "bad shard '$SHARD' (want N/M, e.g. 1/2)" >&2; exit 2 ;;
  esac
  if [ "$sm" -lt 1 ] || [ "$sn" -lt 1 ] || [ "$sn" -gt "$sm" ]; then echo "bad shard '$SHARD'" >&2; exit 2; fi
fi

# Virtual specs: a name spec@part is its own schedulable unit (own weight() line, own lane slot); it runs tests/<spec>.pw.mjs with
# the env below. This table is the one place parts are declared. A spec with parts is never scheduled whole; the schedule check
# proves each spec file is scheduled exactly once, whole or as all of its parts. SPECS= takes part names too.
declare -A PART_ENV=(
  [ux-flows@phone]="WIDTHS=393"     # chunk key = width first (CEO plan PR 1); split a width further with FLOWS= only if it alone becomes the heaviest lane
  [ux-flows@desk]="WIDTHS=1280"
  [stages@phone]="WIDTHS=393"       # 160 PR-B: one width each (own front server + serve.py per part)
  [stages@desk]="WIDTHS=1280"
  [dot1@phone]="DOT_W=393"          # DOT-1 status dot: by width (each width opens its own pages)
  [dot1@desk]="DOT_W=700"   # BIG PLAN V1: 700, not 1280 (no dot on desktop sugar: the box is always open)
  [cluck-permanent@desk]="CP_W=1280,721"   # BIG PLAN V1: by width class
  [cluck-permanent@phone]="CP_W=393"
  [cluck-v2@desk]="CV_W=1280,721"   # BIG PLAN V2: by width class
  [cluck-v2@phone]="CV_W=393"
  [next-cue@1]="NC_MODE=sugar"      # by mode; the sugar-only restore check rides with sugar
  [next-cue@2]="NC_MODE=diet"
  [upload-replace@1]="UR_ONLY=^393:"   # by width (every step opens its own context); no spaces: the env is split on whitespace
  [upload-replace@2]="UR_ONLY=^1280:"
  [verdict-card@1]="VC_ONLY=^(360:|390:|768:|1366:|flag.off|360.card.on:|1280x800.card.on:)"   # by step name (every step opens its own context); no spaces: the env is split on whitespace
  [verdict-card@2]="VC_ONLY=^[0-9]+x[0-9]+.(half|closed|full).two.cards:|^390.pin:"            # the spec itself fails on a step that is in no part or in two
  [verdict-card@3]="VC_ONLY=reload,.switch"
  [verdict-card@4]="VC_ONLY=^(390|1280).card.on:(?!.*reload,.switch)|^390.pin.sheet:"
  [smokes@1]="SMOKES_SHARD=1/4"      # tests/*.smoke.mjs in 4 parts (smokes.pw.mjs PIN: the heavy ones apart): CI 1266 s whole on 59e5d2c, the even / odd halves were 940 + 326 s and block 1/4 ran 17 of its 20 min
  [smokes@2]="SMOKES_SHARD=2/4"
  [smokes@3]="SMOKES_SHARD=3/4"
  [smokes@4]="SMOKES_SHARD=4/4"
  [desk-layout@1]="SIZES=720x800,721x800,1024x768"     # by size (W129; each size opens its own contexts): the breakpoint, then laptops,
  [desk-layout@2]="SIZES=1280x720,1366x768,1440x900"   # then big screens + zoom; commas only (the env is split on whitespace)
  [desk-layout@3]="SIZES=1920x1080,2560x1440,1366x768@1.25,1366x768@1.5"
)
parts_of() { local p; for p in "${!PART_ENV[@]}"; do [ "${p%%@*}" = "$1" ] && echo "$p"; done | LC_ALL=C sort; }
# C1: wall-clock specs run on the tito box quiet lane (box.yml job quiet-lane), never on hosted.
WALLCLOCK_SPECS=""
if [ -f tests/wallclock.json ]; then
  WALLCLOCK_SPECS="$(node -e 'const a = JSON.parse(require("fs").readFileSync("tests/wallclock.json", "utf8")); process.stdout.write((Array.isArray(a) ? a : []).join(" "))' 2>/dev/null || true)"
fi
wallclock_skipped() {   # 0 = skip this unit (a part skips with its base): hosted runner, unless the quiet lane asks to run it
  [ "${RUNNER_ENVIRONMENT:-}" = "github-hosted" ] && [ "${WALLCLOCK_RUN:-}" != "1" ] || return 1
  case " $WALLCLOCK_SPECS " in *" ${1%%@*} "*) return 0 ;; esac
  return 1
}
units() {   # every schedulable name: a spec's parts if it has any, else the spec
  local f n p
  for f in tests/*.pw.mjs; do n="$(basename "$f" .pw.mjs)"; wallclock_skipped "$n" && continue; p="$(parts_of "$n")"; if [ -n "$p" ]; then echo "$p"; else echo "$n"; fi; done
  echo noclose   # the NO-CLOSE smoke (tests/cluck-noclose.smoke.mjs) is not a .pw spec; scheduled like one
}
plan_units() {   # --plan with SPECS deals exactly that subset; unset/empty = every unit (I6)
  if [ "$plan_subset" -eq 1 ]; then printf '%s\n' $SPECS; else units; fi
}

# --affected (ticket 06): print the units these changed files need; run nothing. auto+hand are a union;
# a file with no row is unmapped -> every unit of its pipe (more specs, never fewer).
if [ "$affected" -eq 1 ]; then
  if [ "${#affected_files[@]}" -eq 0 ]; then echo "usage: tests/run-all.sh --affected <file>... [--report]" >&2; exit 2; fi
  node tests/handmaps/gen-auto.mjs >/dev/null || { echo "gen-auto failed" >&2; exit 1; }
  mapfile -t layout_units < <(units)
  logic_units=(unittest npm)
  pipe_of() {   # extension first; an unknown kind under tests/ is never fewer than both pipes
    case "$1" in
      *.js|*.css|*.html) echo layout ;;
      *.py) echo logic ;;
      *.mjs) case "$1" in tools/*|tests/*) echo logic ;; *) echo layout ;; esac ;;
      tests/*) echo "layout logic" ;;
      *) echo layout ;;
    esac
  }
  all_of() {
    local p; p=" $(pipe_of "$1") "
    case "$p" in *" logic "*) printf '%s\n' "${logic_units[@]}" ;; esac
    case "$p" in *" layout "*) printf '%s\n' "${layout_units[@]}" ;; esac
  }
  norm() { local f="$1"; while [ "${f#./}" != "$f" ]; do f="${f#./}"; done; printf '%s' "${f#"$PWD"/}"; }
  declare -A auto_units=() hand_units=() file_units=()
  load_map() {   # load_map <tsv> <auto|hand>
    local file="$1" kind="$2" key names n u
    [ -f "$file" ] || return 0
    while IFS=$'\t' read -r key names; do
      [ -n "$key" ] || continue; key="${key#./}"; case "$key" in \#*) continue ;; esac
      for n in $names; do
        case "$n" in *.smoke.mjs) n="smokes@$(node tests/smokes.pw.mjs --part "$n")" || exit 1 ;; esac   # a row names the smoke, never its part: a new smoke moves the parts (#932)
        if [ "$n" = ALL ]; then
          if [ "$kind" = auto ]; then auto_units[$key]+=" $(all_of "$key" | paste -sd' ' -)"; else hand_units[$key]+=" $(all_of "$key" | paste -sd' ' -)"; fi
        elif [ "$kind" = auto ]; then auto_units[$key]+=" $n"; else hand_units[$key]+=" $n"; fi
      done
    done < "$file"
  }
  load_map tests/handmaps/auto.tsv auto
  load_map tests/handmaps/hand.tsv hand
  for key in "${!auto_units[@]}"; do file_units[$key]="${auto_units[$key]}"; done
  for key in "${!hand_units[@]}"; do file_units[$key]="${file_units[$key]:-} ${hand_units[$key]}"; done
  selected=(); counts=(); all_files=(); declare -A seen=()
  for raw in "${affected_files[@]}"; do
    key="$(norm "$raw")"; names="${file_units[$key]:-}"
    case "$key" in tests/*.smoke.mjs)   # a smoke runs inside the smokes lane: without this its own change ran no browser block (#929)
      if [ -f "$key" ]; then part="$(node tests/smokes.pw.mjs --part "${key#tests/}")" || exit 1; names+=" smokes@$part unittest npm"; fi ;; esac
    if [ -z "${names// /}" ]; then
      guess="$(printf '%s\n' ${auto_units[$key]:-} | sed '/^$/d' | LC_ALL=C sort -u | paste -sd' ' -)"
      echo "unmapped: $raw -> all $(pipe_of "$key") (best guess: ${guess:-none})"
      mapfile -t add < <(all_of "$key")
    else
      mapfile -t add < <(printf '%s\n' $names | sed '/^$/d' | LC_ALL=C sort -u)
    fi
    seen=(); for u in "${add[@]}"; do seen[$u]=1; done
    mapfile -t need < <(all_of "$key")   # ALL = every unit of this file's pipe (logic too)
    is_all=1; for u in "${need[@]}"; do [ -n "${seen[$u]:-}" ] || { is_all=0; break; }; done
    counts+=("${#add[@]}"); [ "$is_all" -eq 1 ] && all_files+=("$raw")
    for u in "${add[@]}"; do selected+=("$u"); done
  done
  if [ "$report" -eq 1 ]; then
    median="$(printf '%s\n' "${counts[@]}" | LC_ALL=C sort -n | awk '{a[NR]=$1} END { if (NR == 0) print 0; else if (NR % 2) printf "%d", a[(NR + 1) / 2]; else printf "%.1f", (a[NR / 2] + a[NR / 2 + 1]) / 2 }')"
    printf 'report: %d files, median %s units/file\n' "${#counts[@]}" "$median"
    printf 'all (%d): %s\n' "${#all_files[@]}" "${all_files[*]:-none}"
    exit 0
  fi
  printf '%s\n' "${selected[@]}" | sed '/^$/d' | LC_ALL=C sort -u
  exit 0
fi

# CI-measured seconds per .pw spec: median of 12 green CI runs, 2026-10-23 (timings-ci.json, brain projects/calc/_files/ci-plan-2026-10-23/); refresh with extract.py there on newer CI logs.
# ux-flows / next-cue / next-dead / rewards = the CI median minus what S3 removed (estimates until the next CI timings). overscroll and popover have no CI timing yet (25 = the median, a guess; popover 10 = its local run; part-feedback 5 = its local run, ~4 s). Unlisted (new) specs count 5, but the schedule check below fails until they get a line here.
# Sharding deals the specs, slowest first, to whichever shard is lightest so far, so the halves finish about together.
# tests/weights.json (generated by tools/operations/ci-weights.mjs from CI job logs) wins; the table below is the fallback for a unit it lacks.
declare -A WJ=()
if [ -f tests/weights.json ]; then
  while read -r wk wv; do WJ[$wk]=$wv; done < <(node -e 'const w=JSON.parse(require("fs").readFileSync("tests/weights.json","utf8"));for(const[k,v]of Object.entries(w))if(Number.isFinite(v))console.log(k,v)')
fi
weight() {
  [ -n "${WJ[$1]:-}" ] && { echo "${WJ[$1]}"; return; }
  case "$1" in
    ux-flows) echo 205 ;; ux-flows@phone) echo 113 ;; ux-flows@desk) echo 92 ;;   # parts: 205 split ~55/45 (estimate, not measured; refresh from t_ms in the CI log)
    next-cue) echo 199 ;; next-cue@1) echo 105 ;; next-cue@2) echo 99 ;;   # whole = CI median of 3 A/A runs on main@1681169; parts = local
    upload-replace) echo 141 ;; upload-replace@1) echo 70 ;; upload-replace@2) echo 73 ;;   # seconds x (CI whole / local whole): estimates, not CI-measured
    next-dead) echo 56 ;; rewards) echo 60 ;; guard) echo 12 ;;
    swap) echo 69 ;; blink-fx) echo 59 ;; next-reset) echo 56 ;; queue-walk) echo 51 ;; redo-note|render) echo 46 ;; cluck-rise) echo 43 ;;
    flow) echo 36 ;; easy) echo 34 ;; dismiss|fab|prefix|update) echo 31 ;; autosave) echo 28 ;; done) echo 26 ;;
    choose-all|nav-stable|overscroll) echo 25 ;; ios-back) echo 14 ;; telemetry) echo 24 ;; incident) echo 23 ;; disabled) echo 21 ;; reload) echo 20 ;;
    bar) echo 15 ;; polish) echo 14 ;; choose-all-spam) echo 13 ;; bank|cluck-more) echo 12 ;; splash) echo 11 ;; livefig) echo 10 ;; figstream) echo 8 ;; figgap|caret) echo 8 ;; cluck-telemetry) echo 9 ;;
    fcard-reveal) echo 8 ;; codeblock|flight|views) echo 7 ;; mode-reset|reveal) echo 6 ;; part-feedback|why-chip|repair-gap|wide-content) echo 5 ;; blind|katex-wrap|measure-slots|net-retry|views-oui|views-static) echo 4 ;;
    popover) echo 10 ;; mcclick|privacy-reach) echo 3 ;; blur|font) echo 1 ;;
    retry-wait) echo 68 ;;   # CI-measured 68.4 s (run 51449063645, #938: the ui-v7 wait bar steps)
    tab-countdown) echo 20 ;;   # local estimate, shares the retry-wait clock setup (not CI-measured)
    cluck-drag) echo 20 ;;   # local estimate (not CI-measured)
    smokes) echo 1266 ;; smokes@1) echo 306 ;; smokes@2) echo 193 ;; smokes@3) echo 188 ;; smokes@4) echo 321 ;;   # tests/*.smoke.mjs in turn: CI 677 s for 26 at c5041f5, 940 + 326 s as even / odd halves on 59e5d2c (the weight was 60 on Nov 20: the planner then put it in a 16 min lane); parts = the higher of two measured splits (#925 with cluck-pin, #928 with cluck-type) until CI measures both together; @1 and @4 are estimates since cluck-pin is two smokes (local 133 s in @1, 137 s in @4)
    calc) echo 18 ;;   # Calc Coach smoke (calc-coach.js), own server + fixture bank, 390 only
    calc-pick) echo 8 ;;   # the calculator model picker smoke (calc-pick.js), own server, 390 only; local ~6 s
    welcome-first) echo 8 ;;   # the once-per-user welcome redirect (welcome-first.js), own server; local ~5 s
    cram-off) echo 8 ;;   # ticket 03: the one cram flag off hides every cram surface, own server + temp cram.json; local ~7 s
    lockhelp) echo 51 ;;   # local estimate: 50.2 s, STEM_TODAY=2026-10-23, own server (not CI-measured)
    geomarks) echo 12 ;;  # wgeo U1: + the ramp contact check on chromium/firefox/webkit at 1440 + 390; U3: + labels at 1440/390/360 (graph.js + Geometry); local run ~12.5 s (CI has chromium only: ~5 s)
    reveal-box) echo 12 ;;   # W114f: own server, 4 pages (390 + 1280, right + out), local run ~12 s
    cluck-permanent@desk) echo 30 ;; cluck-permanent@phone) echo 8 ;; cluck-v2@desk) echo 40 ;; cluck-v2@phone) echo 8 ;;   # BIG PLAN V1: Cluck always open on desktop sugar, own server (estimate until CI timing)
    noclose) echo 15 ;;   # NO-CLOSE smoke (tests/cluck-noclose.smoke.mjs): 1280 sugar/diet + 721 diet, own server; local ~12 s (estimate until CI timing)
    dot1@phone) echo 35 ;; dot1@desk) echo 35 ;;   # DOT-1: the status dot, own server, 4 kinds x states at one width + fade; local ~30 s (estimate until CI timing)
    strip-layers-mc) echo 110 ;;   # B3 PR-B2: the drawer under mc / pick-all / multi, own server; mc x 360/390/1280, pick-all + multi 390 only; local ~110 s (estimate until CI timing)
    strip-layers) echo 170 ;;   # B3 PR-B1: the verdict drawer under a typed answer, own server, 4 kinds x 3 states x 360/390/1280 + motion + duck; local run ~165 s (estimate until CI timing)
    stages@phone|stages@desk) echo 25 ;;   # 160 PR-B tool call theater: 8 steps per width on a paused page clock, local run ~20 s (estimate until CI timing)
    proof-timeout) echo 6 ;;   # todo 109 item 1: fake clock, own server, local run ~5 s (estimate until CI timing)
    proof-ladder) echo 8 ;;   # generated proof ladder (client), own server, flag on
    proof-kb) echo 8 ;;   # proof item, phone keyboard up: the question tile hugs (Nov 8), own server, local ~6 s
    welcome) echo 5 ;;   # local run ~4 s
    tap-targets) echo 20 ;;   # TAP-TARGETS (sabotage findings): 44 px hit areas + the level star digit, own serve.py, fixture banks; estimate until CI timing
    ladder-ui) echo 30 ;;   # LADDER-UI (Nov 3): the welcome ladder at 393 / 1280 / 721 x sugar / diet, own server; local ~25 s (estimate until CI timing)
    window-surface) echo 15 ;;   # W152 window names after the split: 4 runs (2 sizes x sugar/diet), own serve.py; estimate until CI timing
    cluck-history) echo 150 ;;   # W2 Cluck history status lines + folds at 390 / 1280, own serve.py, stub OpenRouter; + the TQ-0703A8 lost-question steps (local 150 s), estimate until CI timing
    w3) echo 40 ;;   # W3 polish items 1-8 at 390 / 1280, own serve.py, page.clock for the 30 s ladder; estimate until CI timing
    reveal-tray) echo 45 ;;   # REVEAL-TRAY (Nov 3): reveal under the drawer, its duck, tags row, Cluck box, brainrot fold, toast; own server + stub; local ~40 s
    reveal-duck) echo 45 ;;
    expr) echo 12 ;;   # W137: 3 screen sizes + flag off, own servers; local run ~11 s
    tray-anchor) echo 15 ;;   # TRAY-ANCHOR (Nov 4): the tray slips from under the answer box (bottom-left) + equal answer-value margins; own server + stub, 390 only
    tray-matrix) echo 45 ;;   # wrong-try tray overlay matrix (own server, stub chat, 360/393/721/1280 x MC/freeform/multi-part)
    cluck-lost) echo 15 ;;   # a reply that dies mid-way: one clean "lost signal" line, own server, /explain mocked, 1280 + 393
    ladderwire) echo 25 ;;   # the repair ladder after a miss, own server, fixture bank, 393 + 1280
    welcome-app) echo 26 ;;   # todo 119 welcome Q1 in the app, own server, 7 screen sizes, local run ~26 s (estimate until CI timing)
    minicluck) echo 3 ;;   # local run ~3s
    axis-cross) echo 3 ;;   # todo 136: the x/y/z cross at 360/390/414 + 1440, chromium, no server; local run ~3 s
    noob) echo 15 ;;   # local run ~15s
    mock) echo 12 ;;   # W103b night-before mock, local run ~10 s
    twin-first) echo 9 ;;   # todo 121 twin held for its template's miss, own server, local run ~8 s
    repair) echo 5 ;;   # C2 local run ~4 s (estimate until CI timing)
    repair-twin) echo 3 ;;   # W117 keyless answer step takes the shown item's type, local run ~2 s (estimate until CI timing)
    login) echo 5 ;;   # local run ~7 s
    proof) echo 8 ;;   # W107 proof box, local run (estimate until CI timing)
    brainrot-torus) echo 20 ;;   # BRAINROT-DOCK-SCROLL (Nov 15): v7 dock torus, 40% window, wheel wrap, own serve.py; estimate until CI timing
    brainrot-b) echo 15 ;;   # BRAINROT-B (Nov 14): v7 phone jut-out tab + bento dock smoke, own serve.py; estimate until CI timing
    brainrot) echo 5 ;;   # W105 dead-video swap, local run ~4 s (estimate until CI timing)
    copy-math) echo 14 ;;   # W108 copy math as plain text, local run ~13 s (estimate until CI timing)
    fcard-clip) echo 20 ;;   # W115 formula card math not cut off, 4 sizes x chromium/firefox/webkit, own server, local run ~20 s (CI has chromium only)
    toast-note) echo 30 ;;   # W112 toast notes + desktop start line, local run ~30 s (estimate until CI timing)
    desk-layout) echo 236 ;; desk-layout@1) echo 70 ;; desk-layout@2) echo 72 ;; desk-layout@3) echo 94 ;;   # W129 desktop column + pixel-diff gate, own server; whole = local run, parts = local estimates
    progbar-baseline) echo 25 ;;   # PROGBAR P1 characterization of the HUD / record / finish / settle / stage toasts, own server, local run ~25 s (estimate until CI timing)
    progbar-bar) echo 30 ;;
    progbar-wave) echo 30 ;;
    depth) echo 25 ;;   # DEPTH 1 ui-v7 light-from-above: lit tops, well + gate, own server (estimate until CI timing)   # PROGBAR P5 v9d bar DOM/CSS behind html.ui-v7: flag off untouched, flag on geometry + states, own server (estimate until CI timing)
    fast-next) echo 30 ;;   # TQ-5266FB rapid Next: 3 pages at 390, own server (estimate until CI timing)
    c4a-qlist) echo 90 ;;   # C4a question list: rows, groups, one-row header, phone panel, 390 + 1100..1440, own server (estimate until CI timing)
    drafts) echo 60 ;;   # TQ-6E8B73 answer drafts: typed / multi / proof survive Next, Prev and reload, own server (estimate until CI timing)
    c1-key) echo 100 ;;   # C1 key placement smoke (submit key visual): beside/tile/below geometry, 0px move, spinner/Next, 390+1280, own serve.py
    mc-bento) echo 35 ;;   # MC-BENTO ui-v7 mosaic layout + state by fill, no borders; flag off unchanged, own server (estimate until CI timing)
    mc-hint-fold) echo 10 ;;   # MC-HINT-FOLD (Nov 23): a wrong 7-option MC tap at 390x844 scrolls the trap hint into view; own server
    toast-calc) echo 35 ;;   # BUG-TOAST-CALC: toast rect vs #q cards at 1280 + 390, own server (estimate until CI timing)
    cluck-btn) echo 45 ;;   # CLUCK-BTN (ui-v7) smoke, own server (estimate until CI timing)
    qcard) echo 30 ;;   # QCARD-SWISS v2 (ui-v7) smoke, own server (estimate until CI timing)
    verdict-card) echo 795 ;; verdict-card@1) echo 210 ;; verdict-card@2) echo 229 ;; verdict-card@3) echo 189 ;; verdict-card@4) echo 167 ;;   # VERDICT-CARD (ui-v7) smoke, own server; 19 + 10 + 20 + 31 steps, local 204 / 222 / 183 / 162 s over 0.97 (upload-replace@1: 70 s local, 72 on CI): estimates until CI timing
    calc-toast) echo 30 ;;   # CALC-TOAST: calc card -> toast (ui-v7), own server (estimate until CI timing)
    cram-cta-off) echo 15 ;;   # CRAM-CTA-OFF, own server
    toast-gap) echo 25 ;;   # DUCK-V8-TOAST / TOAST-GAP: row toast geometry at 390 + 1366 + flag-off, own server (estimate until CI timing)
    toast-outside) echo 20 ;;   # BUG-TOAST-DISMISS: tap outside closes card + note, own server (estimate until CI timing)
    fport-hint-toast) echo 20 ;;   # F PORT (ui-v7) smoke, own server (estimate until CI timing)
    gap-batch1) echo 20 ;;   # GAP-BATCH1 (ui-v7) smoke: star hidden, qlist float, miss hint float, own server
    fport-ladder-verdict) echo 30 ;;   # F PORT (ui-v7) smoke, own server (estimate until CI timing)
    think-light-scroll) echo 15 ;;   # BUG-THINK-LIGHT-SCROLL: the lit lens clock through a reply scroll, own serve.py + a slow stub; local ~7 s (estimate until CI timing)
    send-morph) echo 10 ;;   # BUG-SEND-MORPH-SNAP: the iMessage send morph flies the whole bubble (hidden while flying, lands +-1px), own serve.py + a stubbed chat; local ~8 s (estimate until CI timing)
    desk-notes-off) echo 14 ;;   # W97 desktop notes box kept: diet shows, sugar hides (static html.sugar), phone keeps it, own server, local run ~14 s (estimate until CI timing)
    units) echo 12 ;;   # W132 answer units: value green + unit in ink, copy = value only, 3 screens, own server (estimate until CI timing)
    twist) echo 22 ;;   # W133 Twist chip + one-time toast + popover, 3 screens + blocked storage, own server; local run ~20 s (estimate until CI timing)
    layers) echo 2 ;;   # W157 local run: layers.test.mjs ~0.1 s + layers.pw.mjs ~1.6 s (rounded up)
    shotqa) echo 30 ;;   # W340 §0 the shot gate: 5 vet cards + every stepper step at 1440x900 + 390x844, own server, local run ~28 s (estimate until CI timing)
    *) echo 5 ;;
  esac
}

# Tags per schedulable unit (CI plan PR 3, CEO-arch-2026-10-25 bullet 8): one engine tag and one time tag.
#   engine: @engine = hits a measured engine divergence (engines-report.md S1-S10: scroll height, focus scroll, fonts, resize, keyboard),
#           @layout = UI / visual geometry, @logic = state and wiring.   time: @fast-time = installs page.clock, else @real-time.
#   No per-unit quarantine tag: the one flaky jail is tests/quarantine.json (<= 5 entries, 7 days, read by tools/operations/ci-gate.mjs).
# Checked by tests/lint-tags.mjs (in npm test): every unit (a spec, or each of its PART_ENV parts) has a line, closed vocab, no lies.
# Nothing reads these yet: the fast-time fixture (PR 3) and engine rotation (PR 7) will.
tags() {
  case "$1" in
    blur|fab|flow|font|katex-wrap|measure-slots|overscroll|polish|reload|swap) echo "@engine @real-time" ;;
    axis-cross|bar|blink-fx|reveal-box|cluck-more|codeblock|disabled|dismiss|geomarks|layers|livefig|figstream|figgap|caret|popover|privacy-reach|render|strip-layers|strip-layers-mc|views|views-oui|views-static) echo "@layout @real-time" ;;
    ux-flows@phone|ux-flows@desk|next-cue@1|next-cue@2|dot1@phone|dot1@desk|cluck-permanent@phone|cluck-permanent@desk|cluck-v2@phone|cluck-v2@desk) echo "@layout @real-time" ;;
    stages@phone|stages@desk) echo "@logic @fast-time" ;;   # 160 PR-B: the page clock is paused and moved by hand (clock.runFor)
    autosave|bank|blind|choose-all|choose-all-spam|done|easy|flight|incident|mcclick|mode-reset|nav-stable|ios-back|net-retry|next-dead|prefix) echo "@logic @real-time" ;;
    part-feedback|reveal|rewards|splash|telemetry|update|upload-replace@1|upload-replace@2) echo "@logic @real-time" ;;
    guard|cluck-drag|smokes@1|smokes@2|smokes@3|smokes@4) echo "@layout @real-time" ;;   # W104 sleeping guard, own server
    # noclose: a virtual .smoke.mjs unit (tests/cluck-noclose.smoke.mjs). lint-tags only knows .pw specs, so it takes no tag line here; run-all still schedules it.
    queue-walk|redo-note|next-reset|tab-countdown) echo "@logic @real-time" ;;   # the real 2 s SPAM_MS gate, every run (Tony, round 2; overscroll is the 4th)
    retry-wait) echo "@logic @fast-time" ;;   # these install page.clock today
    welcome) echo "@layout @real-time" ;;
    calc) echo "@layout @real-time" ;;   # Calc Coach in the app (own serve.py, fixture bank)
    calc-pick) echo "@logic @real-time" ;;   # the calculator model picker smoke, own server
    welcome-first) echo "@logic @real-time" ;;   # the welcome redirect, own server
    cram-off) echo "@logic @real-time" ;;   # ticket 03: every cram surface off with one flag, own server + temp cram.json
    lockhelp) echo "@logic @real-time" ;;   # no page.clock: time is skewed via performance.now + sessionStorage __skew; real waits
    cluck-lost) echo "@layout @real-time" ;;   # the clean error line after a mid-reply failure
    tray-anchor) echo "@layout @real-time" ;;   # TRAY-ANCHOR: own serve.py + a stub OpenRouter, no real-time waits
    tray-matrix|ladderwire) echo "@layout @real-time" ;;   # repair ladder wired after a miss (own serve.py, fixture bank)
    welcome-app) echo "@layout @real-time" ;;   # todo 119: the welcome Q1 wired into the app (own serve.py, fixture bank)
    fcard-reveal) echo "@logic @real-time" ;;   # key formulas reveal with no ladder (own serve.py, fixture bank)
    cluck-history|cluck-telemetry|w3) echo "@logic @real-time" ;;   # the Cluck history lines + the W3 polish + the Cluck telemetry events (own serve.py, stub OpenRouter)
    minicluck) echo "@layout @real-time" ;;
    noob) echo "@logic @real-time" ;;
    why-chip) echo "@logic @real-time" ;;
    repair-gap) echo "@layout @real-time" ;;
    tap-targets) echo "@layout @real-time" ;;   # TAP-TARGETS: own serve.py, fixture banks, no real-time waits
    ladder-ui) echo "@layout @real-time" ;;   # LADDER-UI: own serve.py, fixture bank
    window-surface) echo "@logic @real-time" ;;   # W152: own serve.py, names only, no real-time waits
    reveal-tray) echo "@layout @real-time" ;;   # REVEAL-TRAY: own serve.py + a stub OpenRouter; waits out the real 2 s spam gate
    reveal-duck) echo "@layout @real-time" ;;
    mock) echo "@logic @real-time" ;;   # W103b; waits out the ~0.7 s wrong-answer peek for real
    twin-first) echo "@logic @real-time" ;;   # todo 121; waits out the real 2 s spam gate before its miss
    repair) echo "@layout @fast-time" ;;   # C2 repair ladder lab; installs page.clock for the 10 s study gate
    repair-twin) echo "@logic @real-time" ;;   # W117 mc template + num twin on one ladder; stub grader, no clock
    login) echo "@logic @real-time" ;;
    proof) echo "@logic @real-time" ;;   # W107 proof box + stub grader
    proof-timeout) echo "@logic @fast-time" ;;   # todo 109 item 1: fake page clock, own server
    proof-ladder) echo "@logic @real-time" ;;   # generated proof ladder: stub grader, STEM_PROOF_LADDER=1
    proof-kb) echo "@logic @real-time" ;;   # proof item keyboard-up layout, own server
    brainrot-torus) echo "@layout @real-time" ;;   # BRAINROT-DOCK-SCROLL: the dock window + wheel wrap at 1366, own serve.py
    brainrot-b) echo "@layout @real-time" ;;   # BRAINROT-B: phone tab + bento geometry at 390 / 1366, own serve.py
    brainrot) echo "@logic @real-time" ;;   # W105 stub YouTube players report onError over postMessage
    copy-math) echo "@logic @real-time" ;;   # W108 real clipboard (granted), stub OpenRouter
    toast-note) echo "@layout @real-time" ;;   # W112 note placement + the cover rule across screen sizes
    desk-layout@1|desk-layout@2|desk-layout@3) echo "@layout @real-time" ;;   # W129 L1-L6: the desktop columns, the pixel-diff gate on every tap
    expr) echo "@logic @real-time" ;;   # W137 expression answers: own 2 serve.py (EXPR_MODE on / off) + a fake Claude, 390 / 1440 / 1366
    progbar-baseline) echo "@logic @real-time" ;;   # PROGBAR P1 HUD baseline, own server
    progbar-bar) echo "@layout @real-time" ;;
    progbar-wave) echo "@layout @real-time" ;;
    depth) echo "@layout @real-time" ;;   # DEPTH 1 depth shadows + 3:1 field gate, own server   # PROGBAR P5 bar geometry at 360 / 390 / 1280, own server
    c1-key) echo "@layout @real-time" ;;   # C1 key placement: beside/tile/below geometry + motion at 390 / 1280, own server
    mc-bento) echo "@layout @real-time" ;;   # MC-BENTO layout spans at 768+ widths + PHONE-FILL justified rows at 390 / 360, own server
    fast-next) echo "@logic @real-time" ;;   # TQ-5266FB: ten Next presses in one tick, own server
    c4a-qlist) echo "@layout @real-time" ;;   # C4a question list geometry at 390 / 1100 / 1280 / 1440, own server
    drafts) echo "@logic @real-time" ;;   # TQ-6E8B73 answer drafts, own server
    mc-hint-fold) echo "@layout @real-time" ;;   # MC-HINT-FOLD: the trap hint under the tiles, scrolled into view at 390x844
    toast-calc) echo "@layout @real-time" ;;   # BUG-TOAST-CALC, own server
    calc-toast) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    cram-cta-off) echo "@layout @real-time" ;;   # CRAM-CTA-OFF, own server
    toast-gap) echo "@layout @real-time" ;;   # TOAST-GAP, own server
    toast-outside) echo "@layout @real-time" ;;   # BUG-TOAST-DISMISS, own server
    fport-hint-toast) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    gap-batch1) echo "@layout @real-time" ;;   # GAP-BATCH1 ui-v7 smoke, own server
    wide-content) echo "@layout @real-time" ;;   # WIDE-CONTENT, own server
    cluck-btn) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    qcard) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    verdict-card@1|verdict-card@2|verdict-card@3|verdict-card@4) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    fport-ladder-verdict) echo "@layout @real-time" ;;   # ui-v7 smoke, own server
    desk-notes-off) echo "@layout @real-time" ;;   # W97 desktop notes: diet kept, sugar hidden from first paint, phone kept
    units) echo "@layout @real-time" ;;   # W132 the answer line's unit: colour, weight, gap, same line; real clipboard
    twist) echo "@layout @real-time" ;;   # W133 the Twist chip, its popover, the one-time toast and its cover rule (#q, Next) at 390 / 1366 / 1440
    fcard-clip) echo "@layout @real-time" ;;   # W115 todo 115: KaTeX ink vs the .fm scroll box at 4 sizes
    shotqa) echo "@layout @real-time" ;;   # W340 §0 shot gate: figures drawn, findings, angle labels, shots for the orc
    think-light-scroll) echo "@engine @real-time" ;;   # BUG-THINK-LIGHT-SCROLL: the light through a reply scroll; iOS/WebKit stops rAF mid-scroll, so the clock is a timer
    send-morph) echo "@engine @real-time" ;;   # BUG-SEND-MORPH-SNAP: the send morph through real rAF frames; WAAPI + compositor timing differ by engine
    *) echo "" ;;
  esac
}

# --fast (ticket 07, scope A): node unit tests + the cheapest strict one-page @layout units, cheapest first (serial wall s from 07-fast-pipe.measure-b.md).
FAST_UNITS=(layers minicluck popover axis-cross figgap cluck-permanent@phone privacy-reach geomarks livefig)

# the balanced deal: deal <shard-no> prints that shard's .pw spec names (names, no path/extension)
deal() {
  local load=() k best w n
  for ((k = 0; k < sm; k++)); do load[k]=0; done
  load[0]=$lead
  while read -r w n; do
    best=0; for ((k = 1; k < sm; k++)); do [ "${load[k]}" -lt "${load[best]}" ] && best=$k; done
    load[best]=$((load[best] + w))
    [ "$best" -eq $(($1 - 1)) ] && echo "$n"
  done < <(plan_units | while read -r n; do echo "$(weight "$n") $n"; done | LC_ALL=C sort -k1,1nr -k2,2)
}

# schedule check: every unit has its own weight() line (not the default 5), across all M shards each is dealt exactly once,
# and each spec file is covered exactly once: dealt whole (no parts) or as all of its parts (never both, never a part missing)
wsrc="$(declare -f weight)"; bad=0; dealt="$(for ((k = 1; k <= sm; k++)); do deal "$k"; done)"
for p in "${!PART_ENV[@]}"; do [ -f "tests/${p%%@*}.pw.mjs" ] || { echo "schedule check: part $p has no tests/${p%%@*}.pw.mjs" >&2; bad=1; }; done
while read -r n; do
  [ -n "${WJ[$n]:-}" ] || [[ "$wsrc" =~ [[:space:]]"$n"[[:space:]\|\)] ]] || { echo "schedule check: $n has no weight() entry (add its CI seconds)" >&2; bad=1; }
  c="$(grep -cxF "$n" <<<"$dealt")"
  [ "$c" -eq 1 ] || { echo "schedule check: $n is scheduled in $c of $sm shards (want exactly 1)" >&2; bad=1; }
done < <(plan_units)
if [ "$plan_subset" -eq 0 ]; then
  for f in tests/*.pw.mjs; do
    n="$(basename "$f" .pw.mjs)"; wallclock_skipped "$n" && continue; want="$(parts_of "$n")"; [ -n "$want" ] || want="$n"
    got="$(grep -xE "$(printf '%s' "$n" | sed 's/[.[\*^$]/\\&/g')(@.*)?" <<<"$dealt" | LC_ALL=C sort)"
    [ "$got" = "$want" ] || { echo "schedule check: $n is covered by [$(paste -sd' ' <<<"$got")], want exactly [$(paste -sd' ' <<<"$want")]" >&2; bad=1; }
  done
fi
[ "$bad" -eq 0 ] || exit 1

if [ -n "$plan" ]; then   # lane k of block b = deal no. (k-1)*B + b: the heaviest specs open different blocks
  pshards=$sm; pblocks=$pb
  if [ "$plan_subset" -eq 1 ]; then   # a subset smaller than the lanes: drop empty blocks/lanes, never plan ALL
    n="$(plan_units | wc -l)"; [ "$n" -lt "$pshards" ] && pshards=$n
    [ "$pshards" -lt "$pblocks" ] && pblocks=$pshards
  fi
  printf '{"include":['
  for ((b = 1; b <= pblocks; b++)); do
    lanes=""; k=0
    for ((s = b; s <= pshards; s += pblocks)); do
      l="$(deal "$s" | paste -sd' ')"
      [ -n "$l" ] || { echo "--plan $pb $pl: shard $s has no specs (an empty SPECS runs everything): fewer lanes" >&2; exit 1; }
      lanes+="$( [ "$k" -gt 0 ] && printf '|' )$l"; k=$((k + 1))
    done
    printf '%s{"block":%d,"of":%d,"lanes":"%s"}' "$( [ "$b" -gt 1 ] && printf ',' )" "$b" "$pblocks" "$lanes"
    if [ -n "${PLAN_SUMS:-}" ]; then   # PLAN_SUMS=1: per-lane weight sums to stderr (stdout stays the one JSON line)
      IFS='|' read -ra lane_arr <<<"$lanes"; sums=""
      for l in "${lane_arr[@]}"; do t=0; for n in $l; do t=$((t + $(weight "$n"))); done; sums+=" $t"; done
      echo "block $b lane sums:$sums" >&2
    fi
  done
  printf ']}\n'; exit 0
fi

# this run's share of the .pw specs: SPECS as given, all of them unsharded, else its part of the balanced deal
specs=()
if [ "$fast" -eq 1 ]; then
  read -ra specs <<<"${FAST_UNITS[*]}"
elif [ -n "$SPECS" ]; then
  read -ra specs <<<"$SPECS"
  for n in "${specs[@]}"; do
    case "$n" in
      *@*) [ -n "${PART_ENV[$n]+x}" ] || { echo "SPECS: no part '$n' (known: ${!PART_ENV[*]})" >&2; exit 2; } ;;
      *) { [ "$n" = noclose ] || [ -f "tests/$n.pw.mjs" ]; } || { echo "SPECS: no tests/$n.pw.mjs" >&2; exit 2; } ;;
    esac
  done
elif [ "$quick" -eq 0 ]; then
  if [ "$sm" -eq 1 ]; then
    mapfile -t specs < <(units)
  else
    mapfile -t specs < <(deal "$sn")
  fi
fi
base=0; [ "$sn" -eq 1 ] && [ -z "$SPECS" ] && [ "$fast" -eq 0 ] && base=1   # unittest + npm ride with shard 1 (never with a SPECS lane)
if [ "$list" -eq 1 ]; then
  [ "$fast" -eq 1 ] && { printf '%s\n' npm "${specs[@]}"; exit 0; }
  [ "$base" -eq 1 ] && printf '%s\n' unittest npm
  [ "${#specs[@]}" -gt 0 ] && printf '%s\n' "${specs[@]}"
  exit 0
fi

# The slips v2 sunset (serve.today, SCHEMA.md) drops v:1 banks from 2026-11-05, and the fixture banks are v:1: pin the server clock to a
# pre-sunset day for everything this script starts (unittest, npm, the servers the .pw specs spawn, and so CI, which calls this script).
export STEM_TODAY=2026-10-23
TMP="$(mktemp -d)"; export STEM_TRIES="$TMP/tries.json"      # never the real tries.json
# W126: a killed run left serve.py behind: the trap killed only $SRV, and the node spec running (it spawns its own serve.py) was orphaned.
# On EXIT/TERM/INT/HUP, kill everything below this script, deepest first (so no parent is gone before its child is found).
SRV=""
killtree() { local c; for c in $(pgrep -P "$1" 2>/dev/null); do killtree "$c"; done; [ "$1" = "$$" ] || kill "$1" 2>/dev/null; return 0; }
# CI-FLAKE-LOGS: LOG_DIR=<dir> keeps this lane's logs (every spec log, each *.try1.log, serve.log) after the mktemp TMP is gone.
# Guarded: a missing dir, a full disk or no .log at all must never change the run's verdict (the trap never exits, so $? survives anyway).
keep_logs() { [ -n "${LOG_DIR:-}" ] || return 0; mkdir -p "$LOG_DIR" && cp "$TMP"/*.log "$LOG_DIR/" || true; }
trap 'trap - EXIT; keep_logs || true; killtree $$' EXIT
trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 129' HUP
fails=0
free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'; }

# a failed check line: "FAIL ...", "3 FAIL" (a count), or a ux-flows row "43 offline-sw  1280 FAIL t_ms=..." (CI showed no reason for that row before, tests/run-all.test.mjs)
FAIL_RE='^ *([0-9]+ )?FAIL|^[0-9]+ [^ ]+ +[0-9]+ FAIL'
# unit_fails <log>: each unittest "FAIL: <id>" / "ERROR: <id>" header + the last lines of its traceback (the assertion), then the
# "Ran N tests" / "FAILED (...)" summary. W138: #353's CI row showed only the log's head (aiw_rewrite / claude noise), never which test failed.
unit_fails() {
  awk '
    function flush(  i, s) {   # from the innermost "  File" frame: its code line, the exception, the start of a long diff (12 lines max)
      if (hdr == "") return; print hdr; s = 1; for (i = 1; i <= n; i++) if (tb[i] ~ /^  File /) s = i
      for (i = s; i <= n && i < s + 12; i++) print "  " tb[i]; hdr = ""; n = 0
    }
    /^(FAIL|ERROR): / { flush(); hdr = $0; skip = 1; next }
    hdr != "" && /^(=|-)+$/ && length($0) >= 70 { if (skip) { skip = 0; next } flush(); next }
    hdr != "" { skip = 0; if ($0 != "") tb[++n] = $0; next }
    /^Ran [0-9]+ tests? in / || /^FAILED \(/ { print }
    END { flush() }
  ' "$1"
}
run() {   # run <name> <cmd...>: green = exit 0 AND no "FAIL" line (older scripts print FAIL and still exit 0). The result line ends with the spec's seconds (CI bench: bench job reads them)
  # W4: a failed spec is retried ONCE (no lane cap since CI-ARCH PR 1; never unittest|npm|batch|codemap). Pass on retry = `FLAKY <name>`
  # + a line in $FLAKY_FILE (default flaky.txt); the lane stays green only if the spec is in the unexpired jail (tests/quarantine.json).
  local name="$1" t0="$EPOCHREALTIME" s sr ok=0 flaky=0 t_first="" t_retry=""; shift
  "$@" >"$TMP/$name.log" 2>&1 & wait $!   # background + wait: bash runs a TERM/INT trap at once during wait, not after a foreground child
  if [ $? -eq 0 ] && ! grep -qE "$FAIL_RE" "$TMP/$name.log"; then ok=1
  elif [[ ! "$name" =~ ^(unittest|npm|batch|codemap)$ ]]; then
    # CI-ARCH PR 1: every spec gets ONE retry (no per-lane cap). An own-server spec's bare port arg gets a fresh free_port, so a
    # port still held by attempt 1's dying server cannot fail the retry. Shared-server specs pass a URL (no bare number): unchanged.
    local a=() x; for x in "$@"; do [[ "$x" =~ ^[0-9]{4,5}$ ]] && x="$(free_port)"; a+=("$x"); done
    # the result line keeps the spec's own seconds (attempt 1: the CI weight/bench input); the attempts line names the retry so a
    # red read is not mistaken for a slow spec (TQ-026873: rewards read 294.7 s = 2 x ~147 s, vs 166.4 s green on main = one run)
    t_first="$(awk -v a="$t0" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')"
    cp "$TMP/$name.log" "$TMP/$name.try1.log" 2>/dev/null || true   # CI-FLAKE-LOGS: keep attempt 1 before the retry overwrites its log
    local r0="$EPOCHREALTIME"
    "${a[@]}" >"$TMP/$name.log" 2>&1 & wait $!
    if [ $? -eq 0 ] && ! grep -qE "$FAIL_RE" "$TMP/$name.log"; then ok=1; flaky=1; fi
    t_retry="$(awk -v a="$r0" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')"
  fi
  s="$(awk -v a="$t0" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')"
  sr="${t_first:-$s}"   # no retry: the one run; retried: attempt 1 (the spec's real seconds), with the retry on the next line
  if [ "$flaky" -eq 1 ]; then
    echo "FLAKY $name"; echo "$name" >>"${FLAKY_FILE:-flaky.txt}"
    # FLAKY_PASS=1 (tests.yml: push to main always, PR only with SHIP_MODE pr-green): an unjailed flake passes; the `all` job files the ticket
    if [ -z "${FLAKY_PASS:-}" ]; then node tools/operations/ci-flaky.mjs jailed "$name" || ok=0; fi
  fi
  if [ "$ok" -eq 1 ]; then echo "ok   $name $sr s"; [ -n "$t_first" ] && echo "     attempts: ${t_first} s first + ${t_retry} s retry (${s} s lane time)"
  else
    echo "FAIL $name $sr s"; [ -n "$t_first" ] && echo "     attempts: ${t_first} s first + ${t_retry} s retry (${s} s lane time)"
    local uf=""; [ "$name" = unittest ] && uf="$(unit_fails "$TMP/$name.log" | head -200)"
    if [ "$flaky" -eq 1 ]; then echo "     flaky: failed once, passed on retry, and not in the unexpired jail (tests/quarantine.json)"
      grep -E -A3 "$FAIL_RE|Error" "$TMP/$name.try1.log" | head -30 | sed 's/^/     try 1: /'   # why it failed: no other place keeps attempt 1 in the webkit job
    elif [ -n "$uf" ] && grep -qE '^(FAIL|ERROR): ' <<<"$uf"; then sed 's/^/     /' <<<"$uf"   # the failing tests, not the log's head
    else grep -E -A3 "$FAIL_RE|Error" "$TMP/$name.log" | head -30 | sed 's/^/     /'; fi
    fails=$((fails + 1))
  fi
}

fast_t0="$EPOCHREALTIME"
if [ "$fast" -eq 1 ]; then
  run npm bash -c 'cd tests && npm test'
elif [ "$base" -eq 1 ]; then
  run unittest python3 -m unittest discover -s tests -p 'test_*.py'
  run npm bash -c 'cd tests && npm test'
  run batch bash tests/batch.test.sh
  run codemap python3 tools/repo_checks/codemap.py map   # CM3: every CODEMAP row exists, every code file has a row, big files have a header
fi
if [ "${#specs[@]}" -gt 0 ]; then
  # CI-ARCH PR 1: the shared server is checked before every spec that uses it. Dead = say so LOUD (serve.log tail), re-pick the port
  # and restart ONCE per lane; dead again = each such spec FAILs with "shared server dead" (never a silent spec timeout).
  srv_up() { kill -0 "$SRV" 2>/dev/null && (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; }
  srv_start() {
    PORT="$(free_port)"
    python3 server/http_server/serve.py "$PORT" >>"$TMP/serve.log" 2>&1 & SRV=$!
    for _ in $(seq 50); do srv_up && return 0; sleep 0.2; done; return 1
  }
  srv_repick=0
  srv_gate() {
    srv_up && return 0
    echo "SERVER DEAD: shared serve.py (pid $SRV, port $PORT) is down before $1; serve.log tail:"; tail -n 8 "$TMP/serve.log" | sed 's/^/     /'
    [ "$srv_repick" -eq 0 ] || return 1
    srv_repick=1; kill "$SRV" 2>/dev/null; srv_start && { echo "SERVER RESTARTED on port $PORT"; return 0; }
    echo "SERVER DEAD: restart on port $PORT failed too"; return 1
  }
  srv_start || true   # a failed first start is caught (loud) by srv_gate at the first shared-server spec
  for name in "${specs[@]}"; do
    base_="${name%%@*}"; f="tests/$base_.pw.mjs"; penv=()   # a part runs its spec's file with the part's env
    [ "$base_" = noclose ] && f="tests/cluck-noclose.smoke.mjs"
    [ "$base_" != "$name" ] && read -ra penv <<<"${PART_ENV[$name]}"
    case "$base_" in
      noclose) run "$name" node "$f" "$(free_port)" ;;   # NO-CLOSE smoke: a virtual unit, no env (lint-tags does not see it)
      bank|calc|choose-all|done|katex-wrap|update|nav-stable|ios-back|easy|choose-all-spam|rewards|blind|redo-note|queue-walk|blink-fx|reveal|next-reset|livefig|figstream|figgap|caret|codeblock|incident|flight|cluck-more|dismiss|views-oui|part-feedback|noob|mock|proof|proof-timeout|proof-ladder|proof-kb|stages|copy-math|why-chip|repair-gap|welcome-app|views-static|toast-note|twin-first|desk-layout|desk-notes-off|progbar-baseline|progbar-bar|depth|toast-calc|shotqa|expr|units|twist|fcard-clip|reveal-box|guard|strip-layers|strip-layers-mc|dot1|cluck-permanent|cluck-v2|ladder-ui|reveal-tray|reveal-duck|fcard-reveal|ladderwire|tray-matrix|tray-anchor|cluck-lost|cluck-history|cluck-telemetry|lockhelp|calc-pick|welcome-first|net-retry|tap-targets|w3|wide-content|mc-bento|c1-key|mc-hint-fold|brainrot-b|brainrot-torus|fport-ladder-verdict|verdict-card|cluck-btn|qcard|calc-toast|fport-hint-toast|gap-batch1|progbar-wave|think-light-scroll|cram-cta-off|smokes) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" ;; # TO FUTURE CLAUDE: mrege conflcits happend twice, so check b4 pushing PR
      # bank|choose-all|done|katex-wrap|update|nav-stable|easy|choose-all-spam|rewards|blind|redo|blink-fx|reveal|next-reset|livefig|codeblock|cluck-more) run "$name" node "$f" "$(free_port)" ;;
      toast-gap) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" "$TMP/shots" ;;   # TOAST-GAP: own server, shots into the run TMP
      fast-next) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" ;;   # TQ-5266FB: own server
      c4a-qlist) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" ;;   # C4a: own server
      drafts) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" ;;   # TQ-6E8B73: own server
      toast-outside) run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "$(free_port)" ;;   # BUG-TOAST-DISMISS: own server
      *) if srv_gate "$name"; then run "$name" env ${penv[@]+"${penv[@]}"} node "$f" "http://127.0.0.1:$PORT" "$TMP/shots"
         else echo "FAIL $name 0.0 s"; echo "     shared server dead (see SERVER DEAD above)"; fails=$((fails + 1)); fi ;;
    esac
  done
fi
[ "$fast" -eq 1 ] && echo "fast total $(awk -v a="$fast_t0" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }') s"
sfx=""; [ "$sm" -gt 1 ] && sfx=" (shard $sn/$sm)"
# a spec that cannot launch an engine prints "NOT COVERED <engine>: …" and goes on (render, reload): list them, so a missing engine is never silent
nc="$(grep -H "^NOT COVERED" "$TMP"/*.log 2>/dev/null | sed "s|^$TMP/||; s|\.log:NOT COVERED|:|; s|: no browser.*||")"
[ -n "$nc" ] && { echo; echo "NOT COVERED ($(wc -l <<<"$nc") engine runs):"; sed "s/^/     /" <<<"$nc"; }
echo; [ "$fails" -eq 0 ] && echo "ALL GREEN$sfx" || echo "$fails FAILED$sfx (logs: $TMP)"
[ "$fails" -eq 0 ]
