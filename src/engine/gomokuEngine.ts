import type { GomokuState } from '../types/game';

export const GOMOKU_SIZE = 11;

export function createGomokuInitialState(playerUids: string[]): GomokuState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  return {
    size: GOMOKU_SIZE,
    board: Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(null),
    currentTurn: p1,
    p1Uid: p1,
    p2Uid: p2,
    colors: { [p1]: 'amber', [p2]: 'cyan' },
    lastMove: null,
    winningLine: null,
    moveCount: 0,
    winnerUid: null,
    isGameOver: false
  };
}

export function checkGomokuWinner(board: (string | null)[], size: number = GOMOKU_SIZE): {
  winnerUid: string | null;
  line: number[] | null;
} {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const uid = board[r * size + c];
      if (!uid) continue;

      for (const [dr, dc] of dirs) {
        const endR = r + dr * 4;
        const endC = c + dc * 4;
        if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

        const line = [r * size + c];
        let matched = true;
        for (let k = 1; k < 5; k++) {
          const idx = (r + dr * k) * size + (c + dc * k);
          if (board[idx] !== uid) {
            matched = false;
            break;
          }
          line.push(idx);
        }
        if (matched) return { winnerUid: uid, line };
      }
    }
  }

  return { winnerUid: null, line: null };
}

export function placeGomokuStone(
  state: GomokuState,
  cellIndex: number,
  playerUid: string
): {
  newState: GomokuState;
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return { newState: state, roundOver: state.isGameOver, winnerUid: state.winnerUid };
  }
  const N = state.size || GOMOKU_SIZE;
  if (cellIndex < 0 || cellIndex >= N * N || state.board[cellIndex] !== null) {
    return { newState: state, roundOver: false, winnerUid: null };
  }

  const nextBoard = [...state.board];
  nextBoard[cellIndex] = playerUid;
  const nextMoves = state.moveCount + 1;

  const { winnerUid: win, line } = checkGomokuWinner(nextBoard, N);
  const isFull = nextMoves >= N * N;
  const isGameOver = Boolean(win) || isFull;
  const winnerUid: string | 'draw' | null = win ? win : isFull ? 'draw' : null;
  const oppUid = playerUid === state.p1Uid ? state.p2Uid : state.p1Uid;

  return {
    newState: {
      ...state,
      board: nextBoard,
      currentTurn: isGameOver ? playerUid : oppUid,
      lastMove: cellIndex,
      winningLine: line,
      moveCount: nextMoves,
      winnerUid,
      isGameOver
    },
    roundOver: isGameOver,
    winnerUid
  };
}
