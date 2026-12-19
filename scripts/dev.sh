#!/usr/bin/env bash
# ORBITLAB development helper
# Usage: ./scripts/dev.sh [backend|frontend|all]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "${1:-all}" in
  backend)
    echo "[backend] starting FastAPI on http://127.0.0.1:8000"
    (cd "$ROOT/backend" && PYTHONPATH=. uvicorn app.main:app --reload --port 8000)
    ;;
  frontend)
    echo "[frontend] starting Vite on http://localhost:5173"
    (cd "$ROOT/frontend" && npm run dev)
    ;;
  all)
    echo "[all] starting backend and frontend"
    (cd "$ROOT/backend" && PYTHONPATH=. uvicorn app.main:app --reload --port 8000 > /tmp/orbitlab_backend.log 2>&1 &)
    (cd "$ROOT/frontend" && npm run dev > /tmp/orbitlab_frontend.log 2>&1 &)
    echo "Backend:  http://127.0.0.1:8000/docs"
    echo "Frontend: http://localhost:5173"
    echo "Logs:     /tmp/orbitlab_backend.log  /tmp/orbitlab_frontend.log"
    wait
    ;;
  *)
    echo "Usage: $0 {backend|frontend|all}"
    exit 1
    ;;
esac
