#!/usr/bin/env bash
# Delete the local MiniPaaS k3d cluster (and only that cluster).
source "$(dirname "$0")/lib.sh"
require k3d

if ! k3d cluster get "$CLUSTER_NAME" >/dev/null 2>&1; then
  log "Cluster '$CLUSTER_NAME' does not exist; nothing to do"
  exit 0
fi
log "Deleting k3d cluster '$CLUSTER_NAME'"
k3d cluster delete "$CLUSTER_NAME"
