export interface SumoSpinner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spinRpm: number;
  alive: boolean;
  boostCooldown: number;
}

export interface SumoSpinState {
  arenaRadius: number; // e.g. 170
  scores: Record<string, number>;
  targetScore: number;
  roundWinner: string | null;
  roundNumber: number;
}

export function createSumoSpinInitialState(playerUids: string[], targetScore: number = 3): SumoSpinState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  const scores: Record<string, number> = { [p1]: 0, [p2]: 0 };

  return {
    arenaRadius: 175,
    scores,
    targetScore,
    roundWinner: null,
    roundNumber: 1
  };
}

export function registerSumoRingOut(
  state: SumoSpinState,
  fallenUid: string,
  overrideTargetScore?: number
): {
  newState: SumoSpinState;
  alreadyResolved?: boolean;
  winnerUid: string;
  matchOver: boolean;
  matchWinnerUid: string | null;
} {
  const uids = Object.keys(state.scores);
  const victorUid = uids.find((uid) => uid !== fallenUid) || uids[0];

  if (state.roundWinner !== null) {
    return {
      newState: state,
      alreadyResolved: true,
      winnerUid: state.roundWinner,
      matchOver: false,
      matchWinnerUid: null
    };
  }

  const nextScores = {
    ...state.scores,
    [victorUid]: (state.scores[victorUid] || 0) + 1
  };

  const goal = overrideTargetScore || state.targetScore || 3;
  const matchOver = nextScores[victorUid] >= goal;

  return {
    newState: {
      ...state,
      scores: nextScores,
      roundWinner: victorUid,
      roundNumber: state.roundNumber + 1
    },
    alreadyResolved: false,
    winnerUid: victorUid,
    matchOver,
    matchWinnerUid: matchOver ? victorUid : null
  };
}
