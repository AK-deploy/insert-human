"""The chain layer, without signing anything.

  python tests/chain_test.py              (OFFLINE=1 skips the one test that reads testnet)

Needs chain/requirements.txt and node.
"""

import asyncio
import hashlib
import io
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "chain"))

import common  # noqa: E402
import file as filing  # noqa: E402
import snapshot  # noqa: E402
import status  # noqa: E402
import weights  # noqa: E402
from common import Refused, fetch_checked, make_filing, read_filing  # noqa: E402

GAME = (ROOT / "pool/games/blink.js").read_bytes()
SHA = hashlib.sha256(GAME).hexdigest()
URL = "https://example.com/blink.js"


class Filing(unittest.TestCase):
    def test_round_trip(self):
        for kind in ("game", "machine"):
            self.assertEqual(read_filing(make_filing(kind, SHA, URL)), (kind, SHA, URL))

    def test_not_ours(self):
        for text in (None, "", "hello", "0x1234", "ih2 game x y", "ih1"):
            self.assertIsNone(read_filing(text))

    def test_ours_but_broken(self):
        for text in (f"ih1 game {SHA}", f"ih1 film {SHA} {URL}", f"ih1 game {SHA.upper()} {URL}",
                     f"ih1 game {SHA} http://example.com/a.js", f"ih1 game {SHA} javascript:alert(1)",
                     f"ih1 game {SHA} {URL} more", f"ih1 game {SHA} {URL}\n", f"ih1 game {SHA} https://a@b.c/"):
            with self.assertRaises(Refused, msg=text):
                read_filing(text)

    def test_too_long_for_the_chain(self):
        fits = "https://example.com/" + "a" * (512 - len(f"ih1 game {SHA} https://example.com/"))
        self.assertEqual(len(make_filing("game", SHA, fits)), 512)
        with self.assertRaisesRegex(Refused, "too long"):
            make_filing("game", SHA, fits + "a")

    def test_same_file_other_url(self):
        old = make_filing("game", SHA, URL)
        self.assertTrue(filing.same_file(old, make_filing("game", SHA, URL + "?2")))
        self.assertFalse(filing.same_file(old, make_filing("machine", SHA, URL)))
        self.assertFalse(filing.same_file(None, old))


