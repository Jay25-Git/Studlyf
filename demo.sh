#!/usr/bin/env bash
# STUDLYF demo: backend on a temporary in-memory database with demo accounts, plus the website.
# No MongoDB or .env needed. Usage: ./demo.sh   then open http://localhost:3000
set -e
cd "$(dirname "$0")"
ROOT="$(pwd)"

command -v python3 >/dev/null || { echo "Install Python 3.12+ first: https://www.python.org/downloads/"; exit 1; }
command -v npm >/dev/null || { echo "Install Node.js 20+ first: https://nodejs.org/"; exit 1; }

cd "$ROOT/services/api"
if [ ! -x .venv/bin/python ]; then
  echo "→ Setting up Python (first run only, a few minutes)…"
  python3 -m venv .venv
fi
if ! .venv/bin/python -c "import mongomock_motor, fastapi" 2>/dev/null; then
  .venv/bin/pip install -q --upgrade pip
  .venv/bin/pip install -q -r requirements-dev.txt
fi

cd "$ROOT/apps/web"
if [ ! -d node_modules ]; then
  echo "→ Installing website packages (first run only)…"
  npm install --no-audit --no-fund
fi

cd "$ROOT/services/api"
echo "→ Starting the demo API on http://localhost:8000 …"
.venv/bin/python scripts/demo/demo_server.py > "$ROOT/.demo-api.log" 2>&1 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null; exit' INT TERM EXIT
for i in $(seq 1 90); do
  grep -q READY "$ROOT/.demo-api.log" 2>/dev/null && break
  if ! kill -0 $API_PID 2>/dev/null; then echo "The API stopped. Last lines of .demo-api.log:"; tail -20 "$ROOT/.demo-api.log"; exit 1; fi
  sleep 1
done
sed -n '/STUDLYF demo API/,$p' "$ROOT/.demo-api.log"

cd "$ROOT/apps/web"
echo "→ Website: http://localhost:3000   (Ctrl+C stops both)"
npx vite --port 3000
