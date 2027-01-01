# How the scoring works

The code is `validator/score.mjs` (one pure function, about 150 lines) and `validator/epoch.mjs` (gathers its inputs). Every rule below has a test in `tests/`.

## The commodity

A stream of new games, each with two measured numbers: how often people pass it, and how often the best filed machine passes it. A buyer (a lab, an agent team, a benchmark group) gets tests that did not exist when their model was built, with a human baseline attached.

## Who does what

| | Files | Is paid for |
|---|---|---|
| Maker (miner) | a game: one text file, at most 12,000 characters | the gap its game holds between people and the best machine |
| Machine owner (miner) | a machine: one text file, same limit | passing games that were filed after the machine, and that people pass |
| Person in a seat | nothing; plays in the arcade, from a link the validator gave them | nothing. Their plays are the ground truth, and the validator answers for them |
| Anyone else | nothing; plays in the open arcade | nothing. Their plays are kept, replayed and shown, and move no weight |
| Validator | nothing | the chain's dividends, for scoring |

The owner writes no game and no machine after launch. The tasks come from miners.

## One epoch (360 blocks, about 72 minutes)

1. **Read what is filed.** Each hotkey holds one filing on chain: `ih1 <game|machine> <sha256> <url>`. The validator fetches the file and checks the hash.
2. **First filing wins.** The validator keeps, and publishes, the first block at which each exact file was filed and by whom. Filing somebody else's file earns nothing. Filing an old game again does not make it new.
3. **Vet and probe.** A file that uses anything outside the console's rules, crashes, or draws differently on two identical runs is refused.
4. **Machines play.** Every machine plays 100 rounds of every game, in a separate process with no files, no network use and no secrets. The rounds are `sha256(block hash | game hash | k)`, where the block is two after the game's filing: nobody could know them when filing.
5. **People's plays are replayed.** A play is a list of taps. The validator replays each one and takes its own verdict, never the page's. Only plays from seats are counted (see "Seats" below).
6. **Score.** Below.
7. **Set weights.** Shares go to the miners' UIDs; the rest goes to UID 0 and burns. Commit-reveal is on (the chain's default).

## The score

For each game:

- `people_low`: the lower 95% bound of the human pass rate, from counted plays: plays from seats, a seat's first 3 plays of the game, each round once.
- `machine_high`: the upper 95% bound of the best machine's pass rate, whether or not that machine had seen the game. It is never taken below luck: the better of two reference machines, one that taps anywhere and one that taps the middle of the screen, each over 400 rounds.
- A game **stands** when people can do it (`people_low` at least 0.6, from at least 6 counted plays) and `people_low` is above `machine_high`. Otherwise it is waiting for players, too hard for people, or fallen.
- A standing game's credit is **bits of evidence per second**: `KL(people_low || machine_high) / median seconds a person takes`. This is how much one play of the game tells you about whether the player is a person or the best machine, per second of a person's time.

For each maker: the sum of their best three games' credit. Filing more games than that adds nothing.

For each machine:

