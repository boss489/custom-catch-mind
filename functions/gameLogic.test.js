const test = require('node:test');
const assert = require('node:assert/strict');
const { nextDrawer, rankScores, validTeamCount, validTeamName } = require('./gameLogic');

test('drawer rotates through the team and wraps', () => {
  assert.equal(nextDrawer(['a', 'b', 'c'], 'b'), 'c');
  assert.equal(nextDrawer(['a', 'b', 'c'], 'c'), 'a');
  assert.equal(nextDrawer([], null), null);
});
test('ranking is deterministic on tied scores', () => {
  assert.deepEqual(rankScores({ team2: 2, team1: 2, team3: 3 }), ['team3', 'team1', 'team2']);
});
test('team count accepts 2 to 8 whole teams', () => {
  assert.equal(validTeamCount(2), true);
  assert.equal(validTeamCount(8), true);
  for (const value of [1, 9, 4.5, '4', null]) assert.equal(validTeamCount(value), false);
});
test('team names accept short printable names', () => {
  assert.equal(validTeamName('번개 조'), true);
  assert.equal(validTeamName('가'.repeat(12)), true);
  for (const value of ['', ' ', 'a'.repeat(13), '줄\n바꿈', null]) assert.equal(validTeamName(value), false);
});
