const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { randomInt } = require('node:crypto');
admin.initializeApp();
const db = admin.firestore();
const { nextDrawer, rankScores, validTeamCount, validTeamName } = require('./gameLogic');
const words = [
  'apple', 'banana', 'elephant', 'giraffe', 'airplane', 'bicycle', 'rainbow', 'mountain',
  'pencil', 'castle', 'robot', 'pizza', 'ocean', 'snowman', 'basketball', 'butterfly',
  '사과', '바나나', '코끼리', '기린', '비행기', '자전거', '무지개', '산',
  '연필', '성', '로봇', '피자', '바다', '눈사람', '농구공', '나비'
];
const defaults = { teamCount: 4, teamSize: 5, drawTime: 90, rounds: 5, wordMode: 'mixed', drawerPolicy: 'auto' };
const requireAuth = request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  return request.auth.uid;
};
const fail = (code, message) => { throw new HttpsError(code, message); };
const roomRef = id => db.doc(`teamRooms/${id}`);
const teamRef = (id, teamId) => db.doc(`teamRooms/${id}/teams/${teamId}`);
const secretRef = (id, teamId) => db.doc(`teamRooms/${id}/secrets/${teamId}`);
const pickWord = previous => {
  const choices = words.filter(word => word !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
};
const cleanName = value => {
  const name = String(value || '').trim().slice(0, 30);
  if (!name) fail('invalid-argument', 'Enter a name.');
  return name;
};
const checkRoomId = value => {
  const id = String(value || '');
  if (!/^[A-Z0-9]{6}$/.test(id)) fail('invalid-argument', 'Invalid room code.');
  return id;
};
const checkHost = (room, uid) => {
  if (room.ownerUid !== uid) fail('permission-denied', 'Host only.');
};
const checkTeam = (room, uid) => {
  const participant = room.participants?.[uid];
  if (!participant?.teamId) fail('permission-denied', 'Join a team first.');
  return participant.teamId;
};
const assertActive = room => {
  if (room.status !== 'active' || Date.now() >= room.roundEndsAt) fail('failed-precondition', 'Round is not active.');
};

exports.createTeamRoom = onCall(async request => {
  const uid = requireAuth(request);
  const name = cleanName(request.data?.name);
  const teamCount = request.data?.teamCount ?? defaults.teamCount;
  if (!validTeamCount(teamCount)) fail('invalid-argument', 'Choose 2 to 8 teams.');
  const teamIds = Array.from({ length: teamCount }, (_, i) => `team${i + 1}`);
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = randomInt(36 ** 6).toString(36).padStart(6, '0').toUpperCase();
    const ref = roomRef(id);
    try {
      await db.runTransaction(async tx => {
        if ((await tx.get(ref)).exists) fail('already-exists', 'Code collision.');
        tx.create(ref, { ownerUid: uid, participants: { [uid]: { name, teamId: null, ready: false } }, settings: { ...defaults, teamCount },
          status: 'lobby', round: 0, startedAt: null, endedAt: null, roundStartedAt: null, roundEndsAt: null,
          teamScores: Object.fromEntries(teamIds.map(teamId => [teamId, 0])),
          teamNames: Object.fromEntries(teamIds.map(teamId => [teamId, `${teamId.slice(4)}조`])),
          rankings: teamIds,
          createdAt: admin.firestore.FieldValue.serverTimestamp() });
        for (const teamId of teamIds) tx.create(teamRef(id, teamId), {
          name: `${teamId.slice(4)}조`, members: [], drawerUid: null, questionNumber: 0, passCount: 0,
          score: 0, answers: [], drawingData: []
        });
      });
      return { roomId: id };
    } catch (error) { if (error.code !== 'already-exists') throw error; }
  }
  fail('resource-exhausted', 'Could not create a room.');
});

exports.joinTeamRoom = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId), name = cleanName(request.data?.name);
  const ref = roomRef(id);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data();
    if (room.participants?.[uid]) return;
    if (room.status !== 'lobby') fail('failed-precondition', 'Game has started.');
    const refs = Array.from({ length: room.settings.teamCount }, (_, i) => teamRef(id, `team${i + 1}`));
    const teams = await Promise.all(refs.map(item => tx.get(item)));
    const index = teams.map((item, i) => ({ i, count: item.data().members.length }))
      .filter(item => item.count < room.settings.teamSize).sort((a, b) => a.count - b.count || a.i - b.i)[0]?.i;
    if (index === undefined) fail('resource-exhausted', 'Room is full.');
    const teamId = `team${index + 1}`;
    tx.update(ref, { [`participants.${uid}`]: { name, teamId, ready: false } });
    tx.update(refs[index], { members: admin.firestore.FieldValue.arrayUnion(uid) });
  });
  return { ok: true };
});