class Files(unittest.TestCase):
    def test_hash(self):
        self.assertEqual(fetch_checked(URL, SHA, lambda u: GAME), GAME.decode())
        for body, why in ((GAME + b" ", "other bytes"), (b"a" * 12_001, "over 12000")):
            with self.assertRaisesRegex(Refused, why):
                fetch_checked(URL, SHA, lambda u: body)

    def test_urls_we_will_not_open(self):
        for url, why in (("http://example.com/", "https"), ("file:///etc/passwd", "https"),
                         ("https://127.0.0.1/", "private"), ("https://[::1]/", "private"),
                         ("https://169.254.169.254/", "private"), ("https://10.0.0.1/", "private")):
            with self.assertRaisesRegex(Refused, why, msg=url):
                common.fetch(url)

    def test_redirect_to_http_is_refused(self):
        handler = common._HttpsOnly()
        with self.assertRaisesRegex(Refused, "https"):
            handler.redirect_request(None, io.BytesIO(), 302, "Found", {}, "http://example.com/")

    def test_vet(self):
        def vet(*args):
            return subprocess.run(["node", "chain/vet.mjs", *args], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(vet("pool/games/blink.js", "game").returncode, 0)
        self.assertEqual(vet("pool/machines/mover.js", "machine").returncode, 0)
        wrong = vet("pool/games/blink.js", "machine")
        self.assertEqual(wrong.returncode, 1)
        self.assertIn("missing act()", wrong.stderr)


class Snapshot(unittest.TestCase):
    HEAD = {"netuid": 7, "epoch": 2, "block": 1000, "blockHash": "aa", "tempo": 360}

    def build(self, *rows):
        async def hash_at(block):
            return f"{block:064x}"
        rows = [{"hotkey": f"H{i}", "uid": i, "block": 900, "status": "plain", **r} for i, r in enumerate(rows)]
        return asyncio.run(snapshot.build(self.HEAD, rows, hash_at, lambda u: GAME))

    def test_shape(self):
        out = self.build({"commitment": make_filing("game", SHA, URL)},
                         {"commitment": make_filing("machine", SHA, URL), "block": 890},
                         {"commitment": "someone else's note"})
        self.assertEqual(out["games"], [{"source": GAME.decode(), "url": URL, "uid": 0, "filedBlock": 900,
                                         "maker": "H0", "evalHash": f"{902:064x}"}])
        self.assertEqual(out["machines"], [{"source": GAME.decode(), "url": URL, "uid": 1, "filedBlock": 890, "owner": "H1"}])
        self.assertEqual(out["refused"], [])
        self.assertEqual({k: out[k] for k in self.HEAD}, self.HEAD)

    def test_refusals(self):
        good = make_filing("game", SHA, URL)
        out = self.build({"commitment": good, "block": 998}, {"commitment": good, "block": 999},
                         {"commitment": good, "uid": None}, {"commitment": good, "status": "revealed"},
                         {"commitment": make_filing("game", "0" * 64, URL)}, {"commitment": "ih1 game"})
        self.assertEqual([g["maker"] for g in out["games"]], ["H0"])      # block 998 + 2 = the head: just in
        why = {r["hotkey"]: r["why"] for r in out["refused"]}
        for who, text in (("H1", "does not exist yet"), ("H2", "no longer registered"), ("H3", "sealed"),
                          ("H4", "other bytes"), ("H5", "does not fit")):
            self.assertIn(text, why[who])


class Weights(unittest.TestCase):
    def test_burn_goes_to_uid_0(self):
        shares, gone = weights.by_uid({"A": 0.2, "B": 0.3}, 0.5, {"owner": 0, "A": 4, "B": 2})
        self.assertEqual((shares, gone), ({0: 0.5, 2: 0.3, 4: 0.2}, []))

    def test_share_of_a_hotkey_that_left_burns(self):
        shares, gone = weights.by_uid({"A": 0.25, "X": 0.25}, 0.5, {"owner": 0, "A": 4})
        self.assertEqual((shares, gone), ({0: 0.75, 4: 0.25}, ["X"]))

    def test_nothing_earned(self):
        shares, _ = weights.by_uid({}, 1, {"owner": 0})
        self.assertEqual(weights.chain_integers(shares), {0: 65535})

    def test_bad_shares(self):
        for w, burn in (({"A": 0.5}, 0.4), ({"A": -0.1}, 1.1), ({"A": float("nan")}, 0.5), ({"A": "1"}, 0)):
            with self.assertRaises(SystemExit):
                weights.by_uid(w, burn, {"A": 1})

    def test_chain_integers(self):
        ints = weights.chain_integers({0: 0.5, 1: 0.3, 2: 0.2})
        self.assertEqual(ints, {0: 65535, 1: 39321, 2: 26214})
        self.assertEqual(weights.chain_integers({0: 0.999999, 1: 0.000001}), {0: 65535})   # dust rounds away


@unittest.skipIf(os.environ.get("OFFLINE"), "OFFLINE is set")
class Live(unittest.TestCase):
    def test_reads_a_live_testnet_subnet(self):
        netuid = int(os.environ.get("TEST_NETUID", 812))

        async def both():
            chain = await common.connect("test")
            try:
                return await asyncio.gather(status.status(chain, netuid), snapshot.snapshot(chain, netuid))
            finally:
                await chain.close()
        s, (filed, _) = asyncio.run(both())
        self.assertEqual((s["netuid"], filed["netuid"]), (netuid, netuid))
        self.assertEqual(s["uids"][0]["hotkey"], s["ownerHotkey"])
        self.assertEqual(s["uids"][0]["role"], "validator")
        self.assertRegex(filed["blockHash"], r"^[0-9a-f]{64}$")
        self.assertEqual(filed["epoch"], filed["block"] // filed["tempo"])


if __name__ == "__main__":
    unittest.main()
