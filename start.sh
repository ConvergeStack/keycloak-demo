#!/usr/bin/env bash
# start.sh — Start the Keycloak Enterprise Auth POC
# Usage: ./start.sh

set -euo pipefail

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

info()    { echo -e "${CYAN}▶${NC}  $*"; }
ok()      { echo -e "${GREEN}✓${NC}  $*"; }
warn()    { echo -e "${YELLOW}⚠${NC}  $*"; }
err()     { echo -e "${RED}✗${NC}  $*" >&2; }
header()  { echo -e "\n${BOLD}$*${NC}"; }
divider() { echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"; }

# Always run from the directory containing this script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo -e "${BOLD}  Keycloak Enterprise Auth POC${NC}"
echo    "  ─────────────────────────────"

# ── Pre-flight: podman ─────────────────────────────────────────────────────────
header "Pre-flight checks"

if ! command -v podman &>/dev/null; then
  err "podman not found — install it first"
  echo "    https://podman.io/getting-started/installation"
  exit 1
fi
ok "podman $(podman --version | awk '{print $3}')"

if ! command -v podman-compose &>/dev/null; then
  err "podman-compose not found"
  echo "    pip install podman-compose"
  exit 1
fi
ok "podman-compose $(podman-compose version 2>/dev/null | awk 'NR==1{print $NF}' || echo 'found')"

# ── Pre-flight: PostgreSQL ─────────────────────────────────────────────────────
if command -v psql &>/dev/null; then
  if PGCONNECT_TIMEOUT=3 psql -U postgres -c '\q' &>/dev/null 2>&1; then
    if psql -U postgres -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw 'keycloak-demo'; then
      ok "PostgreSQL — database 'keycloak-demo' exists"
    else
      warn "PostgreSQL is running but database 'keycloak-demo' is missing"
      echo ""
      echo "    Run:  psql -U postgres -c 'CREATE DATABASE \"keycloak-demo\";'"
      echo "    Then: confirm pg_hba.conf allows connections from 10.88.0.0/16 or 10.89.0.0/16"
      echo "    See:  README.md → Database Setup"
      echo ""
      read -rp "  Database is not set up — continue anyway? [y/N] " confirm
      [[ "$confirm" =~ ^[Yy]$ ]] || exit 1
    fi
  else
    warn "Could not connect to PostgreSQL (postgres@localhost:5432)"
    echo "    Make sure PostgreSQL is running and listen_addresses includes your host"
    echo "    See: README.md → Database Setup"
    echo ""
    read -rp "  PostgreSQL check failed — continue anyway? [y/N] " confirm
    [[ "$confirm" =~ ^[Yy]$ ]] || exit 1
  fi
else
  warn "psql not in PATH — skipping PostgreSQL check"
  echo "    Ensure PostgreSQL is running with database 'keycloak-demo'"
fi

# ── Fix webapp permissions ─────────────────────────────────────────────────────
# In Podman rootless, only container UID 0 maps to the host user. The nginx
# worker process runs as UID 101 which maps to an unmapped subUID — it can only
# read files if they have world-readable permissions. Web assets are public by
# nature, so a+rX (read for all, execute only on directories) is correct.
header "Setting webapp permissions"
WEBAPP_DIRS=(
  app1-oidc/webapp
  app2-pkce/webapp
  app5-groups/webapp
)
for dir in "${WEBAPP_DIRS[@]}"; do
  if [ -d "$dir" ]; then
    chmod -R a+rX "$dir"
    ok "$dir"
  else
    warn "$dir not found — skipping"
  fi
done

# ── Start containers ───────────────────────────────────────────────────────────
header "Starting containers"
info "Building images and starting services…"
echo ""
podman-compose up --build -d
echo ""
ok "All containers started"

# ── Wait for Keycloak ──────────────────────────────────────────────────────────
header "Waiting for Keycloak"
echo "    First boot takes ~60s while it initialises the database schema"
echo ""

MAX_WAIT=150
INTERVAL=5
elapsed=0

while ! curl -sf http://localhost:8080/health/ready &>/dev/null; do
  if [ "$elapsed" -ge "$MAX_WAIT" ]; then
    warn "Keycloak did not become healthy within ${MAX_WAIT}s"
    echo ""
    echo "    Check logs:  podman-compose logs -f keycloak"
    echo "    Common cause: PostgreSQL not reachable from container network"
    echo ""
    break
  fi
  printf "    Waiting… %ds elapsed\r" "$elapsed"
  sleep "$INTERVAL"
  elapsed=$((elapsed + INTERVAL))
done

if curl -sf http://localhost:8080/health/ready &>/dev/null; then
  ok "Keycloak is ready (${elapsed}s)"
fi

# ── Service URLs ───────────────────────────────────────────────────────────────
header "Services"
echo "    Keycloak Admin UI  →  http://localhost:8080    (admin / admin)"
echo "    App 1 · OIDC       →  http://localhost:3001"
echo "    App 2 · PKCE       →  http://localhost:3002"
echo "    App 3 · SAML       →  http://localhost:3003"
echo "    App 4 · Admin API  →  http://localhost:3004"
echo "    App 5 · RBAC       →  http://localhost:3005"

# ── First-run detection ────────────────────────────────────────────────────────
echo ""
if curl -sf http://localhost:8080/realms/enterprise-demo &>/dev/null; then
  ok "Realm 'enterprise-demo' is configured — apps are ready to use"
else
  divider
  echo ""
  warn "First run: Keycloak has not been configured yet"
  echo ""
  echo "    Open http://localhost:8080 and follow the step-by-step setup guide:"
  echo "    .claude/docs/keycloak-setup.md"
  echo ""
  echo "    You need to create once: realm, roles, groups, clients, and test users."
  echo "    The configuration persists in PostgreSQL — this is a one-time step."
  echo ""
  divider
fi

# ── Helpful commands ───────────────────────────────────────────────────────────
echo ""
echo "    Stream logs:  podman-compose logs -f"
echo "    KC logs only: podman-compose logs -f keycloak"
echo "    Stop:         ./stop.sh"
echo "    Full reset:   ./stop.sh --reset"
echo ""