exports.assignTeamMember = onCall(async request => {
  const host = requireAuth(request), id = checkRoomId(request.data?.roomId);
  const uid = String(request.data?.uid || ''), target = String(request.data?.teamId || '');
  await db.runTransaction(async tx => {
    const ref = roomRef(id), roomSnap = await tx.get(ref);
    if (!roomSnap.exists) fail('not-found', 'Room not found.');
    const room = roomSnap.data(); checkHost(room, host);
    if (room.status !== 'lobby') fail('failed-precondition', 'Game has started.');
    if (!room.participants?.[uid]?.teamId || !Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`).includes(target)) fail('invalid-argument', 'Invalid assignment.');
    const from = room.participants[uid].teamId;
    if (from === target) return;
    const oldRef = teamRef(id, from), newRef = teamRef(id, target);
    const [oldTeam, newTeam] = await Promise.all([tx.get(oldRef), tx.get(newRef)]);
    if (newTeam.data().members.length >= room.settings.teamSize) fail('resource-exhausted', 'Team is full.');
    tx.update(oldRef, { members: oldTeam.data().members.filter(member => member !== uid) });
    tx.update(newRef, { members: admin.firestore.FieldValue.arrayUnion(uid) });
    tx.update(ref, { [`participants.${uid}.teamId`]: target });
  });
  return { ok: true };
});

exports.renameTeam = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  const teamId = String(request.data?.teamId || ''), name = typeof request.data?.name === 'string' ? request.data.name.trim() : '';
  if (!validTeamName(name)) fail('invalid-argument', 'Team name must be 1 to 12 characters.');
  await db.runTransaction(async tx => {
    const ref = roomRef(id), snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data(); checkHost(room, uid);
    if (room.status !== 'lobby') fail('failed-precondition', 'Game has started.');
    if (!Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`).includes(teamId)) fail('invalid-argument', 'Invalid team.');
    tx.update(ref, { [`teamNames.${teamId}`]: name });
    tx.update(teamRef(id, teamId), { name });
  });
  return { ok: true };
});

exports.renameParticipant = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  const participantUid = String(request.data?.uid || ''), name = cleanName(request.data?.name);
  if (name.length > 30) fail('invalid-argument', 'Name must be 1 to 30 characters.');
  await db.runTransaction(async tx => {
    const ref = roomRef(id), snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data();
    if (room.status !== 'lobby') fail('failed-precondition', 'Game has started.');
    if (!room.participants?.[participantUid]) fail('not-found', 'Participant not found.');
    if (room.ownerUid !== uid && participantUid !== uid) fail('permission-denied', 'Host or participant only.');
    tx.update(ref, { [`participants.${participantUid}.name`]: name });
  });
  return { ok: true };
});

exports.setTeamReady = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  const ready = request.data?.ready;
  if (typeof ready !== 'boolean') fail('invalid-argument', 'Invalid ready state.');
  await db.runTransaction(async tx => {
    const ref = roomRef(id), snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data();
    if (room.status !== 'lobby') fail('failed-precondition', 'Game has started.');
    if (!room.participants?.[uid]?.teamId) fail('permission-denied', 'Join a team first.');
    tx.update(ref, { [`participants.${uid}.ready`]: ready });
  });
  return { ok: true };
});

