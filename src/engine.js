/* Arena battle rules: towers, bridges, units, elixir, crowns, overtime.
   Pure logic. No canvas, no timers, no randomness. */
(function (root) {
  "use strict";

  var W = 100, H = 172;
  var RIVER_TOP = 80, RIVER_BOTTOM = 92;
  var BRIDGES = [26, 74];
  var REGULATION = 180, OVERTIME = 120;
  var ELIXIR_MAX = 10, ELIXIR_START = 5;
  var TICK = 1 / 30;

  var TOWER = {
    princess: { hp: 3052, dmg: 90, range: 26, cd: 0.8 },
    king: { hp: 4824, dmg: 110, range: 28, cd: 1.0 }
  };

  /* Every card is original: name, cost, health, damage, attack speed, range, speed. */
  var CARDS = {
    boody: { name: "Boody", cost: 5, hp: 3000, dmg: 200, cd: 1.4, range: 5, speed: 7, count: 1, kind: "ground", hero: true },
    bulwark: { name: "Bulwark", cost: 5, hp: 2600, dmg: 180, cd: 1.5, range: 5, speed: 8, count: 1, kind: "ground" },
    slinger: { name: "Slinger", cost: 3, hp: 620, dmg: 90, cd: 1.1, range: 24, speed: 9, count: 1, kind: "ranged" },
    trio: { name: "Trio", cost: 2, hp: 240, dmg: 60, cd: 0.8, range: 5, speed: 14, count: 3, kind: "ground" },
    ram: { name: "Ram", cost: 4, hp: 1200, dmg: 220, cd: 1.6, range: 5, speed: 12, count: 1, kind: "building" },
    warden: { name: "Warden", cost: 3, hp: 1500, dmg: 140, cd: 1.2, range: 5, speed: 9, count: 1, kind: "ground" },
    longbow: { name: "Longbow", cost: 4, hp: 520, dmg: 140, cd: 1.3, range: 32, speed: 8, count: 1, kind: "ranged" },
    sparks: { name: "Sparks", cost: 2, hp: 90, dmg: 45, cd: 0.7, range: 12, speed: 16, count: 3, kind: "ranged" },
    colossus: { name: "Colossus", cost: 6, hp: 3800, dmg: 260, cd: 1.8, range: 6, speed: 6, count: 1, kind: "ground" }
  };

  var DECK = ["boody", "bulwark", "slinger", "trio", "warden", "longbow", "sparks", "colossus"];

  /* How well each card answers each other card, for the opponent's policy. */
  var COUNTERS = {
    boody: { trio: 2, sparks: 2, slinger: 1, longbow: 1, warden: 1, ram: 1, bulwark: 1, colossus: 0, boody: 0 },
    bulwark: { trio: 2, sparks: 2, slinger: 1, longbow: 1, warden: 1, ram: 1, bulwark: 0, colossus: 0, boody: 0 },
    slinger: { bulwark: 1, warden: 1, ram: 1, colossus: 1, trio: 1, sparks: 2, slinger: 1, longbow: 0, boody: 1 },
    trio: { longbow: 2, slinger: 2, sparks: 2, warden: 1, bulwark: 0, ram: 1, trio: 1, colossus: 0, boody: 1 },
    ram: { bulwark: 0, warden: 1, slinger: 1, longbow: 1, trio: 1, sparks: 1, colossus: 0, ram: 0, boody: 0 },
    warden: { trio: 2, sparks: 2, slinger: 1, longbow: 1, ram: 1, warden: 1, bulwark: 0, colossus: 0, boody: 0 },
    longbow: { bulwark: 1, warden: 1, colossus: 1, ram: 1, slinger: 1, longbow: 1, trio: 0, sparks: 0, boody: 1 },
    sparks: { bulwark: 0, warden: 1, ram: 1, colossus: 0, slinger: 1, longbow: 1, trio: 0, sparks: 1, boody: 0 },
    colossus: { slinger: 1, longbow: 1, trio: 1, sparks: 1, warden: 1, ram: 1, bulwark: 1, colossus: 0, boody: 1 }
  };

  function createMatch(options) {
    var o = options || {};
    return {
      time: 0,
      phase: "regulation",
      over: false,
      winner: 0,
      crowns: [0, 0],
      units: [],
      projectiles: [],
      elixir: [ELIXIR_START, ELIXIR_START],
      towers: makeTowers(),
      nextId: 1,
      regulation: o.regulation || REGULATION,
      overtime: o.overtime || OVERTIME
    };
  }

  function makeTowers() {
    var t = [];
    /* side 1 sits at the bottom, side 2 at the top */
    t.push(tower(1, "princess", BRIDGES[0], 128));
    t.push(tower(1, "princess", BRIDGES[1], 128));
    t.push(tower(1, "king", 50, 150));
    t.push(tower(2, "princess", BRIDGES[0], 44));
    t.push(tower(2, "princess", BRIDGES[1], 44));
    t.push(tower(2, "king", 50, 22));
    return t;
  }

  function tower(side, kind, x, y) {
    var base = TOWER[kind];
    return {
      id: kind + "-" + side + "-" + x,
      side: side, kind: kind, x: x, y: y,
      hp: base.hp, max: base.hp, cd: 0,
      range: base.range, dmg: base.dmg, attackCd: base.cd,
      alive: true, active: kind === "princess"
    };
  }

  function sideIndex(side) { return side === 1 ? 0 : 1; }
  function enemyOf(side) { return side === 1 ? 2 : 1; }
  function inRiver(y) { return y > RIVER_TOP && y < RIVER_BOTTOM; }

  function towerById(state, id) {
    for (var i = 0; i < state.towers.length; i++) if (state.towers[i].id === id) return state.towers[i];
    return null;
  }

  function aliveTowers(state, side) {
    return state.towers.filter(function (t) { return t.side === side && t.alive; });
  }

  /* Deploy zones: your half, plus the enemy half of a lane once its princess tower there is down. */
  function canDeployAt(state, side, x, y) {
    if (x < 4 || x > W - 4 || y < 4 || y > H - 4) return false;
    if (inRiver(y)) return false;
    var ownHalf = side === 1 ? y > RIVER_BOTTOM : y < RIVER_TOP;
    if (ownHalf) return true;
    var lane = x < 50 ? 0 : 1;
    var enemyPrincess = state.towers.filter(function (t) {
      return t.side === enemyOf(side) && t.kind === "princess" && Math.round(t.x) === BRIDGES[lane];
    })[0];
    if (!enemyPrincess || enemyPrincess.alive) return false;
    /* the opened lane allows the strip behind that princess tower */
    return side === 1 ? (y > 30 && y < RIVER_TOP) : (y > RIVER_BOTTOM && y < H - 30);
  }

  function deploy(state, side, cardId, x, y) {
    var card = CARDS[cardId];
    if (!card || state.over) return false;
    if (state.elixir[sideIndex(side)] < card.cost) return false;
    if (!canDeployAt(state, side, x, y)) return false;
    state.elixir[sideIndex(side)] -= card.cost;
    for (var i = 0; i < card.count; i++) {
      var spread = card.count > 1 ? (i - (card.count - 1) / 2) * 4 : 0;
      state.units.push({
        id: state.nextId++,
        side: side, card: cardId,
        x: clamp(x + spread, 3, W - 3), y: y,
        hp: card.hp, maxHp: card.hp, cd: 0,
        facing: side === 1 ? -1 : 1,
        spawnT: state.time, hitT: -9, attackT: -9, dying: 0
      });
    }
    return true;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /* The point a unit should walk at next: straight at the target unless the river is in the way. */
  function waypoint(u, tx, ty) {
    var crossing = (u.y < RIVER_TOP && ty > RIVER_BOTTOM) || (u.y > RIVER_BOTTOM && ty < RIVER_TOP);
    if (!crossing) return { x: tx, y: ty };
    var bridgeX = Math.abs(u.x - BRIDGES[0]) < Math.abs(u.x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1];
    var mouth = u.y < RIVER_TOP ? RIVER_TOP - 1 : RIVER_BOTTOM + 1;
    var farMouth = u.y < RIVER_TOP ? RIVER_BOTTOM + 1 : RIVER_TOP - 1;
    if (Math.abs(u.x - bridgeX) > 2 && (u.y < RIVER_TOP || u.y > RIVER_BOTTOM)) {
      return { x: bridgeX, y: mouth };
    }
    if (inRiver(u.y) || Math.abs(u.x - bridgeX) <= 2) {
      return { x: bridgeX, y: farMouth };
    }
    return { x: bridgeX, y: mouth };
  }

  function nearestTower(state, side, u) {
    var enemy = enemyOf(side);
    var list = aliveTowers(state, enemy);
    var best = null, bestD = 1e9;
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t.kind === "king" && kingLocked(state, enemy)) continue;
      var d = distance(u, t);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  /* The king cannot be targeted while both princess towers stand. */
  function kingLocked(state, side) {
    return aliveTowers(state, side).filter(function (t) { return t.kind === "princess"; }).length === 2;
  }

  function nearestUnit(state, side, u, radius) {
    var enemy = enemyOf(side);
    var best = null, bestD = 1e9;
    for (var i = 0; i < state.units.length; i++) {
      var v = state.units[i];
      if (v.side !== enemy || v.hp <= 0) continue;
      var d = distance(u, v);
      if (d < bestD && d <= radius) { bestD = d; best = v; }
    }
    return best;
  }

  function damageTower(state, t, dmg) {
    if (!t.alive) return;
    t.hp -= dmg;
    if (t.hp <= 0) {
      t.hp = 0;
      t.alive = false;
      /* the king wakes when a princess falls */
      var king = state.towers.filter(function (k) { return k.side === t.side && k.kind === "king"; })[0];
      if (king) king.active = true;
      awardCrown(state, enemyOf(t.side));
    } else if (t.kind === "king") {
      t.active = true;
    }
  }

  function awardCrown(state, side) {
    var idx = sideIndex(side);
    state.crowns[idx] = Math.min(3, state.crowns[idx] + 1);
    if (state.crowns[idx] >= 3) {
      state.over = true;
      state.winner = side;
    }
  }

  function step(state, dt) {
    if (state.over) return state;
    state.time += dt;

    var elapsed = state.time;
    var rate;
    if (elapsed < 120) rate = 1 / 2.8;
    else if (elapsed < 180) rate = 1 / 1.4;
    else if (elapsed < 240) rate = 1 / 1.4;
    else rate = 1 / 0.93;
    for (var s = 0; s < 2; s++) {
      state.elixir[s] = Math.min(ELIXIR_MAX, state.elixir[s] + rate * dt);
    }

    var hits = [];

    /* towers fire */
    for (var i = 0; i < state.towers.length; i++) {
      var t = state.towers[i];
      if (!t.alive) continue;
      t.cd = Math.max(0, t.cd - dt);
      if (!t.active) continue;
      var target = null, bestD = 1e9;
      for (var j = 0; j < state.units.length; j++) {
        var u = state.units[j];
        if (u.side === t.side || u.hp <= 0) continue;
        var d = distance(t, u);
        if (d < bestD && d <= t.range) { bestD = d; target = u; }
      }
      if (target && t.cd === 0) {
        t.cd = t.attackCd;
        hits.push({ unit: target, dmg: t.dmg, from: t });
        state.projectiles.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0, dur: 0.18, side: t.side });
      }
    }

    /* units act */
    for (var k = 0; k < state.units.length; k++) {
      var unit = state.units[k];
      if (unit.hp <= 0) continue;
      var card = CARDS[unit.card];
      unit.cd = Math.max(0, unit.cd - dt);

      var targetUnit = card.kind === "building" ? null : nearestUnit(state, unit.side, unit, card.range + 10);
      var targetTower = null;
      if (targetUnit && distance(unit, targetUnit) <= card.range) {
        if (unit.cd === 0) { hits.push({ unit: targetUnit, dmg: card.dmg }); unit.cd = card.cd; unit.attackT = state.time; }
        continue;
      }
      if (targetUnit) {
        var wp = waypoint(unit, targetUnit.x, targetUnit.y);
        moveToward(unit, wp, card.speed, dt);
        continue;
      }

      targetTower = nearestTower(state, unit.side, unit);
      if (!targetTower) continue;
      var near = distance(unit, targetTower);
      if (near <= card.range) {
        if (unit.cd === 0) {
          hits.push({ tower: targetTower, dmg: card.dmg });
          unit.cd = card.cd;
          unit.attackT = state.time;
        }
        continue;
      }
      var wp2 = waypoint(unit, targetTower.x, targetTower.y);
      moveToward(unit, wp2, card.speed, dt);
    }

    for (var h = 0; h < hits.length; h++) {
      var hit = hits[h];
      if (hit.unit) { hit.unit.hp -= hit.dmg; hit.unit.hitT = state.time; }
      else if (hit.tower) damageTower(state, hit.tower, hit.dmg);
    }

    state.units = state.units.filter(function (u) { return u.hp > 0; });

    for (var p = state.projectiles.length - 1; p >= 0; p--) {
      var pr = state.projectiles[p];
      pr.t += dt;
      if (pr.t >= pr.dur) state.projectiles.splice(p, 1);
    }

    /* clock */
    if (!state.over) {
      if (state.phase === "regulation" && state.time >= state.regulation) {
        if (state.crowns[0] !== state.crowns[1]) {
          state.over = true;
          state.winner = state.crowns[0] > state.crowns[1] ? 1 : 2;
        } else {
          state.phase = "overtime";
          state.overtimeStart = state.time;
          /* overtime is sudden death: the next tower decides it */
        }
      } else if (state.phase === "overtime" && state.time >= state.regulation + state.overtime) {
        state.over = true;
        state.winner = 0;
      }
    }
    return state;
  }

  function moveToward(u, target, speed, dt) {
    var dx = target.x - u.x, dy = target.y - u.y;
    var len = Math.hypot(dx, dy) || 1;
    u.x += (dx / len) * speed * dt;
    u.y += (dy / len) * speed * dt;
    u.facing = dy < 0 ? -1 : 1;
  }

  function clock(state) {
    if (state.phase === "regulation") return Math.max(0, state.regulation - state.time);
    return Math.max(0, state.regulation + state.overtime - state.time);
  }

  function run(state, seconds, policies, dt) {
    var stepSize = dt || TICK;
    var left = seconds;
    while (left > 0 && !state.over) {
      if (policies) {
        for (var i = 0; i < policies.length; i++) {
          if (policies[i] && policies[i].decide) policies[i].decide(state, i + 1, stepSize);
        }
      }
      step(state, stepSize);
      left -= stepSize;
    }
    return state;
  }

  var api = {
    W: W, H: H, RIVER_TOP: RIVER_TOP, RIVER_BOTTOM: RIVER_BOTTOM, BRIDGES: BRIDGES,
    REGULATION: REGULATION, OVERTIME: OVERTIME, ELIXIR_MAX: ELIXIR_MAX, ELIXIR_START: ELIXIR_START,
    TOWER: TOWER, CARDS: CARDS, DECK: DECK, COUNTERS: COUNTERS, TICK: TICK,
    createMatch: createMatch, deploy: deploy, canDeployAt: canDeployAt, step: step, run: run,
    clock: clock, enemyOf: enemyOf, sideIndex: sideIndex, aliveTowers: aliveTowers,
    kingLocked: kingLocked, nearestTower: nearestTower, distance: distance, waypoint: waypoint,
    clamp: clamp, inRiver: inRiver
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Boodys = api;
})(this);
