# Lane Rush

A two-lane battle game you can play in a browser, against an opponent that reads the board before it spends.

Every card is unlocked from the first second, gems and credits are unlimited, and nothing is for sale: the game is
about the match, not about what you own.

Play it: https://haniahendy.github.io/lane-rush/
How strong the opponent is, measured: https://haniahendy.github.io/lane-rush/evaluation.html

## The game

Two lanes, two towers, ninety seconds. You have four cards and an elixir bar that refills on its own. Tap a card,
then tap your half of the field to drop it in that lane. Units walk at the enemy tower and fight whatever they meet.
Take the tower down to win; if the clock runs out, the tower with more health wins. Elixir flows twice as fast for
the last thirty seconds.

It works with a finger on a phone and with a mouse on a laptop: the field scales to the window, and cards are
buttons you can click.

## The opponent

It is not random and it does not follow a script. Every 0.6 seconds it scores what it could deploy against the actual
board, then either answers or saves:

- **Threats.** Enemy units that have crossed into its half are scored per lane by health, damage and how close they
  are to its tower. The lane with the bigger threat is the lane it defends.
- **Counters.** A table of how each unit answers each other unit. An archer is the right answer to a giant, a knight
  to a swarm of goblins. The table is in `src/engine.js` and on the evaluation page.
- **Economy.** It keeps a small reserve unless the threat is real, and only starts a push with elixir to spare, so it
  is not permanently broke the way a "spend everything" policy is.
- **Follow-through.** If one of its units is already at your tower, it sends support behind it in that lane.

Its last decision is printed under the cards in plain words, so you can see what it thought it was answering.

## Measured strength

`node src/evaluate.js` plays full matches with the same engine the page runs and writes `results/eval.json`. Forty
matches per match-up, opponent always on side two:

| match-up | win rate | average length | tower advantage |
|---|---|---|---|
| vs random deploys | 92.5% (37/40) | 57.7 s | +717 HP |
| vs cheapest-available deploys | 100% (40/40) | 90 s (won on the timer) | +732 HP |
| vs itself | 5/5 on the timer | 90 s | +164 HP |

The honest parts:

- A "win" is a match win, and matches can be won on the timer by having more tower health, so this is not a
  tower-destruction rate. Every win against the cheapest-available baseline came on the timer.
- It loses about one match in thirteen to random deploys. Random play at this scale is noisy, and a policy that saves
  elixir for the right counter can be overrun by cheap units before it can afford to answer.
- Against itself it never breaks a tower inside ninety seconds, which says the defence is stronger than the attack
  when both sides defend well. A human who deploys faster than the policy clock can break that.

## Running it

Everything is static files. No build step, no dependencies, no network calls.

```bash
git clone <this repo> && cd lane-rush
python3 -m http.server 8000    # then open http://localhost:8000
node tests/engine.test.js      # rules, damage, elixir
node tests/ai.test.js          # the policy's decisions
node src/evaluate.js           # tournament, writes results/eval.json
node src/build_eval_page.js    # rebuilds evaluation.html from that file
```

## Layout

```
index.html            the game
evaluation.html       generated from results/eval.json
src/engine.js         rules: units, movement, combat, towers, elixir
src/ai.js             the opponent's policy and two baselines
src/game.js           canvas rendering, input, the match loop
src/evaluate.js       the tournament that produces the numbers
src/build_eval_page.js
tests/                node test files
```

The engine is pure: no canvas, no timers, no randomness. The page and the tournament run exactly the same rules,
which is why the numbers on the evaluation page describe the game you actually play.

## Limits

- Single player only. There is no network code and no second human.
- The opponent is a heuristic policy, not a learned one: it has no training data and does not improve with play.
- Balance was tuned against the two baselines above and nothing else. A player who finds a cheap exploit will keep
  winning until the unit numbers change.
- The simulation is deterministic, so the same sequence of deployments always gives the same match.
- Two lanes and four cards is the whole game. There is no deck building, no upgrades and no progression, on purpose.

## Licence

MIT for the code, see `LICENSE`.
