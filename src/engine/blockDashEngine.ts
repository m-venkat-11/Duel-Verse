import type { BlockDashState } from '../types/game';

export const BLOCKDASH_LANES = 7;
export const BLOCKDASH_START_LIVES = 3;

export function createBlockDashInitialState(
  playerUids: string[],
  targetScore: number = 3
): BlockDashState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  return {
    scores: { [p1]: 0, [p2]: 0 },
    lives: { [p1]: BLOCKDASH_START_LIVES, [p2]: BLOCKDASH_START_LIVES },
    targetScore,
    roundWinner: null,
    roundNumber: 1,
    seed: Math.floor(Math.random() * 999999) + 1,
    brokenBlocks: [],
    players: {
      [p1]: { x: -75, y: 40, z: 0, vz: 0, diving: false, lives: BLOCKDASH_START_LIVES, updatedAt: Date.now() },
      [p2]: { x: 75, y: 40, z: 0, vz: 0, diving: false, lives: BLOCKDASH_START_LIVES, updatedAt: Date.now() }
    }
  };
}

export function registerBlockDashRoundWin(
  state: BlockDashState,
  winnerUid: string,
  overrideTarget?: number
): {
  newState: BlockDashState;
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

export function resetBlockDashRound(state: BlockDashState, playerUids: string[]): BlockDashState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  return {
    ...state,
    lives: { [p1]: BLOCKDASH_START_LIVES, [p2]: BLOCKDASH_START_LIVES },
    roundWinner: null,
    roundNumber: (state.roundNumber || 1) + 1,
    seed: Math.floor(Math.random() * 999999) + 1,
    brokenBlocks: [],
    players: {
      [p1]: { x: -75, y: 40, z: 0, vz: 0, diving: false, lives: BLOCKDASH_START_LIVES, updatedAt: Date.now() },
      [p2]: { x: 75, y: 40, z: 0, vz: 0, diving: false, lives: BLOCKDASH_START_LIVES, updatedAt: Date.now() }
    }
  };
}