- Only games that people can do, and that were first filed **after** the machine, count.
- On each of those games the machines are taken in the order they were filed, and a machine is credited with **the rounds it wins that no earlier machine wins**. Its credit is how far its win rate on the rounds still open stands above luck (lower bound against luck's upper bound, scaled to 0..1), times the share of rounds that were still open. Every machine plays the same 100 rounds, so this is a count, not a judgement.
- Only a machine that was credited closes rounds to later ones. A machine at the level of luck closes none.
- Two machines filed in the same block close rounds to each other: neither was first.
- A machine's score is its credit averaged over every game people can do, each maker counting as one voice. A machine fed answers by one maker gains at most that maker's voice. All the machines' scores together are at most 1.

Two pots, half the emission each:

- The maker pot pays out a share equal to the **largest gap any standing game holds**, split by credit.
- The machine pot pays **each machine its score**: the share of rounds, on never-seen games, that it was the first to win.
- Everything else goes to UID 0 and burns.

So with no plays from seats, nothing is paid. With a great game and hopeless machines, makers are paid and the machine pot burns. When a machine passes never-seen games, it is paid, those games fall, and their makers must invent something new.

## Seats

A play proves that some taps win a round. It does not prove whose hand made them, and the human pass rate is the one input to the score that cannot be recomputed from the chain. A maker is paid when "people" pass their game, so an open endpoint would be farmed by the makers it pays.

So a validator counts only people it has invited and answers for:

- The validator makes seats (`tools/seats.mjs`). A seat is a link; the validator gives each one to one person it knows. For a known group (a team, the judges) it can make a door instead: one link that gives each browser a seat of its own, for a fixed number of seats, and then closes. Nothing about any person is stored.
- A play sent with a valid seat is stored with the seat's public id. The link itself is never published, and nobody can invent one: it is signed with the server's secret.
- Anyone else can still play. Their plays are stored, replayed, published and shown as the open count. They move no weight, in either direction.
- A seat's first three plays of a game count, so practice does not raise a game's rate and one person cannot fill a game's sample.
- The validator can end a seat. Its plays stop counting from the next epoch.

This moves the trust to where Bittensor already puts it: a validator's word, weighed by its stake and checked against the other validators. It is not a proof of a person. `docs/UNSOLVED.md`, 1.

## One epoch, worked

Printed by `node tools/worked.mjs epoch.json` from a stored epoch.

<!-- worked -->
Epoch 10, a local run, not on chain. 72 plays from 4 seats (invited people), and 0 from the open arcade, which move nothing. **These plays are stand-ins made by a script (`tests/standin.mjs`), to show the arithmetic; nobody played them**.

| Game | People pass | lower bound | Best machine, or luck | upper bound | Gap | Bits | Seconds | Credit | State |
|---|---|---|---|---|---|---|---|---|---|
| Blink | 12 of 12 | 0.82 | tracker, 66 of 100 | 0.73 | 0.08 | 0.03 | 3.8 | 0.007 | standing |
| Ghost | 12 of 12 | 0.82 | mover, 100 of 100 | 1.00 | 0.00 | 0.00 | 0.9 | 0.000 | fallen |
| Chase | 12 of 12 | 0.82 | luck, 15.5% | 0.19 | 0.63 | 1.34 | 1.3 | 1.058 | standing |
| Shell | 12 of 12 | 0.82 | tracker, 77 of 100 | 0.83 | 0.00 | 0.00 | 3.9 | 0.000 | fallen |
| Walker | 12 of 12 | 0.82 | oddball, 27 of 100 | 0.35 | 0.47 | 0.67 | 1.1 | 0.606 | standing |
| Mirror | 12 of 12 | 0.82 | oddball, 29 of 100 | 0.37 | 0.45 | 0.61 | 0.5 | 0.606 | standing |

Gap = lower bound minus upper bound. Bits = KL(lower || upper). Credit = bits per second of a person's time, for standing games only.

**Makers.** The maker pot is 50.0% of the epoch. It pays out the largest gap any standing game holds: 62.9% of the pot, which is 31.4% of the epoch, split by credit (a maker's best 3 games).

| Maker | Credit | Weight |
|---|---|---|
| M1 | 0.007 | 0.1% |
| M2 | 1.058 | 14.6% |
| M3 | 1.212 | 16.7% |

**Machines.** The machine pot is 50.0% of the epoch. Each machine is paid its score: together 10.5% of the pot, which is 5.2% of the epoch.

| Machine | Games filed after it that people pass: rounds it wins, and how many of those no earlier machine wins | Score | Weight |
|---|---|---|---|
| oddball | blink 17 of 100, 17 new of 100 open; ghost 7 of 100, 7 new of 100 open; chase 6 of 100, 6 new of 100 open; shell 22 of 100, 22 new of 100 open; walker 27 of 100, 27 new of 100 open; mirror 29 of 100, 29 new of 100 open | 0.004 | 0.2% |
| tracker | shell 77 of 100, 77 new of 100 open; walker 0 of 100, 0 new of 100 open; mirror 0 of 100, 0 new of 71 open | 0.101 | 5.0% |
| mover | shell 18 of 100, 8 new of 23 open; walker 19 of 100, 19 new of 100 open; mirror 0 of 100, 0 new of 71 open | 0.000 | 0.0% |

On each game, in the order the machines were filed: the rounds still open are those no earlier credited machine wins; a machine's credit is how far its win rate on the open rounds (lower bound) stands above luck (upper bound), scaled to 0..1, times the share of rounds that were open. Its score is that credit averaged over every game people can do, each maker one voice.

**Burned:** 63.3% of the epoch goes to UID 0.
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
| Rounds won, in filing order | A copy wins the rounds its original wins, whatever it does to its text or its taps, so it adds nothing and is paid nothing. A better machine is paid for what it adds. No similarity threshold, no blacklist |
| Seats | An open endpoint that pays the people who can fake its input will be faked. The validator counts people it answers for, and shows everyone else beside them |
| Everything public, one file per epoch | Anyone can score the epoch again (`tools/recheck.mjs`). A validator that lies can be shown to lie |

## What the chain gives us, and what we use

- Commitments: one filing per hotkey, with its block. Used.
- Commit-reveal weights with drand: on by default. Used.
- Burn by weight on UID 0: used for everything unearned.
- A separate coldkey for miners (incentive to the owner's own hotkeys is burned): used.
- Gamma and subnet services (customers paying the subnet on chain), registration collateral, a second mechanism for machines: designed for, not built. See `docs/UNSOLVED.md`.

## Attacks, carried out

`node tools/attacks.mjs` carries out each of these with real files through the validator's own code, and prints what the cheat earned. It runs on every push and fails if a cheat that should earn nothing earns something. The people in its world are stand-ins (a script in four seats); nobody played.

| | Attack | What it earned | Why |
|---|---|---|---|
| 1 | File the paid machine again, byte for byte | 0 | The first filing of a file keeps it |
| 2 | ...with a comment added: a new file, the same taps | 0 | The same taps on every round is the same machine |
| 3 | ...with every tap moved one pixel: new taps, the same rounds won | 0 | It wins no round the original loses |
| 4 | File a machine after a game, built to beat that game | 0 | The game falls; a machine is paid only for games filed after it |
| 5 | File somebody else's game | 0 | The first filing of a file keeps it |
| 6 | File your old game again, so the machine that beats it looks new to it | 0 | The validator remembers the first block each file was filed at, and publishes that memory |
| 7 | File a game that luck can win | 0 | Refused: two reference machines, one tapping anywhere and one the middle, set the bar |
| 8 | File a game that reads the clock | 0 | Refused when it is loaded; and it runs fenced in any case |
| 9 | File a game with nothing to see, and win it 6,000 times in the open arcade with a script | 0 | Open plays move nothing |
| 10 | ...or from one seat, as often as you like | 0 | A seat counts three plays per game; a game needs six |
| 11 | Two invited people who are the maker win that game from their two seats | **paid** | See `docs/UNSOLVED.md`, 1. It earns nothing once honest seats have tried the game and failed |
| 12 | Re-skin a standing game under another key | **paid** | See `docs/UNSOLVED.md`, 4 |
| 13 | A maker and a machine owner together: a sign in the game that only the friend's machine reads | **paid**, one maker's voice | See `docs/UNSOLVED.md`, 5 |

Smaller cases, each a test that runs in a millisecond (`tests/score.test.mjs`, `tests/history.test.mjs`, `tests/arcade.test.mjs`): a later machine is paid only for the rounds it adds; two machines in one block; twelve blind tappers filed early close no rounds to a good machine that comes after; all machines together are never paid more than their pot; a rival's script in the open arcade cannot sink a game; a forged seat; a seat that was ended; the same round sent twice; ten games under one key paid like three.

