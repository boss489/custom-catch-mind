import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    collection,
    addDoc,
    query,
    orderBy,
    limit,
    onSnapshot, doc, runTransaction
} from "firebase/firestore";
import { db } from "../firebaseConfig";
import './ChatBox.css'; // Import the CSS file

function ChatBox({ roomId, currentUser, participants = [], gameSettings }) {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const messagesEndRef = useRef(null);

    // Fetch messages in real-time
    useEffect(() => {
        if (!roomId) return;

        const messagesRef = collection(db, "rooms", roomId, "messages");
        const messagesQuery = query(
            messagesRef,
            orderBy('timestamp', 'asc'),
            limit(50)
        );

        const unsubscribe = onSnapshot(messagesQuery, (snapshot) => {
            const fetchedMessages = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setMessages(fetchedMessages);
        });

        return () => unsubscribe();
    }, [roomId]);

    // Scroll to bottom when messages update
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
    }, [messages]);

    // Send message handler
    const sendMessage = useCallback(async (e) => {
        e.preventDefault();
        if (!newMessage.trim() || !currentUser) return;

        try {
            const messagesRef = collection(db, "rooms", roomId, "messages");
            const roomRef = doc(db, "rooms", roomId);
            const result = await runTransaction(db, async transaction => {
                const roomDoc = await transaction.get(roomRef);
                if (!roomDoc.exists()) throw new Error("방을 찾을 수 없습니다.");
                const status = roomDoc.data().gameStatus || {};
                const correct = status.isGameActive && status.selectedWord &&
                    status.selectedWord.toLowerCase() === newMessage.trim().toLowerCase();
                if (!correct || status.currentDrawer === currentUser.id) return { correct: !!correct, points: null };
                if (status.guessedPlayers?.includes(currentUser.id)) return { correct: true, points: null };
                const points = Math.ceil(Math.max(0, status.timeRemaining) / (gameSettings.drawTime || 60) * 100);
                transaction.update(roomRef, { gameStatus: {
                    ...status,
                    guessedPlayers: [...(status.guessedPlayers || []), currentUser.id],
                    playerScores: { ...status.playerScores,
                        [currentUser.id]: (status.playerScores?.[currentUser.id] || 0) + points }
                } });
                return { correct: true, points };
            });

            if (result.correct && result.points !== null) {
                await addDoc(messagesRef, {
                    text: `${currentUser.name || '참가자'}님이 정답을 맞혔습니다! (+${result.points}점)`,
                    sender: { id: "system", name: "System" },
                    timestamp: new Date()
                });
            }

            // Send message
            if (!result.correct)
            {
                await addDoc(messagesRef, {
                    text: newMessage,
                    sender: { id: currentUser.id, name: currentUser.name },
                    timestamp: new Date()
                });
            }

            setNewMessage('');
        } catch (error) {
            console.error("Error sending message:", error);
        }
    }, [newMessage, currentUser, roomId, gameSettings]);


    return (
        <div className="chat-container">
            <div className="messages-list">
                {messages.map((message) => (
                    <div
                        key={message.id}
                        className="message"
                    >
                        {/* Check if the message is from the system */}
                        {message.sender?.id !== "system" && (
                            <strong>{participants.find(participant => participant.id === message.sender?.id)?.name || message.sender?.name || "사용자1"}:</strong>
                        )}{" "}
                        {message.text}
                    </div>
                ))}
                <div ref={messagesEndRef}/>
                {/* Scroll anchor */}
            </div>
            <form onSubmit={sendMessage} className="message-input-form">
                <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="정답이나 메시지를 입력하세요"
                    className="message-input"
                />
                <button
                    type="submit"
                    className="send-button"
                >
                    보내기
                </button>
            </form>
        </div>
    );
}

export default ChatBox;
