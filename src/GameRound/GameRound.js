import React, {useState, useEffect, useRef, useCallback} from 'react';
import {collection, addDoc} from "firebase/firestore";
import { db } from "../firebaseConfig";
import { Crown, Timer, Sparkles } from 'lucide-react';
import './GameRound.css';

const GameRound = ({
                       roomId = '',
                       participants = [],
                       gameSettings = {},
                       currentUser = null,
                       isRoomOwner = false,
                       gameStatus = {},
                       updateGameStatus = () => {},
                       removeParticipant = () => {}
                   }) => {
    const isProcessing = useRef(false);
    const advanceGameRef = useRef(null);
    const [prompt, setPrompt] = useState('');
    const messageDebounceRef = useRef(null);

    const calculateHintTimes = (drawTime, numHints) => {
        if (!drawTime || !numHints) return [];
        const interval = Math.floor(drawTime / (numHints + 1));
        return Array.from({ length: numHints }, (_, i) => drawTime - interval * (i + 1));
    };

    const getRandomUnrevealedPosition = (word, revealedPositions) => {
        if (!word || !Array.isArray(revealedPositions)) return null;
        const availablePositions = Array.from({ length: word.length })
            .map((_, i) => i)
            .filter(pos => !revealedPositions.includes(pos));
        return availablePositions.length > 0
            ? availablePositions[Math.floor(Math.random() * availablePositions.length)]
            : null;
    };

    const addSystemMessage = useCallback(async (message) => {
        if (!roomId || !message) return;

        if (messageDebounceRef.current) {
            clearTimeout(messageDebounceRef.current);
        }

        messageDebounceRef.current = setTimeout(async () => {
            try {
                const messagesRef = collection(db, "rooms", roomId, "messages");
                await addDoc(messagesRef, {
                    text: message,
                    sender: { id: "system", name: "System" },
                    timestamp: new Date()
                });
            } catch (error) {
                console.error("Error adding system message:", error);
            }
        }, 500);
    }, [roomId]);

    const advanceGame = useCallback(async (reason = 'time_expired') => {
        if (!isRoomOwner || isProcessing.current || !gameStatus || !Array.isArray(participants)) return;
        isProcessing.current = true;

        try {
            let message = '';
            const changed = await updateGameStatus(current => {
                if (!current.isGameActive || !current.selectedWord ||
                    current.currentRound !== gameStatus.currentRound ||
                    current.currentDrawer !== gameStatus.currentDrawer ||
                    current.selectedWord !== gameStatus.selectedWord) return current;
                if (reason === 'all_guessed' &&
                    (current.guessedPlayers?.length || 0) < participants.length - 1) return current;
                if (reason === 'time_expired' && current.timeRemaining > 0) return current;

                const completedDrawers = [
                    ...(current.completedDrawers || []), current.currentDrawer
                ].filter(Boolean);
                const roundComplete = completedDrawers.length >= participants.length;
                let nextDrawer;
                let nextRound = current.currentRound;
                if (roundComplete) {
                    nextRound += 1;
                    if (nextRound > (gameSettings.rounds || 1)) {
                        message = "게임이 종료됐습니다!";
                        return { ...current, isGameActive: false, currentDrawer: null,
                            timeRemaining: 0, completedDrawers: [], selectedWord: null,
                            guessedPlayers: [], revealedHints: [], nextHintTime: null };
                    }
                    nextDrawer = participants[0];
                    message = `${nextRound}라운드 시작! ${nextDrawer?.name || '다음 참가자'}님이 제시어를 입력하고 있습니다.`;
                } else {
                    nextDrawer = participants.find(p => !completedDrawers.includes(p.id));
                    message = `${nextDrawer?.name || '다음 참가자'}님이 제시어를 입력하고 있습니다.`;
                }
                return { ...current, currentRound: nextRound, currentDrawer: nextDrawer?.id,
                    timeRemaining: gameSettings.drawTime || 60,
                    completedDrawers: roundComplete ? [] : completedDrawers,
                    selectedWord: null, guessedPlayers: [], revealedHints: [], nextHintTime: null };
            });
            if (!changed) return;

            const finalMessage = reason === 'all_guessed'
                ? `모두 정답을 맞혔습니다! ${message}`
                : message;

            await addSystemMessage(finalMessage);

        } catch (error) {
            console.error("Error advancing game:", error);
        } finally {
            isProcessing.current = false;
        }
    }, [isRoomOwner, participants, gameStatus, gameSettings, updateGameStatus, addSystemMessage]);
    advanceGameRef.current = advanceGame;

    const selectWord = useCallback(async (value) => {
        const word = value.trim();
        if (!word || word.length > 40 || !gameStatus || !currentUser || gameStatus.currentDrawer !== currentUser.id) return;

        try {
            const hintTimes = calculateHintTimes(gameSettings.drawTime, gameSettings.hints);

            const changed = await updateGameStatus(current => {
                if (!current.isGameActive || current.selectedWord ||
                    current.currentDrawer !== currentUser.id ||
                    current.currentRound !== gameStatus.currentRound) return current;
                return { ...current, selectedWord: word,
                    timeRemaining: gameSettings.drawTime || 60,
                    revealedHints: [], nextHintTime: hintTimes[0] || null,
                    guessedPlayers: [] };
            });
            if (!changed) return;
            setPrompt('');

            const messagesRef = collection(db, "rooms", roomId, "messages");
            await addDoc(messagesRef, {
                text: `${currentUser.name || '참가자'}님이 제시어를 정했습니다!`,
                sender: { id: "system", name: "System" },
                timestamp: new Date()
            });
        } catch (error) {
            console.error("Error selecting word:", error);
        }
    }, [currentUser, gameStatus, gameSettings.drawTime, gameSettings.hints, updateGameStatus, roomId]);

    useEffect(() => {
        if (isRoomOwner && gameStatus?.isGameActive && gameStatus.selectedWord && Array.isArray(participants)) {
            const nonDrawerCount = participants.length - 1;
            const allPlayersGuessed = (gameStatus.guessedPlayers?.length || 0) === nonDrawerCount;

            if (allPlayersGuessed && !isProcessing.current) {
                advanceGame('all_guessed');
            }
        }
    }, [isRoomOwner, gameStatus?.guessedPlayers, participants?.length, participants, gameStatus?.isGameActive, gameStatus?.selectedWord, advanceGame]);

    useEffect(() => {
        let timer;

        const updateTimer = async () => {
            if (isProcessing.current) return;
            let expired = false;
            try {
                await updateGameStatus(prev => {
                    if (!prev?.isGameActive || !prev.selectedWord) return prev;

                    if (prev.timeRemaining > 0) {
                        if (prev.nextHintTime === prev.timeRemaining) {
                            const newPosition = getRandomUnrevealedPosition(
                                prev.selectedWord,
                                prev.revealedHints
                            );
                            if (newPosition !== null) {
                                const hintTimes = calculateHintTimes(
                                    gameSettings.drawTime,
                                    gameSettings.hints
                                );
                                const nextTime = hintTimes.find(time => time < prev.timeRemaining);

                                return {
                                    ...prev,
                                    revealedHints: [...(prev.revealedHints || []), newPosition],
                                    nextHintTime: nextTime || null,
                                    timeRemaining: prev.timeRemaining - 1
                                };
                            }
                        }
                        return { ...prev, timeRemaining: prev.timeRemaining - 1 };
                    }

                    expired = prev.timeRemaining <= 0;
                    return prev;
                });
                if (expired) advanceGameRef.current?.('time_expired');
            } catch (error) {
                console.error("Error updating timer:", error);
            }
        };

        if (isRoomOwner && gameStatus?.isGameActive && gameStatus?.selectedWord) {
            timer = setInterval(updateTimer, 1000);
        }

        return () => {
            if (timer) clearInterval(timer);
        };
    }, [isRoomOwner, gameStatus?.isGameActive, gameStatus?.selectedWord, updateGameStatus, gameSettings.drawTime, gameSettings.hints]);

    const startGame = async () => {
        if (!isRoomOwner || !Array.isArray(participants) || participants.length === 0) return;

        try {
            const firstDrawer = participants[0];

            const initialGameStatus = {
                isGameActive: true,
                currentRound: 1,
                currentDrawer: firstDrawer?.id,
                timeRemaining: gameSettings.drawTime || 60,
                completedDrawers: [],
                selectedWord: null,
                revealedHints: [],
                nextHintTime: null,
                guessedPlayers: [],
                playerScores: participants.reduce((acc, p) => ({ ...acc, [p.id]: 0 }), {})
            };

            isProcessing.current = false;
            await updateGameStatus(initialGameStatus);

            const messagesRef = collection(db, "rooms", roomId, "messages");
            await addDoc(messagesRef, {
                text: `게임 시작! 1라운드에서 ${firstDrawer?.name || '첫 참가자'}님이 제시어를 입력하고 있습니다.`,
                sender: { id: "system", name: "System" },
                timestamp: new Date()
            });
        } catch (error) {
            console.error("Error starting game:", error);
            isProcessing.current = false;
        }
    };

    const getMaskedWord = (word, revealedPositions) => {
        if (!word) return '';
        if (!Array.isArray(revealedPositions)) return '_ '.repeat(word.length).trim();

        return word
            .split('')
            .map((letter, index) => revealedPositions.includes(index) ? letter : '_')
            .join(' ');
    };
    const isDrawer = currentUser?.id === gameStatus.currentDrawer;
    const drawer = participants.find((p) => p.id === gameStatus.currentDrawer);
    const rankings = [...participants].sort((a, b) =>
        (gameStatus.playerScores?.[b.id] || 0) - (gameStatus.playerScores?.[a.id] || 0)
    );

    return (
        <div className="classic-round">
            {!gameStatus.isGameActive ? (
                <>
                    <div className="classic-round__heading">
                        <span className="eyebrow">게임 준비</span>
                        <h2>참가자 <span>{participants.length}/{gameSettings.maxPlayers || 4}</span></h2>
                    </div>
                    <ol className="classic-round__players">
                        {participants.map((p, index) => (
                            <li key={p.id}>
                                <span className="classic-round__avatar">{(p.name || '?').slice(0, 1).toUpperCase()}</span>
                                <span className="classic-round__player-name">{p.name}{p.isOwner && <Crown size={16} aria-label="방장" />}</span>
                                <span className="classic-round__number">{String(index + 1).padStart(2, '0')}</span>
                                {isRoomOwner && !p.isOwner && <button className="classic-round__remove" onClick={() => removeParticipant(p.id)}>내보내기</button>}
                            </li>
                        ))}
                    </ol>
                    {isRoomOwner ? <button onClick={startGame} className="game-button game-button--coral classic-round__start"><Sparkles size={20} /> 게임 시작</button> : <p className="classic-round__hint">방장이 게임을 시작할 때까지 기다려 주세요.</p>}
                </>
            ) : (
                <>
                    <div className="classic-round__heading">
                        <span className="eyebrow">진행 중</span>
                        <h2>{gameStatus.currentRound}라운드<span> / {gameSettings.rounds}</span></h2>
                    </div>
                    <div className="classic-round__live">
                        <span className="classic-round__drawer">출제자 <strong>{drawer?.name || '선정 중'}</strong></span>
                        {gameStatus.selectedWord ? (
                            <>
                                <span className="classic-round__word">{isDrawer ? `제시어: ${gameStatus.selectedWord}` : getMaskedWord(gameStatus.selectedWord, gameStatus.revealedHints)}</span>
                                {!isDrawer && <small>남은 힌트 {Math.max(0, (gameSettings.hints || 0) - (gameStatus.revealedHints?.length || 0))}</small>}
                                <span className="classic-round__timer"><Timer size={24} /> {gameStatus.timeRemaining}<small>초</small></span>
                            </>
                        ) : <span className="classic-round__word">{isDrawer ? '제시어를 입력해 주세요!' : '출제자가 제시어를 정하고 있어요'}</span>}
                    </div>
                    {isDrawer && !gameStatus.selectedWord && <form className="classic-round__prompt" onSubmit={event => { event.preventDefault(); selectWord(prompt); }}><input aria-label="제시어 입력" value={prompt} maxLength={40} onChange={event => setPrompt(event.target.value)} placeholder="그림으로 표현할 제시어" /><button type="submit" disabled={!prompt.trim()}>제시어 확정</button></form>}
                    <div className="classic-round__score-heading"><span className="eyebrow">점수판</span><strong>점수</strong></div>
                    <ol className="classic-round__scores">
                        {rankings.map((p, index) => <li key={p.id} className={p.id === gameStatus.currentDrawer ? 'is-drawer' : ''}>
                            <span className="classic-round__rank">{index + 1}</span><span>{p.name}</span><strong>{gameStatus.playerScores?.[p.id] || 0}</strong>
                        </li>)}
                    </ol>
                    <div className="classic-round__order"><span className="eyebrow">출제 순서</span><p>{participants.map((p) => <span key={p.id} className={gameStatus.completedDrawers?.includes(p.id) ? 'is-done' : p.id === gameStatus.currentDrawer ? 'is-current' : ''}>{p.name}</span>)}</p></div>
                </>
            )}
        </div>
    );
};

export default GameRound;
