import type { CyberReversiState } from '../types/game';

export const REVERSI_SIZE = 8;

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

export function getFlippedDiscsForMove(
  board: (string | null)[],
  idx: number,
  playerUid: string
): number[] {
  if (idx < 0 || idx >= 64 || board[idx] !== null) return [];

  const row = Math.floor(idx / REVERSI_SIZE);
  const col = idx % REVERSI_SIZE;
  const totalFlipped: number[] = [];

  for (const [dr, dc] of DIRECTIONS) {
    const line: number[] = [];
    let r = row + dr;
    let c = col + dc;

    while (r >= 0 && r < REVERSI_SIZE && c >= 0 && c < REVERSI_SIZE) {
      const nIdx = r * REVERSI_SIZE + c;
      const cell = board[nIdx];
      if (cell === null) {
        line.length = 0;
        break;
      }
      if (cell === playerUid) {
        if (line.length > 0) {
          totalFlipped.push(...line);
        }
        break;
      }
      line.push(nIdx);
      r += dr;
      c += dc;
    }
  }

  return totalFlipped;
}

export function getReversiValidMoves(board: (string | null)[], playerUid: string): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (board[i] === null && getFlippedDiscsForMove(board, i, playerUid).length > 0) {
      moves.push(i);
    }
  }
  return moves;
}

export function countReversiDiscs(board: (string | null)[], p1: string, p2: string): Record<string, number> {
  let c1 = 0;
  let c2 = 0;
  for (let i = 0; i < 64; i++) {
    if (board[i] === p1) c1++;
    else if (board[i] === p2) c2++;
  }
  return { [p1]: c1, [p2]: c2 };
}

export function createCyberReversiInitialState(playerUids: string[]): CyberReversiState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  const board: (string | null)[] = Array(64).fill(null);
  // Classic cross center starting configuration
  board[27] = p2;
  board[28] = p1;
  board[35] = p1;
  board[36] = p2;

  return {
    board,
    currentTurn: p1,
    colors: {
      [p1]: 'amber',
      [p2]: 'cyan'
    },
    counts: { [p1]: 2, [p2]: 2 },
    validMoves: getReversiValidMoves(board, p1),
    lastMove: null,
    lastFlipped: [],
    passedTurnNotice: null,
    moveCount: 0,
    winnerUid: null,
    isGameOver: false
  };
}

export function applyReversiMove(
  state: CyberReversiState,
  cellIndex: number,
  playerUid: string,
  playerUids: string[]
): {
  newState: CyberReversiState;
  flippedCount: number;
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return { newState: state, flippedCount: 0, roundOver: state.isGameOver, winnerUid: state.winnerUid };
  }

  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const opponentUid = playerUid === p1 ? p2 : p1;

  const flipped = getFlippedDiscsForMove(state.board, cellIndex, playerUid);
  if (flipped.length === 0) {
    return { newState: state, flippedCount: 0, roundOver: false, winnerUid: null };
  }

  const nextBoard = [...state.board];
  nextBoard[cellIndex] = playerUid;
  for (const fi of flipped) {
    nextBoard[fi] = playerUid;
  }

  const nextCounts = countReversiDiscs(nextBoard, p1, p2);
  const oppMoves = getReversiValidMoves(nextBoard, opponentUid);
  const selfMoves = getReversiValidMoves(nextBoard, playerUid);

  let nextTurn = opponentUid;
  let nextValidMoves = oppMoves;
  let passedTurnNotice: string | null = null;
  let isGameOver = false;
  let winnerUid: string | 'draw' | null = null;

  if (oppMoves.length === 0 && selfMoves.length === 0) {
    isGameOver = true;
    if (nextCounts[p1] > nextCounts[p2]) winnerUid = p1;
    else if (nextCounts[p2] > nextCounts[p1]) winnerUid = p2;
    else winnerUid = 'draw';
    nextValidMoves = [];
  } else if (oppMoves.length === 0) {
    // Opponent must pass because they have zero legal flanking moves!
    nextTurn = playerUid;
    nextValidMoves = selfMoves;
    passedTurnNotice = opponentUid;
  }

  return {
    newState: {
      ...state,
      board: nextBoard,
      currentTurn: nextTurn,
      counts: nextCounts,
      validMoves: nextValidMoves,
      lastMove: cellIndex,
      lastFlipped: flipped,
      passedTurnNotice,
      moveCount: state.moveCount + 1,
      winnerUid,
      isGameOver
    },
    flippedCount: flipped.length,
    roundOver: isGameOver,
    winnerUid
  };
}
