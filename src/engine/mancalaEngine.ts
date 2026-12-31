import type { MancalaState } from '../types/game';

/**
 * 14-pit layout:
 * - P1 pits: indices 0..5 (left to right on bottom row), P1 Store: index 6
 * - P2 pits: indices 7..12 (right to left on top row in physical counter-clockwise loop), P2 Store: index 13
 */
export const P1_STORE = 6;
export const P2_STORE = 13;

export function createMancalaInitialState(playerUids: string[]): MancalaState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';

  const pits = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];

  return {
    pits,
    currentTurn: p1,
    p1Uid: p1,
    p2Uid: p2,
    lastSowing: null,
    bonusTurn: false,
    capturedGems: 0,
    moveCount: 0,
    winnerUid: null,
    isGameOver: false
  };
}

export function getMancalaValidPits(pits: number[], playerUid: string, p1Uid: string): number[] {
  const start = playerUid === p1Uid ? 0 : 7;
  const valid: number[] = [];
  for (let i = start; i < start + 6; i++) {
    if (pits[i] > 0) valid.push(i);
  }
  return valid;
}

export function previewMancalaLanding(
  pits: number[],
  pitIndex: number,
  playerUid: string,
  p1Uid: string
): { landingIndex: number; earnsExtraTurn: boolean; capturesCount: number } {
  const seeds = pits[pitIndex] || 0;
  const oppStore = playerUid === p1Uid ? P2_STORE : P1_STORE;
  const myStore = playerUid === p1Uid ? P1_STORE : P2_STORE;
  const myStart = playerUid === p1Uid ? 0 : 7;

  let cur = pitIndex;
  let rem = seeds;
  while (rem > 0) {
    cur = (cur + 1) % 14;
    if (cur === oppStore) continue;
    rem--;
  }

  const earnsExtraTurn = cur === myStore;
  let capturesCount = 0;
  if (!earnsExtraTurn && cur >= myStart && cur < myStart + 6) {
    const landingWillBeEmpty = pits[cur] === 0 || cur === pitIndex;
    const oppPit = 12 - cur;
    if (landingWillBeEmpty && pits[oppPit] > 0) {
      capturesCount = pits[oppPit] + 1;
    }
  }

  return { landingIndex: cur, earnsExtraTurn, capturesCount };
}

export function sowMancalaPit(
  state: MancalaState,
  pitIndex: number,
  playerUid: string
): {
  newState: MancalaState;
  bonusTurn: boolean;
  capturedGems: number;
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.isGameOver || state.currentTurn !== playerUid) {
    return {
      newState: state,
      bonusTurn: false,
      capturedGems: 0,
      roundOver: state.isGameOver,
      winnerUid: state.winnerUid
    };
  }

  const isP1 = playerUid === state.p1Uid;
  const myStart = isP1 ? 0 : 7;
  const myStore = isP1 ? P1_STORE : P2_STORE;
  const oppStore = isP1 ? P2_STORE : P1_STORE;
  const oppUid = isP1 ? state.p2Uid : state.p1Uid;

  if (pitIndex < myStart || pitIndex >= myStart + 6 || state.pits[pitIndex] <= 0) {
    return { newState: state, bonusTurn: false, capturedGems: 0, roundOver: false, winnerUid: null };
  }

  const nextPits = [...state.pits];
  let seeds = nextPits[pitIndex];
  nextPits[pitIndex] = 0;

  let cur = pitIndex;
  const path: number[] = [];

  while (seeds > 0) {
    cur = (cur + 1) % 14;
    if (cur === oppStore) continue;
    nextPits[cur] += 1;
    path.push(cur);
    seeds--;
  }

  let bonusTurn = false;
  let capturedGems = 0;

  if (cur === myStore) {
    bonusTurn = true;
  } else if (cur >= myStart && cur < myStart + 6 && nextPits[cur] === 1) {
    const oppositePit = 12 - cur;
    if (nextPits[oppositePit] > 0) {
      capturedGems = nextPits[oppositePit] + 1;
      nextPits[myStore] += capturedGems;
      nextPits[cur] = 0;
      nextPits[oppositePit] = 0;
    }
  }

  // Check if either row is completely empty -> sweep remaining seeds into respective stores
  const p1SideSum = nextPits.slice(0, 6).reduce((a, b) => a + b, 0);
  const p2SideSum = nextPits.slice(7, 13).reduce((a, b) => a + b, 0);
  let isGameOver = false;
  let winnerUid: string | 'draw' | null = null;

  if (p1SideSum === 0 || p2SideSum === 0) {
    isGameOver = true;
    nextPits[P1_STORE] += p1SideSum;
    nextPits[P2_STORE] += p2SideSum;
    for (let i = 0; i < 6; i++) nextPits[i] = 0;
    for (let i = 7; i < 13; i++) nextPits[i] = 0;

    if (nextPits[P1_STORE] > nextPits[P2_STORE]) winnerUid = state.p1Uid;
    else if (nextPits[P2_STORE] > nextPits[P1_STORE]) winnerUid = state.p2Uid;
    else winnerUid = 'draw';
    bonusTurn = false;
  }

  return {
    newState: {
      ...state,
      pits: nextPits,
      currentTurn: isGameOver ? playerUid : bonusTurn ? playerUid : oppUid,
      lastSowing: {
        actorUid: playerUid,
        fromPit: pitIndex,
        path,
        captured: capturedGems,
        bonusTurn,
        ts: Date.now()
      },
      bonusTurn,
      capturedGems,
      moveCount: state.moveCount + 1,
      winnerUid,
      isGameOver
    },
    bonusTurn,
    capturedGems,
    roundOver: isGameOver,
    winnerUid
  };
}
