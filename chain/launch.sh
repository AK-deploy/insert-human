#!/usr/bin/env bash
# From a funded owner coldkey to a living subnet. Read LAUNCH.md first.
#
#   chain/launch.sh [step] [--dry-run]      step: keys subnet start name price fund register file (default: all)
#   chain/launch.sh settle                  later: put the door price's half-life back to the chain default
#
# --dry-run signs nothing and creates nothing. Stops at the first failure. Run it again:
# it asks the chain what is already done and skips that.
set -euo pipefail
cd "$(dirname "$0")/.."

STEP=all; DRY=
for arg in "$@"; do case $arg in
  --dry-run) DRY=1;;
  all|keys|subnet|start|name|price|fund|register|file|settle) STEP=$arg;;
  *) sed -n '2,8p' chain/launch.sh; [[ $arg == --help || $arg == -h ]] && exit 0 || exit 2;;
esac; done

WORK=${IH_WORK:-$PWD/../bittensor-global}                # where the venv and the keys live, outside this repo
WALLETS=${BT_WALLET_PATH:-$WORK/_private/wallets}
VENV=${IH_VENV:-$WORK/sdk-trial/.venv/bin}
SECRET=${IH_SECRET:-$(dirname "$WALLETS")/wallet-create-miners.txt}   # holds the mnemonics: never print it
NET=${BT_NETWORK:-test}
FUND=${FUND_TAO:-0.1}                                    # nine registrations cost about 0.03
MAXCOST=${MAX_SUBNET_TAO:-1.1}                           # stop rather than pay more for the subnet (a local chain asks 1,000)
MINERS=(mk1 mk2 mk3 mk4 mk5 mk6 mc1 mc2 mc3)
# The order matters: a machine is paid only for games filed after it.
FILINGS=(mc1:machine:oddball
         mk1:game:blink mk2:game:ghost mk3:game:chase
         mc2:machine:tracker mc3:machine:mover
         mk4:game:shell mk5:game:walker mk6:game:mirror)

say()  { printf '\n== %s\n' "$*"; }
skip() { printf 'done already: %s\n' "$*"; }
want() { [[ $STEP == all || $STEP == "$1" ]]; }           # 'settle' is never part of all
wait_rpc() { sleep 3; }                                  # the public endpoint refuses quick reconnects
look() { wait_rpc; local s; s=$("$VENV/python" chain/state.py --network "$NET" --wallet-path "$WALLETS" --shell); eval "$s"; }

# Show a btcli line, then run it. With --dry-run, btcli previews it and signs nothing.
bt() {
  local line=("$VENV/btcli" --network "$NET" --wallet-path "$WALLETS" "$@" --yes)
  if [[ -n $DRY ]]; then line+=(--dry-run); fi
  printf '$ btcli'; printf ' %q' "${line[@]:5}"; echo
  wait_rpc; "${line[@]}"
}

# The subnet's number. In a dry run before it exists, PREVIEW_NETUID can stand in.
need_subnet() {
  N=$S_NETUID
  if [[ -z $N && -n $DRY ]]; then N=${PREVIEW_NETUID:-}; fi
  if [[ -n $N ]]; then return 0; fi
  if [[ -n $DRY ]]; then echo "cannot preview yet: no subnet (set PREVIEW_NETUID to borrow a number)"; return 1; fi
  echo "we own no subnet yet: run 'chain/launch.sh subnet'"; exit 1
}

if want keys; then say "1. Miner keys, on their own coldkey (pay to the owner's coldkey is burned)"
  ( umask 077; for h in "${MINERS[@]}"; do
      if [[ -e $WALLETS/miners/hotkeys/$h ]]; then skip "$h"; continue; fi
      if [[ -n $DRY ]]; then echo "would create miners/$h"; continue; fi
      mkdir -p "$(dirname "$SECRET")"
      if [[ -e $WALLETS/miners/coldkey ]]
        then "$VENV/btcli" --wallet-path "$WALLETS" wallet new-hotkey -w miners -H "$h" >>"$SECRET" 2>&1
        else "$VENV/btcli" --wallet-path "$WALLETS" wallet create -w miners -H "$h" --no-password >>"$SECRET" 2>&1
      fi; echo "created miners/$h"
    done )
fi
if [[ $STEP == keys ]]; then exit 0; fi

look; echo "owner $S_OWNER_TAO TAO, miners $S_MINERS_TAO TAO, subnet ${S_NETUID:-none}"

if want subnet; then say "2. The subnet: wait for the slot and take it"
  if [[ -n $S_NETUID ]]; then skip "subnet $S_NETUID"
  else "$VENV/python" chain/slot.py --network "$NET" --wallet-path "$WALLETS" --wallet owner --hotkey validator --max-cost "$MAXCOST" ${DRY:+--dry-run}; look; fi
