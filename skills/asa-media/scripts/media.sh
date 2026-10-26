#!/usr/bin/env bash
# Wrapper: runs media.mts with ASA's own tsx so its TypeScript sources resolve.
# Override the checkout with ASA_DIR=/path/to/ASA-UI-UX.
set -euo pipefail
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_candidate="$(cd -- "$script_dir/../../.." && pwd)"
if [[ -z "${ASA_DIR:-}" ]]; then
  if [[ -f "$repo_candidate/src/core/v7/compiler.ts" ]]; then ASA_DIR="$repo_candidate"; else ASA_DIR="$HOME/Desktop/Jays-Lab/ASA-UI-UX"; fi
fi
if [[ ! -x "$ASA_DIR/node_modules/.bin/tsx" ]]; then printf '%s\n' 'ASA dependencies are missing; run npm install in the checkout or set ASA_DIR to an installed one.' >&2; exit 1; fi
export ASA_DIR
if [[ "${1:-}" == record ]]; then shift; exec "$ASA_DIR/node_modules/.bin/tsx" "$script_dir/record.mts" "$@"; fi
exec "$ASA_DIR/node_modules/.bin/tsx" "$script_dir/media.mts" "$@"
