#!/usr/bin/env bash
# The subnet's whole life on a private chain that runs testnet's own code:
# take a subnet, start it, name it, register nine miners, file three machines and six games,
# score one epoch, put the weights on chain, and read back what the chain paid.
#
#   docker run --rm -d -p 9944:9944 ghcr.io/raofoundation/subtensor-localnet:testnet
#   tests/localnet.sh
#
# Needs node 22 and a Python with chain/requirements.txt. Every key is made here and thrown
# away. The plays are stand-ins made by a script (tests/standin.mjs): nobody played them.
set -euo pipefail
cd "$(dirname "$0")/.."
T=${IH_TMP:-$(mktemp -d)}
export BT_NETWORK=${BT_NETWORK:-ws://127.0.0.1:9944}
export BT_WALLET_PATH=$T/wallets IH_SECRET=$T/miners.txt FUND_TAO=${FUND_TAO:-20}
export MAX_SUBNET_TAO=${MAX_SUBNET_TAO:-2000}            # a local chain asks 1,000 TAO for a subnet; testnet asks 1
export PRICE_WAIT=2 FROZEN_WAIT=10                       # blocks take a quarter of a second here
export IH_VENV=${IH_VENV:-$(dirname "$(command -v python)")}
export REPO_URL=${REPO_URL:-https://github.com/AK-deploy/insert-human} SITE_URL=${SITE_URL:-https://insert-human.pages.dev}
export RAW_URL=${RAW_URL:-https://raw.githubusercontent.com/AK-deploy/insert-human/$(git rev-parse HEAD)}
PY=$IH_VENV/python
on() { "$PY" "$@" --network "$BT_NETWORK" --wallet-path "$BT_WALLET_PATH"; }
step() { printf '\n######## %s\n' "$*"; }

step "A throwaway owner key, funded by the local chain's dev account"
"$IH_VENV/btcli" --wallet-path "$BT_WALLET_PATH" wallet create -w owner -H validator --no-password >/dev/null 2>&1
OWNER=$(on chain/state.py --json | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["ownerAddress"])')
"$PY" tests/localnet_check.py fund "$BT_NETWORK" "$OWNER" 5000

step "Launch"
chain/launch.sh keys
chain/launch.sh subnet
N=$(on chain/state.py --json | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["netuid"])')
"$PY" tests/localnet_check.py match "$BT_NETWORK" "$N"
chain/launch.sh

step "What is filed on subnet $N"
on chain/snapshot.py --netuid "$N" --out "$T/filed.json"

step "Stand-in plays (a script, not people)"
node tests/standin.mjs "$T/filed.json" "$T/plays.json"

step "Score the epoch"
node validator/epoch.mjs "$T/filed.json" "$T/plays.json" "$T/epoch.json" "$T/pool"
node tools/table.mjs "$T/epoch.json"

step "Weights on chain"
send() {
  for try in $(seq 1 60); do
    on chain/weights.py "$T/epoch.json" --netuid "$N" --wallet owner --hotkey validator --receipt "$T/receipt.json" || true
    if "$PY" -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1]))["sent"] else 1)' "$T/receipt.json"; then return 0; fi
    sleep 5
  done; echo "the weights were never accepted"; return 1
}
send

step "Wait for the chain to open the sealed weights and pay an epoch"
code=0; "$PY" tests/localnet_check.py paid "$BT_NETWORK" "$N" "$T/receipt.json" 420 || code=$?
if [[ $code == 1 ]]; then echo "the chain does not agree with what we sent"; exit 1; fi
if [[ $code == 2 ]]; then
  step "The sealed weights did not open on this chain. Same weights again, unsealed"
  "$IH_VENV/btcli" --network "$BT_NETWORK" --wallet-path "$BT_WALLET_PATH" hparams set --netuid "$N" --name commit_reveal_weights_enabled --value false -w owner --yes
  send
  "$PY" tests/localnet_check.py paid "$BT_NETWORK" "$N" "$T/receipt.json" 420
  echo "PROVEN WITH UNSEALED WEIGHTS ONLY"
fi

step "The subnet as the site will show it"
on chain/status.py --netuid "$N" --out "$T/chain.json"
