#!/usr/bin/env bash
# Scans commits for secrets. Give it a base commit to scan only what was added since, or nothing to scan every commit.
set -euo pipefail
gitleaks="${1:?usage: scan-history.sh <path to gitleaks> [base commit]}"
range="${2:+$2..}HEAD"
# gitleaks is happy with an empty or wrong range, so check there is something to scan first.
commits="$(git rev-list --count "$range")"
if [ "$commits" -eq 0 ]; then echo "No commits in $range" >&2; exit 1; fi
echo "Scanning $commits commits"
"$gitleaks" git . --no-banner --redact --log-opts="$range"
