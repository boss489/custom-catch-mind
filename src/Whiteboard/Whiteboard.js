import React, { useRef, useEffect, useState, useCallback } from 'react';
import { doc, onSnapshot, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { Palette, PenLine, Trash2 } from 'lucide-react';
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
    const [color, setColor] = useState('#172a35');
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
                style={{ cursor: currentUser?.id === currentDrawer ? 'crosshair' : 'default', touchAction: 'none' }}
            />

            {currentUser?.id === currentDrawer && (
                <div className="drawing-controls" aria-label="Drawing tools">
                    <div className="drawing-tool-group"><Palette size={19} aria-hidden="true" /><span className="sr-only">Colors</span>{['#172a35', '#f36b4d', '#ffd64e', '#49c9a6', '#79bbdf', '#a55aa6'].map(swatch => <button key={swatch} type="button" className={`drawing-swatch${color === swatch ? ' is-selected' : ''}`} style={{ '--swatch': swatch }} aria-label={`Use color ${swatch}`} aria-pressed={color === swatch} onClick={() => setColor(swatch)} />)}<input type="color" className="drawing-custom-color" aria-label="Choose a custom color" value={color} onChange={e => setColor(e.target.value)} /></div>
                    <div className="drawing-tool-group drawing-brushes"><PenLine size={19} aria-hidden="true" /><span className="sr-only">Brush size</span>{[3, 7, 14].map(size => <button key={size} type="button" className={`drawing-brush${brushSize === size ? ' is-selected' : ''}`} aria-label={`${size} pixel brush`} aria-pressed={brushSize === size} onClick={() => setBrushSize(size)}><i style={{ width: size + 3, height: size + 3 }} /></button>)}</div>
                    <button type="button" onClick={clearCanvas} className="drawing-clear"><Trash2 size={20} /><span>Clear</span></button>
                </div>
            )}
        </div>
    );
};

export default Whiteboard;
