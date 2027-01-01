# From a funded coldkey to a living subnet

Needs: node 20+, Python 3.10+ with `chain/requirements.txt`, and about **1.2 test TAO** in the `owner` coldkey
(1.00 the subnet, 0.1 for the miners, the rest spare). Filing and weights are free.

## Before

```bash
export BT_WALLET_PATH=/path/to/wallets        # holds owner/validator; outside this repo
export IH_VENV=/path/to/venv/bin              # has python and btcli
export REPO_URL=https://github.com/OWNER/REPO
export SITE_URL=https://...
export RAW_URL=https://raw.githubusercontent.com/OWNER/REPO/FULL_COMMIT_SHA    # pushed, public, pinned
```

## Look, then go

```bash
chain/launch.sh --dry-run                     # signs nothing; PREVIEW_NETUID=812 previews every line
chain/launch.sh                               # stops at the first failure; run it again to go on
```

One step at a time: `chain/launch.sh <step> [--dry-run]`

| Step | What it does | Costs (TAO) |
|---|---|---|
| `keys` | a `miners` coldkey, makers `mk1..mk6`, machines `mc1..mc3` | 0 |
| `subnet` | waits for the slot (one per 720 blocks, shared by everyone), takes it | 1.0017 |
| `start` | `start-call`; before it nobody can be paid | 0.0002 |
| `name` | public name, repo, site | 0.0001 |
| `price` | sets the door price's half-life to 1 block and waits for the floor (see below) | 0.0001 |
| `fund` | TAO to the `miners` coldkey | 0.1 |
| `register` | nine hotkeys, one by one, never over 0.05 each | about 0.02 |
| `file` | oddball; blink, ghost, chase; tracker, mover; shell, walker, mirror | 0 |

Why that order: a machine is paid only for games filed after it.
Why a second coldkey: the chain burns the pay of miners that share the owner's.
Why `price`: a new subnet asks **1 TAO** from each miner, times 1.26 after every registration, halving
every 360 blocks (read on testnet, 1 Jan 2027: subnet 834, 6.4 hours old, asked 0.0248). Nine miners at
once would cost about 27 TAO; thirteen hours later, 0.01. The owner may shorten the half-life, so the
step sets it to 1 block and the price is at the floor of 0.0005 two minutes later.
About three hours after, run `chain/launch.sh settle` to put the half-life back to 360 (the chain
lets an owner change one setting once per two tempos).

## Every epoch (72 minutes)

```bash
python chain/snapshot.py --netuid N --out filed.json
node validator/epoch.mjs filed.json plays.json epoch.json
python chain/weights.py epoch.json --netuid N --wallet owner --hotkey validator
python chain/status.py --netuid N --out chain.json
```

Run it every 30 minutes: it skips when it is too soon. The timer needs the validator **hotkey** only.
Never stay quiet for 5,000 blocks (16 hours): the validator stops counting and pay falls to zero.
The first weights must wait 100 blocks (20 minutes) after the subnet is registered.

## If it stops

- `chain/state.py` says what is done. Nothing is remembered on disk: the chain is asked each time.
- Mnemonics of the miner keys are in `wallet-create-miners.txt` beside the wallets folder. Keep it private.
- The subnet step stops rather than pay over 1.1 TAO (`chain/slot.py --max-cost`).
