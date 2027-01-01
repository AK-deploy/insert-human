"""Shared by the chain scripts: the filing format, fetching a file, and one connection."""

import argparse
import asyncio
import hashlib
import ipaddress
import json
import os
import re
import socket
import time
import urllib.parse
import urllib.request
from pathlib import Path

MAX_FILE = 12_000        # bytes: a game or a machine
MAX_TEXT = 512           # bytes: one BigRaw field (pallets/commitments/src/types.rs)
TIMEOUT = 10             # seconds for one file, start to finish
BLOCK_SECONDS = 12
CUTOFF = 5_000           # blocks without weights before a validator stops counting

FILING = re.compile(r"ih1 (game|machine) ([0-9a-f]{64}) (https://[!-~]+)")


class Refused(Exception):
    """A filing or a file we will not take; the message says why."""


# ---- what a miner files: "ih1 <game|machine> <sha256> <url>"

def check_url(url):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https":
        raise Refused("the url must start with https://")
    if not parts.hostname or parts.username or parts.password:
        raise Refused("the url needs a plain host name")


def make_filing(kind, sha256, url):
    check_url(url)
    text = f"ih1 {kind} {sha256} {url}"
    if not FILING.fullmatch(text):
        raise Refused("does not fit: ih1 <game|machine> <sha256, lower case> <https url>")
    if len(text) > MAX_TEXT:
        raise Refused(f"too long for the chain: {len(text)} bytes, limit {MAX_TEXT}")
    return text


def read_filing(text):
    """(kind, sha256, url), or None when the text is not ours. Raises Refused if ours but broken."""
    if not isinstance(text, str) or not text.startswith("ih1 "):
        return None
    m = FILING.fullmatch(text)
    if not m:
        raise Refused("does not fit: ih1 <game|machine> <sha256, lower case> <https url>")
    check_url(m[3])
    return m.groups()


# ---- the file behind the url

class _HttpsOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def check_public(url):
    """https, and not an address inside our own network: strangers choose these urls."""
    check_url(url)
    parts = urllib.parse.urlsplit(url)
    for info in socket.getaddrinfo(parts.hostname, parts.port or 443, type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise Refused("the url points inside a private network")


def fetch(url):
    """The bytes at the url. Refused: not https, over 12,000 bytes, slower than 10 seconds."""
    end = time.monotonic() + TIMEOUT
    try:
        check_public(url)
        req = urllib.request.Request(url, headers={"User-Agent": "insert-human", "Cache-Control": "no-cache"})
        body = b""
        with urllib.request.build_opener(_HttpsOnly).open(req, timeout=TIMEOUT) as r:
            while chunk := r.read1(4096):
                body += chunk
                if len(body) > MAX_FILE:
                    raise Refused(f"the file is over {MAX_FILE} bytes")
                if time.monotonic() > end:
                    raise Refused(f"the url took over {TIMEOUT} seconds")
        return body
    except Refused:
        raise
    except Exception as e:  # a stranger's url can fail in any way; it must not stop the others
        raise Refused(f"the url did not answer: {str(e)[:120]}") from None


def fetch_checked(url, sha256, get=fetch):
    body = get(url)
    if len(body) > MAX_FILE:
        raise Refused(f"the file is over {MAX_FILE} bytes")
    found = hashlib.sha256(body).hexdigest()
    if found != sha256:
        raise Refused(f"the url returns other bytes: sha256 {found[:12]}..., filed {sha256[:12]}...")
    try:
        return body.decode("utf-8")
    except UnicodeDecodeError:
        raise Refused("the file is not text") from None


# ---- command line, wallet, connection

def parser(doc):
    p = argparse.ArgumentParser(description=doc, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--network", default="test", help="test (default), finney, local, or a ws:// url")
    p.add_argument("--netuid", type=int, help="the subnet")
    p.add_argument("--wallet-path", default=os.environ.get("BT_WALLET_PATH", "~/.bittensor/wallets"))
    p.add_argument("--json", action="store_true", help="print JSON")
    return p


def open_wallet(name, hotkey, path):
    import bittensor as bt
    return bt.Wallet(name, hotkey, path=str(Path(path).expanduser()))


def public_address(wallet, key="hotkey"):
    try:
        return getattr(wallet, key + "pub").ss58_address
    except FileNotFoundError as e:
        raise SystemExit(f"no such key: {e.args[0]}. Check --wallet, --hotkey and --wallet-path") from None


async def connect(network, **options):
    """One connection. The public endpoint answers 429 to quick reconnects, so wait and retry."""
    import bittensor as bt
    for pause in (11, 21, 0):
        try:
            return await bt.Subtensor(network, **options)
        except bt.RpcPolicyError:
            if not pause:
                raise
            await asyncio.sleep(pause)


def write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, indent=1) + "\n")
    tmp.replace(path)
