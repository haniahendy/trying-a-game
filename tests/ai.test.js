const assert = require("assert");
const E = require("../src/engine.js");
const AI = require("../src/ai.js");

// answers a push in the lane it is coming down
let st = E.createMatch();
st.elixir[1] = 10;
st.units.push({ id: 900, side: 1, card: "warden", x: 26, y: 70, hp: 1500, maxHp: 1500, cd: 0, facing: -1 });
let move = AI.chooseDeployment(st, 2);
assert.ok(move, "should answer");
assert.ok(/answering/.test(move.reason), "reason: " + move.reason);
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

// every difficulty explains itself, even on a turn where it does nothing
for (const level of ["easy", "normal", "hard"]) {
  const st2 = E.createMatch();
  const res = AI.choose(st2, 2, AI.profile(level), Math.random);
  assert.ok(typeof res.reason === "string" && res.reason.length > 4, level + " reason: " + res.reason);
  assert.strictEqual(res.move, null, level + " should not play at t=0 with 5 elixir");
}

// easy gives the player a grace period, hard does not wait
const easy = AI.createPolicy(2, "easy");
const hard = AI.createPolicy(2, "hard");
assert.ok(easy.profile.grace > 0 && hard.profile.grace === 0);
assert.ok(hard.profile.every < easy.profile.every, "hard reacts faster");
assert.ok(hard.profile.counters > easy.profile.counters, "hard uses match-ups");

// a policy records a thought on every decision, not only when it plays
const st3 = E.createMatch();
const p3 = AI.createPolicy(2, "normal", 11);
E.run(st3, 30, [null, p3], 1 / 30);
assert.ok(p3.thought && p3.thought.length > 4, "thought: " + p3.thought);
console.log("difficulty tests passed");
