/* How often a new player beats each difficulty.
   The "novice" side plays the way a first-time player does: drops whatever it can
   afford at the bridge when something comes at it, and otherwise pushes when rich.
   Run: node tests/balance.test.js */
const E = require("../src/engine.js");
const AI = require("../src/ai.js");

function novice(side, seed) {
  let s = seed || 3;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  let clock = 0;
  return {
    side,
    decide(state, who, dt) {
      if (who !== side) return;
      clock += dt;
      if (clock < 1.3) return;
      clock = 0;
      const elixir = state.elixir[0];
      const afford = Object.keys(E.CARDS).filter(id => E.CARDS[id].cost <= elixir);
      if (!afford.length) return;

      const enemy = E.enemyOf(side);
      const incoming = state.units.filter(u => u.side === enemy && u.hp > 0 && u.y > E.RIVER_BOTTOM);
      if (incoming.length) {
        const lane = incoming[0].x < 50 ? 0 : 1;
        const pick = afford[Math.floor(rnd() * afford.length)];
        E.deploy(state, side, pick, E.BRIDGES[lane] + (rnd() * 8 - 4), 116);
        return;
      }
      if (elixir >= 7) {
        const pick = afford[Math.floor(rnd() * afford.length)];
        const lane = rnd() < 0.5 ? 0 : 1;
        E.deploy(state, side, pick, E.BRIDGES[lane], E.RIVER_BOTTOM + 6);
      }
    }
  };
}

function play(level, seed) {
  const state = E.createMatch();
  const bot = AI.createPolicy(2, level, seed * 31 + 5);
  const human = novice(1, seed);
  let guard = 0;
  while (!state.over && guard < 300 * 30) {
    human.decide(state, 1, E.TICK);
    bot.decide(state, 2, E.TICK);
    E.step(state, E.TICK);
    guard++;
  }
  return state.over ? state.winner : 0;
}

const N = 20;
console.log("novice player vs opponent, " + N + " matches each");
console.log("level   wins  draws  losses  win-rate");
for (const level of ["easy", "normal", "hard"]) {
  let w = 0, d = 0, l = 0;
  for (let i = 1; i <= N; i++) {
    const r = play(level, i);
    if (r === 1) w++; else if (r === 0) d++; else l++;
  }
  console.log(
    level.padEnd(7) +
    String(w).padStart(5) + String(d).padStart(7) + String(l).padStart(8) +
    ("   " + Math.round((w / N) * 100) + "%").padStart(9)
  );
}
