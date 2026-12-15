#!/usr/bin/env bash
# Start the optional FastAPI pack service and Vite development server together.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f .venv/bin/activate ]]; then source .venv/bin/activate; fi
export PYTHONPATH="$ROOT/engine_py${PYTHONPATH:+:$PYTHONPATH}"
(
  cd backend
  uvicorn app.main:app --host 0.0.0.0 --port 8000
) &
API_PID=$!
cleanup() {
  kill "$API_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
cd app
npm run dev -- --host 0.0.0.0
