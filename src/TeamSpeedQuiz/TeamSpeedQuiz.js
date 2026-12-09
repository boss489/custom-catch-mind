import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ArrowLeft, ArrowRight, Check, Clipboard, Crown, Link2, MonitorPlay, PencilLine, Play, RotateCcw, Send, Sparkles, Timer, Trophy, Users } from 'lucide-react';
import { db } from '../firebaseConfig';
import BrandMark from '../BrandMark';
import Whiteboard from '../Whiteboard/Whiteboard';
import './TeamSpeedQuiz.css';

const auth = getAuth();
const functions = getFunctions();
const call = (name, data) => httpsCallable(functions, name)(data);
const teamColors = ['#f36b4d', '#49c9a6', '#ffd64e', '#79bbdf', '#e99fca', '#a9c96c', '#f7a65b', '#afa3e4'];
const teamStyle = id => ({ '--team-color': teamColors[(Number(id?.slice(4)) - 1) % teamColors.length] || teamColors[0] });
const initials = name => (name || '?').trim().slice(0, 2).toUpperCase();

function Scoreboard({ room, big = false }) {
  return <div className={`quiz-scores${big ? ' quiz-scores--big' : ''}`} aria-label="Team rankings">
    {(room.rankings || []).map((id, index) => <div className="quiz-score-row" key={`${id}-${room.teamScores[id]}`} style={teamStyle(id)}>
      <span className="quiz-score-rank">{String(index + 1).padStart(2, '0')}</span>
      <span className="quiz-score-icon"><PencilLine size={big ? 32 : 22} strokeWidth={2.5} /></span>
      <span className="quiz-score-name">Team {id.slice(4)}<small>{Object.values(room.participants || {}).filter(player => player.teamId === id).length} players</small></span>
      <strong className="quiz-score-points">{room.teamScores[id]}<small>PTS</small></strong>
    </div>)}
  </div>;
}

