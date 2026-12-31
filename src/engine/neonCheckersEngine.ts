import type { NeonCheckersState, CheckersPiece } from '../types/game';

export const CHECKERS_SIZE = 8;

export interface CheckersMoveOption {
  from: number;
  to: number;
  capturedIdx: number | null;
}

export function createNeonCheckersInitialState(playerUids: string[]): NeonCheckersState {
  const p1 = playerUids[0] || 'p1'; // Moves UP (rows 7 -> 0), rows 5..7
  const p2 = playerUids[1] || 'p2'; // Moves DOWN (rows 0 -> 7), rows 0..2

  const board: (CheckersPiece | null)[] = Array(64).fill(null);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        const idx = r * 8 + c;
        if (r < 3) {
          board[idx] = { owner: p2, king: false };
        } else if (r > 4) {
          board[idx] = { owner: p1, king: false };
        }
      }
    }
  }

  return {
    board,
    currentTurn: p1,
    p1Uid: p1,
    p2Uid: p2,
    colors: { [p1]: 'amber', [p2]: 'cyan' },
    mustContinueFrom: null,
    lastMove: null,
    capturedCounts: { [p1]: 0, [p2]: 0 },
    moveCount: 0,
    winnerUid: null,
    isGameOver: false
  };
}

function getPieceDirections(piece: CheckersPiece, p1Uid: string): number[][] {
  if (piece.king) {
    return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  }
  return piece.owner === p1Uid
    ? [[-1, -1], [-1, 1]] // P1 advances upward
    : [[1, -1], [1, 1]];  // P2 advances downward
}

export function getCheckersMovesForPiece(
  board: (CheckersPiece | null)[],
  fromIdx: number,
  p1Uid: string
): { captures: CheckersMoveOption[]; steps: CheckersMoveOption[] } {
  const piece = board[fromIdx];
  if (!piece) return { captures: [], steps: [] };

  const r = Math.floor(fromIdx / 8);
  const c = fromIdx % 8;
  const dirs = getPieceDirections(piece, p1Uid);

  const captures: CheckersMoveOption[] = [];
  const steps: CheckersMoveOption[] = [];

  for (const [dr, dc] of dirs) {
    const r1 = r + dr;
    const c1 = c + dc;
    if (r1 < 0 || r1 >= 8 || c1 < 0 || c1 >= 8) continue;
    const idx1 = r1 * 8 + c1;
    const adj = board[idx1];

    if (adj === null) {
      steps.push({ from: fromIdx, to: idx1, capturedIdx: null });
    } else if (adj.owner !== piece.owner) {
      const r2 = r + dr * 2;
      const c2 = c + dc * 2;
      if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) {
        const idx2 = r2 * 8 + c2;
        if (board[idx2] === null) {
          captures.push({ from: fromIdx, to: idx2, capturedIdx: idx1 });
        }
      }
    }
  }

  return { captures, steps };
}

export function getLegalCheckersMoves(
  board: (CheckersPiece | null)[],
  playerUid: string,
  p1Uid: string,
  mustContinueFrom: number | null = null
): { moves: CheckersMoveOption[]; isForcedCapture: boolean } {
  const allCaptures: CheckersMoveOption[] = [];
  const allSteps: CheckersMoveOption[] = [];

  if (mustContinueFrom !== null) {
    const piece = board[mustContinueFrom];
    if (piece && piece.owner === playerUid) {
      const { captures } = getCheckersMovesForPiece(board, mustContinueFrom, p1Uid);
      return { moves: captures, isForcedCapture: captures.length > 0 };
    }
  }

  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (piece && piece.owner === playerUid) {
      const { captures, steps } = getCheckersMovesForPiece(board, i, p1Uid);
      allCaptures.push(...captures);
      allSteps.push(...steps);
    }
  }

  // Mandatory capture rule: if any capture exists, captures are required
  if (allCaptures.length > 0) {
    return { moves: allCaptures, isForcedCapture: true };
  }
  return { moves: allSteps, isForcedCapture: false };
}

export function applyCheckersMove(
  state: NeonCheckersState,
  fromIdx: number,
  toIdx: number,
  playerUid: string
): {
  newState: NeonCheckersState;
  capturedIdx: number | null;
  crownedKing: boolean;
  multiJumpContinues: boolean;
  roundOver: boolean;
  winnerUid: string | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return {
      newState: state,
      capturedIdx: null,
      crownedKing: false,
      multiJumpContinues: false,
      roundOver: state.isGameOver,
      winnerUid: state.winnerUid
    };
  }

  const { moves } = getLegalCheckersMoves(state.board, playerUid, state.p1Uid, state.mustContinueFrom);
  const chosen = moves.find((m) => m.from === fromIdx && m.to === toIdx);
  if (!chosen) {
    return {
      newState: state,
      capturedIdx: null,
      crownedKing: false,
      multiJumpContinues: false,
      roundOver: false,
      winnerUid: null
    };
  }

  const nextBoard = state.board.map((p) => (p ? { ...p } : null));
  const movingPiece = nextBoard[fromIdx]!;
  nextBoard[fromIdx] = null;

  const targetRow = Math.floor(toIdx / 8);
  let crownedKing = false;
  if (!movingPiece.king) {
    if ((playerUid === state.p1Uid && targetRow === 0) || (playerUid === state.p2Uid && targetRow === 7)) {
      movingPiece.king = true;
      crownedKing = true;
    }
  }
  nextBoard[toIdx] = movingPiece;

  const nextCapturedCounts = { ...state.capturedCounts };
  if (chosen.capturedIdx !== null) {
    nextBoard[chosen.capturedIdx] = null;
    nextCapturedCounts[playerUid] = (nextCapturedCounts[playerUid] || 0) + 1;
  }

  // Multi-jump check (unless piece just promoted on the back rank)
  let multiJumpContinues = false;
  let nextMustContinueFrom: number | null = null;
  if (chosen.capturedIdx !== null && !crownedKing) {
    const followUp = getCheckersMovesForPiece(nextBoard, toIdx, state.p1Uid).captures;
    if (followUp.length > 0) {
      multiJumpContinues = true;
      nextMustContinueFrom = toIdx;
    }
  }

  const opponentUid = playerUid === state.p1Uid ? state.p2Uid : state.p1Uid;
  let nextTurn = multiJumpContinues ? playerUid : opponentUid;
  let isGameOver = false;
  let winnerUid: string | null = null;

  if (!multiJumpContinues) {
    const oppMoves = getLegalCheckersMoves(nextBoard, opponentUid, state.p1Uid, null).moves;
    const oppPieces = nextBoard.filter((p) => p?.owner === opponentUid).length;
    if (oppPieces === 0 || oppMoves.length === 0) {
      isGameOver = true;
      winnerUid = playerUid;
      nextTurn = playerUid;
    }
  }

  return {
    newState: {
      ...state,
      board: nextBoard,
      currentTurn: nextTurn,
      mustContinueFrom: nextMustContinueFrom,
      lastMove: { from: fromIdx, to: toIdx, captured: chosen.capturedIdx, ts: Date.now() },
      capturedCounts: nextCapturedCounts,
      moveCount: state.moveCount + 1,
      winnerUid,
      isGameOver
    },
    capturedIdx: chosen.capturedIdx,
    crownedKing,
    multiJumpContinues,
    roundOver: isGameOver,
    winnerUid
  };
}
