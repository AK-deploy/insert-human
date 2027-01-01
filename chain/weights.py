#!/usr/bin/env python3
"""Put one epoch's weights on chain, from the file validator/epoch.mjs wrote.

  python chain/weights.py epoch.json --netuid N --wallet owner --hotkey validator

Each hotkey's share goes to its UID. What nobody earned goes to UID 0, the owner, and the
chain burns it. Safe to run often: too soon, or already done this epoch, is a polite skip.
"""

import asyncio
import json
import math
import sys
from pathlib import Path

from common import connect, open_wallet, parser, public_address, write_json


def by_uid(weights, burn, uids):
    """Shares by UID. uids: {hotkey: uid}. A hotkey that left the subnet: its share burns."""
    shares = [burn, *weights.values()]
    if not all(isinstance(s, (int, float)) and math.isfinite(s) and s >= 0 for s in shares):
        raise SystemExit("the epoch file has a share that is not a number of 0 or more")
    if abs(sum(shares) - 1) > 1e-6:
        raise SystemExit(f"the shares add to {sum(shares)}, not 1")
    out, gone = {0: float(burn)}, []
    for hotkey, share in weights.items():
        if hotkey not in uids:
            gone.append(hotkey)
        uid = uids.get(hotkey, 0)
        out[uid] = out.get(uid, 0.0) + share
    return {u: s for u, s in sorted(out.items()) if s > 0}, gone


def chain_integers(shares):
    """What the chain will store: the largest share becomes 65535, the rest in proportion."""
    from bittensor.intents import normalize
    return dict(zip(*normalize(list(shares), list(shares.values()))))


async def why_skip(chain, netuid, hotkey, uid):
    """A reason not to send now, or None."""
    import bittensor as bt
    storage = bt.storage.SubtensorModule
    status, rate, since, sealed_on, sealed = await asyncio.gather(
        chain.read("epoch_status", netuid=netuid), chain.read("weights_rate_limit", netuid=netuid),
        chain.read("blocks_since_last_update", netuid=netuid, uid=uid),
        chain.query(storage.CommitRevealWeightsEnabled, [netuid]),
        chain.read("timelocked_weight_commits", netuid=netuid))
    epoch = status["epoch_index"]
    # Registering also counts as an update, so "since" alone cannot tell whether we sent weights.
    if sealed_on and any(c["hotkey"] == hotkey for c in sealed.get(epoch, [])):
        return epoch, f"already sent weights in chain epoch {epoch}"
    if since is not None and since < rate:
        return epoch, f"too soon: {rate - since} more blocks (the limit is one set per {rate})"
    return epoch, None


async def main():
    p = parser(__doc__)
    p.add_argument("epoch_file")
    p.add_argument("--wallet", required=True)
    p.add_argument("--hotkey", required=True)
    p.add_argument("--receipt", help="default: <epoch file>.receipt.json")
    p.add_argument("--dry-run", action="store_true", help="show what would be sent, sign nothing")
    a = p.parse_args()
    data = json.loads(Path(a.epoch_file).read_text())
    netuid = a.netuid if a.netuid is not None else data.get("netuid")
    if netuid is None:
        p.error("--netuid is needed: the epoch file does not name a subnet")
    if data.get("netuid") not in (None, netuid):
        raise SystemExit(f"the epoch file is for subnet {data['netuid']}, not {netuid}")

    import bittensor as bt
    wallet = open_wallet(a.wallet, a.hotkey, a.wallet_path)
    me = public_address(wallet)
    chain = await connect(a.network)
    try:
        graph = await chain.subnets.metagraph(netuid=netuid)
        if graph is None:
            raise SystemExit(f"there is no subnet {netuid}")
        uids = {n.hotkey: n.uid for n in graph.neurons}
        if uids.get(graph.owner_hotkey) != 0:
            raise SystemExit("UID 0 is not the owner's hotkey: its share would be paid, not burned")
        shares, gone = by_uid(data["weights"], data["burn"], uids)
        notes = [f"{h} left the subnet: its share burns" for h in gone]
        # The chain burns a miner's pay when the miner's coldkey owns the subnet (run_coinbase.rs).
        notes += [f"UID {n.uid} belongs to the owner's coldkey: the chain will burn its pay"
                  for n in graph.neurons if n.uid in shares and n.uid != 0 and n.coldkey == graph.owner_coldkey]
        receipt = {"netuid": netuid, "validator": me, "block": graph.block, "epoch": data.get("epoch"),
                   "scoredAtBlock": data.get("block"), "chainEpoch": None, "weights": shares,
                   "chainWeights": chain_integers(shares), "sent": False, "why": None, "notes": notes}
        if me not in uids:
            receipt["why"] = f"{me} is not registered on subnet {netuid}"
            code = 1
        else:
            receipt["chainEpoch"], receipt["why"] = await why_skip(chain, netuid, me, uids[me])
            code = 0
        if not receipt["why"]:
            intent = bt.SetWeights(netuid=netuid, weights=shares)   # seals the weights when commit-reveal is on
            if a.dry_run:
                plan = await chain.plan(intent, wallet)             # opens the hotkey to build the call; signs nothing
                receipt["why"] = "dry run: nothing was signed"
                notes += plan.effects + plan.warnings
            else:
                try:
                    result = (await chain.execute(intent, wallet)).raise_for_failure()
                except bt.ChainError as e:    # the SDK raises some refusals and returns others
                    receipt["why"] = str(e)
                    code = 0 if e.code == bt.ErrorCode.RATE_LIMITED else 1
                else:
                    receipt |= {"sent": True, "extrinsic": result.extrinsic_id,
                                "revealRound": result.data.get("reveal_round")}
                    if result.extrinsic_id:
                        receipt["block"] = int(result.extrinsic_id.split("-")[0])
    finally:
        await chain.close()

    path = a.receipt or a.epoch_file.removesuffix(".json") + ".receipt.json"
    write_json(path, receipt)
    if a.json:
        print(json.dumps(receipt))
        return code
    for uid, share in shares.items():
        print(f"  UID {uid:>3}  {share:7.2%}{'  burn' if uid == 0 else ''}")
    for n in notes:
        print(f"  note: {n}")
    print(f"sent in block {receipt['block']}, extrinsic {receipt['extrinsic']}" if receipt["sent"]
          else f"not sent: {receipt['why']}")
    print(f"receipt: {path}")
    return code


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
