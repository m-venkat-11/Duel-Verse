export interface TankDuelState {
  scores: Record<string, number>;
  targetScore: number;
  roundWinner: string | null;
  roundNumber: number;
  lastKillTimestamp: number;
  tanks?: Record<string, {
    x: number;
    y: number;
    angle: number;
    turretAngle: number;
    hp?: number;
    alive: boolean;
  }>;
}

export function createTankDuelInitialState(playerUids: string[], targetScore: number = 3): TankDuelState {
  const scores: Record<string, number> = {};
  playerUids.forEach((uid) => {
    scores[uid] = 0;
  });
  return {
    scores,
    targetScore,
    roundWinner: null,
    roundNumber: 1,
    lastKillTimestamp: 0
  };
}

export function registerTankKill(
  state: TankDuelState,
  killerUid: string,
  _victimUid: string,
  overrideTargetScore?: number
): {
  newState: TankDuelState;
  alreadyResolved?: boolean;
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
    [killerUid]: (state.scores[killerUid] || 0) + 1
  };

  const goal = overrideTargetScore || state.targetScore || 3;
  const matchOver = nextScores[killerUid] >= goal;

  return {
    newState: {
      ...state,
      scores: nextScores,
      roundWinner: killerUid,
      lastKillTimestamp: Date.now()
    },
    alreadyResolved: false,
    matchOver,
    matchWinnerUid: matchOver ? killerUid : null
  };
}

export function resetTankDuelRound(state: TankDuelState): TankDuelState {
  return {
    ...state,
    roundWinner: null,
    roundNumber: (state.roundNumber || 1) + 1
  };
}
