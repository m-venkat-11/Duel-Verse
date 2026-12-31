import type { LaserBoxesState } from '../types/game';

/**
 * 5x5 boxes formed by a 6x6 dot grid:
 * - hEdges: 6 rows x 5 cols = 30 edges (index r * 5 + c connects dot(r,c) to dot(r,c+1))
 * - vEdges: 5 rows x 6 cols = 30 edges (index r * 6 + c connects dot(r,c) to dot(r+1,c))
 * - boxes:  5 rows x 5 cols = 25 boxes (stores capturing playerUid or null)
 */
export const BOX_ROWS = 5;
export const BOX_COLS = 5;
export const NUM_H_EDGES = (BOX_ROWS + 1) * BOX_COLS; // 30
export const NUM_V_EDGES = BOX_ROWS * (BOX_COLS + 1); // 30

export function createLaserBoxesInitialState(playerUids: string[]): LaserBoxesState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  return {
    rows: BOX_ROWS,
    cols: BOX_COLS,
    hEdges: Array(NUM_H_EDGES).fill(null),
    vEdges: Array(NUM_V_EDGES).fill(null),
    boxes: Array(BOX_ROWS * BOX_COLS).fill(null),
    scores: { [p1]: 0, [p2]: 0 },
    colors: { [p1]: 'amber', [p2]: 'cyan' },
    currentTurn: p1,
    p1Uid: p1,
    p2Uid: p2,
    lastMove: null,
    bonusTurn: false,
    winnerUid: null,
    isGameOver: false
  };
}

export function getBoxEdgeCount(hEdges: (string | null)[], vEdges: (string | null)[], r: number, c: number): number {
  let count = 0;
  if (hEdges[r * BOX_COLS + c] !== null) count++;
  if (hEdges[(r + 1) * BOX_COLS + c] !== null) count++;
  if (vEdges[r * (BOX_COLS + 1) + c] !== null) count++;
  if (vEdges[r * (BOX_COLS + 1) + c + 1] !== null) count++;
  return count;
}

export function countBoxesCompletedByEdge(
  hEdges: (string | null)[],
  vEdges: (string | null)[],
  kind: 'h' | 'v',
  index: number
): number {
  let completed = 0;
  if (kind === 'h') {
    const r = Math.floor(index / BOX_COLS);
    const c = index % BOX_COLS;
    if (r > 0 && getBoxEdgeCount(hEdges, vEdges, r - 1, c) === 3) completed++;
    if (r < BOX_ROWS && getBoxEdgeCount(hEdges, vEdges, r, c) === 3) completed++;
  } else {
    const r = Math.floor(index / (BOX_COLS + 1));
    const c = index % (BOX_COLS + 1);
    if (c > 0 && getBoxEdgeCount(hEdges, vEdges, r, c - 1) === 3) completed++;
    if (c < BOX_COLS && getBoxEdgeCount(hEdges, vEdges, r, c) === 3) completed++;
  }
  return completed;
}

export function claimLaserBoxEdge(
  state: LaserBoxesState,
  kind: 'h' | 'v',
  index: number,
  playerUid: string
): {
  newState: LaserBoxesState;
  capturedBoxes: number[];
  bonusTurn: boolean;
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return {
      newState: state,
      capturedBoxes: [],
      bonusTurn: false,
      roundOver: state.isGameOver,
      winnerUid: state.winnerUid
    };
  }

  if (kind === 'h') {
    if (index < 0 || index >= NUM_H_EDGES || state.hEdges[index] !== null) {
      return { newState: state, capturedBoxes: [], bonusTurn: false, roundOver: false, winnerUid: null };
    }
  } else {
    if (index < 0 || index >= NUM_V_EDGES || state.vEdges[index] !== null) {
      return { newState: state, capturedBoxes: [], bonusTurn: false, roundOver: false, winnerUid: null };
    }
  }

  const nextH = [...state.hEdges];
  const nextV = [...state.vEdges];
  if (kind === 'h') nextH[index] = playerUid;
  else nextV[index] = playerUid;

  const nextBoxes = [...state.boxes];
  const capturedBoxes: number[] = [];

  const checkBox = (r: number, c: number) => {
    if (r < 0 || r >= BOX_ROWS || c < 0 || c >= BOX_COLS) return;
    const bIdx = r * BOX_COLS + c;
    if (nextBoxes[bIdx] === null && getBoxEdgeCount(nextH, nextV, r, c) === 4) {
      nextBoxes[bIdx] = playerUid;
      capturedBoxes.push(bIdx);
    }
  };

  if (kind === 'h') {
    const r = Math.floor(index / BOX_COLS);
    const c = index % BOX_COLS;
    checkBox(r - 1, c);
    checkBox(r, c);
  } else {
    const r = Math.floor(index / (BOX_COLS + 1));
    const c = index % (BOX_COLS + 1);
    checkBox(r, c - 1);
    checkBox(r, c);
  }

  const nextScores = { ...state.scores };
  if (capturedBoxes.length > 0) {
    nextScores[playerUid] = (nextScores[playerUid] || 0) + capturedBoxes.length;
  }

  const totalCaptured = nextBoxes.filter((b) => b !== null).length;
  const isGameOver = totalCaptured >= BOX_ROWS * BOX_COLS;
  const oppUid = playerUid === state.p1Uid ? state.p2Uid : state.p1Uid;
  const bonusTurn = capturedBoxes.length > 0 && !isGameOver;

  let winnerUid: string | 'draw' | null = null;
  if (isGameOver) {
    const s1 = nextScores[state.p1Uid] || 0;
    const s2 = nextScores[state.p2Uid] || 0;
    if (s1 > s2) winnerUid = state.p1Uid;
    else if (s2 > s1) winnerUid = state.p2Uid;
    else winnerUid = 'draw';
  }

  return {
    newState: {
      ...state,
      hEdges: nextH,
      vEdges: nextV,
      boxes: nextBoxes,
      scores: nextScores,
      currentTurn: isGameOver ? playerUid : bonusTurn ? playerUid : oppUid,
      lastMove: { kind, index, actorUid: playerUid, capturedBoxes, ts: Date.now() },
      bonusTurn,
      winnerUid,
      isGameOver
    },
    capturedBoxes,
    bonusTurn,
    roundOver: isGameOver,
    winnerUid
  };
}
