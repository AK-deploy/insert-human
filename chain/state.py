#!/usr/bin/env python3
"""What is already done on the way to a living subnet. Reads only. launch.sh asks this before each step.

  python chain/state.py --wallet-path PATH

Finds our subnet by asking the chain which one the owner's coldkey owns.
"""

import asyncio
import json
import os
import shlex
import sys

from common import connect, open_wallet, parser

MINERS = ["mk1", "mk2", "mk3", "mk4", "mk5", "mk6", "mc1", "mc2", "mc3"]


def address(path, wallet, hotkey=None):
    """A public address from the wallet folder, or '' when the key does not exist yet."""
    w = open_wallet(wallet, hotkey or "default", path)
    try:
        return (w.hotkeypub if hotkey else w.coldkeypub).ss58_address
    except FileNotFoundError:
        return ""


async def state(chain, path):
    import bittensor as bt
    storage = bt.storage.SubtensorModule
    owner, miners = address(path, "owner"), address(path, "miners")
    if not owner:
        raise SystemExit(f"no wallet named owner in {path}")
    owned = [int(n) for n, who in await chain.query_map(storage.SubnetOwner) if who == owner]
    wanted = int(os.environ["NETUID"]) if os.environ.get("NETUID") else None
    if wanted is not None and wanted not in owned:
        raise SystemExit(f"our coldkey does not own subnet {wanted}")
    if wanted is None and len(owned) > 1:
        raise SystemExit(f"our coldkey owns subnets {owned}: set NETUID to choose one")
    netuid = wanted if wanted is not None else (owned[0] if owned else None)
    free = await asyncio.gather(*(chain.balances.get(a) for a in (owner, miners) if a))
    out = {"netuid": netuid, "started": False, "name": "", "registered": [], "burnTao": None, "burnHalfLife": None,
           "ownerAddress": owner, "minersAddress": miners,
           "ownerTao": free[0].tao, "minersTao": free[1].tao if miners else 0.0}
    if netuid is not None:
        on_chain, identity, uids, burn, half = await asyncio.gather(
            chain.read("subnet_state", netuid=netuid), chain.read("subnet_identity", netuid=netuid),
            chain.query_map(storage.Uids, [netuid]),
            chain.query(storage.Burn, [netuid]), chain.query(storage.BurnHalfLife, [netuid]))
        ours = {address(path, "miners", h): h for h in MINERS if address(path, "miners", h)}
        out |= {"started": on_chain.value == "started", "name": (identity or {}).get("subnet_name", ""),
                "registered": sorted(ours[k] for k, _ in uids if k in ours),
                "burnTao": int(burn) / 1e9, "burnHalfLife": int(half)}     # what one miner pays to register, now
    return out


async def main():
    p = parser(__doc__)
    p.add_argument("--shell", action="store_true", help="print as shell variables, for launch.sh")
    a = p.parse_args()
    if a.netuid is not None:
        os.environ["NETUID"] = str(a.netuid)
    chain = await connect(a.network)
    try:
        s = await state(chain, a.wallet_path)
    finally:
        await chain.close()
    if a.json:
        print(json.dumps(s))
    elif a.shell:
        for name, value in (("S_NETUID", s["netuid"] if s["netuid"] is not None else ""),
                            ("S_STARTED", "yes" if s["started"] else ""), ("S_NAME", s["name"]),
                            ("S_REGISTERED", " ".join(s["registered"])), ("S_MINERS", s["minersAddress"]),
                            ("S_MINERS_TAO", s["minersTao"]), ("S_OWNER_TAO", s["ownerTao"]),
                            ("S_BURN", s["burnTao"] if s["burnTao"] is not None else ""),
                            ("S_HALF", s["burnHalfLife"] if s["burnHalfLife"] is not None else "")):
            print(f"{name}={shlex.quote(str(value))}")
    else:
        print(f"owner   {s['ownerAddress']}  {s['ownerTao']} TAO")
        print(f"miners  {s['minersAddress'] or '(not created)'}  {s['minersTao']} TAO")
        print("subnet  " + ("none yet" if s["netuid"] is None else
              f"{s['netuid']}  {'started' if s['started'] else 'not started'}  {s['name'] or '(no name)'}"))
        print(f"on it   {' '.join(s['registered']) or 'none of our miners'}")
        if s["burnTao"] is not None:
            print(f"door    {s['burnTao']} TAO to register a miner, halving every {s['burnHalfLife']} blocks")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
