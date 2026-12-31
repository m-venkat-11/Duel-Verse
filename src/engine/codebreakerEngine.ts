import type { CodebreakerGuess, CodebreakerState } from '../types/game';

export const GEM_COLORS = [
  { id: 0, name: 'Ruby', short: 'R', hex: '#f43f5e', ring: '#fda4af' },
  { id: 1, name: 'Amber', short: 'A', hex: '#f59e0b', ring: '#fde047' },
  { id: 2, name: 'Emerald', short: 'E', hex: '#10b981', ring: '#6ee7b7' },
  { id: 3, name: 'Cyan', short: 'C', hex: '#06b6d4', ring: '#67e8f9' },
  { id: 4, name: 'Violet', short: 'V', hex: '#8b5cf6', ring: '#c4b5fd' },
  { id: 5, name: 'Pearl', short: 'P', hex: '#e2e8f0', ring: '#ffffff' }
];

export const CODE_LENGTH = 4;
export const NUM_COLORS = 6;
export const MAX_ATTEMPTS = 10;

export function generateRandomCipher(length: number = CODE_LENGTH, numColors: number = NUM_COLORS): number[] {
  const code: number[] = [];
  for (let i = 0; i < length; i++) {
    code.push(Math.floor(Math.random() * numColors));
  }
  return code;
}

export function evaluateCodeGuess(secret: number[], guess: number[]): { exact: number; near: number } {
  let exact = 0;
  const secretRest: number[] = [];
  const guessRest: number[] = [];

  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) {
      exact++;
    } else {
      secretRest.push(secret[i]);
      guessRest.push(guess[i]);
    }
  }

  let near = 0;
  const remainingCounts: Record<number, number> = {};
  for (const s of secretRest) {
    remainingCounts[s] = (remainingCounts[s] || 0) + 1;
  }
  for (const g of guessRest) {
    if ((remainingCounts[g] || 0) > 0) {
      near++;
      remainingCounts[g] -= 1;
    }
  }

  return { exact, near };
}

export function createCodebreakerInitialState(playerUids: string[]): CodebreakerState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const isBot = p2 === 'bot_rival' || p2.startsWith('bot_');

  const secrets: Record<string, number[]> = {
    [p1]: generateRandomCipher(),
    [p2]: generateRandomCipher()
  };

  return {
    codeLength: CODE_LENGTH,
    maxAttempts: MAX_ATTEMPTS,
    phase: 'setup',
    secrets,
    locked: {
      [p1]: false,
      [p2]: isBot
    },
    guesses: {
      [p1]: [],
      [p2]: []
    },
    exhausted: {
      [p1]: false,
      [p2]: false
    },
    winnerUid: null,
    lastEvent: null
  };
}

export function lockCodebreakerSecret(
  state: CodebreakerState,
  playerUid: string,
  secretCode: number[],
  playerUids: string[]
): CodebreakerState {
  if (state.phase !== 'setup') return state;
  const sanitized =
    Array.isArray(secretCode) && secretCode.length === state.codeLength
      ? secretCode.map((n) => Math.max(0, Math.min(NUM_COLORS - 1, Math.floor(n))))
      : generateRandomCipher(state.codeLength);

  const nextSecrets = { ...state.secrets, [playerUid]: sanitized };
  const nextLocked = { ...state.locked, [playerUid]: true };

  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const allLocked = Boolean(nextLocked[p1] && nextLocked[p2]);

  return {
    ...state,
    secrets: nextSecrets,
    locked: nextLocked,
    phase: allLocked ? 'cracking' : 'setup'
  };
}

function getBestAttemptScore(guesses: CodebreakerGuess[]): number {
  let best = 0;
  for (const g of guesses) {
    const score = g.exact * 3 + g.near;
    if (score > best) best = score;
  }
  return best;
}

export function submitCodebreakerGuess(
  state: CodebreakerState,
  playerUid: string,
  guessCode: number[],
  playerUids: string[]
): {
  newState: CodebreakerState;
  cracked: boolean;
  roundOver: boolean;
  winnerUid: string | 'draw' | null;
} {
  if (state.phase !== 'cracking' || state.exhausted[playerUid] || state.winnerUid) {
    return {
      newState: state,
      cracked: false,
      roundOver: state.phase === 'finished',
      winnerUid: state.winnerUid
    };
  }

  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const targetOwnerUid = playerUid === p1 ? p2 : p1;
  const secret = state.secrets[targetOwnerUid] || generateRandomCipher(state.codeLength);

  const sanitized = guessCode.slice(0, state.codeLength).map((n) => Math.max(0, Math.min(NUM_COLORS - 1, Math.floor(n))));
  if (sanitized.length !== state.codeLength) {
    return { newState: state, cracked: false, roundOver: false, winnerUid: null };
  }

  const { exact, near } = evaluateCodeGuess(secret, sanitized);
  const prevGuesses = state.guesses[playerUid] || [];
  const nextGuesses = [
    ...prevGuesses,
    { code: sanitized, exact, near, timestamp: Date.now() }
  ];

  const allGuesses = {
    ...state.guesses,
    [playerUid]: nextGuesses
  };

  const cracked = exact === state.codeLength;
  const nextExhausted = {
    ...state.exhausted,
    [playerUid]: nextGuesses.length >= state.maxAttempts
  };

  let nextPhase: CodebreakerState['phase'] = 'cracking';
  let winnerUid: string | 'draw' | null = null;

  if (cracked) {
    nextPhase = 'finished';
    winnerUid = playerUid;
  } else if (nextExhausted[p1] && nextExhausted[p2]) {
    // Both exhausted 10 attempts without cracking -> highest deduction score wins
    nextPhase = 'finished';
    const s1 = getBestAttemptScore(allGuesses[p1] || []);
    const s2 = getBestAttemptScore(allGuesses[p2] || []);
    if (s1 > s2) winnerUid = p1;
    else if (s2 > s1) winnerUid = p2;
    else winnerUid = 'draw';
  }

  return {
    newState: {
      ...state,
      phase: nextPhase,
      guesses: allGuesses,
      exhausted: nextExhausted,
      winnerUid,
      lastEvent: {
        uid: playerUid,
        kind: cracked ? 'crack' : exact + near > 0 ? 'hit' : 'miss',
        timestamp: Date.now()
      }
    },
    cracked,
    roundOver: nextPhase === 'finished',
    winnerUid
  };
}
