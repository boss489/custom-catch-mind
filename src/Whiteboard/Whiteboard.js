import React, { useRef, useEffect, useState, useCallback } from 'react';
import { doc, onSnapshot, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import './Whiteboard.css'

const Whiteboard = ({
                        roomId = '',
                        currentDrawer = null,
                        currentUser = {},
                        guessedPlayers = [],
                        participants = [],
                        documentPath = null
                    }) => {
    const canvasRef = useRef(null);
    const contextRef = useRef(null);
    const isDrawing = useRef(false);
    const lastPoint = useRef(null);
    const [color, setColor] = useState('#000000');
    const [brushSize, setBrushSize] = useState(5);
    const lastBatchRef = useRef([]);
    const batchTimerRef = useRef(null);

    const drawingRef = doc(db, ...(documentPath || ['rooms', roomId]));

    useEffect(() => {
        if (guessedPlayers.length > 0 && participants.length > 1) {
            const nonDrawerCount = participants.length - 1;
            if (guessedPlayers.length === nonDrawerCount) {
                clearCanvas();
            }
        }
    }, [guessedPlayers, participants]);


useEffect(() => {
        const canvas = canvasRef.current;
        canvas.width = 800;
        canvas.height = 600;

        const context = canvas.getContext('2d');
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.strokeStyle = color;
        context.lineWidth = brushSize;
        contextRef.current = context;

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        const unsubscribe = onSnapshot(drawingRef, (snapshot) => {
            const data = snapshot.data();
            redrawCanvas(data?.drawingData || []);
        });


        return () => {
            unsubscribe();
            if (batchTimerRef.current) {
                clearTimeout(batchTimerRef.current);
            }
        };
    }, [roomId, documentPath?.join('/')]);



    const updateDrawingInFirestore = useCallback((newActions) => {
        lastBatchRef.current = [...lastBatchRef.current, ...newActions];

        if (batchTimerRef.current) {
            clearTimeout(batchTimerRef.current);
        }

        batchTimerRef.current = setTimeout(async () => {
            try {
                const batch = lastBatchRef.current;
                lastBatchRef.current = [];
                if (!batch.length) return;
                await updateDoc(drawingRef, { drawingData: arrayUnion(...batch) });
            } catch (error) {
                console.error('Error updating drawing:', error);
            }
        }, 100);
    }, [roomId, documentPath?.join('/')]);

    const drawLine = useCallback((start, end, strokeColor, strokeWidth) => {
        const context = contextRef.current;
        if (!context) return;

        context.beginPath();
        context.strokeStyle = strokeColor;
        context.lineWidth = strokeWidth;
        context.moveTo(start.x, start.y);
        context.lineTo(end.x, end.y);
        context.stroke();

    }, []);

    const pointerPoint = useCallback((event) => {
        const bounds = canvasRef.current.getBoundingClientRect();
        return {
            x: (event.clientX - bounds.left) * canvasRef.current.width / bounds.width,
            y: (event.clientY - bounds.top) * canvasRef.current.height / bounds.height
        };
    }, []);

    const startDrawing = useCallback(({ nativeEvent }) => {
        if (currentUser?.id !== currentDrawer) return;

        isDrawing.current = true;
        lastPoint.current = pointerPoint(nativeEvent);
    }, [currentUser?.id, currentDrawer, pointerPoint]);

    const stopDrawing = useCallback(() => {
        isDrawing.current = false;
        lastPoint.current = null;
    }, []);

    const draw = useCallback(({ nativeEvent }) => {
        if (!isDrawing.current || currentUser?.id !== currentDrawer || !lastPoint.current) return;

        const currentPoint = pointerPoint(nativeEvent);

        const startPoint = lastPoint.current;
        // Calculate distance between points
        const distance = Math.sqrt(
            Math.pow(currentPoint.x - lastPoint.current.x, 2) +
            Math.pow(currentPoint.y - lastPoint.current.y, 2)
        );

        // If distance is too large, interpolate points for smoother lines
        if (distance > 2) {
            const steps = Math.floor(distance / 2);
            for (let i = 1; i <= steps; i++) {
                const x = lastPoint.current.x + (currentPoint.x - lastPoint.current.x) * (i / steps);
                const y = lastPoint.current.y + (currentPoint.y - lastPoint.current.y) * (i / steps);
                const intermediatePoint = { x, y };

                drawLine(lastPoint.current, intermediatePoint, color, brushSize);
                lastPoint.current = intermediatePoint;
            }
        }

        drawLine(lastPoint.current, currentPoint, color, brushSize);
        updateDrawingInFirestore([{ type: 'line', start: startPoint, end: currentPoint, color, brushSize }]);
        lastPoint.current = currentPoint;
    }, [currentUser?.id, currentDrawer, color, brushSize, drawLine, updateDrawingInFirestore, pointerPoint]);

    const redrawCanvas = useCallback((data) => {
        const context = contextRef.current;
        if (!context) return;

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);

        data.forEach(action => {
            if (action.type === 'clear') {
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            } else if (action.type === 'line' && action.start && action.end) {
                drawLine(action.start, action.end, action.color, action.brushSize);
            }
        });
    }, [drawLine]);

    const clearCanvas = useCallback(async () => {
        if (currentUser?.id !== currentDrawer) return;

        const context = contextRef.current;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);

        try {
            lastBatchRef.current = [];
            clearTimeout(batchTimerRef.current);
            await updateDoc(drawingRef, { drawingData: [] });
        } catch (error) {
            console.error('Error clearing canvas:', error);
        }
    }, [currentUser?.id, currentDrawer, roomId, documentPath?.join('/')]);

    return (
        <div className="whiteboard-container">
            <canvas
                ref={canvasRef}
                onPointerDown={startDrawing}
                onPointerMove={draw}
                onPointerUp={stopDrawing}
                onPointerLeave={stopDrawing}
                style={{
                    border: '1px solid #000',
                    cursor: currentUser?.id === currentDrawer ? 'crosshair' : 'default',
                    backgroundColor: '#ffffff',
                    touchAction: 'none'
                }}
            />

            {currentUser?.id === currentDrawer && (
                <div className="drawing-controls">
                    <div className="color-picker">
                        <label>Color:</label>
                        <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                        />
                    </div>
                    <div className="brush-size">
                        <label>Brush Size: {brushSize}px</label>
                        <input
                            type="range"
                            min="1"
                            max="20"
                            value={brushSize}
                            onChange={(e) => setBrushSize(parseInt(e.target.value))}
                        />
                    </div>
                    <button
                        onClick={clearCanvas}
                        className="colorfullButton"
                    >
                        Clear Canvas
                    </button>
                </div>
            )}
        </div>
    );
};

export default Whiteboard;
