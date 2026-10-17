#!/usr/bin/env bash
# Capture freely authored HTML or a local app; no V7 compiler or model call.
set -euo pipefail
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_candidate="$(cd -- "$script_dir/../../.." && pwd)"
if [[ -z "${ASA_DIR:-}" ]]; then
  if [[ -f "$repo_candidate/src/core/generation/vibe-composer.ts" ]]; then
    ASA_DIR="$repo_candidate"
  else
    ASA_DIR="$HOME/Desktop/Jays-Lab/ASA-UI-UX"
  fi
fi
export ASA_DIR
loader="$ASA_DIR/node_modules/tsx/dist/loader.mjs"
if [[ ! -f "$loader" ]]; then
  printf '%s\n' 'ASA dependencies are missing. Set ASA_DIR to an installed checkout.' >&2
  exit 2
fi
exec node --import "$loader" "$script_dir/preview.mts" "$@"
