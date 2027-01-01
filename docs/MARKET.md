# Market facts for Insert Human

Written 1 Jan 2027. **[opened]** = page text read today. **[search]** = seen only in a search summary. **[ours]** = our own arithmetic or test. **[guess]** = no evidence yet.

## What to know first

- Our ARC-AGI-3 numbers were out of date. Best score today is **86.6%** on the standard harness and **100%** with a provider's own memory tools. Nine months ago it was 0.51%.
- ARC games are turn-based: the game waits while the model thinks. When the clock keeps running, AI still loses. Three papers from Oct to Dec 2026 say so. **Real time is our ground.**
- Those papers are also our nearest rivals, and they are free. Their thin part is people: human baselines from **1, 5 and 27** persons.
- The first door to knock on is open now: Kaggle and Google DeepMind's **$5M fund for new benchmarks** names games as a priority.

## 1. Benchmarks get used up

**ARC-AGI-3** (135 games with no instructions; each was finished by at least two first-time players)

| When | Best score | Source |
|---|---|---|
| 25 Mar 2026, launch | 0.51% | [launch post](https://arcprize.org/blog/arc-agi-3-launch) [opened]; paper's table says 0.50%, Opus 4.6 ([arXiv 2603.24621](https://arxiv.org/abs/2603.24621)) [opened] |
| 2 Sep 2026, GPT-6 Astra | 62.7% standard, 99.9% provider adapter | [ARC post, 3 Sep](https://arcprize.org/blog/astra) [opened] |
| 9 Nov 2026, Claude Fable 5.2 | 81.2% standard, 97.7% adapter | [leaderboard](https://arcprize.org/leaderboard) [opened] |
| 4 Dec 2026, contest winner (Tufa Labs, offline) | 72.56%; $700K grand prize unclaimed | [results](https://arcprize.org/blog/arc-prize-2026-results-analysis) [opened] |
| 21 Dec 2026, Claude Opus 5.6 | **86.6% standard, 100% adapter** | leaderboard [opened] |

- Launch to 99.9% took **161 days** [ours, by model release date]. The 0.26% often quoted was one model (GPT-5.4), not the best one [search].
- "Solved by people" needs care: on the 25 public games, 342 first tries gave 145 full solves, 42% ([ARC human data](https://arcprize.org/blog/arc-agi-3-human-dataset), 14 Apr 2026 [opened]).

**Others**
- ARC-AGI-2: launched 24 Mar 2025 with AI in single digits ([post](https://arcprize.org/blog/announcing-arc-agi-2-and-arc-prize-2025) [opened]); 85.0% by a model dated 22 Apr 2026 (leaderboard [opened]). 13 months.
- OSWorld (computer use): best AI 12.24% against people's 72.36% in the 2024 paper; top listed now 86.1%, self-reported ([Steel](https://leaderboard.steel.dev/leaderboards/osworld.md) [opened]).
- SWE-bench Verified: OpenAI stopped reporting it on 23 Feb 2026, 18 months after launch: "increasingly contaminated" ([OpenAI](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) [opened]).
- Humanity's Last Exam: its makers released a successor on 22 Sep 2026 for when AI "begins to hit the noise ceiling" ([site](https://agi.safe.ai/) [opened]).
- METR: within a year, models "had saturated" its first task set ([20 Nov 2026](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) [opened]).
- GAIA: no current top score found, so we do not use it.

**In ARC Prize's words** (Mike Knoop, 4 Dec 2026 [opened]): "What strikes me is how quickly each version of ARC-AGI saturates once models acquire the capability it was designed to test."
- ARC-AGI-4 aims for Q1 2027 and is about **open-ended invention**, not more mini-games [opened].

**What new tasks cost them**
- An in-house game studio with human designers; about 10 members of the public tested per game (paper, launch post [opened]).
- 458 people in person, 90-minute sessions at about $130 plus $5 a solve ([human data](https://arcprize.org/blog/arc-agi-3-human-dataset)); ARC puts it at **$12.78 per attempted game** ([Astra post](https://arcprize.org/blog/astra)) [opened].
- Team page lists 9 people including the two co-founders [opened]. Disclosed gifts include Ndea $2.0M, the founders $1.1M, General Intuition $1,001,337, xAI $1.0M ([donate page](https://arcprize.org/donate) [opened]). Annual budget: not found.
- Prize pools announced: over $1M in 2024 (paper), more than $725K in 2025 and $2M in 2026 ([history](https://arcprize.org/history)) [opened]. Nearly $1M was awarded in 2026 (results [opened]).

## 2. Where AI still loses: when the clock runs

| Test | Finding | People behind it |
|---|---|---|
| [Gym-Anything-RT](https://arxiv.org/abs/2610.37567), Oct 2026, 100 minigames | best model 9.0% in real time, 75.0% with the game paused | one author, 20 games, 45% |
| [Realtime-Bench](https://arxiv.org/abs/2610.22155), Oct 2026, 20 games and 30 web tasks | games: people 72.0%, best AI 31.7%. Web tasks reverse: AI 52.2%, people 7.3% | 27 people via Prolific |
| [QuickGameBench](https://arxiv.org/abs/2612.40075), 23 Dec 2026, 20 games under a minute | people clear 72% of runs; best AI 31 of 60 | five people, who know the authors |

All [opened].
- QuickGameBench also trained open models on its games: "no transfer to unseen games". That supports scoring a machine only on games filed after it.
- Against us: the best AI there uses live video and is already far above every other system. This gap is closing too.

## 3. Who pays for tests and fresh tasks

- **Arena (was LMArena):** people vote on AI answers; labs and firms buy the analysis. $150M at $1.7bn in Jan 2026, then $200M at $3.1bn on 8 Oct 2026; says $100M annualised revenue in June ([TechCrunch](https://techcrunch.com/2026/10/08/popular-ai-leaderboard-arena-nearly-doubles-valuation-to-3.1b-valuation-in-10-months) [opened]). Free play by the crowd, paid analysis for labs: the model nearest to ours.
- **Price of a task:** "a ballpark of $200-$2,000 per task"; contract sizes "often six to seven figures per quarter" ([Epoch AI](https://epoch.ai/gradient-updates/state-of-rl-envs), 12 Jan 2026 [opened]). These are training tasks, usually far bigger than a five-second game.
- **Scale of spend:** Anthropic "had discussed spending over $1 billion" on such environments over a year (The Information, as reported by Epoch [opened]). Discussed, not confirmed as spent.
- **What they want:** reward hacking is "a top concern"; "maintaining quality while scaling is the number one bottleneck" (same source).
- **Kaggle Benchmark Fund:** $5M over 2026 and 2027, rolling, open to companies. Priorities include games with hidden rules. No amount per project published ([Sulat](https://news.sulat.com/2026/12/20/kaggle-benchmark-fund/), 20 Dec 2026 [opened]; Kaggle's own page shows only its title to us).
- **Kaggle Game Arena:** Google DeepMind and Kaggle; models play chess, poker and Werewolf ([2 Feb 2026](https://blog.google/innovation-and-ai/models-and-research/google-deepmind/kaggle-game-arena-updates/) [opened]).
- **Epoch AI:** lists paid work for OpenAI (building FrontierMath), Google DeepMind and xAI (model evaluations); got $22.7M from Coefficient Giving in Oct 2026 ([funding](https://epoch.ai/our-funding) [opened]).
- **Mercor:** over $2bn gross annualised revenue, 60 to 70% of it paid on to experts ([Dealroom](https://dealroom.co/news/137121-mercor-doubles-to-2b-gross-revenue-run-rate-as-ai-labs-buy-expert-data/), 6 Jul 2026 [opened]). **Surge:** about $1.2bn in 2024 (Sacra's estimate [opened]).
- **Scale AI:** 20+ public leaderboards ([SEAL](https://scale.com/leaderboard) [opened]). Prices for evaluations: not found.
- Turing, Apollo, Artificial Analysis: no reliable figure found.

**What a human baseline costs**

| Who | Paid | Source |
|---|---|---|
| METR | $200 to $350 an hour; about $90K for 7 tries, 3 usable | [20 Nov 2026](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) [opened] |
| Epoch, a board game | $30 an hour, 15 people, Jul to Aug 2026 | [EBR-Bench](https://epoch.ai/benchmarks/ebr-bench) [opened] |
| ARC Prize | $12.78 per attempted game | above |
| Prolific, online | $12 an hour advised, plus 42.8% fee for companies | [pricing](https://www.prolific.com/pricing) [opened] |

- Ours [ours]: a five-second game takes about 10 seconds with set-up, so 100 paid first tries cost about **$4.80** on Prolific. Fifty games a week: about $240.

## 4. Who pays for recordings of people

- **General Intuition** trains agents on clips from its sister app Medal. $320M at $2.3bn ([TechCrunch](https://techcrunch.com/2026/06/25/general-intuitions-2-3b-bet-that-video-games-can-train-ai-agents-for-the-real-world/), 25 Jun 2026), then $220M at $6.2bn ([InvestGame](https://investgame.net/news/general-intuition-raises-220m-at-6-2b-as-game-clips-become-training-data-for-world-model-ai/), 4 Oct 2026) [opened]. It is also an ARC Prize donor.
- **Screen recordings:** Mercor lists $50 to $60 an hour narrated; Kled about $16 an hour; one vendor, Markov, says it sold 15,000+ hours to labs ([guide 1](https://origindatapartners.com/guides/get-paid-to-record-screen-ai-training), [guide 2](https://origindatapartners.com/guides/employee-screen-recordings-for-ai-training), Nov 2026, by a data broker [opened]).
- Five-second tap logs are not the same goods. Price for ours: unknown.

## 5. On Bittensor

- **Spending is visible on chain:** $571,460 of gamma (dollar credits) spent at 31 subnets by 1,162 hotkeys, read by us at mainnet block 9,847,257, 1 Jan 2027.
- **Caution:** it is not proof of outside customers. One hotkey is 96% of engy's $119,626; one is 38% of Lium's $310,629. OpenRoboto, a judge's subnet: $15,475 from 80 hotkeys.

| Nearest | What it does | How we differ |
|---|---|---|
| Affine, 120 | miners improve one shared model; now on maths ([site](https://www.affine.io)) | we make the test, not the model |
| Autonomy, 44, BotBench | its team's simulated companies, shops and days test your agent, free ([site](https://atnm.ai)) | miners write our tests, and people set the bar; could feed BotBench |
| RedTeam, 61 | "researchers develop and test solutions to cybersecurity challenges" ([site](https://www.theredteam.io/)) | our miners write the challenges too |
| ProbeMint (rival) | miners write text probes, scored on three small models | no people in it; its panel is fixed [our code read] |
| Goodhart (rival) | miners find holes in existing AI graders | we make new tests, they audit old ones |
| Dojo, 52 | v2: miners' outputs compete head to head ([repo](https://github.com/tensorplex-labs/dojo)) | live status and use of human votes not confirmed |

## 6. The honest case against, and our best true answer

1. **Labs can make mini-games themselves.** Gym-Anything-RT generated 100 with AI agents. *Answer: a lab's own test is not neutral, and making games is the cheap part; first-time players in number are not.*
2. **Five-second perception games are narrow.** *Yes. They test seeing and acting on a clock, where the best models fail today. We claim that and nothing about general intelligence.*
3. **Human results are our weak part.** A tap log does not prove a person played. *We say so, and will check a sample of games with paid, verified players.*
4. **ARC Prize and the papers are free public goods.** *So is our public set. Theirs are fixed sets; ours is meant to add games every epoch and retire beaten ones. AI GameStore ([arXiv 2602.17594](https://arxiv.org/abs/2602.17594)) already proposes an open-ended set, so we never claim to be first.*
5. **Nobody has asked us.** *True. No buyer has been spoken to. The nearest request is Kaggle's public call, which names games.*

Also true: a small targeted bot, written in ten minutes, beat one of our rough games 500 of 500 [ours]. So we say "for now", and publish how long each game lasted.

## 7. First ten buyers

Need is sourced above. Interest and every price are **[guess]**.

| # | Who | How we reach them | What we ask |
|---|---|---|---|
| 1 | Kaggle Benchmark Fund | its rolling application, Partnerships track | a grant for a live real-time set with human scores |
| 2 | QuickGameBench authors | paper contact, GitHub | free: 100 people on their 20 games; then paid per game |
| 3 | Gym-Anything-RT authors (Aggarwal, Welleck) | paper contact | the same: their baseline is one person |
| 4 | Realtime-Bench authors | paper contact | the same: they already paid 27 people |
| 5 | Epoch AI | its consultations page | human baselines, $25 a game for 100 tries |
| 6 | Autonomy, subnet 44 | the Bittensor community | weekly feed inside BotBench, paid in gamma |
| 7 | General Intuition | its research team | private early games, $200 each |
| 8 | Lab teams building live-video agents | authors and product leads named in papers | private early set, $200 a game |
| 9 | Makers of computer-use and browser agents, such as Elo, subnet 113 | public leaderboard entry first | weekly feed, $500 a month |
| 10 | ARC Prize Foundation | team address on its site | only a human-testing offer; it is moving away from games |

- $200 is the bottom of Epoch's task range. Our games are smaller, so even that may be high.

## 8. The first 90 days

We give away the arcade, the public leaderboard and every game once it is a week old. We sell two things: games in their first private week, with human and machine scores, and human baselines for other people's tests. In month one we offer the three paper teams a free 100-person baseline on games they already published; each result is public and has their name on it, which is a better proof than any number of ours. In month two we apply to the Kaggle fund with those results and open the leaderboard to outside machines. In month three we ask one evaluation team to take the weekly set for $500 a month. The proof we want to show, in this order: strangers played (the count, whatever it is); someone we do not know filed a machine; one team used our human scores in something they published; one team paid. Mainnet waits for three of those, one of them the payment, plus a month on testnet where an outside miner earned and no copied game did. If nobody takes a free baseline by day 45, the demand is not there and we say so.

## 9. Not opened, not sure

- **Not reachable:** Kaggle's fund and build pages (title only), ProPublica and Siviq (ARC's tax filing), a Handshake "Games Expert" listing, AI GameStore's full text, Arena's product page, Coefficient Giving's call.
- **Gamma unit:** read as dollars with nine decimals; it agrees with our earlier reading of $570,926 at block 9,846,913.
- **Self-reported:** Arena's and Mercor's revenue, OSWorld's top scores, Markov's hours.
- **Dates:** ARC leaderboard dates are model release dates. ARC's results post gives GPT-6.2 Astra 56% standard; the leaderboard shows 70.3%. We use the leaderboard and did not find why they differ.
- **Pay differs by page:** ARC says $115, about $130, and $115 to $140 a session in three places.
- **Human first-try rate in our own games:** not known until strangers play.
- **Max Sebti's line on evals** was read by another helper on X, not reopened here.
