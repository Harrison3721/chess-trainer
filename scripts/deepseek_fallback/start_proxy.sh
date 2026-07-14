#!/bin/bash
set -e

PROXY_SCRIPT="/home/harrison/projects/Chess/.codex_runs/codex_deepseek_proxy.py"
LOG_FILE="/tmp/codex_proxy.log"
PID_FILE="/tmp/codex_proxy.pid"

DEEPSEEK_API_KEY=$(grep '^DEEPSEEK_API_KEY' ~/.hermes/.env | head -1 | cut -d= -f2-)
if [ -z "$DEEPSEEK_API_KEY" ]; then
    echo "ERROR: DEEPSEEK_API_KEY missing from ~/.hermes/.env" >&2
    exit 1
fi

if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE" 2>/dev/null || echo "")
    if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
        kill "$OLD_PID" 2>/dev/null || true
        sleep 1
    fi
    rm -f "$PID_FILE"
fi

export DEEPSEEK_API_KEY
export PORT=9876

cd /home/harrison/projects/Chess
nohup python3 "$PROXY_SCRIPT" >> "$LOG_FILE" 2>&1 &
NEW_PID=$!
echo "$NEW_PID" > "$PID_FILE"

sleep 2
if ! kill -0 "$NEW_PID" 2>/dev/null; then
    echo "ERROR: proxy failed to start. Log tail:" >&2
    tail -20 "$LOG_FILE" >&2
    exit 1
fi

if curl -s --max-time 3 "http://127.0.0.1:9876/v1/models" > /dev/null 2>&1; then
    echo "PROXY_OK PID=$NEW_PID port=9876"
else
    echo "WARN: PID alive but not responding" >&2
    tail -10 "$LOG_FILE" >&2
fi
