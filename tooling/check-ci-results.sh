#!/usr/bin/env bash
# Verifies that every upstream CI job result is either `success` or `skipped`,
# failing on any other outcome (such as `failure`, `cancelled`, `abandoned`, or
# an unknown value) and on an empty result list.
#
#   tooling/check-ci-results.sh success skipped success
set -euo pipefail

echo "Job results: $*"
if [[ $# -eq 0 ]]; then
  echo "Error: no upstream job results found." >&2
  exit 1
fi

for result in "$@"; do
  if [[ "$result" != "success" && "$result" != "skipped" ]]; then
    echo "Error: upstream job ended with '$result'." >&2
    exit 1
  fi
done
