# How the scoring works

The code is `validator/score.mjs` (one pure function, about 150 lines) and `validator/epoch.mjs` (gathers its inputs). Every rule below has a test in `tests/`.

## The commodity

A stream of new games, each with two measured numbers: how often people pass it, and how often the best filed machine passes it. A buyer (a lab, an agent team, a benchmark group) gets tests that did not exist when their model was built, with a human baseline attached.

## Who does what

| | Files | Is paid for |
|---|---|---|
| Maker (miner) | a game: one text file, at most 12,000 characters | the gap its game holds between people and the best machine |
| Machine owner (miner) | a machine: one text file, same limit | passing games that were filed after the machine, and that people pass |
| Person | nothing; plays in the arcade | nothing. Their plays are the ground truth |
| Validator | nothing | the chain's dividends, for scoring |

The owner writes no game and no machine after launch. The tasks come from miners.

## One epoch (360 blocks, about 72 minutes)

1. **Read what is filed.** Each hotkey holds one filing on chain: `ih1 <game|machine> <sha256> <url>`. The validator fetches the file and checks the hash.
2. **First filing wins.** The validator keeps, and publishes, the first block at which each exact file was filed and by whom. Filing somebody else's file earns nothing. Filing an old game again does not make it new.
3. **Vet and probe.** A file that uses anything outside the console's rules, crashes, or draws differently on two identical runs is refused.
4. **Machines play.** Every machine plays 100 rounds of every game, in a separate process with no files, no network use and no secrets. The rounds are `sha256(block hash | game hash | k)`, where the block is two after the game's filing: nobody could know them when filing.
5. **People's plays are replayed.** A play is a list of taps. The validator replays each one and takes its own verdict, never the page's.
6. **Score.** Below.
7. **Set weights.** Shares go to the miners' UIDs; the rest goes to UID 0 and burns. Commit-reveal is on (the chain's default).

## The score

For each game:

- `people_low`: the lower 95% bound of the human pass rate, from counted plays. At most 3 plays per browser session count, and each round counts once.
- `machine_high`: the upper 95% bound of the best machine's pass rate, whether or not that machine had seen the game. It is never taken below luck: the better of two reference machines, one that taps anywhere and one that taps the middle of the screen, each over 400 rounds.
- A game **stands** when people can do it (`people_low` at least 0.6, from at least 6 counted plays) and `people_low` is above `machine_high`. Otherwise it is waiting for players, too hard for people, or fallen.
- A standing game's credit is **bits of evidence per second**: `KL(people_low || machine_high) / median seconds a person takes`. This is how much one play of the game tells you about whether the player is a person or the best machine, per second of a person's time.

For each maker: the sum of their best three games' credit. Filing more games than that adds nothing.

For each machine:

- Only games that people can do, and that were first filed **after** the machine, count. On each, its score is how far its lower-bound pass rate is above luck, scaled to 0..1.
- Scores are averaged within each maker, then across makers. A machine fed answers by one maker gains at most that maker's one voice.
- A machine whose taps are identical to an earlier machine's on every round is a copy and earns nothing.

Two pots, half the emission each:

- The maker pot pays out a share equal to the **largest gap any standing game holds**, split by credit.
- The machine pot pays out a share equal to the **best machine's score**, split by score squared.
- Everything else goes to UID 0 and burns.

So with no human plays, nothing is paid. With a great game and hopeless machines, makers are paid and the machine pot burns. When a machine passes never-seen games, it is paid, those games fall, and their makers must invent something new.

## One epoch, worked

Printed by `node tools/worked.mjs epoch.json` from a stored epoch.

<!-- worked -->
Not filled in yet: it waits for an epoch in which people have played on the subnet. Until then, `node tools/worked.mjs` prints the same table for any epoch file you give it.
<!-- /worked -->

## Why these choices

| Choice | Reason |
|---|---|
| Machines are scored only on later games | A test that did not exist cannot have been trained on. The order is two block numbers on chain |
| Bounds, not averages | Six lucky plays should not pay like six hundred. Small samples are read against the miner who benefits |
| Bits per second | One number that is zero when people fail, zero when machines pass, and larger when the game is quicker. It is the right unit if games are chained into one test |
| Pots pay only what was earned | Emission is not owed to anyone. An epoch in which nothing separated people from machines pays nothing |
| Top three games per maker | Fifty reskins of one game should not pay fifty times |
| One voice per maker | A maker cannot make a machine rich by telling it the answers |
| Behaviour, not text, decides a copy | Renaming a variable changes the file, not the taps |
| Everything public, one file per epoch | Anyone can score the epoch again (`tools/recheck.mjs`). A validator that lies can be shown to lie |

## What the chain gives us, and what we use

- Commitments: one filing per hotkey, with its block. Used.
- Commit-reveal weights with drand: on by default. Used.
- Burn by weight on UID 0: used for everything unearned.
- A separate coldkey for miners (incentive to the owner's own hotkeys is burned): used.
- Gamma and subnet services (customers paying the subnet on chain), registration collateral, a second mechanism for machines: designed for, not built. See `docs/UNSOLVED.md`.

## Attacks we tested

Each row is a test that runs in under a second: `node --test tests/*.test.mjs`.

| Attack | What happens | Test |
|---|---|---|
| File a game nobody can pass except with a secret | People fail it: "too hard for people", no pay | `score.test.mjs` |
| File somebody else's game | Marked a copy; the first filer is paid as before | `score.test.mjs`, `history.test.mjs` |
| File your old game again so machines look as if they never saw it | It keeps its first block | `history.test.mjs` |
| Copy a machine (same behaviour) | Earns nothing | `score.test.mjs` |
| File a machine after the games, tuned on them | The games fall; the machine earns nothing | `score.test.mjs` |
| Ten reskins of one game | Paid like three | `score.test.mjs` |
| One browser session playing two hundred times | Three plays count | `score.test.mjs` |
| Send the same winning round twice | Counts once | `score.test.mjs` |
| A maker feeds one machine the answers | That machine gains one maker's voice, no more | `score.test.mjs` |
| A game that luck passes half the time (a tap anywhere, or a tap in the middle) | Refused | `score.test.mjs` |
| A game or machine that reaches for the network, the clock or the page | Refused by the loader; and it runs fenced in any case | `console.test.mjs` |

The attacks that still work are in `docs/UNSOLVED.md`.
