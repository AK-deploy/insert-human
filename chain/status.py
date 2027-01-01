#!/usr/bin/env python3
"""The subnet as the website shows it. Reads only, works on any netuid.

  python chain/status.py --netuid N --out chain.json
"""

import asyncio
import json
import sys

from common import CUTOFF, Refused, connect, parser, read_filing, write_json


def role_of(neuron, owner_hotkey, sets_weights):
    """A guess from what the hotkey did on chain: filed a game, filed a machine, or set weights."""
    try:
        ours = read_filing(neuron.commitment.value) if neuron.commitment else None
    except Refused:
        ours = None
    if ours:
        return "maker" if ours[0] == "game" else "machine"
    # A validator permit says little on testnet: any miner that has earned gets one.
    return "validator" if neuron.hotkey == owner_hotkey or sets_weights else None


async def status(chain, netuid):
    view = await chain.at()
    graph, epoch, rows, cutoff, sealed = await asyncio.gather(
        view.subnets.metagraph(netuid=netuid), view.read("epoch_status", netuid=netuid),
        view.weights.weights(netuid=netuid), view.read("subnet_hyperparameters", netuid=netuid),
        view.read("timelocked_weight_commits", netuid=netuid))
    if graph is None:
        raise SystemExit(f"there is no subnet {netuid}")
    cutoff = int(cutoff.get("activity_cutoff") or CUTOFF)
    senders = {c["hotkey"] for commits in sealed.values() for c in commits}
    uids = []
    for n in graph.neurons:
        sets = bool(rows.get(n.uid)) or n.hotkey in senders
        role = role_of(n, graph.owner_hotkey, sets)
        age = graph.block - n.last_update if sets else None
        uids.append({
            "uid": n.uid, "hotkey": n.hotkey, "coldkey": n.coldkey, "role": role,
            "stake": n.total_stake.alpha, "incentive": n.incentive, "emission": n.emission.alpha,
            "weightsAge": age, "weightsFresh": None if age is None else age < cutoff})
    return {
        "netuid": netuid, "name": (graph.identity or {}).get("subnet_name") or None,
        "block": graph.block, "epoch": graph.block // graph.tempo, "tempo": graph.tempo,
        "chainEpoch": epoch["epoch_index"], "blocksToNextEpoch": epoch["blocks_remaining"],
        "ownerHotkey": graph.owner_hotkey, "cutoff": cutoff,
        "alive": any(u["weightsFresh"] for u in uids), "uids": uids}


async def main():
    p = parser(__doc__)
    p.add_argument("--out", help="also write it to this file")
    a = p.parse_args()
    if a.netuid is None:
        p.error("--netuid is needed")
    chain = await connect(a.network)
    try:
        s = await status(chain, a.netuid)
    finally:
        await chain.close()
    if a.out:
        write_json(a.out, s)
    if a.json:
        print(json.dumps(s))
        return
    print(f"subnet {s['netuid']} {s['name'] or '(no name)'}: block {s['block']}, "
          f"next epoch in {s['blocksToNextEpoch']} blocks")
    print("alive: weights are fresh" if s["alive"] else f"not alive: no weights in the last {s['cutoff']} blocks")
    for u in s["uids"]:
        age = "" if u["weightsAge"] is None else f"  weights {u['weightsAge']} blocks ago"
        print(f"  UID {u['uid']:>3}  {u['role'] or '-':<9}  {u['hotkey'][:8]}  stake {u['stake']:>12,.1f}  "
              f"incentive {u['incentive']:6.2%}  emission {u['emission']:8.2f}{age}")
    if a.out:
        print(f"wrote {a.out}")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
