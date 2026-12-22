#!/usr/bin/env bash
# Create (or start) the local k3d cluster and wait for Traefik to be ready.
source "$(dirname "$0")/lib.sh"
source "$(dirname "$0")/registry.sh"
require_docker
require k3d kubectl

ensure_registry

if k3d cluster get "$CLUSTER_NAME" >/dev/null 2>&1; then
  log "Cluster '$CLUSTER_NAME' exists; starting it"
  k3d cluster start "$CLUSTER_NAME" --wait
  # Restore the kubeconfig entry in case it was removed, without switching context.
  k3d kubeconfig merge "$CLUSTER_NAME" --kubeconfig-merge-default --kubeconfig-switch-context=false >/dev/null
else
  log "Creating cluster '$CLUSTER_NAME'"
  k3d cluster create --config "$REPO_ROOT/infra/local/k3d-config.yaml" \
    --registry-config "$REGISTRIES_FILE"
fi
connect_registry

log "Waiting for nodes"
kc wait --for=condition=Ready nodes --all --timeout=120s

# K3s installs Traefik via a Helm job shortly after boot, so the Deployment
# may not exist yet when the API first answers.
log "Waiting for Traefik ingress controller"
for _ in $(seq 1 60); do
  kc -n kube-system get deployment traefik >/dev/null 2>&1 && break
  sleep 3
done
kc -n kube-system get deployment traefik >/dev/null 2>&1 || die "Traefik was not installed within 3 minutes"
kc -n kube-system rollout status deployment/traefik --timeout=180s

log "Cluster ready (context: $KUBE_CONTEXT, ingress: $INGRESS_URL, registry: $REGISTRY_HOST_PORT)"
