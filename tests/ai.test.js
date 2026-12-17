const assert = require("assert");
const E = require("../src/engine.js");
const AI = require("../src/ai.js");

// answers a push in the lane it is coming down
let st = E.createMatch();
st.elixir[1] = 10;
st.units.push({ id: 900, side: 1, card: "warden", x: 26, y: 70, hp: 1500, maxHp: 1500, cd: 0, facing: -1 });
let move = AI.chooseDeployment(st, 2);
assert.ok(move, "should answer");
assert.ok(/defending/.test(move.reason), "reason: " + move.reason);
assert.ok(move.x < 50, "should defend the left lane");

// saves elixir when nothing is happening and it is poor
st = E.createMatch();
st.elixir[1] = 2;
assert.strictEqual(AI.chooseDeployment(st, 2), null);

// pushes when rich
st = E.createMatch();
st.elixir[1] = 9;
move = AI.chooseDeployment(st, 2);
assert.ok(move && /pushing/.test(move.reason));

// placements are always legal
st = E.createMatch();
const policy = AI.createPolicy(2);
E.run(st, 60, [null, policy], 1 / 30);
assert.ok(policy.log.length > 0);
policy.log.forEach(d => {
  assert.ok(d.x >= 0 && d.x <= E.W && d.y >= 0 && d.y <= E.H);
  assert.ok(!E.inRiver(d.y));
});

// clearly better than random
let wins = 0, losses = 0;
for (let g = 0; g < 12; g++) {
  const m = E.createMatch();
  E.run(m, 300, [AI.createRandomPolicy(1, g + 1), AI.createPolicy(2)], 1 / 30);
  if (m.winner === 2) wins++; else if (m.winner === 1) losses++;
}
assert.ok(wins >= 9, "wins " + wins + " losses " + losses);
console.log("ai tests passed (" + wins + "W " + losses + "L vs random)");
