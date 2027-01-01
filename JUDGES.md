# For judges: five minutes

Track 1, Build a Subnet. Started 1 January 2027; all of it is new work. The film (2 min 23 s): https://vimeo.com/1259098393

## 1. Play (one minute)

https://insert-human.pages.dev . Tap the screen. After your round, three machines play the same round beside you.

Your play is stored, replayed by the validator and shown in the open count. It moves the weights only from a seat, because an open door would be farmed: the judges' link in our submission form gives your browser a seat of its own, and your rounds are then counted in the next epoch (every 72 minutes).

Then be a miner for a minute: https://insert-human.pages.dev/make/ . Change a number in a game's text and the screen beside it is your game at once. "Run the machines" plays every machine against it and says what the validator would say.

## 2. Look at the chain (one minute)

- The subnet, its neurons and the age of the last weights: https://insert-human.pages.dev/chain/
- Testnet NetUID: **835**. Yourself: `btcli query metagraph --netuid 835 -n test --json`
- Miners are on a different coldkey from the owner, so their incentive is paid, not burned.

## 3. Score an epoch yourself (two minutes)

```bash
git clone https://github.com/AK-deploy/insert-human && cd insert-human
node --test tests/*.test.mjs
curl -s https://insert-human.pages.dev/api/epoch -o epoch.json
node tools/recheck.mjs epoch.json
node tools/attacks.mjs
```

`recheck` fetches every filed game and machine, checks the hashes, reruns the machines, replays every human play, and prints `same weights`.

`attacks` is for the question "how do I get paid without doing the work?". It carries out thirteen cheats with real files through the validator's own code and prints what each earned: a copied machine (byte for byte, then with a comment added, then with every tap moved a pixel), a machine built for a game that is already out, a stolen game, an old game filed again, a game luck can win, a game that reads the clock, six thousand scripted plays in the open arcade. Those earn nothing. Three still earn, and it says what each needs.

## 4. Where each criterion is answered

| Criterion | Weight | Where |
|---|---|---|
| Incentive mechanism design | 30% | [docs/MECHANISM.md](docs/MECHANISM.md): the score in one page. `node tools/attacks.mjs`: thirteen cheats carried out, ten earning nothing. What still works against us, and what it earns: [docs/UNSOLVED.md](docs/UNSOLVED.md) |
| Technical execution | 25% | The live subnet; `validator/` (scoring), `console/` (the deterministic game machine), `chain/` (filing, weights); the validator that runs every half hour in public ([runs](https://github.com/AK-deploy/insert-human/actions/workflows/validator.yml)); the subnet's whole life on a private chain on every push ([runs](https://github.com/AK-deploy/insert-human/actions/workflows/localnet.yml)); `tools/recheck.mjs` |
| Market relevance | 15% | [docs/MARKET.md](docs/MARKET.md): who buys fresh tests with human baselines, with sources |
| Suitability for Bittensor | 10% | Two sides that cannot be one company: people who invent tests, and people who build what beats them. Each epoch's exam did not exist when the machines were filed |
| Scalability and sustainability | 10% | [docs/MARKET.md](docs/MARKET.md), "What is sold" and "What mainnet waits for" |
| Go-to-market | 10% | [docs/MARKET.md](docs/MARKET.md), "First ninety days", and [the deck](https://insert-human.pages.dev/deck.pdf) (12 pages) |

## 5. What is real and what is not

| | State |
|---|---|
| Subnet on testnet, validator setting weights on a schedule | live |
| Six games and three machines filed on chain by nine hotkeys | live; all ours |
| Human plays | plays from seats (people we invited, and any judge who opens the judges' link) move the weights; everyone else's are shown as the open count. Both counts are on the page |
| Recompute of an epoch by anyone | works; nobody outside has done it yet |
| A second validator | not run |
| Customers paying on chain (gamma, a published service) | designed, not built |
| Frontier models as machines | not wired in |
