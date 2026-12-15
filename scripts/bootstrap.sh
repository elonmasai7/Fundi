#!/usr/bin/env bash
# Install the pinned local development toolchain for Fundi.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
command -v cargo >/dev/null || { echo "Install Rust stable with rustup before bootstrapping" >&2; exit 1; }
command -v node >/dev/null || { echo "Node.js 20+ is required" >&2; exit 1; }
command -v npm >/dev/null || { echo "npm is required" >&2; exit 1; }

python3 - <<'PY'
import sys
if sys.version_info < (3, 11):
    raise SystemExit("Python 3.11 or newer is required")
PY
node -e 'const major=Number(process.versions.node.split(".")[0]); if(major<20) process.exit(1)' || {
  echo "Node.js 20 or newer is required" >&2; exit 1;
}

if [[ ! -d .venv ]]; then python3 -m venv .venv; fi
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r engine_py/requirements-dev.txt -r backend/requirements.txt
python -m pip install -e ./engine_py
npm --prefix app install --no-audit --no-fund
rustup target add wasm32-unknown-unknown
if ! command -v wasm-pack >/dev/null; then
  cargo install wasm-pack --locked
fi
printf '\nFundi development dependencies installed. Run: make check\n'
