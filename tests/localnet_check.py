"""Two helpers for tests/localnet.sh.

  fund <network> <address> <tao>                 the local chain's dev account pays a new key
  match <network> <netuid>                       root gives the subnet testnet's tempo of 360 blocks
  paid <network> <netuid> <receipt.json> <secs>  wait until the chain has opened the weights and
                                                 paid an epoch, then compare pay with the weights
"""

import asyncio
import json
import sys
import time

import bittensor as bt


async def fund(network, dest, tao):
    from bittensor.keyfiles import Keypair
    alice = Keypair.create_from_uri("//Alice")       # a public key: the local chain funds it at genesis
    async with bt.Subtensor(network) as chain:
        (await chain.execute(bt.Transfer(dest_ss58=dest, amount_tao=float(tao)), alice)).raise_for_failure()
        print(f"{dest} has {(await chain.balances.get(dest)).tao} TAO")


async def match(network, netuid):
    """A local chain may give a new subnet a short tempo, and the owner can change nothing in the
    last blocks before an epoch. Root sets testnet's tempo of 360, so the rest runs as it will there."""
    from bittensor.keyfiles import Keypair
    alice, netuid = Keypair.create_from_uri("//Alice"), int(netuid)
    S = bt.storage.SubtensorModule
    async with bt.Subtensor(network) as chain:
        tempo, window = await asyncio.gather(chain.query(S.Tempo, [netuid]), chain.query(S.AdminFreezeWindow, []))
        print(f"tempo {tempo}, owner freeze window {window} blocks")
        if int(tempo) != 360:
            # With a tempo as short as the freeze window, every block is frozen, for root too:
            # open the window, set the tempo, put the window back.
            for call in (bt.calls.AdminUtils.sudo_set_admin_freeze_window(window=0),
                         bt.calls.AdminUtils.sudo_set_tempo(netuid=netuid, tempo=360),
                         bt.calls.AdminUtils.sudo_set_admin_freeze_window(window=int(window))):
                inner = await chain.compose(call)
                (await chain.submit_call(bt.calls.Sudo.sudo(call=inner), alice)).raise_for_failure()
            tempo, window = await asyncio.gather(chain.query(S.Tempo, [netuid]), chain.query(S.AdminFreezeWindow, []))
            print(f"now tempo {tempo}, owner freeze window {window} blocks")


def row_of(rows, uid):
    """The weights one UID set, as shares that add to 1, whatever shape and scale the SDK returns."""
    row = rows.get(uid) if isinstance(rows, dict) else None
    if not row:
        return {}
    raw = {int(u): float(w) for u, w in (row.items() if isinstance(row, dict) else row)}
    total = sum(raw.values())
    return {u: w / total for u, w in raw.items()} if total else {}


async def paid(network, netuid, receipt_path, seconds):
    netuid, want = int(netuid), json.load(open(receipt_path))
    sent = {int(u): int(w) for u, w in want["chainWeights"].items()}
    share = {u: w / sum(sent.values()) for u, w in sent.items()}
    end, last, before = time.monotonic() + float(seconds), None, None
    async with bt.Subtensor(network) as chain:
        while time.monotonic() < end:
            graph, rows = await asyncio.gather(chain.subnets.metagraph(netuid=netuid), chain.weights.weights(netuid=netuid))
            on_chain = row_of(rows, 0)
            pay = {n.uid: n.incentive for n in graph.neurons}
            if before is None:
                before = {n.uid: n.total_stake.alpha for n in graph.neurons}      # what everyone held before the epoch
            line = f"block {graph.block}: weights on chain " + (" ".join(f"{u}:{w:.3f}" for u, w in on_chain.items()) or "none yet") + \
                   "; incentive " + " ".join(f"{u}:{p:.3f}" for u, p in pay.items() if p)
            if line.split(": ", 1)[1] != last:
                print(line, flush=True)
                last = line.split(": ", 1)[1]
            if on_chain and any(p > 0 for u, p in pay.items() if u != 0):
                break
            await asyncio.sleep(5)
        else:
            print("timed out: " + ("the weights never appeared on chain" if not on_chain else "the chain paid nobody"))
            return 2
        print(f"\n UID  weight sent  on chain  share of miner pay  stake    paid this epoch")
        bad = []
        for n in graph.neurons:
            s, c = share.get(n.uid, 0.0), on_chain.get(n.uid, 0.0)
            print(f" {n.uid:>3}  {s:>11.4f}  {c:>8.4f}  {pay[n.uid]:>18.4f}  {n.total_stake.alpha:>8,.2f}  {n.emission.alpha:>8,.2f}")
            if abs(s - c) > 0.002:
                bad.append(f"UID {n.uid}: sent {s:.4f}, the chain holds {c:.4f}")
            if abs(pay[n.uid] - s) > 0.02:
                bad.append(f"UID {n.uid}: weight share {s:.4f}, share of pay {pay[n.uid]:.4f}")
        for b in bad:
            print("MISMATCH " + b)
        if not bad:
            print("\nThe chain holds the weights we sent, and pays miners in proportion to them.")
        # UID 0 is the owner's hotkey. Its share of miner pay is what nobody earned, and the chain
        # must not pay it. The chain's own figure for UID 0 counts that share; its stake tells the truth.
        owner = graph.neurons[0]
        others = [n for n in graph.neurons if n.uid != 0 and share.get(n.uid, 0) > 0.01]
        if others and share.get(0, 0) > 0.01 and any(pay[n.uid] > 0 for n in others):
            pool = sum(n.emission.alpha for n in others) / sum(pay[n.uid] for n in others)     # all miner pay this epoch
            unearned, grew = pay[0] * pool, owner.total_stake.alpha - before.get(0, 0.0)
            # A new subnet splits an epoch 18 to the owner, 41 to validators, 41 to miners. UID 0 is the
            # owner and the only validator, so it is due the validators' 41 and the owner's 18.
            burned = pool * (1 + 18 / 41)
            print(f"UID 0: the chain lists {owner.emission.alpha:,.2f} for it, of which {unearned:,.2f} is the unearned share of miner pay.")
            print(f"       If that share is burned its stake grows by {burned:,.2f}; if it were paid, by {burned + unearned:,.2f}. It grew by {grew:,.2f}.")
            if grew > 0 and abs(grew - burned) > abs(grew - burned - unearned):
                bad.append("UID 0 seems to have been paid the unearned share")
                print("MISMATCH " + bad[-1])
            elif grew > 0:
                print("       So the unearned share was not paid out.")
        return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(asyncio.run({"fund": fund, "match": match, "paid": paid}[sys.argv[1]](*sys.argv[2:])))
