#!/usr/bin/env bash
# Delete the local MiniPaaS k3d cluster and its test registry (and nothing else).
source "$(dirname "$0")/lib.sh"
require k3d

if k3d cluster get "$CLUSTER_NAME" >/dev/null 2>&1; then
  # Detach the registry first so the cluster's network can be removed.
  docker network disconnect "k3d-${CLUSTER_NAME}" "$REGISTRY_CONTAINER" >/dev/null 2>&1 || true
  log "Deleting k3d cluster '$CLUSTER_NAME'"
  k3d cluster delete "$CLUSTER_NAME"
else
  log "Cluster '$CLUSTER_NAME' does not exist"
fi
if docker inspect "$REGISTRY_CONTAINER" >/dev/null 2>&1; then
  log "Deleting local registry $REGISTRY_CONTAINER"
  k3d registry delete "$REGISTRY_NAME"
fi
