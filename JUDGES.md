# For judges: five minutes

Track 1, Build a Subnet. Started 1 January 2027; all of it is new work.

## 1. Play (one minute)

https://insert-human.pages.dev . Tap the screen. After your round, three machines play the same round beside you.

Your play is stored, replayed by the validator, and counted in the next epoch (every 72 minutes).

Then be a miner for a minute: https://insert-human.pages.dev/make/ . Change a number in a game's text and the screen beside it is your game at once. "Run the machines" plays every machine against it and says what the validator would say.

## 2. Look at the chain (one minute)

- The subnet, its neurons and the age of the last weights: https://insert-human.pages.dev/chain/
- Or yourself: `btcli query metagraph --netuid <N> -n test --json`
- Miners are on a different coldkey from the owner, so their incentive is paid, not burned.

## 3. Score an epoch yourself (two minutes)

```bash
git clone https://github.com/AK-deploy/insert-human && cd insert-human
node --test tests/*.test.mjs
curl -s https://insert-human.pages.dev/api/epoch -o epoch.json
node tools/recheck.mjs epoch.json
```

It fetches every filed game and machine, checks the hashes, reruns the machines, replays every human play, and prints `same weights`.

## 4. Where each criterion is answered

| Criterion | Weight | Where |
|---|---|---|
| Incentive mechanism design | 30% | [docs/MECHANISM.md](docs/MECHANISM.md): the score in one page, eleven attacks with a test each. What still works against us: [docs/UNSOLVED.md](docs/UNSOLVED.md) |
| Technical execution | 25% | The live subnet; `validator/` (scoring), `console/` (the deterministic game machine), `chain/` (filing, weights); the validator that runs every half hour in public ([runs](https://github.com/AK-deploy/insert-human/actions/workflows/validator.yml)); the subnet's whole life on a private chain on every push ([runs](https://github.com/AK-deploy/insert-human/actions/workflows/localnet.yml)); `tools/recheck.mjs` |
| Market relevance | 15% | [docs/MARKET.md](docs/MARKET.md): who buys fresh tests with human baselines, with sources |
| Suitability for Bittensor | 10% | Two sides that cannot be one company: people who invent tests, and people who build what beats them. Each epoch's exam did not exist when the machines were filed |
| Scalability and sustainability | 10% | [docs/MARKET.md](docs/MARKET.md), "What is sold" and "What mainnet waits for" |
| Go-to-market | 10% | [docs/MARKET.md](docs/MARKET.md), "First ninety days", and the deck linked on the project page |

## 5. What is real and what is not

| | State |
|---|---|
| Subnet on testnet, validator setting weights on a schedule | live |
| Six games and three machines filed on chain by nine hotkeys | live; all ours |
| Human plays | real plays by whoever visits; the count is on the page |
| Recompute of an epoch by anyone | works; nobody outside has done it yet |
| A second validator | not run |
| Customers paying on chain (gamma, a published service) | designed, not built |
| Frontier models as machines | not wired in |
