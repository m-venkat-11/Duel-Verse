import type { TileDashState } from '../types/game';

export const TIPTOE_COLS = 5;
export const TIPTOE_ROWS = 12;

/**
 * Generates a deterministic solvable winding path of TRUE steel tiles across
 * the 5x12 floating sky bridge (plus decoy side branches so guessing stays tense!).
 */
export function generateTipToeTruthGrid(seed: number, cols: number = TIPTOE_COLS, rows: number = TIPTOE_ROWS): boolean[] {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const truth = Array(cols * rows).fill(false);

  // Build guaranteed continuous path from bottom (row = rows - 1) up to top (row = 0)
  let c = Math.floor(rand() * cols);
  for (let r = rows - 1; r >= 0; r--) {
    truth[r * cols + c] = true;
    // Row 6 is a guaranteed full safe mid-checkpoint bar!
    if (r === Math.floor(rows / 2)) {
      for (let cc = 0; cc < cols; cc++) truth[r * cols + cc] = true;
    }

    // Wind sideways 0, 1, or 2 columns before stepping up cleanly
    if (r > 0) {
      const lateralSteps = rand() < 0.65 ? (rand() < 0.4 ? 2 : 1) : 0;
      const dir = rand() < 0.5 ? -1 : 1;
      for (let step = 0; step < lateralSteps; step++) {
        const nextC = c + dir;
        if (nextC >= 0 && nextC < cols) {
          c = nextC;
          truth[r * cols + c] = true;
        }
      }
      // Step up with current column also true
      truth[(r - 1) * cols + c] = true;
    }
  }

  // Add a few safe side decoys (non-trivial islands) so paths look varied
  for (let i = 0; i < cols * rows; i++) {
    if (!truth[i] && rand() < 0.14) {
      truth[i] = true;
    }
  }

  // Row 0 & Row rows-1 safe anchor edges
  for (let cc = 0; cc < cols; cc++) {
    if (cc === c) truth[cc] = true;
  }

  return truth;
}

export function createTileDashInitialState(
  playerUids: string[],
  targetScore: number = 3
): TileDashState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const seed = Math.floor(Math.random() * 999999) + 1;

  return {
    cols: TIPTOE_COLS,
    rows: TIPTOE_ROWS,
    seed,
    scores: { [p1]: 0, [p2]: 0 },
    targetScore,
    roundWinner: null,
    roundNumber: 1,
    revealedTrue: [],
    players: {
      [p1]: { x: -65, y: 270, z: 0, vz: 0, diving: false, stunnedUntil: 0, updatedAt: Date.now() },
      [p2]: { x: 65, y: 270, z: 0, vz: 0, diving: false, stunnedUntil: 0, updatedAt: Date.now() }
    }
  };
}

export function registerTileDashRoundWin(
  state: TileDashState,
  winnerUid: string,
  overrideTarget?: number
): {
  newState: TileDashState;
  alreadyResolved: boolean;
  matchOver: boolean;
  matchWinnerUid: string | null;
} {
  if (state.roundWinner !== null) {
    return {
      newState: state,
      alreadyResolved: true,
      matchOver: false,
      matchWinnerUid: null
    };
  }

  const nextScores = {
    ...state.scores,
    [winnerUid]: (state.scores[winnerUid] || 0) + 1
  };
  const goal = overrideTarget || state.targetScore || 3;
  const matchOver = nextScores[winnerUid] >= goal;

  return {
    newState: {
      ...state,
      scores: nextScores,
      roundWinner: winnerUid
    },
    alreadyResolved: false,
    matchOver,
    matchWinnerUid: matchOver ? winnerUid : null
  };
}

export function resetTileDashRound(state: TileDashState, playerUids: string[]): TileDashState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  return {
    ...state,
    seed: Math.floor(Math.random() * 999999) + 1,
    roundWinner: null,
    roundNumber: (state.roundNumber || 1) + 1,
    revealedTrue: [],
    players: {
      [p1]: { x: -65, y: 270, z: 0, vz: 0, diving: false, stunnedUntil: 0, updatedAt: Date.now() },
      [p2]: { x: 65, y: 270, z: 0, vz: 0, diving: false, stunnedUntil: 0, updatedAt: Date.now() }
    }
  };
}
