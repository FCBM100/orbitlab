#!/usr/bin/env bash
# ORBITLAB unified runner (Node/Express + Vite/TypeScript Physics Engine)
# Usage: ./scripts/dev.sh [dev|prod|frontend|audit]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

case "${1:-dev}" in
  dev|all)
    echo "[orbitlab] starting unified dev server on http://localhost:${PORT:-3000}"
    npm run dev
    ;;
  prod|start)
    echo "[orbitlab] building and starting production server on http://localhost:${PORT:-3000}"
    npm run build
    npm start
    ;;
  frontend)
    echo "[orbitlab] starting standalone Vite frontend (with embedded browser engine fallback)"
    npm --prefix frontend run dev
    ;;
  audit)
    npm run final:audit
    ;;
  *)
    echo "Usage: $0 {dev|prod|frontend|audit}"
    exit 1
    ;;
esac