fi

if want start; then say "3. Start it: until then nobody can be paid"
  if [[ -n $S_STARTED ]]; then skip "started"
  elif need_subnet; then bt tx start-call --netuid "$N" -w owner; fi
fi

if want name; then say "4. Name it"
  if [[ $S_NAME == "Insert Human" ]]; then skip "named"
  elif need_subnet; then
    bt tx set-subnet-identity --netuid "$N" -w owner --subnet-name "Insert Human" \
      --description "Tiny games people pass and machines fail. A new exam for AI every epoch." \
      --github-repo "${REPO_URL:?set REPO_URL}" --subnet-url "${SITE_URL:?set SITE_URL}" ${LOGO_URL:+--logo-url "$LOGO_URL"}
  fi
fi

# A new subnet asks 1 TAO from each miner and halves that every 360 blocks (72 minutes): thirteen
# hours to reach the floor of 0.0005. The owner may shorten the half-life; at 1 block it is there
# in two minutes. Each setting can change once per two tempos, so 'settle' comes hours later.
halflife() {
  bt tx set-hyperparameter --netuid "$N" --name burn_half_life --value "$1" -w owner && return 0
  [[ -n $DRY ]] && return 1
  echo "refused. The last blocks before an epoch are frozen: once more in three minutes"; sleep "${FROZEN_WAIT:-180}"
  bt tx set-hyperparameter --netuid "$N" --name burn_half_life --value "$1" -w owner
}
cheap() { awk "BEGIN{exit !(${S_BURN:-9} <= 0.001)}"; }

if want price; then say "5. The door price: let it fall to the floor before nine miners pay it"
  if need_subnet; then
    if cheap; then skip "a miner pays $S_BURN TAO"
    else
      if [[ $S_HALF != 1 ]]; then halflife 1; fi
      if [[ -z $DRY ]]; then look; until cheap; do echo "a miner pays $S_BURN TAO"; sleep "${PRICE_WAIT:-12}"; look; done; echo "a miner pays $S_BURN TAO"; fi
    fi
  fi
fi

if [[ $STEP == settle ]]; then say "The door price's half-life, back to the chain default"
  need_subnet
  if [[ $S_HALF == 360 ]]; then skip "360 blocks"; else halflife 360; fi
  exit 0
fi

if want fund; then say "6. TAO for the miners' registrations"
  if [[ -z $S_MINERS ]]; then echo "no miners wallet yet: run the keys step"; [[ -n $DRY ]] || exit 1
  elif awk "BEGIN{exit !($S_MINERS_TAO >= 0.05)}" || [[ $(wc -w <<<"$S_REGISTERED") -eq ${#MINERS[@]} ]]; then skip "funded"
  else bt tx transfer --dest "$S_MINERS" --amount-tao "$FUND" -w owner; fi
fi

if want register; then say "7. Register the miners, one by one"
  if need_subnet; then for h in "${MINERS[@]}"; do
    if [[ " $S_REGISTERED " == *" $h "* ]]; then skip "$h"; continue; fi
    if [[ ! -e $WALLETS/miners/hotkeys/$h ]]; then echo "$h has no key yet: run the keys step"; [[ -n $DRY ]] && break || exit 1; fi
    bt tx burned-register --netuid "$N" -w miners -H "$h" --max-burn-tao 0.05
  done
  if [[ -z $DRY ]]; then look; echo "registered: $S_REGISTERED"
    [[ $(wc -w <<<"$S_REGISTERED") -eq ${#MINERS[@]} ]] || { echo "not all of them are on the subnet"; exit 1; }; fi
  fi
fi

if want file; then say "8. File the first games and machines, oldest first"
  if need_subnet; then
    : "${RAW_URL:?set RAW_URL, e.g. https://raw.githubusercontent.com/OWNER/REPO/FULL_COMMIT_SHA}"
    for f in "${FILINGS[@]}"; do IFS=: read -r h kind id <<<"$f"; path=pool/${kind}s/$id.js
      echo "$ file.py $kind $path, by $h"; wait_rpc
      "$VENV/python" chain/file.py "$kind" "$path" --url "$RAW_URL/$path" --network "$NET" --netuid "$N" \
        --wallet-path "$WALLETS" --wallet miners --hotkey "$h" ${DRY:+--dry-run}
    done
  fi
fi

if [[ $STEP == all && -z $DRY ]]; then say "Living. Next: the validator's timer, and 'chain/launch.sh settle' in three hours. See LAUNCH.md"
  wait_rpc; "$VENV/python" chain/status.py --network "$NET" --netuid "$S_NETUID"; fi
