/* Lane battle simulation. Pure logic: no canvas, no timers, no randomness. */
(function (root) {
  "use strict";

  var W = 100, H = 100;               // arena units
  var LANES = [28, 72];               // lane centre lines
  var BASE_HP = 1000;
  var MATCH_SECONDS = 90;
  var ELIXIR_MAX = 10;
  var ELIXIR_PER_SECOND = 1 / 2.0;
  var DOUBLE_ELIXIR_AFTER = 60;   // elixir flows twice as fast for the last stretch
  var SPAWN_Y = [86, 14];             // side 1 spawns low, side 2 high
  var BASE_Y = [94, 6];
  var BASE_RANGE = 24, BASE_DMG = 28, BASE_CD = 1.2;

  var CARDS = {
    knight:  { name: "Knight",  cost: 3, hp: 400, dmg: 60, range: 6,  speed: 10, cd: 1.0, count: 1 },
    archer:  { name: "Archer",  cost: 3, hp: 140, dmg: 35, range: 24, speed: 10, cd: 0.8, count: 1 },
    giant:   { name: "Giant",   cost: 5, hp: 800, dmg: 110, range: 6, speed: 6.5, cd: 1.5, count: 1 },
    goblins: { name: "Goblins", cost: 2, hp: 75,  dmg: 18, range: 5,  speed: 13, cd: 0.65, count: 3 }
  };

  /* How well `card` answers `enemyCard`. Used by the opponent's policy. */
  var COUNTERS = {
    knight:  { goblins: 2, archer: 2, knight: 1, giant: 0 },
    archer:  { giant: 2, knight: 0, goblins: 1, archer: 1 },
    giant:   { archer: 2, knight: 1, goblins: 1, giant: 1 },
    goblins: { knight: 2, giant: 1, archer: 2, goblins: 1 }
  };

  function createMatch(options) {
    var o = options || {};
    return {
      time: 0,
      over: false,
      winner: 0,
      units: [],
      elixir: [ELIXIR_MAX / 2, ELIXIR_MAX / 2],
      base: [{ hp: BASE_HP, max: BASE_HP, cd: 0 }, { hp: BASE_HP, max: BASE_HP, cd: 0 }],
      nextId: 1,
      seconds: o.seconds || MATCH_SECONDS
    };
  }

  function sideIndex(side) { return side === 1 ? 0 : 1; }
  function enemyOf(side) { return side === 1 ? 2 : 1; }

  function canDeploy(state, side, cardId) {
    var card = CARDS[cardId];
    return !!card && !state.over && state.elixir[sideIndex(side)] >= card.cost;
  }

  function deploy(state, side, cardId, lane) {
    if (!canDeploy(state, side, cardId)) return false;
    var card = CARDS[cardId];
    state.elixir[sideIndex(side)] -= card.cost;
    var laneX = LANES[lane] === undefined ? LANES[0] : LANES[lane];
    for (var i = 0; i < card.count; i++) {
      var spread = card.count > 1 ? (i - (card.count - 1) / 2) * 5 : 0;
      state.units.push({
        id: state.nextId++,
        side: side,
        card: cardId,
        x: laneX + spread,
        y: SPAWN_Y[sideIndex(side)],
        hp: card.hp,
        maxHp: card.hp,
        cd: 0
      });
    }
    return true;
  }

  function distance(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function step(state, dt) {
    if (state.over) return state;
    state.time += dt;

    var rate = ELIXIR_PER_SECOND * (state.time > DOUBLE_ELIXIR_AFTER ? 2 : 1);
    for (var s = 0; s < 2; s++) {
      state.elixir[s] = Math.min(ELIXIR_MAX, state.elixir[s] + rate * dt);
    }

    /* Every hit this frame is collected first and applied together, so the
       order units appear in the list cannot decide who strikes first. */
    var hits = [];

    for (var b = 0; b < 2; b++) {
      var tower = state.base[b];
      tower.cd = Math.max(0, tower.cd - dt);
      if (tower.hp <= 0) continue;
      var bestUnit = null, bestD = 1e9;
      for (var q = 0; q < state.units.length; q++) {
        var en = state.units[q];
        if (en.hp <= 0 || en.side === (b === 0 ? 1 : 2)) continue;
        var dd = Math.hypot(en.x - W / 2, en.y - BASE_Y[b]);
        if (dd < bestD) { bestD = dd; bestUnit = en; }
      }
      if (bestUnit && bestD <= BASE_RANGE && tower.cd === 0) {
        hits.push({ unit: bestUnit, dmg: BASE_DMG });
        tower.cd = BASE_CD;
      }
    }

    var units = state.units;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.hp <= 0) continue;
      var card = CARDS[u.card];
      u.cd = Math.max(0, u.cd - dt);

      var target = null, best = 1e9;
      for (var j = 0; j < units.length; j++) {
        var v = units[j];
        if (v.hp <= 0 || v.side === u.side) continue;
        var d = distance(u, v);
        if (d < best && d <= card.range + 12) { best = d; target = v; }
      }

      if (target && best <= card.range) {
        if (u.cd === 0) { hits.push({ unit: target, dmg: card.dmg }); u.cd = card.cd; }
        continue;
      }
      if (target) {
        var dx = target.x - u.x, dy = target.y - u.y, len = Math.max(0.001, Math.hypot(dx, dy));
        u.x += (dx / len) * card.speed * dt;
        u.y += (dy / len) * card.speed * dt;
        continue;
      }

      var enemySide = enemyOf(u.side);
      var baseY = BASE_Y[sideIndex(enemySide)];
      var dir = baseY > u.y ? 1 : -1;
      if (Math.abs(baseY - u.y) <= card.range) {
        if (u.cd === 0) { hits.push({ base: sideIndex(enemySide), dmg: card.dmg }); u.cd = card.cd; }
      } else {
        u.y += dir * card.speed * dt;
        var laneX = LANES[u.x < 50 ? 0 : 1];
        u.x += Math.max(-1, Math.min(1, laneX - u.x)) * card.speed * dt * 0.4;
      }
    }

    for (var h = 0; h < hits.length; h++) {
      var hit = hits[h];
      if (hit.unit) hit.unit.hp -= hit.dmg;
      else state.base[hit.base].hp -= hit.dmg;
    }

    state.units = units.filter(function (u) { return u.hp > 0; });

    for (var k = 0; k < 2; k++) {
      if (state.base[k].hp <= 0) {
        state.base[k].hp = 0;
        state.over = true;
        state.winner = k === 0 ? 2 : 1;
      }
    }
    if (!state.over && state.time >= state.seconds) {
      state.over = true;
      var a = state.base[0].hp, c = state.base[1].hp;
      state.winner = a === c ? 0 : (a > c ? 1 : 2);
    }
    return state;
  }

  /* Advance in fixed steps so every run of the same decisions is identical. */
  function run(state, seconds, policies, stepSize) {
    var dt = stepSize || 1 / 30;
    var left = seconds;
    while (left > 0 && !state.over) {
      if (policies) {
        for (var i = 0; i < policies.length; i++) {
          var p = policies[i];
          if (p && p.decide) p.decide(state, i + 1, dt);
        }
      }
      step(state, dt);
      left -= dt;
    }
    return state;
  }

  var api = {
    W: W, H: H, LANES: LANES, BASE_HP: BASE_HP, BASE_RANGE: BASE_RANGE, BASE_DMG: BASE_DMG, BASE_CD: BASE_CD, MATCH_SECONDS: MATCH_SECONDS,
    ELIXIR_MAX: ELIXIR_MAX, ELIXIR_PER_SECOND: ELIXIR_PER_SECOND, DOUBLE_ELIXIR_AFTER: DOUBLE_ELIXIR_AFTER,
    CARDS: CARDS, COUNTERS: COUNTERS, SPAWN_Y: SPAWN_Y, BASE_Y: BASE_Y,
    createMatch: createMatch, deploy: deploy, canDeploy: canDeploy, step: step, run: run,
    enemyOf: enemyOf, sideIndex: sideIndex, distance: distance
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LaneRush = api;
})(this);
