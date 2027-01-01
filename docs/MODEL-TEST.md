# A frontier model against the six games

1 January 2027. The model is Claude Fable 5.2, the model that built this entry, working in Claude Code. It played as a machine would have to: pictures in, taps out. No code read the game or chose a tap. Small counts, one model, one harness: read them as a first look, not a benchmark.

## With the clock stopped

Each round was laid out as one picture of 24 stills over the first four seconds (`node tools/sheet.mjs <game> <seed> <out.png>`), from a fresh random seed. The model looked, reasoned for as long as it liked, and named one tap. The tap was checked with `node tools/sheet.mjs --tap`.

| Game | Result | How it got there |
|---|---|---|
| Blink | pass | followed the marked dot still by still, using speed to tell it from neighbours |
| Ghost | **fail** | saw no patch in any still and guessed the middle |
| Chase | pass | found a pair that stayed close along the wall and tapped the one behind |
| Shell | pass | worked out each of the six swaps from the positions |
| Walker | pass | the figure is plain in one still |
| Mirror | pass | the symmetric tile is plain in one still |

5 of 6, one round each (95% range 44 to 97%). Each answer took minutes of reasoning. Ghost was the version with the larger patch; the patch is smaller now.

## With the clock running

The arcade page in real Chrome, driven through the Claude in Chrome extension: screenshots in, clicks out, at the speed a person plays. Run on a local copy of the site, so none of these rounds is stored as a person's play. The time is from the click that starts the round to the model's tap.

| Game | A round lasts | Attempt | Start to tap | Result |
|---|---|---|---|---|
| Mirror | 6.0 s | 1 | not timed | fail |
| Mirror | 6.0 s | 2 | 10.0 s | fail: too late |
| Walker | 7.0 s | 1 | not timed | fail |
| Walker | 7.0 s | 2 | 7.2 s | **pass** |
| Blink | 7.0 s | 1 | 11.8 s | fail: too late |
| Ghost | 6.0 s | 1 | 12.9 s | fail: too late |
| Chase | 7.0 s | 1 | 10.4 s | fail: too late |
| Shell | 7.5 s | 1 | 12.6 s | fail: too late |

1 of 8 (95% range 2 to 47%). One look-and-tap took 7.2 to 12.9 seconds in the six timed rounds. On the same rounds, the 30-line machines in `pool/machines/` passed Ghost (mover) and Shell (tracker, mover).

## What it says, and what it does not

- With every frame in hand and time to think, this model passes most of these games. They are not beyond its sight.
- At game speed, through a browser, it cannot finish one look-and-tap inside a round. That is the gap others measured: the best model scored 9% in real time and 75% paused (Gym-Anything-RT, October 2026).
- Walker and Mirror are plain in one still. A faster harness would pass them; the one pass here is Walker.
- Ghost has nothing to see in any single picture. The model failed it both ways, and a small program that compares frames passes it every time. Hard for one kind of machine is not hard for all, which is why the subnet pays whoever files the machine.
- Not tested: other models, a harness built for speed, video input, more rounds.
