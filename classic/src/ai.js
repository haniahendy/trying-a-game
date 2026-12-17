/* The opponent: a utility-based policy that reads the board and answers it. */
(function (root) {
  "use strict";

  var engine = (typeof require === "function" && typeof module !== "undefined")
    ? require("./engine.js")
    : root.LaneRush;

  var C = engine.CARDS, COUNTERS = engine.COUNTERS;
  var DECIDE_EVERY = 0.6;      // seconds between decisions
  var DEFEND_RADIUS = 42;      // how far up the board counts as a threat
  var RESERVE = 2;             // elixir kept back when the threat is small

  function laneOf(unit) { return unit.x < 50 ? 0 : 1; }

  /* Enemy units that are close enough to matter, grouped by lane. */
  function threats(state, side) {
    var enemy = engine.enemyOf(side);
    var out = [{ power: 0, units: [], byCard: {} }, { power: 0, units: [], byCard: {} }];
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.side !== enemy) continue;
      var homeLine = side === 1 ? 55 : 45;
      var closing = side === 1 ? u.y > homeLine : u.y < homeLine;
      if (!closing) continue;
      var lane = laneOf(u);
      var distanceHome = Math.abs(u.y - (side === 1 ? engine.BASE_Y[0] : engine.BASE_Y[1]));
      var weight = Math.max(0.4, 1 - distanceHome / 100);
      var power = (u.hp / 100 + C[u.card].dmg / 40) * weight;
      out[lane].power += power;
      out[lane].units.push(u);
      out[lane].byCard[u.card] = (out[lane].byCard[u.card] || 0) + 1;
    }
    return out;
  }

  function bestCounter(card, byCard) {
    var score = 0;
    for (var enemyCard in byCard) {
      if (!Object.prototype.hasOwnProperty.call(byCard, enemyCard)) continue;
      var m = COUNTERS[card] && COUNTERS[card][enemyCard];
      if (m !== undefined) score += m * byCard[enemyCard];
    }
    return score;
  }

  /**
   * Decide what to deploy, if anything. Returns null when the policy wants to
   * hold elixir. The reason string is what the game shows the player.
   */
  function chooseDeployment(state, side) {
    if (state.over) return null;
    var elixir = state.elixir[engine.sideIndex(side)];
    var th = threats(state, side);
    var cards = Object.keys(C);

    var defended = th[0].power >= th[1].power ? 0 : 1;
    var biggest = Math.max(th[0].power, th[1].power);

    if (biggest > 0) {
      var best = null;
      for (var i = 0; i < cards.length; i++) {
        var id = cards[i];
        if (C[id].cost > elixir) continue;
        var score = bestCounter(id, th[defended].byCard) * 10 + C[id].hp / 40 + C[id].dmg / 10;
        if (!best || score > best.score) best = { card: id, lane: defended, score: score };
      }
      if (best && (elixir - C[best.card].cost >= RESERVE || biggest > 1.5)) {
        return {
          card: best.card, lane: best.lane, score: best.score,
          reason: "defending lane " + (best.lane + 1) + ", threat " + biggest.toFixed(1)
        };
      }
      if (best && biggest > 6) {
        return { card: best.card, lane: best.lane, score: best.score,
                 reason: "emergency defence in lane " + (best.lane + 1) };
      }
      return null;
    }

    /* a unit of mine is already at the enemy base: send support behind it */
    var supportLane = -1;
    for (var m = 0; m < state.units.length; m++) {
      var su = state.units[m];
      if (su.side !== side) continue;
      var enemyBaseY = side === 1 ? engine.BASE_Y[1] : engine.BASE_Y[0];
      if (Math.abs(su.y - enemyBaseY) < 34) { supportLane = laneOf(su); break; }
    }
    if (supportLane >= 0 && elixir >= 4) {
      var follow = elixir >= 5 ? "giant" : (elixir >= 3 ? "knight" : "goblins");
      if (C[follow].cost <= elixir) {
        return { card: follow, lane: supportLane, score: C[follow].cost,
                 reason: "supporting the push in lane " + (supportLane + 1) };
      }
    }

    /* nothing incoming: push when the elixir is worth spending */
    if (elixir < 6) return null;
    var mine = [0, 0];
    for (var k = 0; k < state.units.length; k++) {
      if (state.units[k].side === side) mine[laneOf(state.units[k])]++;
    }
    var lane = mine[0] <= mine[1] ? 0 : 1;
    var order = ["giant", "knight", "archer", "goblins"];
    for (var j = 0; j < order.length; j++) {
      if (C[order[j]].cost <= elixir) {
        return {
          card: order[j], lane: lane, score: C[order[j]].cost,
          reason: "pushing lane " + (lane + 1) + " with elixir to spare"
        };
      }
    }
    return null;
  }

  /* A policy object the simulation loop can call every frame. */
  function createPolicy(side, options) {
    var opts = options || {};
    var every = opts.every || DECIDE_EVERY;
    var clock = 0;
    var policy = {
      side: side,
      log: [],
      last: null,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < every) return;
        clock = 0;
        var move = chooseDeployment(state, side);
        policy.last = move;
        if (move && engine.deploy(state, side, move.card, move.lane)) {
          policy.log.push({ t: state.time, card: move.card, lane: move.lane, reason: move.reason });
        }
      }
    };
    return policy;
  }

  /* Deterministic pseudo-random policy, used only as a baseline to measure against. */
  function createRandomPolicy(side, seed) {
    var s = seed || 7;
    function rnd() { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }
    var clock = 0;
    return {
      side: side, log: [], last: null,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < DECIDE_EVERY) return;
        clock = 0;
        var cards = Object.keys(C).filter(function (id) { return C[id].cost <= state.elixir[engine.sideIndex(side)]; });
        if (!cards.length) return;
        var card = cards[Math.floor(rnd() * cards.length)];
        var lane = rnd() < 0.5 ? 0 : 1;
        if (engine.deploy(state, side, card, lane)) {
          this.log.push({ t: state.time, card: card, lane: lane, reason: "random" });
        }
      }
    };
  }

  /* Spends the cheapest legal card as soon as it can, a second baseline. */
  function createGreedyPolicy(side) {
    var clock = 0;
    return {
      side: side, log: [], last: null,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < DECIDE_EVERY) return;
        clock = 0;
        var ids = Object.keys(C).sort(function (a, b) { return C[a].cost - C[b].cost; });
        for (var i = 0; i < ids.length; i++) {
          if (C[ids[i]].cost <= state.elixir[engine.sideIndex(side)]) {
            if (engine.deploy(state, side, ids[i], i % 2)) {
              this.log.push({ t: state.time, card: ids[i], lane: i % 2, reason: "cheapest available" });
            }
            return;
          }
        }
      }
    };
  }

  var api = {
    chooseDeployment: chooseDeployment, threats: threats, bestCounter: bestCounter,
    createPolicy: createPolicy, createRandomPolicy: createRandomPolicy,
    createGreedyPolicy: createGreedyPolicy, DECIDE_EVERY: DECIDE_EVERY
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LaneRushAI = api;
})(this);
