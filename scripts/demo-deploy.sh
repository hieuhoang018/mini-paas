#!/usr/bin/env bash
# Apply the M0 hello demo and wait for the rollout to finish.
source "$(dirname "$0")/lib.sh"
require_context

log "Applying $DEMO_DIR"
kc apply -k "$DEMO_DIR"

log "Waiting for rollout"
if ! kc -n "$DEMO_NAMESPACE" rollout status deployment/hello --timeout=150s; then
  warn "Rollout did not complete. Recent pod state and events:"
  kc -n "$DEMO_NAMESPACE" get pods -o wide || true
  kc -n "$DEMO_NAMESPACE" get events --sort-by=.lastTimestamp | tail -20 || true
  exit 1
fi

kc -n "$DEMO_NAMESPACE" get deployment,service,ingress,pods -l app.kubernetes.io/managed-by=minipaas
log "Deployed. Next: pnpm demo:smoke"
