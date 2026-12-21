#!/usr/bin/env bash
# Proves the scanners can fail: a planted fake key and a package version with known holes must both be caught.
set -euo pipefail
gitleaks="${1:?usage: test-scanners.sh <path to gitleaks>}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir "$work/leak" "$work/package"
# Made up on the spot, so the repository never holds anything shaped like a key.
fake="$(LC_ALL=C tr -dc 'A-Za-z0-9' < <(head -c 4096 /dev/urandom) | head -c 93)"
printf 'const key = "sk-ant-%s-%sAA";\n' api03 "$fake" > "$work/leak/config.ts"
if "$gitleaks" dir "$work/leak" --no-banner --redact >/dev/null 2>&1; then
  echo "The secret scan missed a planted key" >&2; exit 1
fi

cd "$work/package"
npm init -y >/dev/null
npm install --package-lock-only --ignore-scripts --no-audit lodash@4.17.15 >/dev/null 2>&1
if npm audit --audit-level=high >/dev/null 2>&1; then
  echo "The package check missed a version with known holes" >&2; exit 1
fi
echo "Both scanners catch what they should."
