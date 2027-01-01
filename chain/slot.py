#!/usr/bin/env python3
"""Wait for the subnet registration slot and take it. Costs 1 test TAO plus about 0.002.

  python chain/slot.py --wallet owner --hotkey validator --wallet-path PATH [--dry-run]

The whole network shares one slot: one new subnet per 720 blocks on testnet (the source says
so, pallets/subtensor/src/utils/rate_limiting.rs; the CLI help says "per coldkey").
Stops at any answer it does not understand, so it can never pay twice.
"""

import asyncio
import json
import sys

from common import BLOCK_SECONDS, connect, open_wallet, parser, public_address


async def slot(chain):
    """(block now, first block the slot is open, price in TAO)"""
    import bittensor as bt
    storage = bt.storage.SubtensorModule
    now, last, limit, cost = await asyncio.gather(
        chain.block(), chain.query(storage.LastRateLimitedBlock, ["NetworkLastRegistered"]),
        chain.query(storage.NetworkRateLimit, []), chain.read("subnet_registration_cost"))
    return now, int(last) + int(limit), cost.tao


async def main():
    p = parser(__doc__)
    p.add_argument("--wallet", required=True)
    p.add_argument("--hotkey", required=True, help="becomes UID 0, the owner's hotkey")
    p.add_argument("--max-cost", type=float, default=1.1, help="TAO; stop rather than pay more (default 1.1)")
    p.add_argument("--dry-run", action="store_true", help="show the slot and the plan, sign nothing")
    a = p.parse_args()
    import bittensor as bt
    wallet = open_wallet(a.wallet, a.hotkey, a.wallet_path)
    coldkey = public_address(wallet, "coldkey")
    say = lambda text: print(text, file=sys.stderr if a.json else sys.stdout, flush=True)
    chain = await connect(a.network, retry_forever=True)
    try:
        owned = [int(n) for n, who in await chain.query_map(bt.storage.SubtensorModule.SubnetOwner) if who == coldkey]
        if owned:
            raise SystemExit(f"this coldkey already owns subnet {owned}: not registering another")
        now, opens, cost = await slot(chain)
        free = (await chain.balances.get(coldkey)).tao
        say(f"block {now}: " + ("the slot is open" if now >= opens else
            f"the slot opens at block {opens}, in about {(opens - now) * BLOCK_SECONDS // 60} minutes"))
        say(f"price {cost} TAO, we have {free}")
        if a.dry_run:
            plan = await chain.plan(bt.RegisterSubnet(), wallet)      # public keys only
            say(f"dry run: {plan.summary}, fee {plan.fee.tao} TAO. Nothing was signed.")
            if a.json:
                print(json.dumps({"netuid": None, "block": now, "opens": opens, "cost": cost, "free": free}))
            return
        if free < min(cost, a.max_cost) + 0.01:
            raise SystemExit("not enough TAO in the owner's coldkey")
        while True:
            if now + 1 < opens:                                       # we aim for the next block
                await asyncio.sleep(min(300, max(4, (opens - now - 2) * BLOCK_SECONDS)))
                now, opens, cost = await slot(chain)
                continue
            if cost > a.max_cost:
                raise SystemExit(f"the price is {cost} TAO, more than --max-cost {a.max_cost}")
            try:
                result = (await chain.execute(bt.RegisterSubnet(), wallet)).raise_for_failure()
            except bt.ChainError as e:
                if e.code != bt.ErrorCode.RATE_LIMITED:
                    raise SystemExit(f"stopped: {e}")
                say("somebody else took the slot, or we were a block early: waiting again")
                await asyncio.sleep(BLOCK_SECONDS)
                now, opens, cost = await slot(chain)
                continue
            netuid = result.data["netuid"]
            say(f"subnet {netuid} is ours, extrinsic {result.extrinsic_id}")
            if a.json:
                print(json.dumps({"netuid": netuid, "extrinsic": result.extrinsic_id}))
            return
    finally:
        await chain.close()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
