#!/usr/bin/env bash
#
# @file        run.sh
# @brief       Start QKD Live demo — launches FastAPI backend and Vite frontend.
#
# Usage:       ./run.sh
#              Opens backend on :8002 and frontend on :5175
#              Press Ctrl+C to stop both servers.
#
# @author      Zeljko Susnjar
# @version     1.0.0
# @date        2026-03-01
#
# @copyright   Copyright (c) 2026 Zeljko Susnjar. All rights reserved.
# @license     MIT License
#
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Starting QKD Live (Cirq)..."
echo ""

# Start backend on port 8002
echo "[backend] Starting FastAPI on :8002"
cd "$SCRIPT_DIR/backend"
python3 -m uvicorn main:app --host 0.0.0.0 --port 8002 --reload &
BACKEND_PID=$!

# Start frontend on port 5175
echo "[frontend] Starting Vite dev server on :5175"
cd "$SCRIPT_DIR/frontend"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "  Backend:  http://localhost:8002"
echo "  Frontend: http://localhost:5175"
echo ""
echo "Press Ctrl+C to stop both servers."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
