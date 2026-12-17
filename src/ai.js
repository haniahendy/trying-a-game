/* The opponent: a utility policy that reads the board and places units. */
(function (root) {
  "use strict";

  var E = (typeof require === "function" && typeof module !== "undefined")
    ? require("./engine.js")
    : root.Boodys;

  var DECIDE_EVERY = 0.55;
  var RESERVE = 2;

  function laneOf(x) { return x < 50 ? 0 : 1; }

  function threats(state, side) {
    var enemy = E.enemyOf(side);
    var out = [{ power: 0, units: [], byCard: {} }, { power: 0, units: [], byCard: {} }];
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.side !== enemy || u.hp <= 0) continue;
      var home = side === 1 ? u.y > E.RIVER_BOTTOM : u.y < E.RIVER_TOP;
      if (!home) continue;
      var lane = laneOf(u.x);
      var nearBase = side === 1 ? (u.y - E.RIVER_BOTTOM) / 80 : (E.RIVER_TOP - u.y) / 80;
      var weight = 0.5 + Math.min(1, nearBase);
      out[lane].power += (u.hp / 400 + E.CARDS[u.card].dmg / 60) * weight;
      out[lane].units.push(u);
      out[lane].byCard[u.card] = (out[lane].byCard[u.card] || 0) + 1;
    }
    return out;
  }

  function counterScore(card, byCard) {
    var score = 0;
    for (var enemy in byCard) {
      if (!Object.prototype.hasOwnProperty.call(byCard, enemy)) continue;
      var m = E.COUNTERS[card] && E.COUNTERS[card][enemy];
      if (m !== undefined) score += m * byCard[enemy];
    }
    return score;
  }

  function ownTowerY(side) { return side === 1 ? 128 : 44; }
  function kingY(side) { return side === 1 ? 150 : 22; }

  /* Where to put a defender so it meets the push before the tower does. */
  function defendPoint(state, side, lane, enemyUnits) {
    var bx = E.BRIDGES[lane];
    var ty = ownTowerY(side);
    var deepest = ty;
    for (var i = 0; i < enemyUnits.length; i++) {
      var u = enemyUnits[i];
      if (side === 1 ? u.y > deepest : u.y < deepest) deepest = u.y;
    }
    var between = side === 1 ? Math.min(ty - 6, deepest + 8) : Math.max(ty + 6, deepest - 8);
    return { x: E.clamp(bx + (side === 1 ? 0 : 0), 6, 94), y: E.clamp(between, 8, 164) };
  }

  function attackPoint(state, side, lane) {
    var bx = E.BRIDGES[lane];
    var y = side === 1 ? E.RIVER_BOTTOM + 8 : E.RIVER_TOP - 8;
    return { x: bx, y: y };
  }

  function chooseDeployment(state, side) {
    if (state.over) return null;
    var elixir = state.elixir[E.sideIndex(side)];
    var th = threats(state, side);
    var cards = Object.keys(E.CARDS);

    var lane = th[0].power >= th[1].power ? 0 : 1;
    var biggest = Math.max(th[0].power, th[1].power);

    if (biggest > 0.6) {
      var best = null;
      for (var i = 0; i < cards.length; i++) {
        var id = cards[i];
        if (E.CARDS[id].cost > elixir) continue;
        var score = counterScore(id, th[lane].byCard) * 10 + E.CARDS[id].hp / 300 + E.CARDS[id].dmg / 60;
        if (!best || score > best.score) best = { card: id, score: score };
      }
      if (best && (elixir - E.CARDS[best.card].cost >= RESERVE || biggest > 2.5)) {
        var pt = defendPoint(state, side, lane, th[lane].units);
        return {
          card: best.card, x: pt.x, y: pt.y, score: best.score,
          reason: "defending lane " + (lane + 1) + " against " + describe(th[lane].byCard)
        };
      }
      return null;
    }

    /* support an existing push */
    var pushLane = -1;
    for (var k = 0; k < state.units.length; k++) {
      var su = state.units[k];
      if (su.side !== side) continue;
      var enemyHalf = side === 1 ? su.y < E.RIVER_TOP : su.y > E.RIVER_BOTTOM;
      if (enemyHalf) { pushLane = laneOf(su.x); break; }
    }
    if (pushLane >= 0 && elixir >= 4) {
      var follow = elixir >= 5 ? "bulwark" : (elixir >= 3 ? "warden" : "trio");
      if (E.CARDS[follow].cost <= elixir) {
        var ap = attackPoint(state, side, pushLane);
        return { card: follow, x: ap.x, y: ap.y, score: E.CARDS[follow].cost,
                 reason: "supporting the push in lane " + (pushLane + 1) };
      }
    }

    if (elixir < 7) return null;
    var mine = [0, 0];
    for (var m = 0; m < state.units.length; m++) {
      if (state.units[m].side === side) mine[laneOf(state.units[m].x)]++;
    }
    var targetLane = mine[0] <= mine[1] ? 0 : 1;
    var order = ["colossus", "bulwark", "ram", "warden", "slinger"];
    for (var j = 0; j < order.length; j++) {
      if (E.CARDS[order[j]].cost <= elixir) {
        var p = attackPoint(state, side, targetLane);
        return { card: order[j], x: p.x, y: p.y, score: E.CARDS[order[j]].cost,
                 reason: "pushing lane " + (targetLane + 1) + " with elixir to spare" };
      }
    }
    return null;
  }

  function describe(byCard) {
    var parts = [];
    for (var k in byCard) if (Object.prototype.hasOwnProperty.call(byCard, k)) parts.push(E.CARDS[k].name);
    return parts.join(" and ") || "units";
  }

  function createPolicy(side, options) {
    var opts = options || {};
    var every = opts.every || DECIDE_EVERY;
    var clock = 0;
    return {
      side: side, log: [], last: null,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < every) return;
        clock = 0;
        var move = chooseDeployment(state, side);
        this.last = move;
        if (move && E.deploy(state, side, move.card, move.x, move.y)) {
          this.log.push({ t: state.time, card: move.card, x: move.x, y: move.y, reason: move.reason });
        }
      }
    };
  }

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
        var cards = Object.keys(E.CARDS).filter(function (id) { return E.CARDS[id].cost <= state.elixir[E.sideIndex(side)]; });
        if (!cards.length) return;
        var card = cards[Math.floor(rnd() * cards.length)];
        var x = 8 + rnd() * 84;
        var y = side === 1 ? E.RIVER_BOTTOM + 4 + rnd() * 40 : E.RIVER_TOP - 4 - rnd() * 40;
        if (E.deploy(state, side, card, x, y)) this.log.push({ t: state.time, card: card, x: x, y: y, reason: "random" });
      }
    };
  }

  function createGreedyPolicy(side) {
    var clock = 0;
    return {
      side: side, log: [], last: null,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < DECIDE_EVERY) return;
        clock = 0;
        var ids = Object.keys(E.CARDS).sort(function (a, b) { return E.CARDS[a].cost - E.CARDS[b].cost; });
        for (var i = 0; i < ids.length; i++) {
          if (E.CARDS[ids[i]].cost <= state.elixir[E.sideIndex(side)]) {
            var lane = i % 2;
            var x = E.BRIDGES[lane];
            var y = side === 1 ? E.RIVER_BOTTOM + 6 : E.RIVER_TOP - 6;
            if (E.deploy(state, side, ids[i], x, y)) this.log.push({ t: state.time, card: ids[i], x: x, y: y, reason: "cheapest" });
            return;
          }
        }
      }
    };
  }

  var api = {
    chooseDeployment: chooseDeployment, threats: threats, counterScore: counterScore,
    createPolicy: createPolicy, createRandomPolicy: createRandomPolicy,
    createGreedyPolicy: createGreedyPolicy, DECIDE_EVERY: DECIDE_EVERY
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BoodysAI = api;
})(this);
