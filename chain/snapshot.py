#!/usr/bin/env python3
"""Read what miners filed on the subnet and write filed.json, the input of validator/epoch.mjs.

  python chain/snapshot.py --netuid N --out filed.json

Reads only. Everything is read at one finalized block, so two people who take the same
block get the same list (as long as the urls still answer).
"""

import asyncio
import json
import sys

from common import Refused, connect, fetch, fetch_checked, parser, read_filing, write_json

EVAL_AFTER = 2           # a game's rounds come from the hash of block filedBlock + 2


async def read_rows(chain, netuid):
    """One pinned read of every commitment, and the header fields of filed.json."""
    import bittensor as bt
    storage = bt.storage.SubtensorModule
    block = await chain.finalized_block()
    view = await chain.at(block)
    exists, tempo, rows, block_hash = await asyncio.gather(
        view.query(storage.NetworksAdded, [netuid]), view.query(storage.Tempo, [netuid]),
        view.read("commitments", netuid=netuid), hash_of(chain, block))
    if not exists:
        raise SystemExit(f"there is no subnet {netuid}")
    return {"netuid": netuid, "epoch": block // int(tempo), "block": block,
            "blockHash": block_hash, "tempo": int(tempo)}, rows


async def hash_of(chain, block):
    # Not public in 11.3.18: client.block_info() gives it too, but downloads the whole block.
    return (await chain._substrate.block_hash(block)).removeprefix("0x")


async def build(head, rows, hash_at, get=fetch):
    """filed.json from commitment rows. hash_at(block) and get(url) are the only outside reads."""
    games, machines, refused, later = [], [], [], []

    async def one(row):
        who = row["hotkey"]
        try:
            ours = read_filing(row["commitment"])
            if ours is None:
                return
            kind, sha, url = ours
            if row["status"] != "plain":
                raise Refused("filed sealed; it must be plain text")
            if row["uid"] is None:
                raise Refused("the hotkey is no longer registered")
            eval_block = row["block"] + EVAL_AFTER
            if kind == "game" and eval_block > head["block"]:
                later.append({"hotkey": who, "why": f"block {eval_block} does not exist yet; next time"})
                return
            source = await asyncio.to_thread(fetch_checked, url, sha, get)
            entry = {"source": source, "url": url, "uid": row["uid"], "filedBlock": row["block"]}
            if kind == "game":
                games.append({**entry, "maker": who, "evalHash": await hash_at(eval_block)})
            else:
                machines.append({**entry, "owner": who})
        except Refused as e:
            refused.append({"hotkey": who, "why": str(e)})

    await asyncio.gather(*(one(r) for r in rows))
    order = lambda e: (e["filedBlock"], e["uid"])
    return {**head, "games": sorted(games, key=order), "machines": sorted(machines, key=order),
            "refused": sorted(refused + later, key=lambda r: r["hotkey"])}


async def snapshot(chain, netuid, get=fetch):
    head, rows = await read_rows(chain, netuid)
    return await build(head, rows, lambda b: hash_of(chain, b), get), len(rows)


async def main():
    p = parser(__doc__)
    p.add_argument("--out", required=True, help="where to write filed.json")
    a = p.parse_args()
    if a.netuid is None:
        p.error("--netuid is needed")
    chain = await connect(a.network)
    try:
        filed, total = await snapshot(chain, a.netuid)
    finally:
        await chain.close()
    write_json(a.out, filed)
    if a.json:
        print(json.dumps({k: filed[k] for k in ("netuid", "epoch", "block", "refused")}
                         | {"games": len(filed["games"]), "machines": len(filed["machines"]), "out": a.out}))
        return
    print(f"subnet {a.netuid}, block {filed['block']}, epoch {filed['epoch']}")
    print(f"{total} commitments: {len(filed['games'])} games, {len(filed['machines'])} machines, "
          f"{len(filed['refused'])} left out")
    for r in filed["refused"]:
        print(f"  left out {r['hotkey']}: {r['why']}")
    print(f"wrote {a.out}")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
