#!/bin/bash
# up.sh <port> <log> <cmd...>: stop the server this script started on the port, start another, wait until it answers
P=$1; L=$2; shift 2; [ -f pid.$P ] && kill -- -$(cat pid.$P) 2>/dev/null
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:$P/healthz || break; sleep .25; done
setsid nohup "$@" > $L 2>&1 & echo $! > pid.$P; for i in $(seq 100); do curl -s -o /dev/null http://127.0.0.1:$P/healthz && break; sleep .25; done
