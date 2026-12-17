# What this game copies, and from where

Trying a Game is built to feel like Clash Royale, with original names and original art. This file records the real
game's mechanics that were used as the reference, so the design is checkable rather than vibes.

## Rules taken from the real game

| Mechanic | Real game | This build |
|---|---|---|
| Match length | 3:00 regulation, up to 2:00 overtime | same |
| Towers | one king tower and two princess towers per side | same |
| Crowns | a princess tower is one crown, the king tower is three, three crowns ends it | same |
| King tower | sleeps until it is damaged or a princess tower falls | same |
| Regulation result | more crowns wins; level goes to overtime | same |
| Overtime | sudden death, the next tower decides | same (the clock ends it as a draw if nothing falls) |
| Elixir | starts at 5, cap 10, one elixir every 2.8 s | same |
| Double elixir | last minute of regulation and first minute of overtime | same |
| Triple elixir | last minute of overtime | same |
| Tower health | level 11 princess 3052, king 4824 | same numbers |
| Deploy zone | your half of the arena | same, plus the opened half-lane once a princess tower falls |

Reference for the elixir rates, tower hitpoints and overtime rules: TrophyCoach's Clash Royale glossary,
https://trophycoach.com/guides/clash-royale-glossary (read 17 December 2026). Tower hitpoints are the level 11
tournament-standard figures quoted there.

## What is original

- Every card name, every card's stats, and the counter table the opponent uses.
- All art: towers, fighters, bridges and the arena are drawn with canvas shapes and inline SVG. No image files, no
  sprite sheets, no third-party assets.
- All sound: short tones synthesised in the browser with the Web Audio API.

## What is not copied

No Clash Royale artwork, sprites, sounds, fonts, card names or copy. The page never claims to be Clash Royale.

## Known gaps

- No card levels, rarities, evolution slots or upgrades yet.
- No trophies, arenas, chests, shop, quests or collection level yet.
- Unit pathing is simple: nearest bridge, then straight at the target.
- The opponent is a heuristic policy, not a trained agent.
