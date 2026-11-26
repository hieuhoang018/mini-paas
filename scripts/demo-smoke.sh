#!/usr/bin/env bash
# Verify the hello demo answers through Traefik, then show recent pod logs.
source "$(dirname "$0")/lib.sh"
require_context
require curl

log "GET $INGRESS_URL/ (Host: $DEMO_HOST)"
body=""
for attempt in $(seq 1 20); do
  # Explicit Host header so this works whether or not *.localhost resolves.
  if body="$(curl -fsS --max-time 5 -H "Host: $DEMO_HOST" "$INGRESS_URL/")"; then
    break
  fi
  body=""
  [ "$attempt" -lt 20 ] && sleep 3
done

[ -n "$body" ] || die "No successful HTTP response through ingress after 20 attempts"
grep -q "Welcome to nginx" <<<"$body" || die "Got a response, but not the nginx welcome page"
log "OK: ingress routed to the hello app"

log "Recent logs"
kc -n "$DEMO_NAMESPACE" logs deployment/hello --tail=5
