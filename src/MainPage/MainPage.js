import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { db } from "../firebaseConfig";
import { setDoc, getDoc, doc, updateDoc } from "firebase/firestore";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, onAuthStateChanged, setPersistence, updateProfile, browserLocalPersistence} from "firebase/auth";
import { ArrowRight, ArrowUpRight, PencilLine, Users } from 'lucide-react';
import BrandMark from '../BrandMark';
import './MainPage.css';

const auth = getAuth();

function MainPage() {
    const [roomId, setRoomId] = useState("");
    const [isGuest, setIsGuest] = useState(false);
    const [user, setUser] = useState(null); // Authenticated user or guest
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [guestName, setGuestName] = useState(""); // Track guest name
    const [isNameInputVisible, setIsNameInputVisible] = useState(false);
    const [isGuestNameInputVisible, setIsGuestNameInputVisible] = useState(false);
    const [isInputVisible, setIsInputVisible] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();

    // Save user or guest data to Firestore
    const saveUserData = async (userData) => {
        try {
            await setDoc(doc(db, "users", userData.id), {
                id: userData.id,
                name: userData.name,
                email: userData.email || null, // Email is null for guests
                isGuest: !!userData.isGuest,
            });
        } catch (error) {
            console.error("Error saving user data:", error);
        }
    };

    // Function to handle login/signup
    const handleAuth = async (isSignup) => {
        try {
            // Set persistence for authentication
            await setPersistence(auth, browserLocalPersistence);

            let userCredential;
            if (isSignup) {
                userCredential = await createUserWithEmailAndPassword(auth, email, password);

                // Set the display name for the newly created user
                await updateProfile(userCredential.user, {
                    displayName: name,
                });
            } else {
                userCredential = await signInWithEmailAndPassword(auth, email, password);
            }

            const firebaseUser = userCredential.user;

            const userData = {
                id: firebaseUser.uid,
                name: firebaseUser.displayName || name, // Use display name if available
                email: firebaseUser.email,
                isGuest: false,
            };

            setUser(userData);
            await saveUserData(userData);
            console.log("User logged in:", userData);
        } catch (error) {
            console.error("Error with authentication:", error);

            // Map Firebase error codes to user-friendly messages
            let errorMessage;
            switch (error.code) {
                case "auth/email-already-in-use":
                    errorMessage = "이미 사용 중인 이메일입니다.";
                    break;
                case "auth/invalid-email":
                    errorMessage = "올바른 이메일 주소를 입력해 주세요.";
                    break;
                case "auth/weak-password":
                    errorMessage = "비밀번호는 6자 이상 입력해 주세요.";
                    break;
                case "auth/user-not-found":
                    errorMessage = "해당 이메일로 가입한 사용자가 없습니다.";
                    break;
                case "auth/invalid-credential":
                    errorMessage = "이메일과 비밀번호를 확인해 주세요.";
                    break;
                default:
                    errorMessage = "문제가 발생했습니다. 다시 시도해 주세요.";
            }

            // Show an alert to the user
            alert(errorMessage);
        }
    };


    // Function to log in as a guest
    const handleGuest = () => {
        setIsGuestNameInputVisible(true);
    };

    // Save guest data after name input
    const handleGuestNameSubmit = async () => {
        if (!guestName) {
            alert("사용할 닉네임을 입력해 주세요.");
            return;
        }

        try {
            const credential = auth.currentUser || (await signInAnonymously(auth)).user;
            await updateProfile(credential, { displayName: guestName.trim() });
            const guestData = { id: credential.uid, name: guestName.trim(), isGuest: true };
            await saveUserData(guestData);
            setUser(guestData);
            setIsGuest(true);
            setIsGuestNameInputVisible(false);
            localStorage.setItem("guestUser", JSON.stringify(guestData));
            if (roomId) {
                await handleRoomJoinAfterAuth(guestData, roomId);
            }
        } catch (error) {
            console.error("Error saving guest data:", error);
        }
    };

    // Check for authenticated user or guest on page load
    useEffect(() => {
        // Check for room ID in URL query parameters
        const searchParams = new URLSearchParams(location.search);
        const inviteRoomId = searchParams.get('roomId');

        // Firebase Auth: Check for authenticated user
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (firebaseUser) {
                const userData = {
                    id: firebaseUser.uid,
                    name: firebaseUser.displayName || "사용자",
                    email: firebaseUser.email,
                    isGuest: firebaseUser.isAnonymous,
                };
                setUser(userData);
                setIsGuest(firebaseUser.isAnonymous);

                // If there's an invite room ID, try to join the room
                if (inviteRoomId) {
                    handleRoomJoinAfterAuth(userData, inviteRoomId);
                }
            }
        });

        // Check for guest user in localStorage
        const storedGuest = localStorage.getItem("guestUser");
        if (storedGuest && auth.currentUser?.uid === JSON.parse(storedGuest).id) {
            const guestData = JSON.parse(storedGuest);
            setUser(guestData);
            setIsGuest(true);

            // If there's an invite room ID, try to join the room
            if (inviteRoomId) {
                handleRoomJoinAfterAuth(guestData, inviteRoomId);
            }
        }

        // Set roomId if invite link is present
        if (inviteRoomId) {
            setRoomId(inviteRoomId);
        }

        return () => unsubscribe(); // Cleanup on unmount
    }, [location]);

    // Function to create a room
    const hostGame = async () => {
        if (!user) {
            alert("먼저 로그인하거나 게스트로 시작해 주세요.");
            return;
        }

        try {
            const shortId = Math.floor(10000 + Math.random() * 90000).toString();
            const roomRef = doc(db, "rooms", shortId);
            await setDoc(roomRef, {
                roomId: shortId,
                ownerName: user.name, // Add owner ID
                participants: [
                    {
                        id: user.id,
                        name: user.name,
                        isGuest,
                        isOwner: true, // Mark the creator as owner
                    },
                ],
                gameSettings: {
                    maxPlayers: 4,
                    drawTime: 90,
                    rounds: 3,
                    wordCount: 3,
                    hints: 2,
                    customWords: ''
                }
            });

            navigate(`/room/${shortId}`);
        } catch (error) {
            console.error("Error creating room:", error);
        }
    };

    // Function to join a room
    const joinGame = async () => {
        if (!user) {
            alert("먼저 로그인하거나 게스트로 시작해 주세요.");
            return;
        }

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

                await updateDoc(roomRef, {
                    participants: [
                        ...roomData.participants,
                        { id: user.id, name: user.name, isGuest, isOwner: false },
                    ],
                });

                navigate(`/room/${roomId}`);
            } else {
                alert("방을 찾을 수 없습니다.");
            }
        } catch (error) {
            console.error("Error joining room:", error);
        }
    };

    const handleRoomJoinAfterAuth = async (user, roomId) => {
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
                                isGuest: user.isGuest || false
                            }
                        ]
                    });
                }

                // Navigate to the room
                navigate(`/room/${roomId}`);
            } else {
                alert("방을 찾을 수 없습니다.");
                navigate("/");
            }
        } catch (error) {
            console.error("Error joining room:", error);
            alert("방에 입장하지 못했습니다.");
            navigate("/");
        }
    };

    return (
        <main className="landing">
            <header className="landing-topbar">
                <span className="landing-tag"><span className="landing-live-dot" /> 함께 그리는 파티 게임</span>
                <span className="landing-topnote">빨리 그리고 · 먼저 맞혀요</span>
            </header>
            <div className="landing-grid">
                <section className="landing-hero" aria-labelledby="landing-title">
                    <p className="eyebrow landing-issue">그림 한 장에 웃음이 터져요</p>
                    <h1 id="landing-title"><BrandMark /></h1>
                    <p className="landing-lede">그림을 그리고, 친구들의 엉뚱한 추측을 즐겨요. 이제 게임을 시작해 볼까요?</p>
                    <svg className="landing-doodle" viewBox="0 0 520 220" fill="none" aria-hidden="true">
                        <path d="M16 173C73 39 178 43 199 116c11 41-39 58-42 27-4-36 111-82 174-56 55 23 67 77 166-16" stroke="#ffd64e" strokeWidth="22" strokeLinecap="round" />
                        <path d="M35 123c36-21 59-12 73 8M361 52l19-31m12 35 34-13M447 169l20 17m-3-37 31-6" stroke="#49c9a6" strokeWidth="10" strokeLinecap="round" />
                        <circle cx="259" cy="46" r="16" fill="#f36b4d" /><path d="m258 27 5 38m-22-21 37 7" stroke="#172a35" strokeWidth="5" strokeLinecap="round" />
                    </svg>
                    <div className="landing-rules"><span>01 그리기</span><span>02 맞히기</span><span>03 함께 웃기</span></div>
                </section>
                <section className="landing-console" aria-label="게임 모드 선택">
                    <div className="landing-console-top"><span>게임 모드</span><span>어디서나 함께</span></div>
                    <div className="landing-feature">
                        <div className="landing-feature-icon"><PencilLine size={34} strokeWidth={2.5} /></div>
                        <p className="eyebrow">오늘의 메인 게임</p>
                        <h2>팀 대항<br />스피드 퀴즈</h2>
                        <p>같은 시간, 각자의 그림판! 팀원들과 함께 제한시간 안에 정답을 맞혀 보세요.</p>
                        <button className="game-button game-button--coral landing-primary" onClick={() => navigate('/team')}>팀전 시작하기 <ArrowRight size={22} /></button>
                    </div>
                    <div className="landing-classic">
                        <div><span className="eyebrow">원래 방식으로 즐기기</span><h3>개인전 그려봐!</h3><p>한 명이 그리고, 모두가 맞혀요.</p></div>
                        {!user ? <div className="landing-auth">
                            {isGuestNameInputVisible ? <div className="landing-guest"><label>닉네임<input type="text" placeholder="어떤 이름으로 부를까요?" value={guestName} onChange={e => setGuestName(e.target.value)} /></label><button className="game-button game-button--mint" onClick={handleGuestNameSubmit}>계속하기 <ArrowRight size={18} /></button></div> : <button className="landing-text-button" onClick={handleGuest}>게스트로 시작 <ArrowUpRight size={18} /></button>}
                            <details className="landing-account"><summary>계정이 있나요? 로그인</summary><div className="landing-account-fields">{isNameInputVisible && <input type="text" placeholder="이름" aria-label="이름" value={name} onChange={e => setName(e.target.value)} />}<input type="email" placeholder="이메일" aria-label="이메일" value={email} onChange={e => setEmail(e.target.value)} /><input type="password" placeholder="비밀번호" aria-label="비밀번호" value={password} onChange={e => setPassword(e.target.value)} /><div><button onClick={() => handleAuth(false)}>로그인</button><button onClick={() => { !isNameInputVisible ? setIsNameInputVisible(true) : handleAuth(true) }}>회원가입</button></div></div></details>
                        </div> : <div className="landing-classic-actions"><span className="landing-signed-in"><Users size={17} /> {user.name}</span><button className="landing-text-button" onClick={hostGame}>방 만들기 <ArrowUpRight size={18} /></button><button className="landing-text-button" onClick={() => setIsInputVisible(true)}>방 참가하기 <ArrowUpRight size={18} /></button>{isInputVisible && <div className="landing-code"><input type="text" placeholder="방 코드" aria-label="개인전 방 코드" value={roomId} onChange={e => setRoomId(e.target.value)} /><button onClick={joinGame} aria-label="방 입장"><ArrowRight size={19} /></button></div>}</div>}
                    </div>
                </section>
            </div>
            <footer className="landing-footer"><span>펜을 잡고, 주인공이 되어 보세요!</span><span>그려봐! · 파티 에디션</span></footer>
        </main>
    );
}

export default MainPage;
