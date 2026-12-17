# Trying a Game

A Clash-Royale-style arena game that runs in a browser, on a phone or a laptop, with no install, no account and
nothing to buy.

Play it: https://haniahendy.github.io/trying-a-game/

## What is playable right now

- **Arena:** a king tower and two princess towers per side, a river and two bridges. Units path to a bridge, cross,
  and fight.
- **Cards:** a hand of four, a visible next card, and a deck that cycles as you play. Eight cards, costs 2 to 6.
- **Elixir:** starts at 5, caps at 10, one every 2.8 s, double for the last minute of regulation and the first minute
  of overtime, triple for the last minute of overtime.
- **Deploying:** drag a card onto your half and drop it, or tap the card then tap the field. The drop marker turns
  green where the placement is legal. When a princess tower falls, the half-lane behind it opens up.
- **Crowns and overtime:** a princess tower is a crown, the king is three, three crowns ends the match. Level at 3:00
  goes to sudden-death overtime.
- **The opponent:** a policy that reads the board every 0.55 s, scores its cards against what is actually coming, and
  places them in the threatened lane.
- **Sound, animation and screens:** synthesised sound effects with a mute button, walking and attacking animation,
  damage flashes, projectiles, and a victory, defeat or draw screen with crowns and gems.

Not built yet, and I will not pretend otherwise: card collection and upgrades, more than one arena, chests or
trophies, and a deck editor. Those are the next stages.

## No accounts

There is no sign up and no sign in. The page has no server behind it, so there is nothing to log into. Gems and your
win count are kept in this browser's local storage on this device; clearing site data resets them, and they do not
follow you to another device.

## How it is built

```
index.html          the game shell and styles
src/engine.js       rules: towers, bridges, units, elixir, crowns, overtime (pure, no DOM)
src/ai.js           the opponent's policy, plus two baselines used for measurement
src/game.js         canvas rendering, hand, drag and drop, sound, screens
tests/              node tests for the engine and the policy
DESIGN.md           the real-game mechanics this copies, with sources, and the gaps
classic/            the first, simpler version, kept for reference
```

Everything is static. No build step, no dependencies, no network calls.

```bash
python3 -m http.server 8000     # then open http://localhost:8000
node tests/engine.test.js
node tests/ai.test.js
```

## Honest limits

- The opponent is a heuristic, not a learned agent: it does not improve and it does not remember.
- Balance is tuned by hand and tested only against two dumb baselines, so a good player will find holes.
- Pathing is simple and units can be pulled out of position by anything in their aggro radius.
- The simulation is deterministic: the same inputs always give the same match.

## Licence

MIT for the code, see `LICENSE`.
