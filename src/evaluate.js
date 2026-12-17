/* Plays the opponent against two baselines and writes results/eval.json. */
(function () {
  "use strict";
  var fs = require("fs");
  var path = require("path");
  var E = require("./engine.js");
  var AI = require("./ai.js");

  var GAMES = 40;

  function play(p1, p2) {
    var state = E.createMatch();
    E.run(state, E.MATCH_SECONDS, [p1, p2], 1 / 30);
    return state;
  }

  function summarise(label, makeA, makeB, games) {
    var wins = 0, losses = 0, draws = 0, seconds = 0, hpDiff = 0, deployments = 0;
    for (var g = 0; g < games; g++) {
      var a = makeA(g), b = makeB(g);
      var st = play(a, b);
      seconds += st.time;
      hpDiff += st.base[1].hp - st.base[0].hp;
      deployments += b.log.length;
      if (st.winner === 2) wins++;
      else if (st.winner === 1) losses++;
      else draws++;
    }
    return {
      label: label,
      games: games,
      wins: wins,
      losses: losses,
      draws: draws,
      win_rate: +(wins / games).toFixed(3),
      avg_seconds: +(seconds / games).toFixed(1),
      avg_tower_advantage: +(hpDiff / games).toFixed(0),
      avg_deployments: +(deployments / games).toFixed(1)
    };
  }

  var results = [
    summarise("opponent vs random deploys", function (g) { return AI.createRandomPolicy(1, g + 1); },
              function () { return AI.createPolicy(2); }, GAMES),
    summarise("opponent vs cheapest-available deploys", function () { return AI.createGreedyPolicy(1); },
              function () { return AI.createPolicy(2); }, GAMES),
    summarise("opponent vs itself", function () { return AI.createPolicy(1); },
              function () { return AI.createPolicy(2); }, 5)
  ];

  var payload = {
    generated: new Date().toISOString(),
    engine: {
      match_seconds: E.MATCH_SECONDS,
      base_hp: E.BASE_HP,
      elixir_max: E.ELIXIR_MAX,
      elixir_per_second: +E.ELIXIR_PER_SECOND.toFixed(3),
      double_elixir_after: E.DOUBLE_ELIXIR_AFTER,
      cards: E.CARDS,
      counters: E.COUNTERS
    },
    results: results
  };

  var out = path.join(__dirname, "..", "results");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "eval.json"), JSON.stringify(payload, null, 2));

  results.forEach(function (r) {
    console.log(r.label + ": " + r.wins + "W " + r.losses + "L " + r.draws + "D of " + r.games +
      ", win rate " + (r.win_rate * 100).toFixed(1) + "%, avg " + r.avg_seconds + "s, tower advantage " +
      r.avg_tower_advantage + " HP, " + r.avg_deployments + " deploys");
  });
})();
