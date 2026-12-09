function nextDrawer(members, currentUid) {
  if (!members.length) return null;
  return members[(members.indexOf(currentUid) + 1) % members.length];
}
function rankScores(scores) {
  return Object.keys(scores).sort((a, b) => scores[b] - scores[a] || a.localeCompare(b));
}
function validTeamCount(count) {
  return Number.isInteger(count) && count >= 2 && count <= 8;
}
module.exports = { nextDrawer, rankScores, validTeamCount };
