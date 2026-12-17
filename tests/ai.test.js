const assert = require("assert");
const E = require("../src/engine.js");
const AI = require("../src/ai.js");

// it answers an incoming unit instead of pushing
let st = E.createMatch();
st.elixir[1] = 10;
st.units.push({ id: 99, side: 1, card: "knight", x: E.LANES[0], y: 40, hp: 400, maxHp: 400, cd: 0 });
let move = AI.chooseDeployment(st, 2);
assert.ok(move, "should deploy something");
assert.strictEqual(move.lane, 0, "should answer in the threatened lane");
assert.ok(/defen/.test(move.reason), "reason should say it is defending");

// it saves elixir when nothing is happening and it is poor
st = E.createMatch();
st.elixir[1] = 3;
assert.strictEqual(AI.chooseDeployment(st, 2), null);

// it pushes once it is rich
st = E.createMatch();
st.elixir[1] = 9;
move = AI.chooseDeployment(st, 2);
assert.ok(move && /pushing/.test(move.reason));

// counters: an archer is the preferred answer to a giant, a knight to goblins
assert.ok(AI.bestCounter("archer", { giant: 1 }) > AI.bestCounter("knight", { giant: 1 }));
assert.ok(AI.bestCounter("knight", { goblins: 1 }) > AI.bestCounter("giant", { goblins: 1 }));

// a full match with the policy ends and records its decisions
st = E.createMatch();
const policy = AI.createPolicy(2);
E.run(st, E.MATCH_SECONDS, [null, policy], 1 / 30);
assert.strictEqual(st.over, true);
assert.ok(policy.log.length > 0, "policy should have deployed at least once");
assert.ok(policy.log.every(d => d.reason && d.card && d.lane >= 0));

// the policy never deploys a card it cannot afford
st = E.createMatch();
st.elixir[1] = 0;
const p2 = AI.createPolicy(2);
E.run(st, 3, [null, p2], 1 / 30);
assert.ok(st.elixir[1] >= 0);
console.log("ai tests passed");
