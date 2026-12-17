const assert = require("assert");
const E = require("../src/engine.js");

// six towers, symmetric
const m = E.createMatch();
assert.strictEqual(m.towers.length, 6);
assert.strictEqual(m.crowns[0], 0);
assert.strictEqual(m.elixir[0], E.ELIXIR_START);

// king cannot be targeted while both princess towers stand
assert.strictEqual(E.kingLocked(m, 2), true);

// deploy zones: own half yes, river no, enemy half no
assert.strictEqual(E.canDeployAt(m, 1, 30, 140), true);
assert.strictEqual(E.canDeployAt(m, 1, 30, 86), false);
assert.strictEqual(E.canDeployAt(m, 1, 30, 40), false);
assert.strictEqual(E.canDeployAt(m, 2, 30, 40), true);

// deploying spends elixir and respects the cost
m.elixir[0] = 3;
assert.strictEqual(E.deploy(m, 1, "bulwark", 30, 140), false, "5 elixir card on 3 elixir");
assert.strictEqual(E.deploy(m, 1, "trio", 30, 140), true);
assert.strictEqual(m.elixir[0], 1);
assert.strictEqual(m.units.length, 3, "trio deploys three units");

// waypoint sends a unit to a bridge when the river is between it and the target
const u = { x: 50, y: 150 };
const wp = E.waypoint(u, 50, 40);
assert.ok(Math.abs(wp.x - 26) < 0.001 || Math.abs(wp.x - 74) < 0.001, "should head for a bridge");

// a strong push takes a princess tower and awards a crown
const push = E.createMatch();
push.elixir[0] = 10;
E.deploy(push, 1, "colossus", 26, 100);
E.deploy(push, 1, "bulwark", 26, 105);
E.run(push, 60);
assert.ok(push.crowns[0] >= 1, "should have at least one crown, got " + push.crowns[0]);

// elixir runs at the documented rates and never passes the cap
const e = E.createMatch();
E.run(e, 130);
assert.ok(e.elixir[0] <= E.ELIXIR_MAX + 1e-9);
assert.ok(e.time >= 129.9);

// overtime starts when regulation ends level
const draw = E.createMatch({ regulation: 20, overtime: 10 });
E.run(draw, 19);
assert.strictEqual(draw.phase, "regulation");
E.step(draw, 1.1);
assert.strictEqual(draw.phase, "overtime");
assert.strictEqual(draw.over, false);

console.log("engine tests passed");
