#!/usr/bin/env bash
# Tests for check-ci-results.sh.
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/check-ci-results.sh"
failures=0

# expect <pass|fail> <description> [results...]
expect() {
  local want="$1" name="$2"
  shift 2
  if output="$(bash "$script" "$@" 2>&1)"; then got=pass; else got=fail; fi
  if [[ "$got" == "$want" ]]; then
    echo "ok   $name"
  else
    echo "FAIL $name (expected $want, got $got): $output"
    failures=$((failures + 1))
  fi
}

expect pass "success and skipped pass"       success skipped success
expect pass "single success passes"          success
expect fail "empty list fails"
expect fail "failure fails"                  failure
expect fail "cancelled fails"                cancelled
expect fail "abandoned fails"                abandoned
expect fail "unknown word fails"             unknown
expect fail "failing word at start fails"    failure success skipped
expect fail "failing word in middle fails"   success abandoned skipped
expect fail "failing word at end fails"      success skipped cancelled

if [[ $failures -gt 0 ]]; then
  echo "$failures check-ci-results test(s) failed" >&2
  exit 1
fi
