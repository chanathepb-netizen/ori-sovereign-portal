# ORI Oracle Cloud Always Free ARM64 Node (`$0/mo` 24/7)

Runs all 4 ORI services natively on `linux/arm64` inside Oracle Cloud's Always Free tier (**4 OCPU Ampere / 24 GB RAM**):

- `ori-sovereign-node` (Virtuals ACP agent boot)
- `ori-clearinghouse-validator` (`oracle-free-arm-validator-1`)
- `ori-l1-sidecar` (built from source, bound to `127.0.0.1:8080` by default)
- `ori-keeper-suite` (defaults to `ORACLE_KEEPER_DRY_RUN=true` to avoid nonce collisions while Akash `agile-birch` is active)

## 1. Create the Always Free VM in Oracle Cloud Console

1. Sign up / log in at https://cloud.oracle.com (requires `$0` card verification).
2. **Compute → Instances → Create instance**:
   - **Image:** `Canonical Ubuntu 24.04 Minimal aarch64` (or `22.04 aarch64`)
   - **Shape:** `VM.Standard.A1.Flex` (`Ampere`, **4 OCPUs**, **24 GB RAM** — Always Free eligible)
   - **Add SSH keys:** Paste your public key (`~/.ssh/ori_oracle_arm_ed25519.pub`)
   - **Boot volume:** Default (`47–200 GB` Always Free total)
3. Click **Create** and copy the instance's **Public IPv4 address** (`<VM_IP>`).

> No extra inbound firewall ports need to be opened — all 4 services connect outbound to Cloudflare Edge, Base RPC, and Ethereum RPC, and `ori-l1-sidecar` binds to `127.0.0.1:8080`.

## 2. Deploy in One Command (from `public-portal/`)

```bash
./bin/ori-deploy-oracle-vm.sh <VM_IP>
```

What this script does automatically:
- Ensures `../private-sovereign-vault/oracle-free-arm.env` exists (hydrates it via `bin/ori-build-oracle-env.mjs` if missing — strictly outside Git, mode `0600`).
- Uploads it via `scp` to `/opt/ori-sovereign-portal/deploy/oracle-free-arm/.env` (`0600`).
- Runs `bootstrap-ubuntu-arm.sh` (installs Docker + Compose v2, clones/pulls repo, starts all 4 containers with `restart: unless-stopped`).
- Prints `docker compose ps` and checks `http://127.0.0.1:8080/health`.

## 3. Useful Operations

```bash
# View live logs
ssh -i ~/.ssh/ori_oracle_arm_ed25519 ubuntu@<VM_IP> \
  'cd /opt/ori-sovereign-portal/deploy/oracle-free-arm && sudo docker compose logs -f --tail=50'

# Update containers after pushing new code
ssh -i ~/.ssh/ori_oracle_arm_ed25519 ubuntu@<VM_IP> \
  'cd /opt/ori-sovereign-portal && git pull --ff-only origin main && cd deploy/oracle-free-arm && sudo docker compose restart'
```

## 4. Safely Switching Live Keeper from Akash → Oracle (Optional)

Keep `ORACLE_KEEPER_DRY_RUN=true` while Akash `agile-birch` is live so both nodes never share `HOT_GAS_PRIVATE_KEY` nonces.

Only **after** pausing or deleting Akash `agile-birch`:
1. Edit `/opt/ori-sovereign-portal/deploy/oracle-free-arm/.env` and set `ORACLE_KEEPER_DRY_RUN=false`.
2. Restart `ori-keeper-suite`: `sudo docker compose up -d --force-recreate ori-keeper-suite`.
