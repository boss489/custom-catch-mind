function nextDrawer(members, currentUid) {
  if (!members.length) return null;
  return members[(members.indexOf(currentUid) + 1) % members.length];
}
function rankScores(scores) {
  return Object.keys(scores).sort((a, b) => scores[b] - scores[a] || a.localeCompare(b));
}
module.exports = { nextDrawer, rankScores };
