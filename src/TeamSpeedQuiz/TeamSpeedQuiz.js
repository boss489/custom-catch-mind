import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '../firebaseConfig';
import Whiteboard from '../Whiteboard/Whiteboard';
import './TeamSpeedQuiz.css';

const auth = getAuth();
const functions = getFunctions();
const call = (name, data) => httpsCallable(functions, name)(data);

export default function TeamSpeedQuiz() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [name, setName] = useState(localStorage.getItem('teamQuizName') || '');
  const [teamCount, setTeamCount] = useState(4);
  const [code, setCode] = useState('');
  const [room, setRoom] = useState(null);
  const [teams, setTeams] = useState({});
  const [word, setWord] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const projector = new URLSearchParams(location.search).has('projector');

  useEffect(() => onAuthStateChanged(auth, user => {
    if (user) setUser(user);
    else signInAnonymously(auth).catch(error => setError(error.message));
  }), []);
  useEffect(() => {
    if (!roomId || !user) return;
    return onSnapshot(doc(db, 'teamRooms', roomId), snap => {
      if (!snap.exists()) setError('Room not found.');
      else setRoom(snap.data());
    }, error => setError(error.message));
  }, [roomId, user]);
  useEffect(() => {
    if (!roomId || !room || !user) return;
    const ownTeam = room.participants?.[user.uid]?.teamId;
    const ids = room.ownerUid === user.uid
      ? Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`)
      : ownTeam ? [ownTeam] : [];
    const stops = ids.map(teamId => {
      return onSnapshot(doc(db, 'teamRooms', roomId, 'teams', teamId), snap => {
        if (snap.exists()) setTeams(previous => ({ ...previous, [teamId]: snap.data() }));
      }, error => setError(error.message));
    });
    return () => stops.forEach(stop => stop());
  }, [roomId, room?.ownerUid, room?.settings.teamCount, room?.participants?.[user?.uid]?.teamId, user]);
  const teamId = user && room?.participants?.[user.uid]?.teamId;
  const team = teams[teamId];
  const isHost = user?.uid === room?.ownerUid;
  const isDrawer = user?.uid === team?.drawerUid;
  useEffect(() => {
    setWord('');
    if (!roomId || !teamId || !isDrawer) return;
    return onSnapshot(doc(db, 'teamRooms', roomId, 'secrets', teamId), snap => {
      setWord(snap.data()?.word || '');
    }, error => { if (error.code !== 'permission-denied') setError(error.message); });
  }, [roomId, teamId, isDrawer, team?.questionNumber]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const seconds = room?.roundEndsAt ? Math.max(0, Math.ceil((room.roundEndsAt - now) / 1000)) : 0;
  const active = room?.status === 'active' && seconds > 0;
  const ranked = room?.rankings || [];
  const act = async (operation, data = {}) => {
    setBusy(true); setError(''); setNotice('');
    try { return await call(operation, { roomId, ...data }); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  };
  const create = async () => {
    if (!name.trim()) return setError('Enter your name.');
    localStorage.setItem('teamQuizName', name.trim());
    const result = await act('createTeamRoom', { name, teamCount });
    if (result) navigate(`/team/${result.data.roomId}`);
  };
  const join = async (id = code) => {
    if (!name.trim()) return setError('Enter your name.');
    localStorage.setItem('teamQuizName', name.trim());
    const normalized = id.trim().toUpperCase();
    const result = await act('joinTeamRoom', { roomId: normalized, name });
    if (result) navigate(`/team/${normalized}`);
  };
  const submit = async event => {
    event.preventDefault();
    const value = answer.trim();
    if (!value) return;
    setAnswer('');
    const result = await act('submitTeamGuess', { answer: value, questionNumber: team.questionNumber });
    if (result) setNotice(result.data.correct ? 'Correct! Next question.' : 'Try again.');
  };
  const scoreboard = <div className="team-scoreboard" aria-label="Team rankings">
    {ranked.map((id, index) => <div key={id} className="team-score-row">
      <strong>{index + 1}. Team {id.slice(4)}</strong><span>{room.teamScores[id]} points</span>
      <small>{Object.values(room.participants).filter(player => player.teamId === id).length} players</small>
    </div>)}
  </div>;

  if (!user) return <main className="team-shell"><p>Signing in…</p><p role="alert">{error}</p></main>;
  if (!roomId) return <main className="team-shell team-home">
    <h1>Guess It · Team Speed Quiz</h1>
    <p>Draw, guess, and race together.</p>
    <label>Your name<input value={name} maxLength={30} onChange={e => setName(e.target.value)} /></label>
    <label>Number of teams<select value={teamCount} onChange={e => setTeamCount(Number(e.target.value))}>{Array.from({ length: 7 }, (_, i) => i + 2).map(count => <option key={count} value={count}>{count} teams</option>)}</select></label>
    <button onClick={create} disabled={busy}>Create room as host</button>
    <div className="team-join"><input aria-label="Room code" placeholder="6-letter room code" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /><button onClick={() => join()} disabled={busy}>Join room</button></div>
    <a href={`${process.env.PUBLIC_URL}/#/`}>Play individual mode</a><p role="alert">{error}</p>
  </main>;
  if (!room) return <main className="team-shell"><p>Loading room…</p><p role="alert">{error}</p></main>;
  if (projector) return <main className="team-shell team-projector">
    <h1>Guess It · Live standings</h1><p>Room {roomId} · Round {room.round}/{room.settings.rounds} · {seconds}s</p>{scoreboard}
  </main>;
  if (!isHost && !teamId) return <main className="team-shell team-home">
    <h1>Room {roomId}</h1><p>Join a team to play.</p>
    <label>Your name<input value={name} maxLength={30} onChange={e => setName(e.target.value)} /></label>
    <button onClick={() => join(roomId)} disabled={busy || room.status !== 'lobby'}>Join available team</button>
    <p role="alert">{error}</p>
  </main>;
  return <main className="team-shell">
    <header><h1>Guess It · Team Speed Quiz</h1><div>Room <strong>{roomId}</strong> · Round {room.round}/{room.settings.rounds} · {seconds}s</div></header>
    <div className="team-layout">
      <section className="team-card">
        {isHost ? <>
          <h2>Host controls</h2>
          <p>{room.settings.teamCount} teams · 5 players each · 90 seconds · 5 rounds · mixed words · automatic drawer rotation</p>
          <p>Share <code>{window.location.origin}{process.env.PUBLIC_URL}/#/team/{roomId}</code></p>
          <a href={`${process.env.PUBLIC_URL}/#/team/${roomId}?projector`} target="_blank" rel="noreferrer">Open projector scoreboard</a>
          {room.status !== 'finished' && (room.round === 0 || seconds === 0) && <button disabled={busy} onClick={() => act(room.round === room.settings.rounds ? 'finishTeamRoom' : 'startTeamRound')}>
            {room.round === room.settings.rounds ? 'Finish game' : `Start round ${room.round + 1}`}
          </button>}
          {Object.entries(teams).map(([id, item]) => <div key={id} className="team-roster"><h3>{item.name}</h3>{item.members.map(uid => <div key={uid}>{room.participants?.[uid]?.name} <select aria-label={`Assign ${room.participants?.[uid]?.name}`} value={id} disabled={busy || room.status !== 'lobby'} onChange={e => act('assignTeamMember', { uid, teamId: e.target.value })}>{Array.from({ length: room.settings.teamCount }, (_, i) => <option key={i} value={`team${i + 1}`}>Team {i + 1}</option>)}</select></div>)}</div>)}
        </> : <>
          <h2>{team?.name}</h2>
          <p>Drawer: {room.participants?.[team?.drawerUid]?.name || 'Waiting'} · Question {team?.questionNumber || 0}</p>
          {active && isDrawer && <><p className="team-word">Draw: <strong>{word || 'Loading…'}</strong></p><button disabled={busy} onClick={() => act('passTeamWord', { questionNumber: team.questionNumber })}>Pass word</button></>}
          {active && !isDrawer && <form onSubmit={submit} className="team-answer"><input aria-label="Your answer" value={answer} maxLength={80} onChange={e => setAnswer(e.target.value)} placeholder="Type your answer" /><button disabled={busy}>Submit</button></form>}
          <p>{room.status === 'finished' ? 'Game finished' : active ? 'Round in progress' : 'Waiting for host to start the next round'}</p>
          {team?.answers?.slice(-5).map((entry, i) => <p key={`${entry.at}-${i}`}>{entry.name}: {entry.answer} {entry.correct ? '✓' : ''}</p>)}
        </>}
        <p role="status">{notice}</p><p role="alert">{error}</p>
      </section>
      {!isHost && <section className="team-canvas team-card"><h2>Team canvas</h2><Whiteboard roomId={roomId} documentPath={['teamRooms', roomId, 'teams', teamId]} currentDrawer={active ? team?.drawerUid : null} currentUser={{ id: user.uid }} guessedPlayers={[]} participants={team?.members || []} /></section>}
      <aside className="team-card"><h2>Live standings</h2>{scoreboard}</aside>
    </div>
  </main>;
}
