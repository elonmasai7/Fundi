#!/usr/bin/env bash
# Single entry point matching the repository's local definition of done.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
make check
