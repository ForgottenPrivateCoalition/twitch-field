#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
NODE_DIR="$DIR/node"
PIDFILE="$NODE_DIR/twitch-field.pid"
LOGFILE="$NODE_DIR/twitch-field.log"

# Создаём папку node если её нет
mkdir -p "$NODE_DIR"

if [ -f "$PIDFILE" ] && kill -0 $(cat "$PIDFILE") 2>/dev/null; then
  echo "Сервер уже запущен (PID: $(cat $PIDFILE))"
  exit 1
fi

cd "$DIR"
nohup node raid.js > "$LOGFILE" 2>&1 &
echo $! > "$PIDFILE"
echo "Сервер запущен (PID: $(cat $PIDFILE))"
echo "http://localhost:7444/display.html"