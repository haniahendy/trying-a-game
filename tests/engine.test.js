const assert = require("assert");
const E = require("../src/engine.js");

// a fresh match is symmetric
const m = E.createMatch();
assert.strictEqual(m.base[0].hp, E.BASE_HP);
assert.strictEqual(m.base[1].hp, E.BASE_HP);
assert.strictEqual(m.elixir[0], m.elixir[1]);

// deploying spends elixir and places the right number of units
const st = E.createMatch();
assert.strictEqual(E.deploy(st, 1, "goblins", 0), true);
assert.strictEqual(st.units.length, E.CARDS.goblins.count);
assert.strictEqual(st.elixir[0], E.ELIXIR_MAX / 2 - 2);

// cannot deploy without elixir
st.elixir[0] = 1;
assert.strictEqual(E.deploy(st, 1, "giant", 1), false);

// a giant alone reaches the enemy tower and damages it
const solo = E.createMatch();
solo.elixir[0] = 10;
E.deploy(solo, 1, "giant", 0);
E.run(solo, 40, null, 1 / 30);
assert.ok(solo.base[1].hp < E.BASE_HP, "tower should take damage");

// the tower shoots back: a lone goblin never finishes the tower alone
const chip = E.createMatch();
chip.elixir[0] = 10;
E.deploy(chip, 1, "goblins", 0);
E.run(chip, 30, null, 1 / 30);
assert.strictEqual(chip.units.length, 0);

// matches end inside the clock
const timed = E.createMatch();
E.run(timed, E.MATCH_SECONDS + 5, null, 1 / 30);
assert.strictEqual(timed.over, true);

// elixir never exceeds the cap
const cap = E.createMatch();
E.run(cap, 20, null, 1 / 30);
assert.ok(cap.elixir[0] <= E.ELIXIR_MAX + 1e-9);
console.log("engine tests passed");
