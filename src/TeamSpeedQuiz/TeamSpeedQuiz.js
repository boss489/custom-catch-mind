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
const teamLabel = (room, id) => room?.teamNames?.[id] || `${id.slice(4)}조`;
const errorText = reason => ({
  'Sign in first.': '로그인 후 다시 시도해 주세요.',
  'Enter a name.': '닉네임을 입력해 주세요.',
  'Invalid room code.': '6자리 방 코드를 확인해 주세요.',
  'Host only.': '사회자만 할 수 있습니다.',
  'Join a team first.': '먼저 조에 참가해 주세요.',
  'Round is not active.': '진행 중인 라운드가 아닙니다.',
  'Choose 2 to 8 teams.': '조 개수는 2개에서 8개까지 선택해 주세요.',
  'Could not create a room.': '방을 만들지 못했습니다. 다시 시도해 주세요.',
  'Room not found.': '방을 찾을 수 없습니다.',
  'Game has started.': '이미 게임이 시작됐습니다.',
  'Room is full.': '방이 가득 찼습니다.',
  'Team is full.': '선택한 조가 가득 찼습니다.',
  'Game finished.': '게임이 종료됐습니다.',
  'Current round is active.': '현재 라운드가 진행 중입니다.',
  'At least one team needs two players.': '게임을 시작하려면 한 조에 최소 2명이 필요합니다.',
  'Question changed.': '문제가 바뀌었습니다. 다시 시도해 주세요.',
  'Rounds remain.': '남은 라운드를 먼저 진행해 주세요.',
  'Team name must be 1 to 12 characters.': '조 이름은 1~12자로 입력해 주세요.',
  'Name must be 1 to 30 characters.': '이름은 1~30자로 입력해 주세요.',
  'Participant not found.': '참가자를 찾을 수 없습니다.',
  'Host or participant only.': '본인 이름은 본인만, 다른 참가자 이름은 사회자만 바꿀 수 있습니다.',
  'Invalid team.': '조를 찾을 수 없습니다.'
}[reason?.message] || ({
  'auth/operation-not-allowed': 'Firebase에서 익명 로그인을 활성화해 주세요.',
  'permission-denied': '이 작업을 할 권한이 없습니다.',
  'functions/unavailable': '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  'functions/not-found': '게임 서버 기능을 찾을 수 없습니다. Firebase 함수를 배포해 주세요.'
}[reason?.code] || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'));

function Scoreboard({ room, big = false }) {
  return <div className={`quiz-scores${big ? ' quiz-scores--big' : ''}`} aria-label="조별 순위">
    {(room.rankings || []).map((id, index) => <div className="quiz-score-row" key={`${id}-${room.teamScores[id]}`} style={teamStyle(id)}>
      <span className="quiz-score-rank">{String(index + 1).padStart(2, '0')}</span>
      <span className="quiz-score-icon"><PencilLine size={big ? 32 : 22} strokeWidth={2.5} /></span>
      <span className="quiz-score-name" title={teamLabel(room, id)}>{teamLabel(room, id)}<small>{Object.values(room.participants || {}).filter(player => player.teamId === id).length}명 참가</small></span>
      <strong className="quiz-score-points">{room.teamScores[id]}<small>점</small></strong>
    </div>)}
  </div>;
}

function Finale({ room, projector = false }) {
  const order = room.rankings || [];
  const podium = [order[1], order[0], order[2]].filter(Boolean);
  return <main className={`quiz-finale${projector ? ' quiz-finale--projector' : ''}`}>
    <div className="quiz-confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 37) % 100}%`, '--delay': `${(i % 9) * .18}s` }} />)}</div>
    <div className="quiz-finale-head"><BrandMark small /><span className="eyebrow">최종 결과 발표</span></div>
    <div className="quiz-finale-title"><Trophy size={54} strokeWidth={1.8} /><p className="eyebrow">모두의 그림이 만든 결과</p><h1>우승의 순간!</h1><p>마지막까지 멋진 승부였어요. 우승 조를 공개합니다!</p></div>
    <div className="quiz-podium">{podium.map((id, i) => { const place = order.indexOf(id) + 1; return <div className={`quiz-podium-place quiz-podium-place--${place}`} key={id} style={{ ...teamStyle(id), '--reveal-delay': `${i * .5 + .25}s` }}><div className="quiz-podium-winner">{place === 1 && <Crown size={42} fill="currentColor" />}<span title={teamLabel(room, id)}>{teamLabel(room, id)}</span><strong>{room.teamScores[id]}점</strong></div><div className="quiz-podium-block"><span>{place}</span></div></div>; })}</div>
    {order.length > 3 && <div className="quiz-finale-rest">{order.slice(3).map((id, i) => <span key={id} style={teamStyle(id)}>{i + 4}. {teamLabel(room, id)} · {room.teamScores[id]}점</span>)}</div>}
    {!projector && <a className="game-button game-button--mint" href={`${process.env.PUBLIC_URL}/#/team`}>다시 하기 <RotateCcw size={19} /></a>}
  </main>;
}

export default function TeamSpeedQuiz() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [name, setName] = useState(localStorage.getItem('teamQuizName') || '');
  const [editJoinName, setEditJoinName] = useState(false);
  const [teamCount, setTeamCount] = useState(4);
  const [selectedTeam, setSelectedTeam] = useState('team1');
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
    else signInAnonymously(auth).catch(reason => setError(errorText(reason)));
  }), []);
  useEffect(() => {
    if (!roomId || !user) return;
    return onSnapshot(doc(db, 'teamRooms', roomId), snap => {
      if (!snap.exists()) setError('방을 찾을 수 없습니다.');
      else setRoom(snap.data());
    }, reason => setError(errorText(reason)));
  }, [roomId, user]);
  const ownTeam = user && room?.participants?.[user.uid]?.teamId;
  useEffect(() => {
    if (!roomId || !room || !user) return;
    const ids = room.ownerUid === user.uid
      ? Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`)
      : ownTeam ? [ownTeam] : [];
    const stops = ids.map(id => onSnapshot(doc(db, 'teamRooms', roomId, 'teams', id), snap => {
      if (snap.exists()) setTeams(previous => ({ ...previous, [id]: snap.data() }));
    }, reason => setError(errorText(reason))));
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
    }, reason => { if (reason.code !== 'permission-denied') setError(errorText(reason)); });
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
    catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  };
  const create = async () => {
    if (!name.trim()) return setError('닉네임을 입력해 주세요.');
    localStorage.setItem('teamQuizName', name.trim());
    const result = await act('createTeamRoom', { name, teamCount });
    if (result) navigate(`/team/${result.data.roomId}`);
  };
  const join = async (id = code) => {
    if (name.trim()) localStorage.setItem('teamQuizName', name.trim());
    const normalized = id.trim().toUpperCase();
    if (!normalized) return setError('6자리 방 코드를 입력해 주세요.');
    navigate(`/team/${normalized}`, { state: { nameEntered: !!name.trim() } });
  };
  const joinSelectedTeam = async () => {
    if (!name.trim()) return setError('닉네임을 입력해 주세요.');
    localStorage.setItem('teamQuizName', name.trim());
    await act('joinTeamRoom', { name, teamId: selectedTeam });
  };
  const submit = async event => {
    event.preventDefault();
    const value = answer.trim();
    if (!value) return;
    setAnswer('');
    const result = await act('submitTeamGuess', { answer: value, questionNumber: team.questionNumber });
    if (result) setNotice(result.data.correct ? '정답! 다음 문제로 넘어갑니다.' : '아쉬워요! 다시 생각해 보세요.');
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setNotice('초대 링크를 복사했습니다.'); }
    catch { setError('복사하지 못했습니다. 아래 링크를 직접 복사해 주세요.'); }
  };
  const setReady = async () => {
    await act('setTeamReady', { ready: !room.participants[user.uid].ready });
  };
  const rename = async (teamId, input) => {
    const nextName = input.value.trim();
    if (nextName === teamLabel(room, teamId)) { input.value = nextName; return; }
    if (!nextName || nextName.length > 12) {
      setError('조 이름은 1~12자로 입력해 주세요.');
      input.value = teamLabel(room, teamId);
      return;
    }
    if (!await act('renameTeam', { teamId, name: nextName })) input.value = teamLabel(room, teamId);
  };
  const renameParticipant = async (uid, input, currentName) => {
    const nextName = input.value.trim();
    if (nextName === currentName) return;
    if (!nextName || nextName.length > 30) {
      setError('이름은 1~30자로 입력해 주세요.');
      input.value = currentName;
      return;
    }
    if (!await act('renameParticipant', { uid, name: nextName })) input.value = currentName;
  };
  const allTeamIds = room ? Array.from({ length: room.settings.teamCount }, (_, i) => `team${i + 1}`) : [];

  if (!user) return <main className="quiz-loading"><BrandMark /><p>게임을 준비하고 있어요…</p><p role="alert">{error}</p></main>;
  if (!roomId) return <main className="quiz-entry">
    <header className="quiz-entry-header"><a href={`${process.env.PUBLIC_URL}/#/`} aria-label="홈으로 돌아가기"><ArrowLeft size={23} /></a><BrandMark small /><span className="eyebrow">팀 대항 스피드 퀴즈</span></header>
    <div className="quiz-entry-layout"><section className="quiz-entry-intro"><span className="quiz-entry-sun" aria-hidden="true"><PencilLine size={88} strokeWidth={1.6} /></span><p className="eyebrow">준비, 시작, 그려요!</p><h1>상상하고.<br /><em>빠르게 그려요.</em></h1><p>친구들과 조를 만들고 함께 맞혀 보세요. 제한시간 안에 더 많이 맞히는 조가 승리해요!</p><div className="quiz-entry-steps"><span><strong>01</strong> 방 만들기</span><span><strong>02</strong> 친구 초대</span><span><strong>03</strong> 그리고 맞히기</span></div></section>
    <section className="quiz-entry-form"><span className="quiz-form-tab">게임 입장권</span><label>닉네임<input value={name} maxLength={30} placeholder="이름을 입력해 주세요" onChange={e => setName(e.target.value)} /></label><div className="quiz-form-split"><div className="quiz-form-group"><span className="eyebrow">사회자로 시작</span><h2>조를 모아 볼까요?</h2><label>조 개수<select value={teamCount} onChange={e => setTeamCount(Number(e.target.value))}>{Array.from({ length: 7 }, (_, i) => i + 2).map(count => <option key={count} value={count}>{count}개 조</option>)}</select></label><button className="game-button game-button--coral" onClick={create} disabled={busy}>방 만들기 <ArrowRight size={20} /></button></div><div className="quiz-form-or">또는</div><div className="quiz-form-group"><span className="eyebrow">게임 참가</span><h2>방 코드를 받았나요?</h2><label>6자리 방 코드<input aria-label="방 코드" placeholder="ABC123" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label><button className="game-button game-button--mint" onClick={() => join()} disabled={busy}>방 참가하기 <ArrowRight size={20} /></button></div></div><p role="alert" className="quiz-error">{error}</p></section></div>
  </main>;
  if (!room) return <main className="quiz-loading"><BrandMark /><p>방을 찾고 있어요…</p><p role="alert">{error}</p></main>;
  if (room.status === 'finished') return <Finale room={room} projector={projector} />;
  if (projector) return <main className="quiz-projector">
    <header><BrandMark small /><span className="quiz-live"><i /> 실시간 점수판</span><span className="quiz-projector-code">방 {roomId}</span></header>
    <div className="quiz-projector-stage"><div className="quiz-projector-intro"><p className="eyebrow">{room.round} / {room.settings.rounds} 라운드</p><h1>승부는<br />지금부터<span>!</span></h1><p>한 문제로 순위가 바뀔 수 있어요.</p></div><div className={`quiz-projector-timer${seconds <= 10 && active ? ' is-urgent' : ''}`}><Timer size={52} strokeWidth={2.3} /><strong>{seconds}</strong><span>초</span></div></div>
    <Scoreboard room={room} big /><footer>그려봐! · 팀 대항 스피드 퀴즈 <span>빨리 그리고 · 먼저 맞혀요</span></footer>
  </main>;
  if (!isHost && !ownTeam) return <main className="quiz-entry quiz-direct-join"><header className="quiz-entry-header"><BrandMark small /><span className="eyebrow">방 {roomId}</span></header><section className="quiz-direct-panel"><Users size={52} /><p className="eyebrow">초대받았어요</p><h1>함께해요!</h1><p>참가할 조를 고르고 이름을 확인해 주세요.</p>{!location.state?.nameEntered || editJoinName ? <label>닉네임<input value={name} maxLength={30} onChange={e => setName(e.target.value)} /></label> : <p className="quiz-direct-name">닉네임 <strong>{name}</strong> <button type="button" onClick={() => setEditJoinName(true)}>이름 수정</button></p>}<div className="quiz-join-team-options" role="group" aria-label="참가할 조 선택">{allTeamIds.map(id => { const count = Object.values(room.participants || {}).filter(player => player.teamId === id).length; const full = count >= room.settings.teamSize; return <button type="button" key={id} style={teamStyle(id)} className={selectedTeam === id ? 'is-selected' : ''} aria-pressed={selectedTeam === id} disabled={full || room.status !== 'lobby'} onClick={() => setSelectedTeam(id)}><strong>{teamLabel(room, id)}</strong><span>{count}/{room.settings.teamSize}명{full ? ' · 마감' : ''}</span></button>; })}</div><button className="game-button game-button--coral" onClick={joinSelectedTeam} disabled={busy || room.status !== 'lobby' || !allTeamIds.some(id => id === selectedTeam && Object.values(room.participants || {}).filter(player => player.teamId === id).length < room.settings.teamSize)}>선택한 조로 참가하기 <ArrowRight size={20} /></button><p role="alert">{error}</p></section></main>;
  if (room.status === 'lobby') return <main className="quiz-lobby">
    <header className="quiz-game-header"><BrandMark small /><span className="quiz-header-label"><i /> 입장 대기 중</span><span className="quiz-room-chip">방 코드 <strong>{roomId}</strong></span></header>
    <section className="quiz-lobby-hero"><div><p className="eyebrow">친구들이 모이고 있어요</p><h1>그릴 준비<br />됐나요<span>!</span></h1><p>방 코드를 공유하고 친구들이 모일 때까지 기다려 주세요.</p></div><div className="quiz-invite"><span className="eyebrow">친구 초대하기</span><strong>{roomId}</strong><div className="quiz-invite-actions"><button className="game-button game-button--mint" onClick={copyLink}><Link2 size={19} /> 초대 링크 복사</button><a href={`${shareUrl}?projector`} target="_blank" rel="noreferrer" className="quiz-icon-link" aria-label="빔프로젝터 점수판 열기"><MonitorPlay size={23} /></a></div><small>{shareUrl}</small></div></section>
    <div className="quiz-lobby-stage"><div className="quiz-lobby-title"><span className="eyebrow">참가 조{(isHost || room.participants[user.uid]?.teamId) && ' · 이름을 눌러 수정'}</span><span>{Object.values(room.participants || {}).filter(player => player.teamId).length} / {room.settings.teamCount * room.settings.teamSize} 명 참가</span></div><div className="quiz-team-lanes">{allTeamIds.map(id => { const players = Object.entries(room.participants || {}).filter(([, player]) => player.teamId === id); const readyCount = players.filter(([, player]) => player.ready).length; return <section className="quiz-team-lane" style={teamStyle(id)} key={id}><div className="quiz-lane-flag"><span >조</span><strong>{id.slice(4)}</strong></div><div className="quiz-lane-content"><div className="quiz-lane-heading"><h2>{isHost ? <input key={teamLabel(room, id)} aria-label={`${id.slice(4)}조 이름`} title="조 이름을 수정하세요" defaultValue={teamLabel(room, id)} maxLength={12} disabled={busy} onBlur={event => rename(id, event.currentTarget)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /> : teamLabel(room, id)}</h2><span>{readyCount}명 준비 · {players.length}/{room.settings.teamSize}명 입장</span></div><div className="quiz-lane-players">{players.map(([uid, player]) => <div className={`quiz-player${player.ready ? ' is-ready' : ''}`} key={uid}><span className="quiz-avatar">{initials(player.name)}</span><span className="quiz-player-name">{(isHost || uid === user.uid) ? <input aria-label={`${player.name} 이름`} title="참가자 이름을 수정하세요" defaultValue={player.name} maxLength={30} disabled={busy} onBlur={event => renameParticipant(uid, event.currentTarget, player.name)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /> : player.name}{uid === user.uid && <small> 나</small>}</span>{player.ready ? <Check size={19} /> : <span className="quiz-player-wait">대기 중</span>}{isHost && <select aria-label={`${player.name} 조 배정`} value={id} disabled={busy} onChange={e => act('assignTeamMember', { uid, teamId: e.target.value })}>{allTeamIds.map(target => <option key={target} value={target}>{teamLabel(room, target)}</option>)}</select>}</div>)}{players.length === 0 && <span className="quiz-empty-lane">빈자리 — 친구를 기다리는 중</span>}</div></div></section>; })}</div></div>
    <footer className="quiz-lobby-footer"><div><span className="eyebrow">다음 단계</span><strong>{isHost ? '친구들이 모이면 시작하세요.' : room.participants[user.uid]?.ready ? '준비 완료! 잠시만 기다려 주세요.' : '준비가 되면 버튼을 눌러 주세요.'}</strong><p role="status">{notice}</p><p role="alert">{error}</p></div>{isHost ? <button className="game-button game-button--coral" disabled={busy} onClick={() => act('startTeamRound')}><Play size={22} fill="currentColor" /> 1라운드 시작</button> : <button className={`game-button ${room.participants[user.uid]?.ready ? 'game-button--ghost' : 'game-button--mint'}`} disabled={busy} onClick={setReady}><Check size={22} /> {room.participants[user.uid]?.ready ? '준비 취소' : "준비 완료"}</button>}</footer>
  </main>;
  if (isHost) return <main className="quiz-host-live"><header className="quiz-game-header"><BrandMark small /><span className="quiz-header-label"><i /> 진행 중 · {room.round}/{room.settings.rounds}</span><span className="quiz-room-chip">방 코드 <strong>{roomId}</strong></span></header><div className="quiz-host-hero"><div><span className="eyebrow">사회자 진행 화면</span><h1>분위기를<br />이어가요!</h1><p>{active ? '각 조에서 그림을 그리고 정답을 맞히고 있어요.' : '시간이 끝났습니다. 다음 라운드를 준비해 주세요.'}</p><div className="quiz-host-links"><button className="game-button game-button--mint" onClick={copyLink}><Clipboard size={19} /> 초대 링크 복사</button><a className="game-button game-button--ghost" href={`${shareUrl}?projector`} target="_blank" rel="noreferrer"><MonitorPlay size={19} /> 빔프로젝터 화면</a></div></div><div className={`quiz-host-clock${seconds <= 10 && active ? ' is-urgent' : ''}`}><span>남은 시간</span><strong>{seconds}</strong><small>초</small></div></div><div className="quiz-host-bottom"><section><h2>현재 순위</h2><Scoreboard room={room} /></section><section className="quiz-host-action"><span className="eyebrow">{room.round} / {room.settings.rounds} 라운드</span><h2>{active ? '모두 열심히 진행 중!' : room.round === room.settings.rounds ? '우승 조를 발표해요!' : '다음 라운드 준비됐나요?'}</h2><p>{active ? '제한시간이 끝나면 다음 라운드를 시작할 수 있어요.' : '모두 준비되면 아래 버튼을 눌러 주세요.'}</p>{!active && <button className="game-button game-button--coral" disabled={busy} onClick={() => act(room.round === room.settings.rounds ? 'finishTeamRoom' : 'startTeamRound')}>{room.round === room.settings.rounds ? '우승 조 발표하기' : `${room.round + 1}라운드 시작`} <ArrowRight size={20} /></button>}<p role="status">{notice}</p><p role="alert">{error}</p></section></div></main>;
  if (!team) return <main className="quiz-loading"><BrandMark /><p>조를 찾고 있어요…</p><p role="alert">{error}</p></main>;
  return <main className={`quiz-play ${isDrawer ? 'quiz-play--drawer' : 'quiz-play--guesser'}`} style={teamStyle(ownTeam)}>
    <header className="quiz-play-header"><div className="quiz-play-brand"><BrandMark small /><span title={teamLabel(room, ownTeam)}>{teamLabel(room, ownTeam)}</span></div><div className="quiz-round-pill">{room.round} / {room.settings.rounds} 라운드</div><div className={`quiz-play-clock${seconds <= 10 && active ? ' is-urgent' : ''}`}><Timer size={23} /><strong>{seconds}</strong><span>초</span></div></header>
    <div className="quiz-play-grid"><section className="quiz-play-main"><div className="quiz-play-prompt"><div><span className="eyebrow">{isDrawer ? '그림을 그릴 차례예요' : room.participants?.[team.drawerUid]?.name ? `${room.participants[team.drawerUid].name}님이 그리고 있어요` : '팀원이 그리고 있어요'}</span><h1>{isDrawer ? word || '제시어를 불러오는 중…' : '무엇일까요?'}</h1></div><div className="quiz-question-counter">문제 <strong>#{team.questionNumber}</strong></div></div><div className="quiz-canvas-wrap"><Whiteboard roomId={roomId} documentPath={['teamRooms', roomId, 'teams', ownTeam]} currentDrawer={active ? team.drawerUid : null} currentUser={{ id: user.uid }} guessedPlayers={[]} participants={team.members || []} />{countdown > 0 && <div className="quiz-countdown" key={`${room.round}-${countdown}`}>{countdown}</div>}{!active && <div className="quiz-timeup"><Timer size={44} /><strong>시간 종료!</strong><span>사회자가 다음 라운드를 시작할 때까지 기다려 주세요.</span></div>}</div>{active && isDrawer && <button className="quiz-pass" disabled={busy} onClick={() => act('passTeamWord', { questionNumber: team.questionNumber })}>이 문제 패스 <ArrowRight size={18} /></button>}{active && !isDrawer && <form onSubmit={submit} className="quiz-answer-dock"><label htmlFor="quiz-answer">정답을 입력하세요</label><div><input id="quiz-answer" value={answer} maxLength={80} onChange={e => setAnswer(e.target.value)} placeholder="정답은…" autoComplete="off" /><button type="submit" disabled={busy || !answer.trim()} aria-label="정답 제출"><Send size={23} /></button></div></form>}</section><aside className="quiz-play-side"><div className="quiz-side-team"><span className="eyebrow">우리 조</span><h2>{teamLabel(room, ownTeam)}</h2><div className="quiz-crew-list">{team.members.map(uid => <span key={uid} className={uid === team.drawerUid ? 'is-drawer' : ''}><i>{initials(room.participants?.[uid]?.name)}</i>{room.participants?.[uid]?.name}{uid === team.drawerUid && <PencilLine size={17} />}</span>)}</div></div><div className="quiz-side-scores"><span className="eyebrow">조별 순위</span><Scoreboard room={room} /></div><div className="quiz-recent"><span className="eyebrow">최근 제출</span>{team.answers?.slice(-4).reverse().map((entry, i) => <p key={`${entry.at}-${i}`} className={entry.correct ? 'is-correct' : ''}>{entry.correct ? <Check size={16} /> : <span>×</span>} <strong>{entry.name}</strong> {entry.answer}</p>)}{!team.answers?.length && <p>아직 제출한 정답이 없어요.</p>}</div></aside></div>
    <div className={`quiz-feedback${notice.startsWith('정답!') ? ' is-correct' : ''}`} role="status">{notice && <><Sparkles size={20} /> {notice}</>}</div><p className="quiz-play-error" role="alert">{error}</p>
  </main>;
}
