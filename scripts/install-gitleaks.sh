#!/usr/bin/env bash
# Downloads a pinned gitleaks release into the folder given, and checks it before unpacking.
set -euo pipefail
target="${1:?usage: install-gitleaks.sh <folder>}"
version=8.30.1
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) platform=linux_x64 sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  Darwin-arm64) platform=darwin_arm64 sum=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  *) echo "No pinned gitleaks for this machine" >&2; exit 1 ;;
esac
mkdir -p "$target"
archive="$target/gitleaks.tar.gz"
curl -fsSL -o "$archive" "https://github.com/gitleaks/gitleaks/releases/download/v${version}/gitleaks_${version}_${platform}.tar.gz"
echo "$sum  $archive" | shasum -a 256 -c -
tar -xzf "$archive" -C "$target" gitleaks
