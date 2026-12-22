# Local test registry helpers. Source after lib.sh, don't execute.

# Creates the registry on 127.0.0.1:5050 (loopback only) or starts it if stopped.
ensure_registry() {
  if ! docker inspect "$REGISTRY_CONTAINER" >/dev/null 2>&1; then
    log "Creating local registry $REGISTRY_CONTAINER on $REGISTRY_HOST_PORT"
    k3d registry create "$REGISTRY_NAME" --port "$REGISTRY_HOST_PORT" >/dev/null
  elif [ "$(docker inspect -f '{{.State.Running}}' "$REGISTRY_CONTAINER")" != "true" ]; then
    log "Starting local registry $REGISTRY_CONTAINER"
    docker start "$REGISTRY_CONTAINER" >/dev/null
  fi
}

# Connects the registry to the cluster's network and makes sure every node has the mirror from
# infra/local/registries.yaml. Nodes only read it at start, so a cluster created before the
# registry existed is restarted once (its workloads and data are kept).
connect_registry() {
  local network="k3d-${CLUSTER_NAME}"
  if ! docker network inspect "$network" -f '{{range .Containers}}{{.Name}} {{end}}' |
    tr ' ' '\n' | grep -qx "$REGISTRY_CONTAINER"; then
    docker network connect "$network" "$REGISTRY_CONTAINER"
  fi

  local nodes missing=0
  nodes=$(docker ps -a --filter "label=k3d.cluster=${CLUSTER_NAME}" \
    --filter "label=k3d.role=server" --format '{{.Names}}'
  docker ps -a --filter "label=k3d.cluster=${CLUSTER_NAME}" \
    --filter "label=k3d.role=agent" --format '{{.Names}}')
  for node in $nodes; do
    if ! docker exec "$node" cat /etc/rancher/k3s/registries.yaml 2>/dev/null | grep -q '127.0.0.1:5050'; then
      docker exec "$node" mkdir -p /etc/rancher/k3s
      docker cp "$REGISTRIES_FILE" "$node:/etc/rancher/k3s/registries.yaml"
      missing=1
    fi
  done
  if [ "$missing" = 1 ]; then
    log "Restarting the cluster once so its nodes can pull from the local registry"
    k3d cluster stop "$CLUSTER_NAME"
    k3d cluster start "$CLUSTER_NAME" --wait
  fi
}