exports.startTeamRound = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  await db.runTransaction(async tx => {
    const ref = roomRef(id), snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data(); checkHost(room, uid);
    if (room.status === 'finished' || room.round >= room.settings.rounds) fail('failed-precondition', 'Game finished.');
    if (room.status === 'active' && Date.now() < room.roundEndsAt) fail('failed-precondition', 'Current round is active.');
    const refs = Array.from({ length: room.settings.teamCount }, (_, i) => teamRef(id, `team${i + 1}`));
    const teams = await Promise.all(refs.map(item => tx.get(item)));
    if (!teams.some(item => item.data().members.length > 1)) fail('failed-precondition', 'At least one team needs two players.');
    const now = Date.now(), round = room.round + 1;
    tx.update(ref, { status: 'active', round, startedAt: room.startedAt || now, roundStartedAt: now,
      roundEndsAt: now + room.settings.drawTime * 1000 });
    teams.forEach((item, i) => {
      const team = item.data();
      const drawerUid = team.members.length ? team.members[(round - 1) % team.members.length] : null;
      tx.update(refs[i], { drawerUid, questionNumber: team.members.length ? team.questionNumber + 1 : team.questionNumber,
        answers: [], drawingData: [], passCount: team.passCount });
      tx.set(secretRef(id, `team${i + 1}`), { word: pickWord(), questionNumber: team.questionNumber + 1 });
    });
  });
  return { ok: true };
});

exports.submitTeamGuess = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  const answer = String(request.data?.answer || '').trim().slice(0, 80);
  if (!answer) fail('invalid-argument', 'Enter an answer.');
  let correct = false;
  await db.runTransaction(async tx => {
    const ref = roomRef(id), room = (await tx.get(ref)).data();
    if (!room) fail('not-found', 'Room not found.');
    assertActive(room);
    const teamId = checkTeam(room, uid), teamDoc = teamRef(id, teamId), secretDoc = secretRef(id, teamId);
    const [teamSnap, secretSnap] = await Promise.all([tx.get(teamDoc), tx.get(secretDoc)]);
    const team = teamSnap.data(), secret = secretSnap.data();
    if (request.data?.questionNumber !== team.questionNumber) fail('failed-precondition', 'Question changed.');
    if (uid === team.drawerUid) fail('permission-denied', 'Drawer cannot guess.');
    if (team.questionNumber !== secret.questionNumber) fail('failed-precondition', 'Question changed.');
    correct = answer.toLocaleLowerCase() === secret.word.toLocaleLowerCase();
    const entry = { uid, name: room.participants[uid].name, answer: correct ? '✓' : answer, correct, at: Date.now(), questionNumber: team.questionNumber };
    if (correct) {
      const teamScores = { ...room.teamScores, [teamId]: team.score + 1 };
      tx.update(ref, { teamScores, rankings: rankScores(teamScores) });
      tx.update(teamDoc, { score: team.score + 1, answers: [...team.answers.slice(-29), entry],
        questionNumber: team.questionNumber + 1, drawerUid: nextDrawer(team.members, team.drawerUid), drawingData: [] });
      tx.set(secretDoc, { word: pickWord(secret.word), questionNumber: team.questionNumber + 1 });
    } else tx.update(teamDoc, { answers: [...team.answers.slice(-29), entry] });
  });
  return { correct };
});

exports.passTeamWord = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  await db.runTransaction(async tx => {
    const ref = roomRef(id), room = (await tx.get(ref)).data();
    if (!room) fail('not-found', 'Room not found.');
    assertActive(room);
    const teamId = checkTeam(room, uid), teamDoc = teamRef(id, teamId), secretDoc = secretRef(id, teamId);
    const [teamSnap, secretSnap] = await Promise.all([tx.get(teamDoc), tx.get(secretDoc)]);
    const team = teamSnap.data(), secret = secretSnap.data();
    if (request.data?.questionNumber !== team.questionNumber) fail('failed-precondition', 'Question changed.');
    if (uid !== team.drawerUid) fail('permission-denied', 'Drawer only.');
    tx.update(teamDoc, { passCount: team.passCount + 1, questionNumber: team.questionNumber + 1,
      drawerUid: nextDrawer(team.members, uid), answers: [], drawingData: [] });
    tx.set(secretDoc, { word: pickWord(secret.word), questionNumber: team.questionNumber + 1 });
  });
  return { ok: true };
});

exports.finishTeamRoom = onCall(async request => {
  const uid = requireAuth(request), id = checkRoomId(request.data?.roomId);
  await db.runTransaction(async tx => {
    const ref = roomRef(id), snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'Room not found.');
    const room = snap.data(); checkHost(room, uid);
    if (room.round < room.settings.rounds || Date.now() < room.roundEndsAt) fail('failed-precondition', 'Rounds remain.');
    tx.update(ref, { status: 'finished', endedAt: Date.now() });
  });
  return { ok: true };
});
