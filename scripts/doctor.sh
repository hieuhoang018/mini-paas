#!/usr/bin/env bash
# Report local tool versions and whether the MiniPaaS cluster is reachable.
source "$(dirname "$0")/lib.sh"
set +e

check() {
  local name="$1"
  shift
  if command -v "$name" >/dev/null 2>&1; then
    printf '  %-8s %s\n' "$name" "$("$@" 2>/dev/null | head -1)"
  else
    printf '  %-8s \033[31mmissing\033[0m\n' "$name"
  fi
}

log "Tools"
check node node --version
check pnpm pnpm --version
check docker docker --version
check k3d k3d version
check kubectl kubectl version --client
check curl curl --version

log "Docker daemon"
if docker info >/dev/null 2>&1; then
  echo "  running ($(docker info --format '{{.NCPU}} CPUs, {{.MemTotal}} bytes memory'))"
else
  echo "  not reachable: start Docker Desktop"
fi

log "Cluster '${CLUSTER_NAME}'"
if k3d cluster get "$CLUSTER_NAME" >/dev/null 2>&1; then
  kc get nodes -o wide 2>/dev/null || echo "  exists, but API not reachable"
else
  echo "  not created: run 'pnpm cluster:up'"
fi
