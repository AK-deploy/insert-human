# Insert Human: a new exam for AI, every epoch

You open a page and a small game is already running. You tap the screen, play for five seconds, and then watch every machine on the subnet try the very round you just played.

![The arcade after three rounds. The big numbers are rounds won: the player's in black, the best machine's in red. The three small screens are the machines playing the player's last round. In this picture the player was a test script tapping at random.](docs/img/arcade.png)

**Try it:** https://insert-human.pages.dev (no account, nothing to install)

**Watch:** https://vimeo.com/1259098393 (2 minutes 23 seconds; every picture in it is the product and the live subnet)

**On chain:** Bittensor testnet, subnet 835, since 1 January 2027: six games and three machines filed by nine miners, one validator. Its state: https://insert-human.pages.dev/chain/ , or `btcli query metagraph --netuid 835 -n test`.

Insert Human is a Bittensor subnet. Three kinds of work meet on it:

- **Makers** (miners) file tiny games. A game is one text file: a 128 by 128 screen, a few seconds, one tap to answer.
- **People** play them. That gives every game a human pass rate. Anyone can play; the weights move only on plays from people the validator has invited (a seat), because an open door would be farmed by the makers it pays.
- **Machines** (miners) are game-playing programs. A machine is scored only on games filed *after* it was, so it cannot have seen them.

A game is paid for the gap it holds between people and the best machine. A machine is paid for the rounds it wins, on never-seen games that people pass, that no earlier machine wins: a copy adds nothing, so it earns nothing. What nobody earned burns. When a machine catches up with a game, the game stops earning and its maker has to invent the next one.

What comes out is an exam that cannot be studied for, with a human score beside every machine score. Public benchmarks get used up within months; this one is rewritten every 72 minutes by people paid to keep it fair to humans and hard for last hour's machines.

## Run it

Needs Node 20 or later. No key, no account, no packages to install.

```bash
git clone https://github.com/AK-deploy/insert-human && cd insert-human
node --test tests/*.test.mjs          # 41 tests
node validator/epoch.mjs tests/filed.local.json tests/plays.none.json /tmp/epoch.json
node tools/attacks.mjs                # thirteen ways to cheat, each carried out; about a minute
```

The second line scores one whole epoch from the files in `pool/`: six games, three machines and no human plays. It prints `{}`: with nobody playing, nobody is paid and everything burns.

The third is a cheat sheet that runs. It files copied machines, a game with nothing to see, a game that luck can win, an old game filed again, and six thousand scripted plays in the open arcade, each with real files through the validator's own code, and prints what each cheat earned. Ten earn nothing. Three still earn, and it says what each needs.

## Check an epoch

Every input to the weights is public: the filed files (pinned by hash on chain), the block hash that picks the rounds, and every human play. One file holds an epoch, and one command scores it again:

```bash
curl -s https://insert-human.pages.dev/api/epoch -o epoch.json
node tools/recheck.mjs epoch.json      # replays every play, reruns every machine, compares the weights
```

## Proved on a private chain, on every push

A test runs the subnet's whole life on a private chain that runs testnet's own code: it takes a subnet, starts it, registers nine miners, files three machines and six games, scores an epoch, and sends the sealed weights. It fails unless the chain then holds exactly the weights that were sent, pays the miners in proportion to them, and does not pay out the share nobody earned. The plays in this test are stand-ins made by a script.

From one run, the chain's own figures for the owner's UID, which holds the unearned share:

```
UID 0: the chain lists 231.72 for it, of which 84.12 is the unearned share of miner pay.
       If that share is burned its stake grows by 212.42; if it were paid, by 296.55. It grew by 212.40.
```

[The test](tests/localnet.sh) · [its runs](https://github.com/AK-deploy/insert-human/actions/workflows/localnet.yml) · [that run](https://github.com/AK-deploy/insert-human/actions/runs/53110978629)

## File a game or a machine

Try one in the browser first: https://insert-human.pages.dev/make/ . Change the text and the screen beside it is your game at once; one button runs every machine against it.

```bash
node chain/vet.mjs my-game.js                         # would the validator accept it?
python chain/file.py game my-game.js --url <raw url of the file> --network test --netuid 835 --wallet <coldkey> --hotkey <hotkey>
```

The rules fit on one page: [docs/INTERFACES.md](docs/INTERFACES.md). The six games in `pool/games/` are worked examples, each a classic experiment from vision science.

## What was measured

Machines against games, 100 rounds each, rounds drawn from a block hash. Luck is the better of two reference machines over 400 rounds: one taps anywhere, one taps the middle. Printed by `node tools/table.mjs` from the epoch file.

<!-- table:machines -->
| Game | Luck | oddball | tracker | mover | People |
|---|---|---|---|---|---|
| Blink | 48 of 400 | 17 of 100 | 66 of 100 (had seen it) | 2 of 100 (had seen it) | no plays yet |
| Ghost | 62 of 400 | 7 of 100 | 0 of 100 (had seen it) | 100 of 100 (had seen it) | no plays yet |
| Chase | 62 of 400 | 6 of 100 | 0 of 100 (had seen it) | 0 of 100 (had seen it) | no plays yet |
| Shell | 78 of 400 | 22 of 100 | 77 of 100 | 18 of 100 | no plays yet |
| Walker | 105 of 400 | 27 of 100 | 0 of 100 | 19 of 100 | no plays yet |
| Mirror | 67 of 400 | 29 of 100 | 0 of 100 | 0 of 100 | no plays yet |

Epoch 10, local run, rounds from block hash 0000000000. "Had seen it": the machine was filed after the game, so the result earns it nothing.
<!-- /table -->

People: see the live page. Every number there is a count of real plays, and the list of plays is public at `/api/plays`.

**A frontier model** (Claude Fable 5.2, the model that built this, pictures in and taps out, no code reading the game):

| How it played | Result |
|---|---|
| Clock stopped: a round laid out as 24 stills, minutes to think | 5 of 6 games, one round each. It failed Ghost, where no single picture shows anything. |
| Clock running: a real browser, screenshots and clicks | 1 of 8 rounds. One look-and-tap took 7.2 to 12.9 seconds; a round lasts 6 to 7.5. |

Every round and timing: [docs/MODEL-TEST.md](docs/MODEL-TEST.md).

## What it cannot do

- **A seat is the validator's word, not a proof.** A play proves that the taps win the round, not whose hand made them. So only plays from people the validator invited move the weights, and nobody else can check that a seat is one honest person.
- **Three cheats still earn:** two invited people who are the maker, a re-skin of a standing game, and a maker working with a machine owner. `node tools/attacks.mjs` carries out each and prints what it took.
- **Every neuron on the testnet subnet is run by us** until someone else files. The order in which we filed (some machines before some games) was chosen to show each case once.
- **The machines here are small.** They are general programs of a few dozen lines, not frontier models. Our scores for them are a floor.
- **Five-second perception games are narrow.** They measure seeing and tracking, not reasoning. The console allows eight seconds and one tap; longer, step-by-step games are not built.
- **The sandbox is not audited.** Other people's code runs in a frame with no network in the browser, and in a separate process with no files and no secrets in the validator.
- **One validator.** Nothing here has been run by a second, independent validator.

The full list, with what each weakness would earn an attacker today: [docs/UNSOLVED.md](docs/UNSOLVED.md).

More: [how the scoring works](docs/MECHANISM.md) · [the cheat sheet](tools/attacks.mjs) · [for judges](JUDGES.md) · [who would pay](docs/MARKET.md) · [the deck](https://insert-human.pages.dev/deck.pdf) · [running the subnet](chain/LAUNCH.md)

MIT licence. Built for the 2026 Bittensor Global Hackathon by Asish Kumar and Akash Kumar, starting 1 January 2027. The font is Atkinson Hyperlegible (Braille Institute, SIL Open Font License).