function Finale({ room, projector = false }) {
  const order = room.rankings || [];
  const podium = [order[1], order[0], order[2]].filter(Boolean);
  return <main className={`quiz-finale${projector ? ' quiz-finale--projector' : ''}`}>
    <div className="quiz-confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 37) % 100}%`, '--delay': `${(i % 9) * .18}s` }} />)}</div>
    <div className="quiz-finale-head"><BrandMark small /><span className="eyebrow">THE FINAL REVEAL</span></div>
    <div className="quiz-finale-title"><Trophy size={54} strokeWidth={1.8} /><p className="eyebrow">THE ROOM HAS SPOKEN</p><h1>What a finish!</h1><p>Every doodle counted. Here's who claimed the crown.</p></div>
    <div className="quiz-podium">{podium.map((id, i) => { const place = order.indexOf(id) + 1; return <div className={`quiz-podium-place quiz-podium-place--${place}`} key={id} style={{ ...teamStyle(id), '--reveal-delay': `${i * .5 + .25}s` }}><div className="quiz-podium-winner">{place === 1 && <Crown size={42} fill="currentColor" />}<span>TEAM {id.slice(4)}</span><strong>{room.teamScores[id]} PTS</strong></div><div className="quiz-podium-block"><span>{place}</span></div></div>; })}</div>
    {order.length > 3 && <div className="quiz-finale-rest">{order.slice(3).map((id, i) => <span key={id} style={teamStyle(id)}>{i + 4}. Team {id.slice(4)} · {room.teamScores[id]} pts</span>)}</div>}
    {!projector && <a className="game-button game-button--mint" href={`${process.env.PUBLIC_URL}/#/team`}>Play again <RotateCcw size={19} /></a>}
  </main>;
}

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

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => onAuthStateChanged(auth, nextUser => {
    if (nextUser) setUser(nextUser);
    else signInAnonymously(auth).catch(reason => setError(reason.message));
  }), []);
  useEffect(() => {
    if (!roomId || !user) return;
    return onSnapshot(doc(db, 'teamRooms', roomId), snap => {
      if (!snap.exists()) setError('Room not found.');
      else setRoom(snap.data());
    }, reason => setError(reason.message));
  }, [roomId, user]);
  const ownTeam = user && room?.participants?.[user.uid]?.teamId;
  useEffect(() => {
    if (!roomId || !room || !user) return;
    const ids = room.ownerUid === user.uid
      ? Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`)
      : ownTeam ? [ownTeam] : [];
    const stops = ids.map(id => onSnapshot(doc(db, 'teamRooms', roomId, 'teams', id), snap => {
      if (snap.exists()) setTeams(previous => ({ ...previous, [id]: snap.data() }));
    }, reason => setError(reason.message)));
    return () => stops.forEach(stop => stop());
  }, [roomId, room?.ownerUid, room?.settings?.teamCount, ownTeam, user]);
  const team = teams[ownTeam];
  const isHost = user?.uid === room?.ownerUid;
  const isDrawer = user?.uid === team?.drawerUid;
  useEffect(() => {
    setWord('');
    if (!roomId || !ownTeam || !isDrawer) return;
    return onSnapshot(doc(db, 'teamRooms', roomId, 'secrets', ownTeam), snap => {
      setWord(snap.data()?.word || '');
    }, reason => { if (reason.code !== 'permission-denied') setError(reason.message); });
  }, [roomId, ownTeam, isDrawer, team?.questionNumber]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const seconds = room?.roundEndsAt ? Math.max(0, Math.ceil((room.roundEndsAt - now) / 1000)) : 0;
  const active = room?.status === 'active' && seconds > 0;
  const countdown = active && room.roundStartedAt && now - room.roundStartedAt < 3000 ? 3 - Math.floor((now - room.roundStartedAt) / 1000) : 0;
  const shareUrl = roomId ? `${window.location.origin}${process.env.PUBLIC_URL}/#/team/${roomId}` : '';
  const act = async (operation, data = {}) => {
    setBusy(true); setError(''); setNotice('');
    try { return await call(operation, { roomId, ...data }); }
    catch (reason) { setError(reason.message); }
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
    if (result) setNotice(result.data.correct ? 'Nailed it! Next word.' : 'Not quite. Keep guessing!');
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setNotice('Invite link copied!'); }
    catch { setError('Copy failed. Select and copy the link below.'); }
  };
  const setReady = async () => {
    await act('setTeamReady', { ready: !room.participants[user.uid].ready });
  };
  const allTeamIds = room ? Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`) : [];

  if (!user) return <main className="quiz-loading"><BrandMark /><p>Getting your game ready…</p><p role="alert">{error}</p></main>;
  if (!roomId) return <main className="quiz-entry">
    <header className="quiz-entry-header"><a href={`${process.env.PUBLIC_URL}/#/`} aria-label="Back to home"><ArrowLeft size={23} /></a><BrandMark small /><span className="eyebrow">TEAM SPEED QUIZ</span></header>
    <div className="quiz-entry-layout"><section className="quiz-entry-intro"><span className="quiz-entry-sun" aria-hidden="true"><PencilLine size={88} strokeWidth={1.6} /></span><p className="eyebrow">READY, SET, SKETCH!</p><h1>Big ideas.<br /><em>Fast lines.</em></h1><p>Bring your crew. Draw the clue. Beat the clock before another team steals the spotlight.</p><div className="quiz-entry-steps"><span><strong>01</strong> Make a room</span><span><strong>02</strong> Invite friends</span><span><strong>03</strong> Draw & guess</span></div></section>
    <section className="quiz-entry-form"><span className="quiz-form-tab">YOUR GAME TICKET</span><label>Your nickname<input value={name} maxLength={30} placeholder="Type your name" onChange={e => setName(e.target.value)} /></label><div className="quiz-form-split"><div className="quiz-form-group"><span className="eyebrow">HOST A GAME</span><h2>Gather your teams.</h2><label>Number of teams<select value={teamCount} onChange={e => setTeamCount(Number(e.target.value))}>{Array.from({ length: 7 }, (_, i) => i + 2).map(count => <option key={count} value={count}>{count} teams</option>)}</select></label><button className="game-button game-button--coral" onClick={create} disabled={busy}>Create room <ArrowRight size={20} /></button></div><div className="quiz-form-or">OR</div><div className="quiz-form-group"><span className="eyebrow">JOIN THE FUN</span><h2>Got a room code?</h2><label>Six letter code<input aria-label="Room code" placeholder="ABC123" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label><button className="game-button game-button--mint" onClick={() => join()} disabled={busy}>Join room <ArrowRight size={20} /></button></div></div><p role="alert" className="quiz-error">{error}</p></section></div>
  </main>;
  if (!room) return <main className="quiz-loading"><BrandMark /><p>Finding your room…</p><p role="alert">{error}</p></main>;
  if (room.status === 'finished') return <Finale room={room} projector={projector} />;
  if (projector) return <main className="quiz-projector">
    <header><BrandMark small /><span className="quiz-live"><i /> LIVE SCOREBOARD</span><span className="quiz-projector-code">ROOM {roomId}</span></header>
    <div className="quiz-projector-stage"><div className="quiz-projector-intro"><p className="eyebrow">ROUND {room.round} / {room.settings.rounds}</p><h1>The race<br />is on<span>!</span></h1><p>Every point can change the game.</p></div><div className={`quiz-projector-timer${seconds <= 10 && active ? ' is-urgent' : ''}`}><Timer size={52} strokeWidth={2.3} /><strong>{seconds}</strong><span>SECONDS</span></div></div>
    <Scoreboard room={room} big /><footer>GUESS IT · TEAM SPEED QUIZ <span>DRAW FAST · GUESS FASTER</span></footer>
  </main>;
  if (!isHost && !ownTeam) return <main className="quiz-entry quiz-direct-join"><header className="quiz-entry-header"><BrandMark small /><span className="eyebrow">ROOM {roomId}</span></header><section className="quiz-direct-panel"><Users size={52} /><p className="eyebrow">YOU'RE INVITED</p><h1>Jump in!</h1><p>Enter your name and we'll find you a team.</p><label>Your nickname<input value={name} maxLength={30} onChange={e => setName(e.target.value)} /></label><button className="game-button game-button--coral" onClick={() => join(roomId)} disabled={busy || room.status !== 'lobby'}>Join available team <ArrowRight size={20} /></button><p role="alert">{error}</p></section></main>;
  if (room.status === 'lobby') return <main className="quiz-lobby">
    <header className="quiz-game-header"><BrandMark small /><span className="quiz-header-label"><i /> LOBBY OPEN</span><span className="quiz-room-chip">ROOM <strong>{roomId}</strong></span></header>
    <section className="quiz-lobby-hero"><div><p className="eyebrow">THE CREW IS ASSEMBLING</p><h1>Get ready<br />to draw<span>!</span></h1><p>Share the room, pick your side, and watch the teams fill up.</p></div><div className="quiz-invite"><span className="eyebrow">INVITE YOUR PLAYERS</span><strong>{roomId}</strong><div className="quiz-invite-actions"><button className="game-button game-button--mint" onClick={copyLink}><Link2 size={19} /> Copy invite</button><a href={`${shareUrl}?projector`} target="_blank" rel="noreferrer" className="quiz-icon-link" aria-label="Open projector scoreboard"><MonitorPlay size={23} /></a></div><small>{shareUrl}</small></div></section>
    <div className="quiz-lobby-stage"><div className="quiz-lobby-title"><span className="eyebrow">THE LINEUP</span><span>{Object.values(room.participants || {}).filter(player => player.teamId).length} / {room.settings.teamCount * room.settings.teamSize} PLAYERS</span></div><div className="quiz-team-lanes">{allTeamIds.map(id => { const players = Object.entries(room.participants || {}).filter(([, player]) => player.teamId === id); const readyCount = players.filter(([, player]) => player.ready).length; return <section className="quiz-team-lane" style={teamStyle(id)} key={id}><div className="quiz-lane-flag"><span>TEAM</span><strong>{id.slice(4)}</strong></div><div className="quiz-lane-content"><div className="quiz-lane-heading"><h2>Team {id.slice(4)}</h2><span>{readyCount} READY · {players.length}/{room.settings.teamSize} IN</span></div><div className="quiz-lane-players">{players.map(([uid, player]) => <div className={`quiz-player${player.ready ? ' is-ready' : ''}`} key={uid}><span className="quiz-avatar">{initials(player.name)}</span><span className="quiz-player-name">{player.name}{uid === user.uid && <small> YOU</small>}</span>{player.ready ? <Check size={19} /> : <span className="quiz-player-wait">WAITING</span>}{isHost && <select aria-label={`Assign ${player.name}`} value={id} disabled={busy} onChange={e => act('assignTeamMember', { uid, teamId: e.target.value })}>{allTeamIds.map(target => <option key={target} value={target}>Team {target.slice(4)}</option>)}</select>}</div>)}{players.length === 0 && <span className="quiz-empty-lane">Open spots — your crew goes here</span>}</div></div></section>; })}</div></div>
    <footer className="quiz-lobby-footer"><div><span className="eyebrow">NEXT UP</span><strong>{isHost ? 'You call the start.' : room.participants[user.uid]?.ready ? 'You’re ready to roll!' : 'Hit ready when you are set.'}</strong><p role="status">{notice}</p><p role="alert">{error}</p></div>{isHost ? <button className="game-button game-button--coral" disabled={busy} onClick={() => act('startTeamRound')}><Play size={22} fill="currentColor" /> Start round 1</button> : <button className={`game-button ${room.participants[user.uid]?.ready ? 'game-button--ghost' : 'game-button--mint'}`} disabled={busy} onClick={setReady}><Check size={22} /> {room.participants[user.uid]?.ready ? 'Ready! Undo' : "I'm ready"}</button>}</footer>
  </main>;
  if (isHost) return <main className="quiz-host-live"><header className="quiz-game-header"><BrandMark small /><span className="quiz-header-label"><i /> LIVE ROUND {room.round}/{room.settings.rounds}</span><span className="quiz-room-chip">ROOM <strong>{roomId}</strong></span></header><div className="quiz-host-hero"><div><span className="eyebrow">HOST CONTROL</span><h1>Keep the<br />energy up.</h1><p>{active ? 'Teams are drawing and guessing right now.' : 'Time is up. Set the stage for the next round.'}</p><div className="quiz-host-links"><button className="game-button game-button--mint" onClick={copyLink}><Clipboard size={19} /> Copy invite</button><a className="game-button game-button--ghost" href={`${shareUrl}?projector`} target="_blank" rel="noreferrer"><MonitorPlay size={19} /> Projector view</a></div></div><div className={`quiz-host-clock${seconds <= 10 && active ? ' is-urgent' : ''}`}><span>TIME LEFT</span><strong>{seconds}</strong><small>SECONDS</small></div></div><div className="quiz-host-bottom"><section><h2>On the board</h2><Scoreboard room={room} /></section><section className="quiz-host-action"><span className="eyebrow">ROUND {room.round} OF {room.settings.rounds}</span><h2>{active ? 'Let them cook.' : room.round === room.settings.rounds ? 'Crown the winner.' : 'Ready for more?'}</h2><p>{active ? 'The next round unlocks when the timer runs out.' : 'Press below when everyone is ready.'}</p>{!active && <button className="game-button game-button--coral" disabled={busy} onClick={() => act(room.round === room.settings.rounds ? 'finishTeamRoom' : 'startTeamRound')}>{room.round === room.settings.rounds ? 'Reveal the winner' : `Start round ${room.round + 1}`} <ArrowRight size={20} /></button>}<p role="status">{notice}</p><p role="alert">{error}</p></section></div></main>;
  if (!team) return <main className="quiz-loading"><BrandMark /><p>Finding your team…</p><p role="alert">{error}</p></main>;
  return <main className={`quiz-play ${isDrawer ? 'quiz-play--drawer' : 'quiz-play--guesser'}`} style={teamStyle(ownTeam)}>
    <header className="quiz-play-header"><div className="quiz-play-brand"><BrandMark small /><span>TEAM {ownTeam.slice(4)}</span></div><div className="quiz-round-pill">ROUND {room.round} / {room.settings.rounds}</div><div className={`quiz-play-clock${seconds <= 10 && active ? ' is-urgent' : ''}`}><Timer size={23} /><strong>{seconds}</strong><span>SEC</span></div></header>
    <div className="quiz-play-grid"><section className="quiz-play-main"><div className="quiz-play-prompt"><div><span className="eyebrow">{isDrawer ? 'YOUR TURN TO DRAW' : `${room.participants?.[team.drawerUid]?.name || 'Your teammate'} IS DRAWING`}</span><h1>{isDrawer ? word || 'Loading word…' : 'What is it?'}</h1></div><div className="quiz-question-counter">WORD <strong>#{team.questionNumber}</strong></div></div><div className="quiz-canvas-wrap"><Whiteboard roomId={roomId} documentPath={['teamRooms', roomId, 'teams', ownTeam]} currentDrawer={active ? team.drawerUid : null} currentUser={{ id: user.uid }} guessedPlayers={[]} participants={team.members || []} />{countdown > 0 && <div className="quiz-countdown" key={`${room.round}-${countdown}`}>{countdown}</div>}{!active && <div className="quiz-timeup"><Timer size={44} /><strong>Time's up!</strong><span>Waiting for the host to start the next round.</span></div>}</div>{active && isDrawer && <button className="quiz-pass" disabled={busy} onClick={() => act('passTeamWord', { questionNumber: team.questionNumber })}>Pass this word <ArrowRight size={18} /></button>}{active && !isDrawer && <form onSubmit={submit} className="quiz-answer-dock"><label htmlFor="quiz-answer">TYPE YOUR GUESS</label><div><input id="quiz-answer" value={answer} maxLength={80} onChange={e => setAnswer(e.target.value)} placeholder="I think it's…" autoComplete="off" /><button type="submit" disabled={busy || !answer.trim()} aria-label="Submit answer"><Send size={23} /></button></div></form>}</section><aside className="quiz-play-side"><div className="quiz-side-team"><span className="eyebrow">YOUR CREW</span><h2>Team {ownTeam.slice(4)}</h2><div className="quiz-crew-list">{team.members.map(uid => <span key={uid} className={uid === team.drawerUid ? 'is-drawer' : ''}><i>{initials(room.participants?.[uid]?.name)}</i>{room.participants?.[uid]?.name}{uid === team.drawerUid && <PencilLine size={17} />}</span>)}</div></div><div className="quiz-side-scores"><span className="eyebrow">THE RACE</span><Scoreboard room={room} /></div><div className="quiz-recent"><span className="eyebrow">RECENT GUESSES</span>{team.answers?.slice(-4).reverse().map((entry, i) => <p key={`${entry.at}-${i}`} className={entry.correct ? 'is-correct' : ''}>{entry.correct ? <Check size={16} /> : <span>×</span>} <strong>{entry.name}</strong> {entry.answer}</p>)}{!team.answers?.length && <p>First guess is up for grabs.</p>}</div></aside></div>
    <div className={`quiz-feedback${notice.includes('Nailed') ? ' is-correct' : ''}`} role="status">{notice && <><Sparkles size={20} /> {notice}</>}</div><p className="quiz-play-error" role="alert">{error}</p>
  </main>;
}
