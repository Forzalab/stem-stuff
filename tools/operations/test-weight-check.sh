#!/usr/bin/env bash
# TEST-WEIGHT FLAG (P6): flag a diff that adds a regression test; hard-fail only
# when a new .pw spec has no CI weight (tests/run-all.sh weight() or
# tests/weights.json; INVARIANTS I7 backstop is the run-all schedule check).
#   new .pw with weight -> FLAG warning (weight shown) | without -> ERROR exit 1
#   new .smoke.mjs -> FLAG (smokes aggregate) | new .test.mjs/test_*.py -> FLAG (unit pipe)
#   added test(/it(/def test_ in an existing test file -> FLAG with count
# Usage: test-weight-check.sh [BASE [HEAD]]  (BASE=$BASE_SHA else HEAD^; --self-test)
# Env: REPO_DIR RUN_ALL_SH WEIGHTS_JSON FILES (newline added-file list, no git).
# tests.yml runs the BASE ref's copy when present (GATE-3, bootstrap = head copy).
set -uo pipefail
repo="${REPO_DIR:-.}"; run_all="${RUN_ALL_SH:-$repo/tests/run-all.sh}"; weights="${WEIGHTS_JSON:-$repo/tests/weights.json}"
note() { echo "$1"; [ -n "${GITHUB_STEP_SUMMARY:-}" ] && [ -w "${GITHUB_STEP_SUMMARY:-/dev/null}" ] && printf '%s\n' "$1" >>"$GITHUB_STEP_SUMMARY" 2>/dev/null || true; }
weight_of() {  # <unit> -> seconds from weights.json, else weight() case (`a|b) echo N`); empty if none
  local unit="$1" v=""
  [ -f "$weights" ] && v="$(grep -o "\"$unit\"[[:space:]]*:[[:space:]]*[0-9]\+" "$weights" 2>/dev/null | head -1 | grep -o '[0-9]\+$' || true)"
  if [ -z "$v" ] && [ -f "$run_all" ]; then
    v="$(awk -v u="$unit" '/^weight\(\)/{inw=1} inw&&/^}/{inw=0} inw{rest=$0;while(match(rest,/\)[[:space:]]*echo[[:space:]]*[0-9]+/)){m=substr(rest,RSTART,RLENGTH);lab=substr(rest,1,RSTART-1);sub(/.*;;/,"",lab);sub(/^[[:space:]]*/,"",lab);sub(/[[:space:]]*$/,"",lab);sub(/^.*[[:space:](]/,"",lab);nl=split(lab,p,"|");num=m;sub(/.*echo[[:space:]]*/,"",num);sub(/[^0-9].*$/,"",num);for(i=1;i<=nl;i++)if(p[i]==u){print num;exit}rest=substr(rest,RSTART+RLENGTH)}}' "$run_all" 2>/dev/null || true)"
  fi; printf '%s' "$v"
}
has_weight() {  # <stem>: whole entry, weights.json parts, or weight() part labels all count
  local stem="$1"
  [ -n "$(weight_of "$stem")" ] && return 0
  [ -f "$weights" ] && grep -q "\"$stem@" "$weights" 2>/dev/null && return 0
  [ -f "$run_all" ] && awk -v s="$stem" '/^weight\(\)/{inw=1;next} inw&&/^}/{inw=0} inw&&index($0,s"@"){f=1} END{exit(f?0:1)}' "$run_all" 2>/dev/null && return 0
  return 1
}
is_test_file() { case "$1" in tests/*.pw.mjs|tests/*.test.mjs|tests/*.smoke.mjs|tests/test_*.py) return 0;; *) return 1;; esac; }
added_test_cases() {  # <base> <head> -> "file<TAB>count" of added test cases in existing test files
  git -C "$repo" diff -U0 --no-color "$1" "$2" -- tests/ 2>/dev/null | awk '/^\+\+\+ b\//{f=substr($0,7);next} /^\+[^+]/{l=substr($0,2); if(f~/^tests\// && (l~/(^|[^A-Za-z_])(test|it)[[:space:]]*\(/ || l~/^[[:space:]]*def[[:space:]]+test_/)){n[f]++; if(!(f in seen)){seen[f]=1;order[++k]=f}}} END{for(i=1;i<=k;i++)printf "%s\t%d\n",order[i],n[order[i]]}'
}
main() {
  local base="${1:-${BASE_SHA:-}}" head_ref="${2:-HEAD}" added="" cases="" err=0 flagged=0 f stem w
  if [ -n "${FILES:-}" ]; then added="$FILES"; else
    case "$base" in ""|0000000000000000000000000000000000000000) base="$(git -C "$repo" rev-parse -q --verify "${head_ref}^" 2>/dev/null || true)";; esac
    if [ -z "$base" ] || ! git -C "$repo" rev-parse -q --verify "$base^{commit}" >/dev/null 2>&1; then base="$(git -C "$repo" rev-parse -q --verify "${head_ref}^" 2>/dev/null || true)"; fi
    [ -n "$base" ] || { note "test-weight: no base to diff against (root commit?): nothing to flag"; return 0; }
    added="$(git -C "$repo" diff --name-only --diff-filter=A "$base" "$head_ref" -- tests/ 2>/dev/null || true)"
    cases="$(added_test_cases "$base" "$head_ref")"
  fi
  while IFS= read -r f; do
    [ -n "$f" ] || continue; is_test_file "$f" || continue; flagged=1
    case "$f" in
      *.smoke.mjs) note "::warning::test-weight: new regression smoke $f joins tests/smokes.pw.mjs (aggregate weight, no own weight() line); fill the Test weight line in the PR template";;
      *.pw.mjs) stem="$(basename "$f" .pw.mjs)"
        if has_weight "$stem"; then w="$(weight_of "$stem")"; note "::warning::test-weight: new regression test $f (weight ${w:-parts-only}s in tests/run-all.sh / tests/weights.json); fill the Test weight line in the PR template with its RED-before / GREEN-after repro"
        else err=1; note "::error::test-weight: new regression test $f has no weight() entry in tests/run-all.sh and no entry in tests/weights.json — add its CI seconds (INVARIANTS I7, codemap/build-ci.md)"; fi;;
      *) note "::warning::test-weight: new regression test $f (unit pipe: no .pw weight, runs in tests/run-all.sh --quick / unittest); fill the Test weight line in the PR template with its RED-before / GREEN-after repro";;
    esac
  done <<<"$added"
  while IFS="$(printf '\t')" read -r f n; do
    [ -n "$f" ] || continue; case "$added" in *"$f"*) continue;; esac; flagged=1
    note "::warning::test-weight: $f gains $n new regression test case(s) (existing file); fill the Test weight line in the PR template with its RED-before / GREEN-after repro"
  done <<<"$cases"
  [ "$flagged" -eq 1 ] || note "test-weight: no new regression test in this diff"
  return "$err"
}
self_test() {
  local self tmp pass=0 fail=0 out rc
  self="$(cd "$(dirname "$0")" 2>/dev/null && pwd)/$(basename "$0")"; tmp="$(mktemp -d)"; trap "rm -rf \"$tmp\"" EXIT
  mkdir -p "$tmp/tests"; printf 'weight() {\n  case "$1" in\n    known) echo 42 ;;\n    parted@phone) echo 7 ;; parted@desk) echo 9 ;;\n    trioa) echo 11 ;; trio) echo 22 ;; trioc) echo 33 ;;\n    *) echo 5 ;;\n  esac\n}\n' >"$tmp/tests/run-all.sh"
  t() { out="$(FILES="$2" RUN_ALL_SH="$tmp/tests/run-all.sh" WEIGHTS_JSON="$tmp/absent.json" bash "$self" 2>&1)"; rc=$?; if [ "$rc" = "$3" ] && grep -q "$4" <<<"$out"; then pass=$((pass+1)); echo "self-test ok: $1"; else fail=$((fail+1)); echo "self-test FAIL $1 (rc=$rc): $out"; fi; }
  t weighted "$(printf 'tests/known.pw.mjs\ntests/newunit.test.mjs')" 0 'known.pw.mjs (weight 42s'
  grep -q 'newunit.test.mjs (unit pipe' <<<"$out" || { fail=$((fail+1)); echo "self-test FAIL unit-flag: $out"; }
  t trio-middle 'tests/trio.pw.mjs' 0 'trio.pw.mjs (weight 22s'
  t parted 'tests/parted.pw.mjs' 0 'parted.pw.mjs'
  t mystery 'tests/mystery.pw.mjs' 1 'has no weight'
  t clean 'client/x.js' 0 'no new regression test'
  mkdir -p "$tmp/fix/tests"; printf 'test("a", () => {});\n' >"$tmp/fix/tests/existing.test.mjs"
  git -C "$tmp/fix" init -q; git -C "$tmp/fix" -c user.email=t@t -c user.name=t add -A; git -C "$tmp/fix" -c user.email=t@t -c user.name=t commit -qm base
  printf 'test("a", () => {});\ntest("b-regression", () => {});\n' >"$tmp/fix/tests/existing.test.mjs"
  git -C "$tmp/fix" -c user.email=t@t -c user.name=t add -A; git -C "$tmp/fix" -c user.email=t@t -c user.name=t commit -qm add-case
  out="$(REPO_DIR="$tmp/fix" RUN_ALL_SH="$tmp/tests/run-all.sh" WEIGHTS_JSON="$tmp/absent.json" bash "$self" HEAD^ HEAD 2>&1)"; rc=$?
  if [ "$rc" = 0 ] && grep -q 'existing.test.mjs gains 1 new regression test' <<<"$out"; then pass=$((pass+1)); echo "self-test ok: added case in existing file flagged"; else fail=$((fail+1)); echo "self-test FAIL git-case (rc=$rc): $out"; fi
  echo "self-test: $pass passed, $fail failed"; [ "$fail" -eq 0 ]
}
if [ "${1:-}" = "--self-test" ]; then self_test; else main "${1:-}" "${2:-}"; fi
