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
                    errorMessage = "The email address is already in use by another account.";
                    break;
                case "auth/invalid-email":
                    errorMessage = "The email address is not valid.";
                    break;
                case "auth/weak-password":
                    errorMessage = "Password should be at least 6 characters.";
                    break;
                case "auth/user-not-found":
                    errorMessage = "No user found with this email.";
                    break;
                case "auth/invalid-credential":
                    errorMessage = "The credentials provided are invalid. Please check your email and password.";
                    break;
                default:
                    errorMessage = "An unexpected error occurred. Please try again.";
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
            alert("Please enter a name for the guest.");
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
                    name: firebaseUser.displayName || "User",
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
            alert("You must log in or continue as guest first.");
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
            alert("You must log in or continue as guest first.");
            return;
        }

        try {
            const roomRef = doc(db, "rooms", roomId);
            const roomSnap = await getDoc(roomRef);

            if (roomSnap.exists()) {
                const roomData = roomSnap.data();

                // Check if game is currently active
                if (roomData.gameStatus?.isGameActive) {
                    alert("Game is currently in progress. Cannot join right now.");
                    navigate("/");
                    return;
                }

                // Check if room has reached max players
                const maxPlayers = roomData.gameSettings?.maxPlayers || 4;
                if (roomData.participants.length >= maxPlayers) {
                    alert("Room is full. Cannot join.");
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
                alert("Room not found");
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
                    alert("Game is currently in progress. Cannot join right now.");
                    navigate("/");
                    return;
                }

                // Check if room has reached max players
                const maxPlayers = roomData.gameSettings?.maxPlayers || 4;
                if (roomData.participants.length >= maxPlayers) {
                    alert("Room is full. Cannot join.");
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
                alert("Room not found");
                navigate("/");
            }
        } catch (error) {
            console.error("Error joining room:", error);
            alert("Failed to join room");
            navigate("/");
        }
    };

    return (
        <main className="landing">
            <header className="landing-topbar">
                <span className="landing-tag"><span className="landing-live-dot" /> THE DRAWING PARTY GAME</span>
                <span className="landing-topnote">DRAW FAST · GUESS FASTER</span>
            </header>
            <div className="landing-grid">
                <section className="landing-hero" aria-labelledby="landing-title">
                    <p className="eyebrow landing-issue">A LITTLE CHAOS. A LOT OF LAUGHS.</p>
                    <h1 id="landing-title"><BrandMark /></h1>
                    <p className="landing-lede">One drawing. A room full of wild guesses. Make your mark and let the game begin.</p>
                    <svg className="landing-doodle" viewBox="0 0 520 220" fill="none" aria-hidden="true">
                        <path d="M16 173C73 39 178 43 199 116c11 41-39 58-42 27-4-36 111-82 174-56 55 23 67 77 166-16" stroke="#ffd64e" strokeWidth="22" strokeLinecap="round" />
                        <path d="M35 123c36-21 59-12 73 8M361 52l19-31m12 35 34-13M447 169l20 17m-3-37 31-6" stroke="#49c9a6" strokeWidth="10" strokeLinecap="round" />
                        <circle cx="259" cy="46" r="16" fill="#f36b4d" /><path d="m258 27 5 38m-22-21 37 7" stroke="#172a35" strokeWidth="5" strokeLinecap="round" />
                    </svg>
                    <div className="landing-rules"><span>01 DRAW</span><span>02 GUESS</span><span>03 GO WILD</span></div>
                </section>
                <section className="landing-console" aria-label="Choose a game">
                    <div className="landing-console-top"><span>GAME MODES</span><span>PLAY ANYWHERE</span></div>
                    <div className="landing-feature">
                        <div className="landing-feature-icon"><PencilLine size={34} strokeWidth={2.5} /></div>
                        <p className="eyebrow">THE MAIN EVENT</p>
                        <h2>Team Speed<br />Quiz</h2>
                        <p>Race the clock together. Every team gets its own canvas, clues, and comeback moment.</p>
                        <button className="game-button game-button--coral landing-primary" onClick={() => navigate('/team')}>Play team mode <ArrowRight size={22} /></button>
                    </div>
                    <div className="landing-classic">
                        <div><span className="eyebrow">OR PLAY THE ORIGINAL</span><h3>Classic Guess It</h3><p>One room. One artist. Everyone guesses.</p></div>
                        {!user ? <div className="landing-auth">
                            {isGuestNameInputVisible ? <div className="landing-guest"><label>Your nickname<input type="text" placeholder="What should we call you?" value={guestName} onChange={e => setGuestName(e.target.value)} /></label><button className="game-button game-button--mint" onClick={handleGuestNameSubmit}>Continue <ArrowRight size={18} /></button></div> : <button className="landing-text-button" onClick={handleGuest}>Play as guest <ArrowUpRight size={18} /></button>}
                            <details className="landing-account"><summary>Have an account? Sign in</summary><div className="landing-account-fields">{isNameInputVisible && <input type="text" placeholder="Name" aria-label="Name" value={name} onChange={e => setName(e.target.value)} />}<input type="email" placeholder="Email" aria-label="Email" value={email} onChange={e => setEmail(e.target.value)} /><input type="password" placeholder="Password" aria-label="Password" value={password} onChange={e => setPassword(e.target.value)} /><div><button onClick={() => handleAuth(false)}>Log in</button><button onClick={() => { !isNameInputVisible ? setIsNameInputVisible(true) : handleAuth(true) }}>Sign up</button></div></div></details>
                        </div> : <div className="landing-classic-actions"><span className="landing-signed-in"><Users size={17} /> {user.name}</span><button className="landing-text-button" onClick={hostGame}>Host game <ArrowUpRight size={18} /></button><button className="landing-text-button" onClick={() => setIsInputVisible(true)}>Join game <ArrowUpRight size={18} /></button>{isInputVisible && <div className="landing-code"><input type="text" placeholder="Room code" aria-label="Classic room code" value={roomId} onChange={e => setRoomId(e.target.value)} /><button onClick={joinGame} aria-label="Enter room"><ArrowRight size={19} /></button></div>}</div>}
                    </div>
                </section>
            </div>
            <footer className="landing-footer"><span>PASS THE PEN. STEAL THE SHOW.</span><span>GUESS IT · PARTY EDITION</span></footer>
        </main>
    );
}

export default MainPage;
