#!/usr/bin/env bash
# stop.sh — Stop the Keycloak Enterprise Auth POC
#
# Usage:
#   ./stop.sh           Stop containers (PostgreSQL data is preserved)
#   ./stop.sh --reset   Stop containers AND wipe the Keycloak database
#                       (all realm config, clients, users, groups are deleted)

set -euo pipefail

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'
BOLD='\033[1m'; NC='\033[0m'

ok()      { echo -e "${GREEN}✓${NC}  $*"; }
warn()    { echo -e "${YELLOW}⚠${NC}  $*"; }
err()     { echo -e "${RED}✗${NC}  $*" >&2; }
info()    { echo -e "▶  $*"; }
header()  { echo -e "\n${BOLD}$*${NC}"; }

# Always run from the directory containing this script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ── Parse arguments ────────────────────────────────────────────────────────────
RESET=false

for arg in "$@"; do
  case "$arg" in
    --reset|-r)
      RESET=true
      ;;
    --help|-h)
      echo ""
      echo "  Usage: ./stop.sh [--reset]"
      echo ""
      echo "  Options:"
      echo "    (none)         Stop all containers. PostgreSQL data persists."
      echo "    --reset, -r    Stop containers then wipe the 'keycloak-demo' database."
      echo "                   All Keycloak config (realm, clients, users) will be deleted."
      echo "                   You will need to re-run the Keycloak setup guide after next start."
      echo ""
      exit 0
      ;;
    *)
      err "Unknown option: $arg"
      echo "    Run ./stop.sh --help for usage"
      exit 1
      ;;
  esac
done

echo ""
echo -e "${BOLD}  Keycloak Enterprise Auth POC — Stop${NC}"
echo    "  ─────────────────────────────────────"

# ── Stop containers ────────────────────────────────────────────────────────────
header "Stopping containers"
info "Running podman-compose down…"
echo ""
podman-compose down
echo ""
ok "All containers stopped"

# ── Optional: reset database ───────────────────────────────────────────────────
if $RESET; then
  header "Database reset"
  echo ""
  warn "This will permanently delete ALL Keycloak configuration from PostgreSQL:"
  echo "    • enterprise-demo realm"
  echo "    • All clients (oidc-web-app, oauth2-pkce-app, app5-groups, etc.)"
  echo "    • All users (alice, bob, carol, dave, eve)"
  echo "    • All groups, roles, and session data"
  echo ""
  echo "  After reset you must re-run the Keycloak setup guide on next start."
  echo ""
  read -rp "  Wipe 'keycloak-demo' database? [y/N] " confirm
  echo ""

  if [[ "$confirm" =~ ^[Yy]$ ]]; then
    if command -v psql &>/dev/null; then
      if psql -U postgres \
           -c 'DROP DATABASE IF EXISTS "keycloak-demo";' \
           -c 'CREATE DATABASE "keycloak-demo";' &>/dev/null; then
        ok "Database wiped and recreated"
        echo ""
        echo "    Start fresh:  ./start.sh"
        echo "    Then follow:  .claude/docs/keycloak-setup.md"
      else
        err "psql command failed — is PostgreSQL running and accessible?"
        echo ""
        echo "  Manual reset:"
        echo "    psql -U postgres -c 'DROP DATABASE IF EXISTS \"keycloak-demo\";'"
        echo "    psql -U postgres -c 'CREATE DATABASE \"keycloak-demo\";'"
        exit 1
      fi
    else
      warn "psql not in PATH — cannot reset automatically"
      echo ""
      echo "  Manual reset:"
      echo "    psql -U postgres -c 'DROP DATABASE IF EXISTS \"keycloak-demo\";'"
      echo "    psql -U postgres -c 'CREATE DATABASE \"keycloak-demo\";'"
    fi
  else
    echo "  Database reset cancelled — data preserved"
  fi
fi

# ── Done ───────────────────────────────────────────────────────────────────────
echo ""
echo "    Restart:     ./start.sh"
if ! $RESET; then
  echo "    Full reset:  ./stop.sh --reset"
fi
echo ""
