#!/usr/bin/env bash
set -euo pipefail

# Idempotent bootstrap script for Oracle Cloud Always Free Ubuntu 22.04/24.04 ARM64 VM
# (VM.Standard.A1.Flex — 4 OCPU Ampere / 24 GB RAM).

REPO_URL="https://github.com/chanathepb-netizen/ori-sovereign-portal.git"
INSTALL_DIR="/opt/ori-sovereign-portal"
STACK_DIR="${INSTALL_DIR}/deploy/oracle-free-arm"
ENV_FILE="${STACK_DIR}/.env"

echo "[ori-oracle-arm] Architecture: $(uname -m)"

if ! command -v docker >/dev/null 2>&1; then
  echo "[ori-oracle-arm] Installing Docker, Compose, git, curl..."
  sudo apt-get update -y
  sudo apt-get install -y --no-install-recommends docker.io git curl ca-certificates
  if ! sudo apt-get install -y --no-install-recommends docker-compose-v2; then
    sudo apt-get install -y --no-install-recommends docker-compose-plugin
  fi
  sudo systemctl enable --now docker
else
  sudo apt-get update -y >/dev/null 2>&1 || true
  sudo apt-get install -y --no-install-recommends git curl ca-certificates >/dev/null 2>&1 || true
fi

if [ ! -d "${INSTALL_DIR}/.git" ]; then
  echo "[ori-oracle-arm] Cloning ${REPO_URL} -> ${INSTALL_DIR}..."
  sudo mkdir -p "$(dirname "${INSTALL_DIR}")"
  sudo git clone --depth 1 "${REPO_URL}" "${INSTALL_DIR}"
  sudo chown -R "$(id -u):$(id -g)" "${INSTALL_DIR}"
else
  echo "[ori-oracle-arm] Updating existing repo at ${INSTALL_DIR}..."
  git -C "${INSTALL_DIR}" pull --ff-only origin main
fi

if [ ! -f "${ENV_FILE}" ]; then
  echo "[ori-oracle-arm] ERROR: Missing ${ENV_FILE}"
  echo "  Generate it locally with:  node bin/ori-build-oracle-env.mjs"
  echo "  Then copy it to this VM:   scp ../private-sovereign-vault/oracle-free-arm.env ubuntu@<VM_IP>:${ENV_FILE}"
  exit 1
fi

chmod 600 "${ENV_FILE}"
echo "[ori-oracle-arm] Starting 4-service ARM64 stack..."
cd "${STACK_DIR}"
if docker compose version >/dev/null 2>&1; then
  sudo docker compose up -d
  sudo docker compose ps
else
  echo "[ori-oracle-arm] ERROR: docker compose v2 plugin not available."
  exit 1
fi

echo "[ori-oracle-arm] Done! Check logs with: cd ${STACK_DIR} && sudo docker compose logs -f --tail=50"
