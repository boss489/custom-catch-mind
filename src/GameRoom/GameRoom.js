import React, { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    collection,
    addDoc,
    runTransaction
} from "firebase/firestore";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { db } from "../firebaseConfig";
import ChatBox from "../ChatBox/ChatBox";
import QRCodeComponent from "../QRComponent/QRCodeComponent";
import GameSettings from "../GameSettings/GameSettings";
import GameRound from "../GameRound/GameRound";
import Whiteboard from "../Whiteboard/Whiteboard";
import BrandMark from "../BrandMark";
import { Copy, DoorOpen, Users } from "lucide-react";
import "./GameRoom.css";

function GameRoom() {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const [participants, setParticipants] = useState([]);
    const [currentUser, setCurrentUser] = useState(null);
    const [isRoomActive, setIsRoomActive] = useState(true);
    const [isUserJoined, setIsUserJoined] = useState(false);
    const [isRoomOwner, setIsRoomOwner] = useState(false);
    const [joinName, setJoinName] = useState('');
    const [isEditingJoinName, setIsEditingJoinName] = useState(false);
    const [joinError, setJoinError] = useState('');
    const [isJoining, setIsJoining] = useState(false);
    const [copyStatus, setCopyStatus] = useState('초대 링크');
    const [gameSettings, setGameSettings] = useState({ maxPlayers: 4, drawTime: 90, rounds: 3, hints: 2 });
    const auth = getAuth();

    const [gameStatus, setGameStatus] = useState({
        isGameActive: false,
        currentRound: 1,
        currentDrawer: null,
        timeRemaining: gameSettings.drawTime,
        completedDrawers: [],
        selectedWord: '',
        revealedHints: [],
        nextHintTime: null,
        guessedPlayers: [], // New
        playerScores: participants.reduce((acc, p) => ({ ...acc, [p.id]: 0 }), {}) // New
    });

    // Function to join the room
    const joinRoom = useCallback(async (user) => {
        const name = joinName.trim();
        if (!user || isUserJoined || !name) return;

        try {
            setIsJoining(true);
            setJoinError('');
            const roomRef = doc(db, "rooms", roomId);
            const roomSnap = await getDoc(roomRef);

            if (roomSnap.exists()) {
                const roomData = roomSnap.data();
                const roomParticipants = roomData.participants || [];
                const existingParticipant = roomParticipants.find(participant => participant.id === user.id);

                if (existingParticipant) {
                    setCurrentUser({ ...user, name: existingParticipant.name || name });
                    setJoinName(existingParticipant.name || name);
                    setIsUserJoined(true);
                    return;
                }

                // Check if game is currently active
                if (roomData.gameStatus?.isGameActive) {
                    setJoinError("게임이 진행 중이라 지금은 입장할 수 없습니다.");
                    return;
                }

                // Check if room has reached max players
                const maxPlayers = roomData.gameSettings?.maxPlayers || 4;
                if (roomParticipants.length >= maxPlayers) {
                    setJoinError("방이 가득 찼습니다.");
                    return;
                }

                await updateDoc(roomRef, {
                    participants: [...roomParticipants, { id: user.id, name, isGuest: user.isGuest || false, isOwner: false }]
                });
                const messagesRef = collection(db, "rooms", roomId, "messages");
                await addDoc(messagesRef, {
                    text: `${name}님이 방에 입장했습니다.`,
                    sender: {id: "system", name: "System"},
                    timestamp: new Date()
                });

                setCurrentUser({ ...user, name });
                setIsUserJoined(true);
            } else {
                setJoinError("방을 찾을 수 없습니다.");
            }
        } catch (error) {
            console.error("Error joining room:", error);
            setJoinError("방에 입장하지 못했습니다. 다시 시도해 주세요.");
        } finally {
            setIsJoining(false);
        }
    }, [roomId, isUserJoined, joinName]);

    // Real-time room listener
    useEffect(() => {
        if (!roomId) return;

        // Set up a real-time listener on the room document
        const roomRef = doc(db, "rooms", roomId);
        const unsubscribe = onSnapshot(roomRef, (docSnapshot) => {
            if (docSnapshot.exists()) {
                const roomData = docSnapshot.data();

                // Update participants in real-time
                setParticipants((roomData.participants || []).map((participant, index) => ({
                    ...participant,
                    name: participant.name || `사용자${index + 1}`
                })));

                // Check if current user is the owner
                if (currentUser) {
                    const userParticipant = roomData.participants.find(
                        p => p.id === currentUser.id
                    );

                    if (!userParticipant) {
                        setIsUserJoined(false);
                        setIsRoomOwner(false);
                    } else {
                        setIsUserJoined(true);
                        const userIndex = roomData.participants.findIndex(p => p.id === currentUser.id);
                        const userName = userParticipant.name || `사용자${userIndex + 1}`;
                        if (currentUser.name !== userName) {
                            setCurrentUser(previous => previous && ({ ...previous, name: userName }));
                        }
                        setIsRoomOwner(userParticipant.isOwner || false);
                    }
                }

                // Update game settings when they change
                if (roomData.gameSettings) {
                    setGameSettings(roomData.gameSettings);
                }

                if (roomData?.gameStatus) {
                    setGameStatus(roomData.gameStatus);
                }

                // Check if room still exists
                if (!roomData.participants || roomData.participants.length === 0) {
                    setIsRoomActive(false);
                    navigate("/");
                }
            } else {
                // Room has been deleted
                setIsRoomActive(false);
                navigate("/");
            }
        }, (error) => {
            console.error("Error listening to room updates:", error);
            navigate("/");
        });

        return () => unsubscribe(); // Cleanup listener
    }, [roomId, navigate, currentUser]);

    // Authentication and user setup
    useEffect(() => {
        const storedGuest = localStorage.getItem("guestUser");

        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (firebaseUser) {
                const userData = {
                    id: firebaseUser.uid,
                    name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || "",
                    email: firebaseUser.email,
                    isGuest: firebaseUser.isAnonymous
                };
                setCurrentUser(userData);
                setJoinName(userData.name);
            } else if (storedGuest) {
                const guestUser = JSON.parse(storedGuest);
                guestUser.name ||= "";
                setCurrentUser(guestUser);
                setJoinName(guestUser.name);
            }
        });

        return () => unsubscribe();
    }, [auth]);

    // 방 나가기 function
    const leaveRoom = useCallback(async () => {
        if (!currentUser || !roomId) return;

        try {
            const roomRef = doc(db, "rooms", roomId);
            const roomSnap = await getDoc(roomRef);

            if (roomSnap.exists()) {
                const roomData = roomSnap.data();

                // Filter out the current user from participants
                const updatedParticipants = roomData.participants.filter(
                    participant => participant.id !== currentUser.id
                );

                // Announce in the chat that the user left
                const messagesRef = collection(db, "rooms", roomId, "messages");
                await addDoc(messagesRef, {
                    text: `${currentUser.name}님이 방에서 나갔습니다.`,
                    sender: {
                        id: "system",
                        name: "System"
                    },
                    timestamp: new Date()
                });

                // If the owner is leaving and there are other participants
                if (isRoomOwner && updatedParticipants.length > 0) {
                    // Transfer ownership to the first participant
                    updatedParticipants[0].isOwner = true;
                    await updateDoc(roomRef, {
                        participants: updatedParticipants,
                        ownerName: updatedParticipants[0].name
                    });
                }
                // If the owner is leaving and no participants remain
                else if (isRoomOwner) {
                    // Delete the room
                    await deleteDoc(roomRef);
                }
                // If not the owner, just update participants
                else {
                    await updateDoc(roomRef, {
                        participants: updatedParticipants
                    });
                }
            }
        } catch (error) {
            console.error("Error leaving room:", error);
        }
    }, [currentUser, roomId, isRoomOwner]);

    // Handle page unload
    useEffect(() => {
        const handleBeforeUnload = async (event) => {
            event.preventDefault();
            await leaveRoom();
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [leaveRoom]);

    // Manual leave handler
    const handleManualLeave = async () => {
        await leaveRoom();
        navigate("/");
    };

    // Invite Link Handler
    const handleInviteLink = useCallback(() => {
        // Generate an invite link with roomId as a query parameter
        const inviteLink = `${window.location.origin}${process.env.PUBLIC_URL}/#/?roomId=${roomId}`;

        // Use the Clipboard API to copy the link
        navigator.clipboard.writeText(inviteLink)
            .then(() => {
                // Update button text to show successful copy
                setCopyStatus('복사 완료!');

                // Reset button text after 2 seconds
                setTimeout(() => {
                    setCopyStatus('초대 링크');
                }, 2000);
            })
            .catch(err => {
                console.error('Failed to copy: ', err);
                alert('초대 링크를 복사하지 못했습니다.');
            });
    }, [roomId]);

    const removeParticipant = async (participantId) => {
        if (!isRoomOwner || !roomId) {
            alert("방장만 참가자를 내보낼 수 있습니다.");
            return;
        }

        try {
            const roomRef = doc(db, "rooms", roomId);
            const roomSnap = await getDoc(roomRef);

            if (roomSnap.exists()) {
                const roomData = roomSnap.data();

                const updatedParticipants = roomData.participants.filter(
                    (participant) => participant.id !== participantId
                );

                await updateDoc(roomRef, {
                    participants: updatedParticipants,
                });

                // Announce the removal in the chat
                const removedParticipant = roomData.participants.find(
                    (p) => p.id === participantId
                );
                const messagesRef = collection(db, "rooms", roomId, "messages");
                await addDoc(messagesRef, {
                    text: `${roomData.ownerName}님이 ${removedParticipant.name}님을 방에서 내보냈습니다.`,
                    sender: { id: "system", name: "System" },
                    timestamp: new Date(),
                });
            }
        } catch (error) {
            console.error("Error removing participant:", error);
            alert("참가자를 내보내지 못했습니다.");
        }
    };

    const updateGameStatus = useCallback(async (newState) => {
        const gameDocRef = doc(db, "rooms", roomId);
        return runTransaction(db, async (transaction) => {
            const roomSnap = await transaction.get(gameDocRef);
            if (!roomSnap.exists()) throw new Error("방을 찾을 수 없습니다.");
            const current = roomSnap.data().gameStatus || {};
            const next = typeof newState === "function" ? newState(current) : newState;
            if (next === current) return false;
            const updates = { gameStatus: next };
            if (next.currentDrawer !== current.currentDrawer ||
                next.isGameActive !== current.isGameActive) updates.drawingData = [];
            transaction.update(gameDocRef, updates);
            return true;
        });
    }, [roomId]);

    // Render the room UI
    if (!isRoomActive) {
        return <div className="classic-room"><p>방에서 나가는 중…</p></div>;
    }
    if (!currentUser) return <main className="classic-room__join"><BrandMark /><p>참가 정보를 불러오는 중…</p></main>;
    if (!isUserJoined) return <main className="classic-room__join"><BrandMark /><section><span className="eyebrow">개인전 참가 · 방 {roomId}</span><h1>어떤 이름으로<br />함께할까요?</h1><p>입장 전에 닉네임을 확인해 주세요.</p><form onSubmit={event => { event.preventDefault(); joinRoom(currentUser); }}>{isEditingJoinName || !joinName.trim() ? <><label htmlFor="room-join-name">참가자 이름</label><input id="room-join-name" value={joinName} maxLength={30} onChange={event => setJoinName(event.target.value)} placeholder="이름을 입력해 주세요" autoComplete="nickname" required /></> : <p className="classic-room__join-name">참가자 이름 <strong>{joinName}</strong> <button type="button" onClick={() => setIsEditingJoinName(true)}>이름 수정</button></p>}<button className="game-button game-button--coral" type="submit" disabled={isJoining || !joinName.trim()}>{isJoining ? '입장 중…' : '이 이름으로 참가하기'}</button></form>{joinError && <p role="alert">{joinError}</p>}<button className="classic-room__join-back" onClick={() => navigate('/')}>돌아가기</button></section></main>;

    return (
        <div className="classic-room">
            <header className="classic-room__header">
                <BrandMark small />
                <span className="classic-room__mode"><Users size={18} /> 개인전</span>
                <span className="classic-room__code">방 코드 <strong>{roomId}</strong></span>
                <button className="classic-room__share" onClick={handleInviteLink}><Copy size={18} /> {copyStatus === '복사 완료!' ? '복사 완료!' : '초대 링크 복사'}</button>
            </header>

            <main className="classic-room__stage">
                <section className="classic-room__canvas">
                    <div className="classic-room__canvas-heading"><span className="eyebrow">그림판</span><span>그림을 보고 정답을 맞혀 보세요.</span></div>
                    {gameStatus.isGameActive && gameStatus.selectedWord ? (
                        <Whiteboard
                            roomId={roomId}
                            currentDrawer={gameStatus.currentDrawer}
                            currentUser={currentUser}
                            guessedPlayers={gameStatus.guessedPlayers}
                            participants={participants}
                        />
                    ) : <div className="classic-room__waiting">{gameStatus.isGameActive ? '제시어 입력을 기다리는 중' : '참가자를 기다리는 중'}<span className="classic-room__waiting-dots">...</span></div>}
                </section>
                <aside className="classic-room__side">
                    {!gameStatus.isGameActive && (
                        <GameSettings
                            roomId={roomId}
                            isRoomOwner={isRoomOwner}
                            initialSettings={gameSettings}
                        />
                    )}
                    <GameRound
                        roomId={roomId}
                        participants={participants}
                        gameSettings={gameSettings}
                        currentUser={currentUser}
                        isRoomOwner={isRoomOwner}
                        gameStatus={gameStatus}
                        updateGameStatus={updateGameStatus}
                        removeParticipant={removeParticipant}
                    />
                </aside>
                <aside className="classic-room__chat">
                    <div className="classic-room__chat-heading"><span className="eyebrow">실시간 채팅</span><span>정답을 입력해 보세요</span></div>
                    {currentUser && (
                        <ChatBox
                            roomId={roomId}
                            currentUser={currentUser}
                            participants={participants}
                            gameSettings={gameSettings}
                        />
                    )}
                </aside>
            </main>

            <footer className="classic-room__footer">
                <button className="classic-room__leave" onClick={handleManualLeave}><DoorOpen size={17} /> 방 나가기</button>
                <div className="classic-room__qr"><QRCodeComponent roomId={roomId}/></div>
            </footer>
        </div>
    );
};
export default GameRoom;
