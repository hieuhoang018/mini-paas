#!/usr/bin/env bash
# Remove the hello demo resources (only those defined in the demo manifests).
source "$(dirname "$0")/lib.sh"
require_context

log "Deleting resources from $DEMO_DIR"
kc delete -k "$DEMO_DIR" --ignore-not-found --wait
