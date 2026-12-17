/* The opponent: a utility policy that reads the board, places units, and says why.
   Three difficulties share one brain; the difficulty only changes how sharply it
   uses it, never whether it explains itself. */
(function (root) {
  "use strict";

  var E = (typeof require === "function" && typeof module !== "undefined")
    ? require("./engine.js")
    : root.Boodys;

  /* easy   - slow to react, keeps elixir back, ignores match-ups, makes mistakes.
     normal - reacts on time, uses the counter table loosely, saves a little.
     hard   - fast, exact match-ups, spends down to the last drop. */
  var DIFFICULTIES = {
    easy: {
      key: "easy", label: "Easy", blurb: "slow to answer, wastes elixir, makes mistakes",
      every: 2.6, grace: 8, reserve: 5, panicAt: 7, defendAt: 1.0, counters: 0,
      mistake: 0.6, attackAt: 7, supportAt: 10, sloppy: 18
    },
    normal: {
      key: "normal", label: "Normal", blurb: "answers your pushes, punishes a bad drop",
      every: 1.4, grace: 0, reserve: 4.5, panicAt: 4.5, defendAt: 1.0, counters: 0.3,
      mistake: 0.5, attackAt: 8.5, supportAt: 9, sloppy: 13
    },
    hard: {
      key: "hard", label: "Hard", blurb: "reads every match-up and spends everything",
      every: 0.8, grace: 0, reserve: 2.5, panicAt: 3, defendAt: 0.5, counters: 0.8,
      mistake: 0.1, attackAt: 6.5, supportAt: 5, sloppy: 4
    }
  };
  var DEFAULT_DIFFICULTY = "easy";

  function profile(name) {
    if (name && typeof name === "object") {
      var base = DIFFICULTIES[name.key] || DIFFICULTIES[DEFAULT_DIFFICULTY];
      var out = {};
      for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
      for (var j in name) if (Object.prototype.hasOwnProperty.call(name, j)) out[j] = name[j];
      return out;
    }
    return DIFFICULTIES[name] || DIFFICULTIES[DEFAULT_DIFFICULTY];
  }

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
    return { x: E.clamp(bx, 6, 94), y: E.clamp(between, 8, 164) };
  }

  function attackPoint(state, side, lane) {
    var bx = E.BRIDGES[lane];
    var y = side === 1 ? E.RIVER_BOTTOM + 8 : E.RIVER_TOP - 8;
    return { x: bx, y: y };
  }

  function describe(byCard) {
    var parts = [];
    for (var k in byCard) if (Object.prototype.hasOwnProperty.call(byCard, k)) parts.push(E.CARDS[k].name);
    return parts.join(" and ") || "units";
  }

  function affordable(state, side, budget) {
    var out = [];
    for (var id in E.CARDS) {
      if (!Object.prototype.hasOwnProperty.call(E.CARDS, id)) continue;
      if (E.CARDS[id].cost <= budget) out.push(id);
    }
    return out;
  }

  /* The move carries its reason too, so callers that only want the move still get it. */
  function answer(move, reason) {
    if (move) move.reason = reason;
    return { move: move, reason: reason };
  }

  function jitter(rnd, amount) {
    return (rnd() * 2 - 1) * amount;
  }

  /* The one brain. Returns { move, reason }. reason is always set, so the panel
     can show what the opponent is thinking even on the turns it does nothing. */
  function choose(state, side, prof, rnd) {
    var p = prof || DIFFICULTIES.normal;
    var rand = rnd || Math.random;
    if (state.over) return { move: null, reason: "the match is over" };

    var idx = E.sideIndex(side);
    var elixir = state.elixir[idx];
    var th = threats(state, side);
    var biggest = Math.max(th[0].power, th[1].power);
    var lane = th[0].power >= th[1].power ? 0 : 1;

    if (state.time < p.grace) {
      return { move: null, reason: "watching you for a moment before I answer" };
    }

    /* --- defend --- */
    if (biggest > p.defendAt) {
      var panic = biggest > p.panicAt;
      var budget = panic ? elixir : elixir - p.reserve;
      var pool = affordable(state, side, budget);
      if (!pool.length) {
        return { move: null, reason: "your push in lane " + (lane + 1) + " - I only have " + Math.floor(elixir) + " elixir" };
      }
      var best = null;
      for (var i = 0; i < pool.length; i++) {
        var id = pool[i];
        var score = counterScore(id, th[lane].byCard) * 10 * p.counters +
          E.CARDS[id].hp / 300 + E.CARDS[id].dmg / 60;
        if (!best || score > best.score) best = { card: id, score: score };
      }
      if (rand() < p.mistake) {
        best = { card: pool[Math.floor(rand() * pool.length)], score: 0 };
      }
      var laneToUse = (rand() < p.mistake * 0.4) ? 1 - lane : lane;
      var pt = defendPoint(state, side, laneToUse, th[lane].units);
      pt.x = E.clamp(pt.x + jitter(rand, p.sloppy), 6, 94);
      pt.y = E.clamp(pt.y + jitter(rand, p.sloppy * 0.6), 8, 164);
      return answer(
        { card: best.card, x: pt.x, y: pt.y },
        "answering " + describe(th[lane].byCard) + " in lane " + (laneToUse + 1) + " with " + E.CARDS[best.card].name
      );
    }

    /* --- support a push already crossing --- */
    var pushLane = -1;
    for (var k = 0; k < state.units.length; k++) {
      var su = state.units[k];
      if (su.side !== side) continue;
      var enemyHalf = side === 1 ? su.y < E.RIVER_TOP : su.y > E.RIVER_BOTTOM;
      if (enemyHalf) { pushLane = laneOf(su.x); break; }
    }
    if (pushLane >= 0 && elixir >= p.supportAt) {
      var follow = elixir >= 5 ? "bulwark" : (elixir >= 3 ? "warden" : "trio");
      if (E.CARDS[follow].cost <= elixir) {
        var ap = attackPoint(state, side, pushLane);
        ap.x = E.clamp(ap.x + jitter(rand, p.sloppy), 6, 94);
        return answer({ card: follow, x: ap.x, y: ap.y },
          "following up my push in lane " + (pushLane + 1) + " with " + E.CARDS[follow].name);
      }
    }

    /* --- start a push --- */
    if (elixir < p.attackAt) {
      var want = Math.ceil(p.attackAt);
      return { move: null, reason: "saving elixir - " + Math.floor(elixir) + " of " + want + " before I push" };
    }
    var mine = [0, 0];
    for (var m = 0; m < state.units.length; m++) {
      if (state.units[m].side === side) mine[laneOf(state.units[m].x)]++;
    }
    var targetLane = mine[0] <= mine[1] ? 0 : 1;
    if (rand() < p.mistake * 0.5) targetLane = 1 - targetLane;
    var order = ["colossus", "bulwark", "ram", "warden", "slinger", "boody", "longbow", "trio", "sparks"];
    for (var j = 0; j < order.length; j++) {
      if (E.CARDS[order[j]].cost <= elixir) {
        var point = attackPoint(state, side, targetLane);
        point.x = E.clamp(point.x + jitter(rand, p.sloppy), 6, 94);
        point.y = E.clamp(point.y + jitter(rand, p.sloppy * 0.5), 8, 164);
        return answer({ card: order[j], x: point.x, y: point.y },
          "pushing lane " + (targetLane + 1) + " with " + E.CARDS[order[j]].name);
      }
    }
    return { move: null, reason: "nothing worth playing yet" };
  }

  /* Back-compatible helper: the best move only, or null. No deliberate mistakes,
     so a caller that asks "what is the right play here" always gets the right play. */
  function chooseDeployment(state, side, prof) {
    var p = profile(prof || "normal");
    if (!prof) {
      var clean = {};
      for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) clean[k] = p[k];
      clean.mistake = 0;
      p = clean;
    }
    return choose(state, side, p, Math.random).move;
  }

  function lcg(seed) {
    var s = seed || 7;
    return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  }

  function createPolicy(side, difficulty, seed) {
    var p = profile(difficulty);
    var rnd = lcg(seed || (side * 977 + 31));
    var clock = 0;
    return {
      side: side, log: [], last: null, thought: "watching the field", difficulty: p.key, profile: p,
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < p.every) return;
        clock = 0;
        var res = choose(state, side, p, rnd);
        this.thought = res.reason;
        this.last = res.move;
        if (res.move && E.deploy(state, side, res.move.card, res.move.x, res.move.y)) {
          this.log.push({ t: state.time, card: res.move.card, x: res.move.x, y: res.move.y, reason: res.reason });
        }
      }
    };
  }

  function createRandomPolicy(side, seed) {
    var rnd = lcg(seed || 7);
    var clock = 0;
    return {
      side: side, log: [], last: null, thought: "playing at random",
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < DIFFICULTIES.normal.every) return;
        clock = 0;
        var cards = affordable(state, side, state.elixir[E.sideIndex(side)]);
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
      side: side, log: [], last: null, thought: "cheapest card I can afford",
      decide: function (state, who, dt) {
        if (who !== side) return;
        clock += dt;
        if (clock < DIFFICULTIES.normal.every) return;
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
    choose: choose, chooseDeployment: chooseDeployment, threats: threats, counterScore: counterScore,
    createPolicy: createPolicy, createRandomPolicy: createRandomPolicy, createGreedyPolicy: createGreedyPolicy,
    DIFFICULTIES: DIFFICULTIES, DEFAULT_DIFFICULTY: DEFAULT_DIFFICULTY, profile: profile,
    DECIDE_EVERY: DIFFICULTIES.normal.every
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BoodysAI = api;
})(this);
