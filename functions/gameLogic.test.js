const test = require('node:test');
const assert = require('node:assert/strict');
const { nextDrawer, rankScores } = require('./gameLogic');

test('drawer rotates through the team and wraps', () => {
  assert.equal(nextDrawer(['a', 'b', 'c'], 'b'), 'c');
  assert.equal(nextDrawer(['a', 'b', 'c'], 'c'), 'a');
  assert.equal(nextDrawer([], null), null);
});
test('ranking is deterministic on tied scores', () => {
  assert.deepEqual(rankScores({ team2: 2, team1: 2, team3: 3 }), ['team3', 'team1', 'team2']);
});
