# Shared helpers for MiniPaaS dev scripts. Source, don't execute.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLUSTER_NAME="minipaas"
KUBE_CONTEXT="${KUBE_CONTEXT:-k3d-${CLUSTER_NAME}}"
DEMO_DIR="${REPO_ROOT}/infra/local/manifests/hello"
DEMO_NAMESPACE="minipaas-demo"
DEMO_HOST="hello.localhost"
INGRESS_URL="${INGRESS_URL:-http://127.0.0.1:8080}"
# Local test registry (GitHub e2e): k3d names the container k3d-<name>.
REGISTRY_NAME="minipaas-registry"
REGISTRY_CONTAINER="k3d-${REGISTRY_NAME}"
REGISTRY_HOST_PORT="127.0.0.1:5050"
REGISTRIES_FILE="${REPO_ROOT}/infra/local/registries.yaml"

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mwarn:\033[0m %s\n' "$*" >&2; }
die() {
  printf '\033[1;31merror:\033[0m %s\n' "$*" >&2
  exit 1
}

require() {
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' is not installed (run: pnpm doctor)"
  done
}

require_docker() {
  require docker
  docker info >/dev/null 2>&1 || die "Docker daemon is not reachable. Start Docker Desktop and retry."
}

# Every kubectl call is pinned to the MiniPaaS context so scripts can never
# act on whatever cluster happens to be your current context.
kc() { kubectl --context "$KUBE_CONTEXT" "$@"; }

require_context() {
  require kubectl
  kubectl config get-contexts -o name | grep -qx "$KUBE_CONTEXT" ||
    die "kubectl context '$KUBE_CONTEXT' not found. Run: pnpm cluster:up"
}
