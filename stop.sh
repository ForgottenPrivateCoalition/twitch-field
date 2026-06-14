#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
NODE_DIR="$DIR/node"
PIDFILE="$NODE_DIR/twitch-field.pid"

if [ ! -f "$PIDFILE" ]; then
  echo "PID файл не найден"
  exit 1
fi

PID=$(cat "$PIDFILE")
if kill -0 "$PID" 2>/dev/null; then
  kill "$PID"
  rm "$PIDFILE"
  echo "Сервер остановлен (PID: $PID)"
else
  echo "Процесс не найден"
  rm "$PIDFILE"
fi