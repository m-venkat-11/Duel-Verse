import type { MineDuelState } from '../types/game';

export const MINE_GRID_SIZE = 9;
export const MINE_COUNT = 15;
export const TARGET_MINES_TO_WIN = 8;

function getNeighbors(idx: number, N: number = MINE_GRID_SIZE): number[] {
  const r = Math.floor(idx / N);
  const c = idx % N;
  const res: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < N && nc >= 0 && nc < N) {
        res.push(nr * N + nc);
      }
    }
  }
  return res;
}

export function createMineDuelInitialState(playerUids: string[]): MineDuelState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const total = MINE_GRID_SIZE * MINE_GRID_SIZE;

  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const mines = Array(total).fill(false);
  for (let k = 0; k < MINE_COUNT; k++) {
    mines[indices[k]] = true;
  }

  const counts = Array(total).fill(0);
  for (let i = 0; i < total; i++) {
    if (mines[i]) continue;
    counts[i] = getNeighbors(i, MINE_GRID_SIZE).filter((n) => mines[n]).length;
  }

  // Reveal one guaranteed safe '0' island or safe cluster to avoid blind Turn-1 luck
  const revealed = Array(total).fill(false);
  const zeroCandidates = indices.filter((i) => !mines[i] && counts[i] === 0);
  const seedCell = zeroCandidates.length > 0 ? zeroCandidates[0] : indices.find((i) => !mines[i])!;
  if (seedCell !== undefined) {
    const queue = [seedCell];
    const visited = new Set<number>([seedCell]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      revealed[cur] = true;
      if (counts[cur] === 0) {
        for (const n of getNeighbors(cur, MINE_GRID_SIZE)) {
          if (!visited.has(n) && !mines[n]) {
            visited.add(n);
            queue.push(n);
          }
        }
      }
    }
  }

  return {
    size: MINE_GRID_SIZE,
    totalMines: MINE_COUNT,
    targetToWin: TARGET_MINES_TO_WIN,
    mines,
    counts,
    revealed,
    claimedBy: Array(total).fill(null),
    explodedBy: Array(total).fill(null),
    scores: { [p1]: 0, [p2]: 0 },
    currentTurn: p1,
    p1Uid: p1,
    p2Uid: p2,
    lastEvent: null,
    winnerUid: null,
    isGameOver: false
  };
}

export function performMineDuelAction(
  state: MineDuelState,
  cellIndex: number,
  mode: 'scan' | 'flag',
  playerUid: string
): {
  newState: MineDuelState;
  outcome: 'safe' | 'cascade' | 'flagged_mine' | 'false_flag' | 'triggered_mine' | 'invalid';
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return {
      newState: state,
      outcome: 'invalid',
      roundOver: state.isGameOver,
      winnerUid: state.winnerUid
    };
  }

  const N = state.size || MINE_GRID_SIZE;
  if (
    cellIndex < 0 ||
    cellIndex >= N * N ||
    state.revealed[cellIndex] ||
    state.claimedBy[cellIndex] !== null
  ) {
    return { newState: state, outcome: 'invalid', roundOver: false, winnerUid: null };
  }

  const oppUid = playerUid === state.p1Uid ? state.p2Uid : state.p1Uid;
  const nextRevealed = [...state.revealed];
  const nextClaimed = [...state.claimedBy];
  const nextExploded = [...state.explodedBy];
  const nextScores = { ...state.scores };

  let outcome: 'safe' | 'cascade' | 'flagged_mine' | 'false_flag' | 'triggered_mine' = 'safe';
  let nextTurn = oppUid;

  if (mode === 'flag') {
    if (state.mines[cellIndex]) {
      // Correctly deduced & defused a mine! +1 point + Bonus Turn!
      nextClaimed[cellIndex] = playerUid;
      nextScores[playerUid] = (nextScores[playerUid] || 0) + 1;
      outcome = 'flagged_mine';
      nextTurn = playerUid;
    } else {
      // False flag reveals safe tile & loses turn cleanly
      nextRevealed[cellIndex] = true;
      outcome = 'false_flag';
      nextTurn = oppUid;
    }
  } else {
    if (state.mines[cellIndex]) {
      // Stepped on mine while scanning! Opponent gets +1 point and turn passes
      nextClaimed[cellIndex] = oppUid;
      nextExploded[cellIndex] = playerUid;
      nextScores[oppUid] = (nextScores[oppUid] || 0) + 1;
      outcome = 'triggered_mine';
      nextTurn = oppUid;
    } else {
      // Reveal safe tile (and flood-fill zeroes!)
      const queue = [cellIndex];
      const seen = new Set<number>([cellIndex]);
      let revealedCount = 0;
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (!nextRevealed[cur] && nextClaimed[cur] === null) {
          nextRevealed[cur] = true;
          revealedCount++;
          if (state.counts[cur] === 0) {
            for (const n of getNeighbors(cur, N)) {
              if (!seen.has(n) && !state.mines[n] && nextClaimed[n] === null) {
                seen.add(n);
                queue.push(n);
              }
            }
          }
        }
      }
      outcome = revealedCount > 1 ? 'cascade' : 'safe';
      nextTurn = oppUid;
    }
  }

  // Check victory if either player reaches target mines or all mines resolved
  const totalResolved = nextClaimed.filter((c) => c !== null).length;
  let isGameOver = false;
  let winnerUid: string | 'draw' | null = null;

  if (nextScores[playerUid] >= state.targetToWin) {
    isGameOver = true;
    winnerUid = playerUid;
  } else if (nextScores[oppUid] >= state.targetToWin) {
    isGameOver = true;
    winnerUid = oppUid;
  } else if (totalResolved >= state.totalMines) {
    isGameOver = true;
    if (nextScores[state.p1Uid] > nextScores[state.p2Uid]) winnerUid = state.p1Uid;
    else if (nextScores[state.p2Uid] > nextScores[state.p1Uid]) winnerUid = state.p2Uid;
    else winnerUid = 'draw';
  }

  return {
    newState: {
      ...state,
      revealed: nextRevealed,
      claimedBy: nextClaimed,
      explodedBy: nextExploded,
      scores: nextScores,
      currentTurn: isGameOver ? playerUid : nextTurn,
      lastEvent: { cell: cellIndex, mode, actorUid: playerUid, outcome, ts: Date.now() },
      winnerUid,
      isGameOver
    },
    outcome,
    roundOver: isGameOver,
    winnerUid
  };
}
