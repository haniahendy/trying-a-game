/* Tuning harness: try candidate difficulty profiles against the novice player.
   Run: node tests/tune.js */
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
        E.deploy(state, side, afford[Math.floor(rnd() * afford.length)], E.BRIDGES[lane] + (rnd() * 8 - 4), 116);
        return;
      }
      if (elixir >= 7) {
        const pick = afford[Math.floor(rnd() * afford.length)];
        E.deploy(state, side, pick, E.BRIDGES[rnd() < 0.5 ? 0 : 1], E.RIVER_BOTTOM + 6);
      }
    }
  };
}

function rate(prof, n) {
  let w = 0, d = 0, l = 0, dur = 0;
  for (let i = 1; i <= n; i++) {
    const state = E.createMatch();
    const bot = AI.createPolicy(2, prof, i * 31 + 5);
    const human = novice(1, i);
    let guard = 0;
    while (!state.over && guard < 300 * 30) {
      human.decide(state, 1, E.TICK);
      bot.decide(state, 2, E.TICK);
      E.step(state, E.TICK);
      guard++;
    }
    dur += state.time;
    if (!state.over) d++;
    else if (state.winner === 1) w++;
    else l++;
  }
  return { w, d, l, avg: Math.round(dur / n) };
}

const candidates = {
  easyA: { key: "easy", every: 2.6, grace: 8, reserve: 5, panicAt: 7, defendAt: 1.0, counters: 0, mistake: 0.6, attackAt: 7, supportAt: 10, sloppy: 18 },
  normD: { key: "normal", every: 1.4, reserve: 4.5, panicAt: 4.5, defendAt: 1.0, counters: 0.3, mistake: 0.5, attackAt: 8.5, supportAt: 9, sloppy: 13 },
  normE: { key: "normal", every: 1.2, reserve: 5, panicAt: 5, defendAt: 1.1, counters: 0.25, mistake: 0.55, attackAt: 9, supportAt: 9.5, sloppy: 14 },
  normF: { key: "normal", every: 1.4, reserve: 4, panicAt: 4, defendAt: 0.9, counters: 0.4, mistake: 0.45, attackAt: 8, supportAt: 8, sloppy: 12 }
};

const N = Number(process.argv[2] || 20);
for (const name of Object.keys(candidates)) {
  const r = rate(candidates[name], N);
  console.log(name.padEnd(8) + " win " + String(Math.round((r.w / N) * 100)).padStart(3) + "%  draw " +
    String(Math.round((r.d / N) * 100)).padStart(3) + "%  loss " + String(Math.round((r.l / N) * 100)).padStart(3) +
    "%  avg " + r.avg + "s");
}
