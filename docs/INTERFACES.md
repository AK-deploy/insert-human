# Interfaces (v1)

Short and binding: every part of the repo meets at these shapes.

## A game, a machine

One text file of plain JavaScript, at most 12,000 characters, ASCII, `export default { ... }`, no imports. Rules and the list of refused words: `console/load.mjs`.

- Game: `meta { id, name, say, ticks, born }`, `init(api)`, `tick(state, tap, api)`, `draw(state, screen, api)`, `verdict(state)` (0 playing, 1 passed, -1 failed). `tap` is `null` or `{ x, y }`, 0..127.
- Machine: `reset({ say, ticks })` gives its memory, `act(px, t, memory)` gives `null` or `{ x, y }`. `px` is 16,384 colour indexes, the screen.
- A play is a list of taps `[tick, x, y]`.

## What a miner files on chain

One artifact per hotkey. The hotkey's commitment (commitments pallet, one `BigRaw` field, plain text):

```
ih1 <game|machine> <sha256 of the file, hex> <https url of the file>
```

- The url must return exactly the bytes that hash to the sha256 (use a raw GitHub url pinned to a commit).
- `filedBlock` on chain is the block of that commitment. The validator keeps a history of the FIRST block each exact file (by sha256) was filed, and by which hotkey, and scores with that: filing the same file again changes nothing, and filing somebody else's file earns nothing. The history is published in every epoch file.
- A machine is scored only on games first filed later than the machine was.

## filed.json (chain snapshot, input to `validator/epoch.mjs`)

```
{ "netuid": 0, "epoch": 0, "block": 0, "blockHash": "64 hex", "tempo": 360,
  "games":    [{ "source": "...", "url": "...", "maker": "<hotkey ss58>", "uid": 0, "filedBlock": 0, "evalHash": "64 hex" }],
  "machines": [{ "source": "...", "url": "...", "owner": "<hotkey ss58>", "uid": 0, "filedBlock": 0 }] }
```

- `epoch` = floor(block / tempo). `evalHash` = hash of block `filedBlock + 2` (not known to the maker when filing). The rounds a machine plays are `sha256(evalHash|gameHash|k)`, k = 0..99.
- An entry whose url is unreachable or whose hash does not match is left out and listed under `"refused": [{ hotkey, why }]`.

## plays.json (what people played, from the arcade)

```
[{ "game": "<sha256 of the game file>", "seed": "64 hex", "taps": [[tick, x, y]], "session": "text", "seat": "12 hex, or null", "at": 0 }]
```

- `seat` is the public id of the seat the play came from: a person this validator invited. Only those plays move weights (`docs/MECHANISM.md`, "Seats"). A play with no seat is an open play: replayed, published and shown, never paid on.

## The epoch file (output)

`validator/epoch.mjs` writes one JSON with `weights` (hotkey -> share of 1), `burn` (share for UID 0), `games`, `machines`, `line`, `filed`, and `input` (replayed plays and raw results: enough to run `score()` again).

## Weights on chain

For each hotkey in `weights`: its UID gets that share. UID 0 (the owner hotkey) gets `burn`. Shares add to 1.
