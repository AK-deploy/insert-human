#!/usr/bin/env python3
"""File one game or one machine on the subnet, with the miner's hotkey. It costs no TAO.

  python chain/file.py game pool/games/blink.js --url https://raw... --netuid N --wallet miners --hotkey mk1

Checks first: the validator would load the file, the url returns exactly these bytes, the
hotkey is registered. Add --dry-run to stop there. A hotkey holds one filing: filing again
replaces it and gives it a new block.
"""

import asyncio
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from common import MAX_FILE, Refused, connect, fetch_checked, make_filing, open_wallet, parser, public_address

VET = Path(__file__).with_name("vet.mjs")


def check_file(kind, path, url):
    """The text to put on chain, after every check that needs no chain."""
    vetted = subprocess.run(["node", str(VET), str(path), kind], capture_output=True, text=True, timeout=120)
    if vetted.returncode:
        raise Refused(vetted.stderr.strip())
    body = Path(path).read_bytes()
    if len(body) > MAX_FILE:
        raise Refused(f"the file is over {MAX_FILE} bytes")
    sha = hashlib.sha256(body).hexdigest()
    text = make_filing(kind, sha, url)
    fetch_checked(url, sha)
    return text


def same_file(on_chain, text):
    """Same kind and sha256. Another url is no reason to file again: that would move the block."""
    return isinstance(on_chain, str) and on_chain.split(" ")[:3] == text.split(" ")[:3]


async def main():
    p = parser(__doc__)
    p.add_argument("kind", choices=["game", "machine"])
    p.add_argument("path")
    p.add_argument("--url", required=True, help="https url that returns exactly this file")
    p.add_argument("--wallet", required=True)
    p.add_argument("--hotkey", required=True)
    p.add_argument("--again", action="store_true", help="file even if this file is already filed (gives it a new block)")
    p.add_argument("--dry-run", action="store_true", help="check everything, sign nothing")
    a = p.parse_args()
    if a.netuid is None:
        p.error("--netuid is needed")
    out = {"kind": a.kind, "path": a.path, "sent": False}
    text = check_file(a.kind, a.path, a.url)

    import bittensor as bt
    wallet = open_wallet(a.wallet, a.hotkey, a.wallet_path)
    hotkey = public_address(wallet)
    chain = await connect(a.network)
    try:
        uid, rows = await asyncio.gather(
            chain.read("uid", hotkey_ss58=hotkey, netuid=a.netuid), chain.read("commitments", netuid=a.netuid))
        if uid is None and not a.dry_run:
            raise Refused(f"{a.hotkey} ({hotkey}) is not registered on subnet {a.netuid}")
        now = next((r for r in rows if r["hotkey"] == hotkey), None)
        out |= {"hotkey": hotkey, "uid": uid, "text": text}
        # BigRaw holds up to 512 bytes; the plain Raw field stops at 128 (pallets/commitments/src/types.rs).
        call = bt.calls.Commitments.set_commitment(
            netuid=a.netuid, info={"fields": [[{"BigRaw": text.encode()}]]})
        if now and same_file(now["commitment"], text) and not a.again:
            out |= {"block": now["block"], "note": "this file is already filed, nothing to do"}
        elif a.dry_run:
            await chain.compose(call)          # proves the chain can read the call; signs nothing
            out["note"] = ("dry run: the file and the url are fine, nothing was signed"
                           + ("" if uid is not None else f"; {a.hotkey} is not registered on subnet {a.netuid} yet"))
        else:
            # Waits until the block is final. Free: the pallet marks this call Pays::No.
            result = await chain.submit_call(call, wallet, signer="hotkey")
            result.raise_for_failure()
            out |= {"sent": True, "extrinsic": result.extrinsic_id,
                    "block": int(result.extrinsic_id.split("-")[0]) if result.extrinsic_id else None}
    finally:
        await chain.close()
    if a.json:
        print(json.dumps(out))
    else:
        print(text)
        print(f"filed by {a.hotkey} (UID {uid}) in block {out['block']}" if out["sent"]
              else out["note"] + (f" (block {out['block']})" if "block" in out else ""))


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except Refused as e:
        sys.exit(f"not filed: {e}")
