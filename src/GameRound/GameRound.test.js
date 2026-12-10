import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GameRound from './GameRound';

jest.mock('../firebaseConfig', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
    collection: jest.fn(),
    addDoc: jest.fn(() => Promise.resolve())
}));

test('정답을 모두 맞히면 다음 출제자로 넘어가고 새 제시어를 확정한다', async () => {
    const participants = [{ id: 'a', name: '가' }, { id: 'b', name: '나' }];
    const settings = { drawTime: 90, rounds: 2, hints: 0 };
    let saved = {
        isGameActive: true, currentRound: 1, currentDrawer: 'a',
        selectedWord: '사과', timeRemaining: 70, completedDrawers: [],
        guessedPlayers: ['b'], playerScores: { a: 0, b: 20 }
    };
    const updateGameStatus = jest.fn(async updater => {
        const next = typeof updater === 'function' ? updater(saved) : updater;
        if (next === saved) return false;
        saved = next;
        return true;
    });
    const common = { roomId: 'room', participants, gameSettings: settings, updateGameStatus };
    const host = render(<GameRound {...common} currentUser={participants[0]}
        isRoomOwner gameStatus={{ ...saved }} />);

    await waitFor(() => expect(saved.currentDrawer).toBe('b'));
    expect(saved.selectedWord).toBeNull();
    expect(saved.guessedPlayers).toEqual([]);
    host.unmount();

    render(<GameRound {...common} currentUser={participants[1]}
        gameStatus={{ ...saved }} />);
    fireEvent.change(screen.getByLabelText('제시어 입력'), { target: { value: '바나나' } });
    fireEvent.click(screen.getByText('제시어 확정'));
    await waitFor(() => expect(saved.selectedWord).toBe('바나나'));
    expect(saved.currentDrawer).toBe('b');
    expect(saved.playerScores.b).toBe(20);
});
