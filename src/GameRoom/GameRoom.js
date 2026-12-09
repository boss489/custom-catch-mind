import React, { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    collection,
    addDoc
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
    const [copyStatus, setCopyStatus] = useState('초대 링크');
    const [gameSettings, setGameSettings] = useState({ maxPlayers: 4, drawTime: 90, rounds: 3, wordCount: 3, hints: 2, customWords: '' });
    const auth = getAuth();

    const [gameStatus, setGameStatus] = useState({
        isGameActive: false,
        currentRound: 1,
        currentDrawer: null,
        timeRemaining: gameSettings.drawTime,
        completedDrawers: [],
        wordSelectionTime: 10,
        selectedWord: '',
        availableWords: [],
        revealedHints: [],
        nextHintTime: null,
        guessedPlayers: [], // New
        playerScores: participants.reduce((acc, p) => ({ ...acc, [p.id]: 0 }), {}) // New
    });

    // Function to join the room
    const joinRoom = useCallback(async (user) => {
        if (!user || isUserJoined) return;

        try {
            const roomRef = doc(db, "rooms", roomId);
            const roomSnap = await getDoc(roomRef);

            if (roomSnap.exists()) {
                const roomData = roomSnap.data();

                // Check if game is currently active
                if (roomData.gameStatus?.isGameActive) {
                    alert("게임이 진행 중이라 지금은 입장할 수 없습니다.");
                    navigate("/");
                    return;
                }

                // Check if room has reached max players
                const maxPlayers = roomData.gameSettings?.maxPlayers || 4;
                if (roomData.participants.length >= maxPlayers) {
                    alert("방이 가득 찼습니다.");
                    navigate("/");
                    return;
                }

                // Check if user is already in the room
                const isAlreadyInRoom = roomData.participants.some(
                    participant => participant.id === user.id
                );

                if (!isAlreadyInRoom) {
                    // Add user to the room
                    await updateDoc(roomRef, {
                        participants: [
                            ...roomData.participants,
                            {
                                id: user.id,
                                name: user.name,
                                isGuest: user.isGuest || false,
                                isOwner: false
                            }
                        ]
                    });
                }
                // Add a system message to the chat
                const messagesRef = collection(db, "rooms", roomId, "messages");
                await addDoc(messagesRef, {
                    text: `${user.name}님이 방에 입장했습니다.`,
                    sender: {id: "system", name: "System"},
                    timestamp: new Date()
                });

                setIsUserJoined(true);
            } else {
                // Room doesn't exist
                alert("방을 찾을 수 없습니다.");
                navigate("/");
            }
        } catch (error) {
            console.error("Error joining room:", error);
            alert("방에 입장하지 못했습니다.");
            navigate("/");
        }
    }, [roomId, navigate, isUserJoined]);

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
                        setIsRoomActive(false);
                        navigate("/");
                        return;
                    }

                    const userIndex = roomData.participants.findIndex(p => p.id === currentUser.id);
                    const userName = userParticipant.name || `사용자${userIndex + 1}`;
                    if (currentUser.name !== userName) {
                        setCurrentUser(previous => previous && ({ ...previous, name: userName }));
                    }

                    setIsRoomOwner(userParticipant?.isOwner || false);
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
                    name: firebaseUser.displayName || firebaseUser.email || "",
                    email: firebaseUser.email,
                    isGuest: firebaseUser.isAnonymous
                };
                setCurrentUser(userData);
                joinRoom(userData);
            } else if (storedGuest) {
                const guestUser = JSON.parse(storedGuest);
                guestUser.name ||= "";
                setCurrentUser(guestUser);
                joinRoom(guestUser);
            }
        });

        return () => unsubscribe();
    }, [auth, joinRoom]);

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

    const updateGameStatus = async (newState) => {
        try {
            const gameDocRef = doc(db, "rooms", roomId);

            // If the new state is a function (React updater), resolve it first
            const resolvedState = typeof newState === "function" ? newState(gameStatus) : newState;

            await updateDoc(gameDocRef, { gameStatus: resolvedState });
        } catch (error) {
            console.error("Error updating game status:", error);
        }
    };

    // Render the room UI
    if (!isRoomActive) {
        return <div className="classic-room"><p>방에서 나가는 중…</p></div>;
    }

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
                    {gameStatus.isGameActive && gameStatus.wordSelectionTime === 0 ? (
                        <Whiteboard
                            roomId={roomId}
                            currentDrawer={gameStatus.currentDrawer}
                            currentUser={currentUser}
                            guessedPlayers={gameStatus.guessedPlayers}
                            participants={participants}
                        />
                    ) : <div className="classic-room__waiting">{gameStatus.isGameActive ? '제시어를 고르는 중' : '참가자를 기다리는 중'}<span className="classic-room__waiting-dots">...</span></div>}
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
                            gameStatus={gameStatus}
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
