import type { HexDropState } from '../types/game';

export const HEX_GRID_RADIUS = 3; // 37 tiles per layer -> 111 interactive tiles across 3 floors
export const HEX_LAYERS = 3;
export const HEX_SIZE = 32;

export interface HexTileCoord {
  index: number;
  q: number;
  r: number;
  cx: number;
  cy: number;
}

export function buildHexLayerCoords(hexSize: number = HEX_SIZE): HexTileCoord[] {
  const coords: HexTileCoord[] = [];
  let idx = 0;
  for (let r = -HEX_GRID_RADIUS; r <= HEX_GRID_RADIUS; r++) {
    const q1 = Math.max(-HEX_GRID_RADIUS, -r - HEX_GRID_RADIUS);
    const q2 = Math.min(HEX_GRID_RADIUS, -r + HEX_GRID_RADIUS);
    for (let q = q1; q <= q2; q++) {
      // Pointy-top hex center coordinates
      const cx = hexSize * Math.sqrt(3) * (q + r / 2);
      const cy = hexSize * 1.5 * r;
      coords.push({ index: idx++, q, r, cx, cy });
    }
  }
  return coords;
}

export const HEX_COORDS = buildHexLayerCoords(HEX_SIZE);

export function createHexDropInitialState(
  playerUids: string[],
  targetScore: number = 3
): HexDropState {
  const scores: Record<string, number> = {};
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  scores[p1] = 0;
  scores[p2] = 0;

  return {
    scores,
    targetScore,
    roundWinner: null,
    roundNumber: 1,
    seed: Math.floor(Math.random() * 999999) + 1,
    players: {
      [p1]: { x: -72, y: 0, layer: 0, z: 0, vz: 0, facing: 0, diving: false, eliminated: false, updatedAt: Date.now() },
      [p2]: { x: 72, y: 0, layer: 0, z: 0, vz: 0, facing: Math.PI, diving: false, eliminated: false, updatedAt: Date.now() }
    },
    lastRoundTs: 0
  };
}

export function registerHexDropRoundWin(
  state: HexDropState,
  winnerUid: string,
  overrideTarget?: number
): {
  newState: HexDropState;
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
      roundWinner: winnerUid,
      lastRoundTs: Date.now()
    },
    alreadyResolved: false,
    matchOver,
    matchWinnerUid: matchOver ? winnerUid : null
  };
}

export function resetHexDropRound(state: HexDropState, playerUids: string[]): HexDropState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  return {
    ...state,
    roundWinner: null,
    roundNumber: (state.roundNumber || 1) + 1,
    seed: Math.floor(Math.random() * 999999) + 1,
    players: {
      [p1]: { x: -72, y: 0, layer: 0, z: 0, vz: 0, facing: 0, diving: false, eliminated: false, updatedAt: Date.now() },
      [p2]: { x: 72, y: 0, layer: 0, z: 0, vz: 0, facing: Math.PI, diving: false, eliminated: false, updatedAt: Date.now() }
    }
  };
}

export function findClosestHexIndex(px: number, py: number, maxDist: number = HEX_SIZE * 0.96): number {
  let bestIdx = -1;
  let bestD = maxDist * maxDist;
  for (let i = 0; i < HEX_COORDS.length; i++) {
    const dx = px - HEX_COORDS[i].cx;
    const dy = py - HEX_COORDS[i].cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      bestIdx = i;
    }
  }
  return bestIdx;
}
