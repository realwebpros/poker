#!/usr/bin/env bash
# Local dev server as ONE process group (killing only the wrangler PID orphans workerd).
#   tools/dev.sh start | stop | status
set -u
cd "$(dirname "$0")/.."
PGID_FILE=/tmp/squaredeal-dev.pgid LOG=/tmp/squaredeal-dev.log PORT=8799
up() { curl -s -o /dev/null --max-time 2 http://127.0.0.1:$PORT/; }
case "${1:-}" in
  start)
    if ss -ltn | grep -q "127.0.0.1:$PORT "; then echo "$PORT taken: tools/dev.sh stop first"; exit 1; fi
    setsid wrangler dev --port $PORT --ip 127.0.0.1 > "$LOG" 2>&1 < /dev/null &
    echo $! > "$PGID_FILE"
    for _ in $(seq 1 60); do up && { echo "dev up on $PORT (log $LOG)"; exit 0; }; sleep 1; done
    echo "no answer in 60 s; see $LOG"; exit 1 ;;
  stop)
    [ -f "$PGID_FILE" ] && kill -- "-$(cat "$PGID_FILE")" 2>/dev/null; rm -f "$PGID_FILE"; sleep 1
    if ss -ltnp | grep -q "127.0.0.1:$PORT "; then echo "still listening:"; ss -ltnp | grep "127.0.0.1:$PORT "; exit 1; fi
    echo stopped ;;
  status) up && echo up || echo down ;;
  *) echo "usage: tools/dev.sh start|stop|status"; exit 2 ;;
esac
