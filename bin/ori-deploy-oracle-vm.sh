#!/usr/bin/env bash
set -euo pipefail

# One-command deployer for ORI's Oracle Cloud Always Free ARM64 VM
# (VM.Standard.A1.Flex — 4 OCPU Ampere / 24 GB RAM, Ubuntu 22.04/24.04 aarch64).
#
# Usage:
#   ./bin/ori-deploy-oracle-vm.sh <VM_IP> [SSH_USER=ubuntu] [SSH_KEY=~/.ssh/ori_oracle_arm_ed25519]

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <VM_IP> [SSH_USER=ubuntu] [SSH_KEY=~/.ssh/ori_oracle_arm_ed25519]"
  exit 1
fi

VM_IP="$1"
SSH_USER="${2:-ubuntu}"
SSH_KEY="${3:-$HOME/.ssh/ori_oracle_arm_ed25519}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VAULT_ENV="$(cd "${REPO_ROOT}/.." && pwd)/private-sovereign-vault/oracle-free-arm.env"
BOOTSTRAP_URL="https://raw.githubusercontent.com/chanathepb-netizen/ori-sovereign-portal/main/deploy/oracle-free-arm/bootstrap-ubuntu-arm.sh"

if [ ! -f "${SSH_KEY}" ]; then
  echo "[ori-deploy-oracle] ERROR: SSH private key not found at ${SSH_KEY}"
  echo "  Generate it with: ssh-keygen -t ed25519 -N \"\" -C \"ori-oracle-free-arm\" -f ${SSH_KEY}"
  exit 1
fi

if [ ! -f "${VAULT_ENV}" ]; then
  echo "[ori-deploy-oracle] Hydrating missing ${VAULT_ENV}..."
  node "${SCRIPT_DIR}/ori-build-oracle-env.mjs"
fi

echo "[ori-deploy-oracle] Uploading hydrated env (mode 0600) to ${SSH_USER}@${VM_IP}..."
scp -i "${SSH_KEY}" -o StrictHostKeyChecking=accept-new "${VAULT_ENV}" "${SSH_USER}@${VM_IP}:/tmp/ori.env"

echo "[ori-deploy-oracle] Installing env & running ARM64 bootstrap on ${VM_IP}..."
ssh -i "${SSH_KEY}" -o StrictHostKeyChecking=accept-new "${SSH_USER}@${VM_IP}" \
  "set -euo pipefail
   sudo mkdir -p /opt/ori-sovereign-portal/deploy/oracle-free-arm
   sudo mv /tmp/ori.env /opt/ori-sovereign-portal/deploy/oracle-free-arm/.env
   sudo chmod 600 /opt/ori-sovereign-portal/deploy/oracle-free-arm/.env
   sudo chown \$(id -u):\$(id -g) /opt/ori-sovereign-portal/deploy/oracle-free-arm/.env
   curl -fsSL '${BOOTSTRAP_URL}' | bash
   echo '=== CONTAINER STATUS ==='
   cd /opt/ori-sovereign-portal/deploy/oracle-free-arm && sudo docker compose ps
   echo '=== L1 SIDECAR LOCAL HEALTH ==='
   curl -fsS --max-time 5 http://127.0.0.1:8080/health || echo 'Sidecar still starting (check docker compose logs)'"

echo "[ori-deploy-oracle] Complete! Monitor with:"
echo "  ssh -i ${SSH_KEY} ${SSH_USER}@${VM_IP} 'cd /opt/ori-sovereign-portal/deploy/oracle-free-arm && sudo docker compose logs -f --tail=50'"
