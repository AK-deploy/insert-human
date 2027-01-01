# What is not solved

Written before anyone asked. Each item says what it earns an attacker today.

1. **A seat is the validator's word, not a proof.**
   A play proves that some taps win a round, not whose hand made them. So only plays from seats count: links the validator gave to people it invited (`docs/MECHANISM.md`, "Seats"). Nobody else can check that a seat is one honest person.
   *Earns today:* a maker who holds every seat that has played their game can file a game with nothing to see and win it by script. `tools/attacks.mjs`, 11: 4.0% of the epoch in its test world. Once honest seats try the game and fail, it earns nothing.
   *What limits it now:* the open arcade moves no weight; a seat counts three plays per game; the validator can end a seat, and its plays stop counting.
   *What would close more of it:* several validators, each with its own panel, and consensus between them on human rates; a proof of personhood in place of our word; a minimum number of seats per game, which our panel is too small for today.

2. **One validator, ours.**
   The human plays come from our arcade and are scored by our validator. Everything is published and can be scored again, but nobody else has yet.
   *Earns today:* we could favour a miner. We are every miner, so it would earn nothing; on mainnet it would matter.

3. **Every neuron is ours.**
   Six makers, three machines and the validator are our keys, on two coldkeys. We filed some machines before some games on purpose, to show each case once.

4. **Re-skins of a standing game.**
   Change the colours of a game that no machine passes and it is a new file. If the panel plays it, it stands too.
   *Earns today:* a share of the maker pot equal to the original's, taken partly from the original's maker. `tools/attacks.mjs`, 12: 5.2%.
   *What limits it now:* it needs the panel's time and a registration, and it falls with the original the day a machine passes either.
   *What would close more of it:* hold part of a game's pay back for some epochs; when one machine fells several games at once, only the earliest-filed keeps what was held. Not built.

5. **A maker and a machine owner together.**
   The maker files a game that people can do and that carries a sign only the friend's machine reads; or changes one character of an old game that the friend's machine has learned. The game earns nothing (a machine passes it). The machine is paid for passing a game it had "never seen".
   *Earns today:* one maker's voice in the machine pot. `tools/attacks.mjs`, 13: 7.2% with four makers; among a hundred makers, about 0.3%.
   *What limits it now:* each maker is one voice, however many games they file; each voice costs a registration and the panel's time.
   *What would close more of it:* a maker's voice earned by games of theirs that stood, so a key that only files gifts has none. Not built.

6. **The machines are small.**
   Ours are general programs of a few dozen lines that run in a sandbox. A frontier model is not wired in. A machine that needs a GPU or a paid model cannot be filed yet.

7. **The games are narrow.**
   A few seconds, one tap, perception. They do not test planning or reasoning. Longer step-by-step games need a second kind of cartridge.

8. **Small samples.**
   With a few dozen plays a human rate is rough. The bounds lean against the maker, but one enthusiastic visitor still moves a game from "waiting" to "standing".

9. **The sandbox is not audited.**
   In the browser: a frame with no network and no access to the page. In the validator: a separate process with Node's permission model, no secrets and a time limit. The text check in front of both is hygiene, not security.

10. **Not accessible to everyone.**
   The games need sight and a pointer (arrow keys and space also work). People who cannot play them are not counted, so "people" here means "people who can play these".

11. **No buyer yet.**
    Nobody has paid for this and nobody has been asked. `docs/MARKET.md` says who might and why.

12. **A human check for websites is not what this is.**
    We started there and dropped it: a game that runs in a visitor's browser gives away its own answer, and rivals are free. A gate that streams pixels from a server could be built on this; it is not built.
