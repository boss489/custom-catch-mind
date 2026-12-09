import React, {useState, useEffect, useRef, useCallback} from 'react';
import {doc, collection, addDoc, getDoc} from "firebase/firestore";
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
    const [words, setWords] = useState(null);
    const messageDebounceRef = useRef(null);

    const getRandomWords = (wordList, count) => {
        if (!Array.isArray(wordList) || !count) return [];
        const shuffled = [...wordList].sort(() => 0.5 - Math.random());
        return shuffled.slice(0, count);
    };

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
            const updatedCompletedDrawers = [
                ...(gameStatus.completedDrawers || []),
                gameStatus.currentDrawer,
            ].filter(Boolean);

            const roundComplete = updatedCompletedDrawers.length === participants.length;

            let updatedGameStatus;
            let message = '';

            if (roundComplete) {
                const newRound = (gameStatus.currentRound || 0) + 1;

                if (newRound > (gameSettings.rounds || 1)) {
                    updatedGameStatus = {
                        ...gameStatus,
                        isGameActive: false,
                        currentRound: gameStatus.currentRound,
                        currentDrawer: null,
                        timeRemaining: 0,
                        completedDrawers: [],
                        wordSelectionTime: 0,
                        selectedWord: null,
                        availableWords: [],
                        guessedPlayers: [],
                        revealedHints: [],
                        nextHintTime: null
                    };
                    message = "Game Over!";
                } else {
                    const firstDrawer = participants[0];
                    const selectedWords = getRandomWords(words, gameSettings.wordCount);

                    updatedGameStatus = {
                        ...gameStatus,
                        currentRound: newRound,
                        currentDrawer: firstDrawer?.id,
                        timeRemaining: gameSettings.drawTime || 60,
                        completedDrawers: [],
                        wordSelectionTime: 10,
                        selectedWord: null,
                        availableWords: selectedWords,
                        guessedPlayers: [],
                        revealedHints: [],
                        nextHintTime: null
                    };
                    message = `Round ${newRound} begins! ${firstDrawer?.name || 'Next player'} is now choosing a word!`;
                }
            } else {
                const remainingDrawers = participants.filter(
                    (p) => !updatedCompletedDrawers.includes(p.id)
                );
                const nextDrawer = remainingDrawers[0];
                const selectedWords = getRandomWords(words, gameSettings.wordCount);

                updatedGameStatus = {
                    ...gameStatus,
                    currentDrawer: nextDrawer?.id,
                    timeRemaining: gameSettings.drawTime || 60,
                    completedDrawers: updatedCompletedDrawers,
                    wordSelectionTime: 10,
                    selectedWord: null,
                    availableWords: selectedWords,
                    guessedPlayers: [],
                    revealedHints: [],
                    nextHintTime: null
                };
                message = `${nextDrawer?.name || 'Next player'} is now choosing a word!`;
            }

            await updateGameStatus(updatedGameStatus);

            const finalMessage = reason === 'all_guessed'
                ? `Everyone has guessed correctly! ${message}`
                : message;

            await addSystemMessage(finalMessage);

        } catch (error) {
            console.error("Error advancing game:", error);
        } finally {
            isProcessing.current = false;
        }
    }, [isRoomOwner, participants, gameStatus, words, gameSettings, updateGameStatus, addSystemMessage]);

    const selectWord = useCallback(async (word) => {
        if (!word || !gameStatus || !currentUser || gameStatus.currentDrawer !== currentUser.id) return;

        try {
            const hintTimes = calculateHintTimes(gameSettings.drawTime, gameSettings.hints);

            const updatedGameStatus = {
                ...gameStatus,
                selectedWord: word,
                wordSelectionTime: 0,
                timeRemaining: gameSettings.drawTime || 60,
                revealedHints: [],
                drawingData: [],
                nextHintTime: hintTimes[0] || null,
                guessedPlayers: []
            };

            await updateGameStatus(updatedGameStatus);

            const messagesRef = collection(db, "rooms", roomId, "messages");
            await addDoc(messagesRef, {
                text: `${currentUser.name || 'Player'} has selected a word to draw!`,
                sender: { id: "system", name: "System" },
                timestamp: new Date()
            });
        } catch (error) {
            console.error("Error selecting word:", error);
        }
    }, [currentUser, gameStatus, gameSettings.drawTime, gameSettings.hints, updateGameStatus, roomId]);

    useEffect(() => {
        if (gameStatus?.isGameActive && gameStatus.selectedWord && Array.isArray(participants)) {
            const nonDrawerCount = participants.length - 1;
            const allPlayersGuessed = (gameStatus.guessedPlayers?.length || 0) === nonDrawerCount;

            if (allPlayersGuessed && !isProcessing.current) {
                updateGameStatus(prev => ({
                    ...prev,
                    timeRemaining: 0
                }));
                advanceGame('all_guessed');
            }
        }
    }, [gameStatus?.guessedPlayers, participants?.length, gameStatus?.isGameActive, gameStatus?.selectedWord, advanceGame, updateGameStatus]);

    useEffect(() => {
        let timer;

        const updateTimer = async () => {
            if (!gameStatus?.isGameActive || isProcessing.current) return;

            let needsWordSelection = false;

            await updateGameStatus(prev => {
                if (!prev?.isGameActive) return prev;

                if (prev.wordSelectionTime > 0) {
                    needsWordSelection = (
                        prev.wordSelectionTime === 1 &&
                        !prev.selectedWord &&
                        prev.currentDrawer === currentUser?.id &&
                        Array.isArray(prev.availableWords) &&
                        prev.availableWords.length > 0
                    );

                    if (needsWordSelection) {
                        selectWord(gameStatus.availableWords[0]);
                    }

                    return {
                        ...prev,
                        wordSelectionTime: prev.wordSelectionTime - 1
                    };
                }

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
                    return {
                        ...prev,
                        timeRemaining: prev.timeRemaining - 1
                    };
                }

                if (prev.timeRemaining === 0 && !isProcessing.current) {
                    setTimeout(() => advanceGame('time_expired'), 0);
                }

                return prev;
            });
        };

        if (gameStatus?.isGameActive) {
            timer = setInterval(updateTimer, 1000);
        }

        return () => {
            if (timer) clearInterval(timer);
        };
    }, [gameStatus?.isGameActive, currentUser?.id, advanceGame, updateGameStatus, gameSettings.drawTime, gameSettings.hints, gameStatus?.availableWords, selectWord]);

    const startGame = async () => {
        if (!isRoomOwner || !Array.isArray(participants) || participants.length === 0) return;

        try {
            const wordsDocRef = doc(db, "words", "words");
            const docSnap = await getDoc(wordsDocRef);
            let defaultWords = [];
            if (docSnap.exists()) {
                defaultWords = docSnap.data().words || [];
            } else {
                defaultWords = ['apple', 'banana', 'elephant', 'bicycle', 'rainbow', 'pizza', 'robot', 'castle', 'mountain', 'snowman'];
            }

            const customWords = gameSettings.customWords
                ? gameSettings.customWords.split(",").map(word => word.trim())
                : [];

            const combinedWords = [...defaultWords, ...customWords];
            setWords(combinedWords);

            const firstDrawer = participants[0];
            const selectedWords = getRandomWords(combinedWords, gameSettings.wordCount);

            const initialGameStatus = {
                isGameActive: true,
                currentRound: 1,
                currentDrawer: firstDrawer?.id,
                timeRemaining: gameSettings.drawTime || 60,
                completedDrawers: [],
                wordSelectionTime: 10,
                selectedWord: null,
                availableWords: selectedWords,
                revealedHints: [],
                nextHintTime: null,
                guessedPlayers: [],
                playerScores: participants.reduce((acc, p) => ({ ...acc, [p.id]: 0 }), {})
            };

            isProcessing.current = false;
            await updateGameStatus(initialGameStatus);

            const messagesRef = collection(db, "rooms", roomId, "messages");
            await addDoc(messagesRef, {
                text: `Game is starting! First round begins. ${firstDrawer?.name || 'First player'} is now choosing a word to draw!`,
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
                        <span className="eyebrow">READY TO PLAY?</span>
                        <h2>Players <span>{participants.length}/{gameSettings.maxPlayers || 4}</span></h2>
                    </div>
                    <ol className="classic-round__players">
                        {participants.map((p, index) => (
                            <li key={p.id}>
                                <span className="classic-round__avatar">{(p.name || '?').slice(0, 1).toUpperCase()}</span>
                                <span className="classic-round__player-name">{p.name}{p.isOwner && <Crown size={16} aria-label="방장" />}</span>
                                <span className="classic-round__number">{String(index + 1).padStart(2, '0')}</span>
                                {isRoomOwner && !p.isOwner && <button className="classic-round__remove" onClick={() => removeParticipant(p.id)}>Remove</button>}
                            </li>
                        ))}
                    </ol>
                    {isRoomOwner ? <button onClick={startGame} className="game-button game-button--coral classic-round__start"><Sparkles size={20} /> Start game</button> : <p className="classic-round__hint">The host will start when everyone is in.</p>}
                </>
            ) : (
                <>
                    <div className="classic-round__heading">
                        <span className="eyebrow">NOW PLAYING</span>
                        <h2>Round {gameStatus.currentRound}<span> / {gameSettings.rounds}</span></h2>
                    </div>
                    <div className="classic-round__live">
                        <span className="classic-round__drawer">Drawing <strong>{drawer?.name || 'Choosing'}</strong></span>
                        {gameStatus.wordSelectionTime === 0 ? (
                            <>
                                <span className="classic-round__word">{isDrawer ? `Your word: ${gameStatus.selectedWord}` : getMaskedWord(gameStatus.selectedWord, gameStatus.revealedHints)}</span>
                                {!isDrawer && <small>Hints left {Math.max(0, (gameSettings.hints || 0) - (gameStatus.revealedHints?.length || 0))}</small>}
                                <span className="classic-round__timer"><Timer size={24} /> {gameStatus.timeRemaining}<small>sec</small></span>
                            </>
                        ) : (
                            <>
                                <span className="classic-round__word">{isDrawer ? 'Pick a word!' : 'Choosing a word'}</span>
                                <span className="classic-round__timer"><Timer size={24} /> {gameStatus.wordSelectionTime}<small>sec</small></span>
                            </>
                        )}
                    </div>
                    {isDrawer && gameStatus.wordSelectionTime > 0 && <div className="classic-round__choices">
                        {(gameStatus.availableWords || []).map((word, index) => <button key={`${word}-${index}`} onClick={() => selectWord(word)}>{word}</button>)}
                    </div>}
                    <div className="classic-round__score-heading"><span className="eyebrow">SCOREBOARD</span><strong>POINTS</strong></div>
                    <ol className="classic-round__scores">
                        {rankings.map((p, index) => <li key={p.id} className={p.id === gameStatus.currentDrawer ? 'is-drawer' : ''}>
                            <span className="classic-round__rank">{index + 1}</span><span>{p.name}</span><strong>{gameStatus.playerScores?.[p.id] || 0}</strong>
                        </li>)}
                    </ol>
                    <div className="classic-round__order"><span className="eyebrow">DRAWING ORDER</span><p>{participants.map((p) => <span key={p.id} className={gameStatus.completedDrawers?.includes(p.id) ? 'is-done' : p.id === gameStatus.currentDrawer ? 'is-current' : ''}>{p.name}</span>)}</p></div>
                </>
            )}
        </div>
    );
};

export default GameRound;
