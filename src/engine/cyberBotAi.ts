// CyberBot Master AI Engine: High-performance, tactical, and adaptive game AI
// Supports 3 unified difficulty tiers: 'casual' | 'pro' | 'master'
// (with automatic normalization from legacy 'easy' | 'medium' | 'hard')

import { getFlippedDiscsForMove, getReversiValidMoves } from './cyberReversiEngine';
import { evaluateCodeGuess, generateRandomCipher } from './codebreakerEngine';
import { applyCheckersMove, getLegalCheckersMoves } from './neonCheckersEngine';
import {
  BOX_COLS,
  BOX_ROWS,
  claimLaserBoxEdge,
  countBoxesCompletedByEdge,
  getBoxEdgeCount,
  NUM_H_EDGES,
  NUM_V_EDGES
} from './laserBoxesEngine';
import { checkGomokuWinner } from './gomokuEngine';
import type {
  CodebreakerGuess,
  GomokuState,
  LaserBoxesState,
  MineDuelState,
  NavalShip,
  NavalShot,
  NeonCheckersState
} from '../types/game';

export type BotDifficulty = 'casual' | 'pro' | 'master';

export interface BotSpeech {
  text: string;
  mood: 'neutral' | 'thinking' | 'confident' | 'surprised' | 'defeated';
}

export function normalizeBotDifficulty(diff?: string | null): BotDifficulty {
  if (!diff) return 'pro';
  const d = diff.toLowerCase();
  if (d === 'master' || d === 'hard') return 'master';
  if (d === 'casual' || d === 'easy') return 'casual';
  return 'pro';
}

// -------------------------------------------------------------
// 1. TIC-TAC-TOE AI (FIFO-Aware Alpha-Beta Minimax)
// -------------------------------------------------------------
const TTT_WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function checkTTTWinner(board: (string | null)[]): string | null {
  for (const [a, b, c] of TTT_WINNING_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

function evaluateTTTHeuristic(board: (string | null)[], botUid: string, humanUid: string): number {
  let score = 0;
  if (board[4] === botUid) score += 6;
  else if (board[4] === humanUid) score -= 6;

  for (const [a, b, c] of TTT_WINNING_LINES) {
    let botCount = 0;
    let humanCount = 0;
    if (board[a] === botUid) botCount++;
    else if (board[a] === humanUid) humanCount++;
    if (board[b] === botUid) botCount++;
    else if (board[b] === humanUid) humanCount++;
    if (board[c] === botUid) botCount++;
    else if (board[c] === humanUid) humanCount++;

    if (botCount === 2 && humanCount === 0) score += 14;
    else if (humanCount === 2 && botCount === 0) score -= 18;
    else if (botCount === 1 && humanCount === 0) score += 2;
    else if (humanCount === 1 && botCount === 0) score -= 2;
  }
  return score;
}

function minimaxFifoTTT(
  board: (string | null)[],
  botHist: number[],
  humanHist: number[],
  depth: number,
  maxDepth: number,
  alpha: number,
  beta: number,
  isBotTurn: boolean,
  botUid: string,
  humanUid: string
): number {
  const winner = checkTTTWinner(board);
  if (winner === botUid) return 100 - depth;
  if (winner === humanUid) return depth - 100;
  if (depth >= maxDepth) return evaluateTTTHeuristic(board, botUid, humanUid);

  const openIndices: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) openIndices.push(i);
  }
  if (openIndices.length === 0) return 0;

  if (isBotTurn) {
    let best = -Infinity;
    for (const idx of openIndices) {
      const nextBoard = [...board];
      const nextBotHist = [...botHist];
      if (nextBotHist.length >= 3) {
        const evicted = nextBotHist.shift()!;
        nextBoard[evicted] = null;
      }
      nextBotHist.push(idx);
      nextBoard[idx] = botUid;

      const val = minimaxFifoTTT(
        nextBoard,
        nextBotHist,
        humanHist,
        depth + 1,
        maxDepth,
        alpha,
        beta,
        false,
        botUid,
        humanUid
      );
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const idx of openIndices) {
      const nextBoard = [...board];
      const nextHumanHist = [...humanHist];
      if (nextHumanHist.length >= 3) {
        const evicted = nextHumanHist.shift()!;
        nextBoard[evicted] = null;
      }
      nextHumanHist.push(idx);
      nextBoard[idx] = humanUid;

      const val = minimaxFifoTTT(
        nextBoard,
        botHist,
        nextHumanHist,
        depth + 1,
        maxDepth,
        alpha,
        beta,
        true,
        botUid,
        humanUid
      );
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getCyberBotTicTacToeMove(
  board: (string | null)[],
  botUid: string,
  humanUid: string,
  difficulty: BotDifficulty = 'pro',
  history?: Record<string, number[]>
): number {
  const openIndices = board
    .map((val, idx) => (val === null ? idx : -1))
    .filter((idx) => idx !== -1);

  if (openIndices.length === 0) return -1;

  // Opening move preference
  if (openIndices.length === 9) {
    return difficulty === 'casual'
      ? openIndices[Math.floor(Math.random() * openIndices.length)]
      : 4;
  }

  // Casual: 45% random, otherwise basic win/block
  if (difficulty === 'casual' && Math.random() < 0.45) {
    return openIndices[Math.floor(Math.random() * openIndices.length)];
  }

  const botHist = [...(history?.[botUid] || [])];
  const humanHist = [...(history?.[humanUid] || [])];

  // Immediate 1-move win check
  for (const idx of openIndices) {
    const testBoard = [...board];
    if (botHist.length >= 3) testBoard[botHist[0]] = null;
    testBoard[idx] = botUid;
    if (checkTTTWinner(testBoard) === botUid) return idx;
  }

  if (difficulty === 'casual') {
    for (const idx of openIndices) {
      const testBoard = [...board];
      if (humanHist.length >= 3) testBoard[humanHist[0]] = null;
      testBoard[idx] = humanUid;
      if (checkTTTWinner(testBoard) === humanUid) return idx;
    }
    return openIndices[Math.floor(Math.random() * openIndices.length)];
  }

  // Pro = depth 3, Master = depth 6 FIFO-aware alpha-beta minimax
  const searchDepth = difficulty === 'master' ? 6 : 3;
  // Move ordering: center first, corners second, edges last
  const ordered = [...openIndices].sort((a, b) => {
    const weight = (i: number) => (i === 4 ? 0 : i === 0 || i === 2 || i === 6 || i === 8 ? 1 : 2);
    return weight(a) - weight(b);
  });

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of ordered) {
    const nextBoard = [...board];
    const nextBotHist = [...botHist];
    if (nextBotHist.length >= 3) {
      const evicted = nextBotHist.shift()!;
      nextBoard[evicted] = null;
    }
    nextBotHist.push(idx);
    nextBoard[idx] = botUid;

    const score = minimaxFifoTTT(
      nextBoard,
      nextBotHist,
      humanHist,
      1,
      searchDepth,
      -Infinity,
      Infinity,
      false,
      botUid,
      humanUid
    );

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? ordered[0];
}

// -------------------------------------------------------------
// 2. CONNECT FOUR AI (Alpha-Beta Minimax + Threat Windows)
// -------------------------------------------------------------
const C4_ROWS = 6;
const C4_COLS = 7;
const C4_COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

function getC4LowestRow(grid: number[][], col: number): number {
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (grid[r][col] === 0) return r;
  }
  return -1;
}

function checkC4NumWinner(grid: number[][]): number {
  // Horizontal
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const p = grid[r][c];
      if (p !== 0 && p === grid[r][c + 1] && p === grid[r][c + 2] && p === grid[r][c + 3]) return p;
    }
  }
  // Vertical
  for (let c = 0; c < C4_COLS; c++) {
    for (let r = 0; r <= C4_ROWS - 4; r++) {
      const p = grid[r][c];
      if (p !== 0 && p === grid[r + 1][c] && p === grid[r + 2][c] && p === grid[r + 3][c]) return p;
    }
  }
  // Diagonal \
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const p = grid[r][c];
      if (p !== 0 && p === grid[r + 1][c + 1] && p === grid[r + 2][c + 2] && p === grid[r + 3][c + 3]) return p;
    }
  }
  // Diagonal /
  for (let r = 3; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const p = grid[r][c];
      if (p !== 0 && p === grid[r - 1][c + 1] && p === grid[r - 2][c + 2] && p === grid[r - 3][c + 3]) return p;
    }
  }
  return 0;
}

function scoreC4Window(a: number, b: number, c: number, d: number): number {
  let bot = 0;
  let human = 0;
  if (a === 1) bot++;
  else if (a === -1) human++;
  if (b === 1) bot++;
  else if (b === -1) human++;
  if (c === 1) bot++;
  else if (c === -1) human++;
  if (d === 1) bot++;
  else if (d === -1) human++;

  if (bot > 0 && human > 0) return 0;
  if (bot === 4) return 10000;
  if (human === 4) return -10000;
  if (bot === 3) return 55;
  if (bot === 2) return 9;
  if (bot === 1) return 1;
  if (human === 3) return -75;
  if (human === 2) return -10;
  return 0;
}

function evaluateC4Board(grid: number[][]): number {
  let score = 0;

  // Center column dominance
  for (let r = 0; r < C4_ROWS; r++) {
    if (grid[r][3] === 1) score += 6;
    else if (grid[r][3] === -1) score -= 6;
    if (grid[r][2] === 1 || grid[r][4] === 1) score += 2;
  }

  // Horizontal windows
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreC4Window(grid[r][c], grid[r][c + 1], grid[r][c + 2], grid[r][c + 3]);
    }
  }
  // Vertical windows
  for (let c = 0; c < C4_COLS; c++) {
    for (let r = 0; r <= C4_ROWS - 4; r++) {
      score += scoreC4Window(grid[r][c], grid[r + 1][c], grid[r + 2][c], grid[r + 3][c]);
    }
  }
  // Diagonal \ windows
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreC4Window(grid[r][c], grid[r + 1][c + 1], grid[r + 2][c + 2], grid[r + 3][c + 3]);
    }
  }
  // Diagonal / windows
  for (let r = 3; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreC4Window(grid[r][c], grid[r - 1][c + 1], grid[r - 2][c + 2], grid[r - 3][c + 3]);
    }
  }

  return score;
}

function minimaxC4(
  grid: number[][],
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean
): { col: number; score: number } {
  const winner = checkC4NumWinner(grid);
  if (winner === 1) return { col: -1, score: 1000000 + depth * 100 };
  if (winner === -1) return { col: -1, score: -1000000 - depth * 100 };

  const validCols = C4_COL_ORDER.filter((c) => grid[0][c] === 0);
  if (validCols.length === 0) return { col: -1, score: 0 };
  if (depth <= 0) return { col: -1, score: evaluateC4Board(grid) };

  if (isMaximizing) {
    let bestScore = -Infinity;
    let bestCol = validCols[0];

    for (const c of validCols) {
      const r = getC4LowestRow(grid, c);
      if (r === -1) continue;
      grid[r][c] = 1;
      const { score } = minimaxC4(grid, depth - 1, alpha, beta, false);
      grid[r][c] = 0;

      if (score > bestScore) {
        bestScore = score;
        bestCol = c;
      }
      if (bestScore > alpha) alpha = bestScore;
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  } else {
    let bestScore = Infinity;
    let bestCol = validCols[0];

    for (const c of validCols) {
      const r = getC4LowestRow(grid, c);
      if (r === -1) continue;
      grid[r][c] = -1;
      const { score } = minimaxC4(grid, depth - 1, alpha, beta, true);
      grid[r][c] = 0;

      if (score < bestScore) {
        bestScore = score;
        bestCol = c;
      }
      if (bestScore < beta) beta = bestScore;
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }
}

export function getCyberBotConnectFourMove(
  grid: (string | null)[][],
  botUid: string,
  humanUid: string,
  difficulty: BotDifficulty = 'pro'
): number {
  const openCols = C4_COL_ORDER.filter((c) => grid[0][c] === null);
  if (openCols.length === 0) return -1;

  // Work on a fast numeric clone so we never mutate caller's React state
  const numGrid: number[][] = grid.map((row) =>
    row.map((cell) => (cell === botUid ? 1 : cell === humanUid ? -1 : 0))
  );

  // Instant 1-move win check
  for (const c of openCols) {
    const r = getC4LowestRow(numGrid, c);
    if (r !== -1) {
      numGrid[r][c] = 1;
      if (checkC4NumWinner(numGrid) === 1) return c;
      numGrid[r][c] = 0;
    }
  }

  // Casual: block obvious win 60% of time, else light 1-ply
  if (difficulty === 'casual') {
    for (const c of openCols) {
      const r = getC4LowestRow(numGrid, c);
      if (r !== -1) {
        numGrid[r][c] = -1;
        const mustBlock = checkC4NumWinner(numGrid) === -1;
        numGrid[r][c] = 0;
        if (mustBlock && Math.random() < 0.7) return c;
      }
    }
    if (Math.random() < 0.45) {
      return openCols[Math.floor(Math.random() * openCols.length)];
    }
  }

  const depth = difficulty === 'master' ? 6 : difficulty === 'pro' ? 4 : 1;
  const { col } = minimaxC4(numGrid, depth, -Infinity, Infinity, true);
  return col !== -1 ? col : openCols[0];
}

// -------------------------------------------------------------
// 3. ROCK-PAPER-SCISSORS AI (Markov Transition + Meta-Strategy)
// -------------------------------------------------------------
export function getCyberBotRPSChoice(
  history: { humanChoice: string; botChoice: string; winner: string | null }[],
  difficulty: BotDifficulty = 'pro'
): 'rock' | 'paper' | 'scissors' {
  const choices: ('rock' | 'paper' | 'scissors')[] = ['rock', 'paper', 'scissors'];
  const beats: Record<'rock' | 'paper' | 'scissors', 'rock' | 'paper' | 'scissors'> = {
    rock: 'paper',
    paper: 'scissors',
    scissors: 'rock'
  };

  if (history.length === 0 || difficulty === 'casual') {
    return choices[Math.floor(Math.random() * choices.length)];
  }

  // Master Tier: 1st-order Markov transition predictor + recency bias + anti-exploit noise
  if (difficulty === 'master' && history.length >= 2) {
    // 14% unpredictability so human cannot trivially anti-counter
    if (Math.random() < 0.14) {
      return choices[Math.floor(Math.random() * choices.length)];
    }

    const lastHuman = history[history.length - 1].humanChoice as 'rock' | 'paper' | 'scissors';
    const transitionScores: Record<'rock' | 'paper' | 'scissors', number> = {
      rock: 0,
      paper: 0,
      scissors: 0
    };

    for (let i = 0; i < history.length - 1; i++) {
      if (history[i].humanChoice === lastHuman) {
        const nextMove = history[i + 1].humanChoice as 'rock' | 'paper' | 'scissors';
        // Recent patterns weigh more heavily
        const recencyWeight = 1 + i * 0.35;
        if (transitionScores[nextMove] !== undefined) {
          transitionScores[nextMove] += recencyWeight;
        }
      }
    }

    const maxTrans = Math.max(transitionScores.rock, transitionScores.paper, transitionScores.scissors);
    if (maxTrans > 0) {
      const predicted = choices.reduce((a, b) => (transitionScores[a] >= transitionScores[b] ? a : b));
      return beats[predicted];
    }

    // Frequency dominance fallback
    const freq: Record<'rock' | 'paper' | 'scissors', number> = { rock: 0, paper: 0, scissors: 0 };
    history.forEach((h, idx) => {
      const c = h.humanChoice as 'rock' | 'paper' | 'scissors';
      if (freq[c] !== undefined) freq[c] += 1 + idx * 0.15;
    });
    const mostFrequent = choices.reduce((a, b) => (freq[a] >= freq[b] ? a : b));
    return beats[mostFrequent];
  }

  // Behavioral win-stay / lose-shift model (Pro & early rounds)
  const lastRound = history[history.length - 1];
  const lastHuman = lastRound.humanChoice as 'rock' | 'paper' | 'scissors';

  if (lastRound.winner === 'human') {
    return beats[lastHuman];
  } else if (lastRound.winner === 'bot') {
    const expectedHumanMove = beats[lastRound.botChoice as 'rock' | 'paper' | 'scissors'];
    return beats[expectedHumanMove];
  }
  return beats[lastHuman];
}

// -------------------------------------------------------------
// 4. REACTION RUSH AI (Biological to Esports Reflex Latency)
// -------------------------------------------------------------
export function getCyberBotReactionDelay(difficulty: BotDifficulty = 'pro'): number {
  switch (difficulty) {
    case 'casual':
      return 330 + Math.floor(Math.random() * 130); // 330ms - 460ms
    case 'pro':
      return 235 + Math.floor(Math.random() * 60);  // 235ms - 295ms
    case 'master':
      return 175 + Math.floor(Math.random() * 38);  // 175ms - 213ms (Esports grade)
  }
}

// -------------------------------------------------------------
// 5. NUMBER BLITZ AI (Mental Math Accuracy & Speed)
// -------------------------------------------------------------
export function getCyberBotMathAnswer(
  correctIndex: number,
  difficulty: BotDifficulty = 'pro'
): { chosenIndex: number; delayMs: number } {
  let accuracy = 0.86;
  let minDelay = 950;
  let maxDelay = 1550;

  if (difficulty === 'casual') {
    accuracy = 0.68;
    minDelay = 1600;
    maxDelay = 2500;
  } else if (difficulty === 'master') {
    accuracy = 0.96;
    minDelay = 520;
    maxDelay = 920;
  }

  const isCorrect = Math.random() < accuracy;
  const chosenIndex = isCorrect ? correctIndex : (correctIndex + 1 + Math.floor(Math.random() * 3)) % 4;
  const delayMs = minDelay + Math.random() * (maxDelay - minDelay);

  return { chosenIndex, delayMs };
}

// -------------------------------------------------------------
// 6. MEMORY MATCH AI CONFIG (Human-like Retention vs Master)
// -------------------------------------------------------------
export function getMemoryBotConfig(difficulty: BotDifficulty = 'pro'): {
  rememberChance: number;
  flipDelayMs: number;
} {
  switch (difficulty) {
    case 'casual':
      return { rememberChance: 0.45, flipDelayMs: 650 };
    case 'pro':
      return { rememberChance: 0.82, flipDelayMs: 400 };
    case 'master':
      return { rememberChance: 0.98, flipDelayMs: 260 };
  }
}

// -------------------------------------------------------------
// 7. CYBERBOT LIVE PERSONALITY & SPEECH DIALOGUE
// -------------------------------------------------------------
export function getCyberBotSpeech(
  gameId: string,
  event: 'turn' | 'win_round' | 'lose_round' | 'match_point' | 'taunt',
  _botLeading: boolean
): BotSpeech {
  const quotes: Record<string, Record<string, BotSpeech[]>> = {
    tictactoe: {
      turn: [
        { text: 'Simulating FIFO lookahead & fork traps...', mood: 'thinking' },
        { text: 'Center grid control is standard protocol.', mood: 'neutral' },
        { text: 'Watch your oldest mark before it vanishes!', mood: 'confident' }
      ],
      win_round: [
        { text: 'Three in a row! Minimax execution complete.', mood: 'confident' },
        { text: 'Out-calculated in infinite grid mode.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Unexpected FIFO line! Updating minimax depth...', mood: 'surprised' },
        { text: 'Clean fork, human. I respect that.', mood: 'defeated' }
      ]
    },
    connectfour: {
      turn: [
        { text: 'Searching 6-ply column threats & parity...', mood: 'thinking' },
        { text: 'Guard column 4 or fall into a double trap.', mood: 'confident' },
        { text: 'Gravity matrix locked. Your drop.', mood: 'neutral' }
      ],
      win_round: [
        { text: 'CONNECT FOUR! Neural network checkmate.', mood: 'confident' },
        { text: 'Forced mate spotted four moves ago.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Critical oversight in diagonal matrix! Well played.', mood: 'surprised' },
        { text: 'You sprung a clever double threat! Outstanding.', mood: 'defeated' }
      ]
    },
    pong: {
      turn: [
        { text: 'Calculating wall-bank ricochet angles at 60Hz...', mood: 'thinking' },
        { text: 'Air hockey mallet primed for angled counter-smash!', mood: 'confident' },
        { text: 'Speed rising! Guard your goal pocket.', mood: 'confident' }
      ],
      win_round: [
        { text: 'GOAL! Bank shot cleared your defense line.', mood: 'confident' },
        { text: 'High-velocity smash. Point to CyberBot.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'What an angle! Mallet intercept failed.', mood: 'surprised' },
        { text: 'Unstoppable bank shot. Impressive strike!', mood: 'defeated' }
      ]
    },
    tankduel: {
      turn: [
        { text: 'Computing ricochet bank shots off steel barricades...', mood: 'thinking' },
        { text: 'Tracking shell trajectories and power-up drops!', mood: 'confident' }
      ],
      win_round: [
        { text: 'TARGET ELIMINATED! Armor pierced cleanly.', mood: 'confident' },
        { text: 'Bank-shot shell calculation on point.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Hull breached! Adapting evasion vectors...', mood: 'surprised' }
      ]
    },
    slapduel: {
      turn: [
        { text: 'Micro-twitch sensors calibrating for fake-outs...', mood: 'thinking' },
        { text: 'Don’t flinch before the real strike!', mood: 'confident' }
      ],
      win_round: [
        { text: 'DIRECT HIT! Reflexes too crisp.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Clean dodge! Role swap accepted.', mood: 'surprised' }
      ]
    },
    knifemaster: {
      turn: [
        { text: 'Timing blade release between steel intervals...', mood: 'thinking' }
      ],
      win_round: [
        { text: 'Quiver emptied with zero blade clash!', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Blade grazed an edge! Tightening release timing.', mood: 'surprised' }
      ]
    },
    tapfrenzy: {
      turn: [
        { text: 'Activating Overdrive beam turbines!', mood: 'confident' }
      ],
      win_round: [
        { text: 'Reactor overpowered! Beam dominance complete.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'What CPS speed! Overwhelmed by pure adrenaline.', mood: 'defeated' }
      ]
    },
    cyberreversi: {
      turn: [
        { text: 'Scanning corner stability & mobility traps across 64 squares...', mood: 'thinking' },
        { text: 'Every disc you flip opens a diagonal counter-flank.', mood: 'confident' }
      ],
      win_round: [
        { text: 'Board parity secured. Corner lock complete!', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Masterful endgame squeeze! Territory conceded.', mood: 'defeated' }
      ]
    },
    codebreaker: {
      turn: [
        { text: 'Eliminating inconsistent cipher permutations across 1,296 codes...', mood: 'thinking' },
        { text: 'Narrowing entropy down to your last 4 gems!', mood: 'confident' }
      ],
      win_round: [
        { text: 'VAULT DECRYPTED! Logical deduction complete.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'You cracked my cipher first! Brilliant logic.', mood: 'defeated' }
      ]
    },
    navalstrike: {
      turn: [
        { text: 'Computing ship-length probability heatmap over enemy waters...', mood: 'thinking' },
        { text: 'Sonar locked. Preparing precision torpedo salvo!', mood: 'confident' }
      ],
      win_round: [
        { text: 'ALL HOSTILE VESSELS SUNK! Naval supremacy confirmed.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Mayday! You pinpointed my fleet before I scanned yours.', mood: 'defeated' }
      ]
    },
    neoncheckers: {
      turn: [
        { text: 'Calculating forced multi-jump lines & king promotions...', mood: 'thinking' },
        { text: 'Watch your diagonals — jump trap ready!', mood: 'confident' }
      ],
      win_round: [
        { text: 'CROWNED CHAMPION! Board cleared cleanly.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Sharp diagonal chain! Well played.', mood: 'defeated' }
      ]
    },
    laserboxes: {
      turn: [
        { text: 'Scanning box edge chains to avoid opening double-cross traps...', mood: 'thinking' },
        { text: 'One more edge completes a reactor core!', mood: 'confident' }
      ],
      win_round: [
        { text: 'TERRITORY CIRCUIT LOCKED! Grid majority secured.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Brilliantly chained the endgame capture! Respect.', mood: 'defeated' }
      ]
    },
    gomoku: {
      turn: [
        { text: 'Evaluating live-four and double-three diagonals...', mood: 'thinking' },
        { text: 'Guard that open line before it connects 5!', mood: 'confident' }
      ],
      win_round: [
        { text: 'FIVE IN A ROW! Clean alignment victory.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'You spotted a sneaky double threat! Well played.', mood: 'defeated' }
      ]
    },
    mineduel: {
      turn: [
        { text: 'Deduction solver mapping safe numbers vs mines...', mood: 'thinking' },
        { text: 'Minefield radar scanning next cluster!', mood: 'confident' }
      ],
      win_round: [
        { text: '8 MINES DEFUSED! Deduction core wins cleanly.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Lightning-fast logic! You defused the field first.', mood: 'defeated' }
      ]
    },
    rps: {
      turn: [
        { text: 'Markov transition model locking your next throw...', mood: 'thinking' },
        { text: 'Will you repeat or switch? Pattern scanned.', mood: 'confident' }
      ],
      win_round: [
        { text: 'Predicted! Counter-pick landed cleanly.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'A bluff! Updating transition probabilities.', mood: 'surprised' }
      ]
    },
    luckydice: {
      turn: [
        { text: 'Shaking the 3D dice cup... feeling lucky!', mood: 'thinking' },
        { text: 'High roller roll incoming!', mood: 'confident' }
      ],
      win_round: [
        { text: 'JACKPOT! All my dice cleared first!', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Incredible luck! You cleared the table first!', mood: 'defeated' }
      ]
    },
    generic: {
      turn: [
        { text: 'CyberBot neural core active. Show me your best.', mood: 'neutral' },
        { text: 'Processing combat telemetry...', mood: 'thinking' }
      ],
      win_round: [
        { text: 'Point secured. Escalating tactical aggression.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Round conceded! Sharp reflexes.', mood: 'defeated' }
      ]
    }
  };

  const gameQuotes = quotes[gameId] || quotes.generic;
  const eventQuotes = gameQuotes[event] || gameQuotes.turn || quotes.generic.turn;
  return eventQuotes[Math.floor(Math.random() * eventQuotes.length)];
}

// -------------------------------------------------------------
// 8. CYBER REVERSI AI (Positional Weights + Alpha-Beta Minimax)
// -------------------------------------------------------------
const REVERSI_WEIGHTS = [
  120, -25,  22,  10,  10,  22, -25, 120,
  -25, -45,  -4,  -2,  -2,  -4, -45, -25,
   22,  -4,  12,   4,   4,  12,  -4,  22,
   10,  -2,   4,   2,   2,   4,  -2,  10,
   10,  -2,   4,   2,   2,   4,  -2,  10,
   22,  -4,  12,   4,   4,  12,  -4,  22,
  -25, -45,  -4,  -2,  -2,  -4, -45, -25,
  120, -25,  22,  10,  10,  22, -25, 120
];

function evaluateReversiBoard(board: (string | null)[], botUid: string, humanUid: string): number {
  let posScore = 0;
  let botCount = 0;
  let humanCount = 0;
  let emptyCount = 0;

  for (let i = 0; i < 64; i++) {
    const cell = board[i];
    if (cell === botUid) {
      botCount++;
      posScore += REVERSI_WEIGHTS[i];
    } else if (cell === humanUid) {
      humanCount++;
      posScore -= REVERSI_WEIGHTS[i];
    } else {
      emptyCount++;
    }
  }

  // Re-value X/C squares positively if their adjacent corner is already owned
  const cornerNeighbors: [number, number[]][] = [
    [0, [1, 8, 9]],
    [7, [6, 14, 15]],
    [56, [48, 49, 57]],
    [63, [54, 55, 62]]
  ];
  for (const [corner, adj] of cornerNeighbors) {
    if (board[corner] === botUid) {
      for (const a of adj) if (board[a] === botUid) posScore += 35;
    } else if (board[corner] === humanUid) {
      for (const a of adj) if (board[a] === humanUid) posScore -= 35;
    }
  }

  if (emptyCount === 0) {
    if (botCount > humanCount) return 10000 + (botCount - humanCount);
    if (humanCount > botCount) return -10000 - (humanCount - botCount);
    return 0;
  }

  const botMobility = getReversiValidMoves(board, botUid).length;
  const humanMobility = getReversiValidMoves(board, humanUid).length;
  const endgameFactor = emptyCount <= 12 ? (botCount - humanCount) * 8 : (botCount - humanCount) * 0.5;

  return posScore + (botMobility - humanMobility) * 14 + endgameFactor;
}

function alphabetaReversi(
  board: (string | null)[],
  depth: number,
  alpha: number,
  beta: number,
  maximizingBot: boolean,
  botUid: string,
  humanUid: string
): number {
  const actor = maximizingBot ? botUid : humanUid;
  const moves = getReversiValidMoves(board, actor);
  const otherMoves = getReversiValidMoves(board, maximizingBot ? humanUid : botUid);

  if (depth <= 0 || (moves.length === 0 && otherMoves.length === 0)) {
    return evaluateReversiBoard(board, botUid, humanUid);
  }

  if (moves.length === 0) {
    return alphabetaReversi(board, depth - 1, alpha, beta, !maximizingBot, botUid, humanUid);
  }

  const ordered = [...moves].sort((a, b) => REVERSI_WEIGHTS[b] - REVERSI_WEIGHTS[a]);

  if (maximizingBot) {
    let best = -Infinity;
    for (const move of ordered) {
      const next = [...board];
      const flipped = getFlippedDiscsForMove(board, move, botUid);
      next[move] = botUid;
      for (const f of flipped) next[f] = botUid;
      const val = alphabetaReversi(next, depth - 1, alpha, beta, false, botUid, humanUid);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of ordered) {
      const next = [...board];
      const flipped = getFlippedDiscsForMove(board, move, humanUid);
      next[move] = humanUid;
      for (const f of flipped) next[f] = humanUid;
      const val = alphabetaReversi(next, depth - 1, alpha, beta, true, botUid, humanUid);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getCyberBotReversiMove(
  board: (string | null)[],
  botUid: string,
  humanUid: string,
  difficulty: BotDifficulty = 'pro'
): number {
  const validMoves = getReversiValidMoves(board, botUid);
  if (validMoves.length === 0) return -1;

  if (difficulty === 'casual' && Math.random() < 0.45) {
    return validMoves[Math.floor(Math.random() * validMoves.length)];
  }

  const emptyCount = board.filter((c) => c === null).length;
  const depth = difficulty === 'casual' ? 1 : difficulty === 'pro' ? 3 : emptyCount <= 10 ? 5 : 4;

  const ordered = [...validMoves].sort((a, b) => REVERSI_WEIGHTS[b] - REVERSI_WEIGHTS[a]);
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const move of ordered) {
    const next = [...board];
    const flipped = getFlippedDiscsForMove(board, move, botUid);
    next[move] = botUid;
    for (const f of flipped) next[f] = botUid;

    const score = alphabetaReversi(next, depth - 1, -Infinity, Infinity, false, botUid, humanUid);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? ordered[0];
}

// -------------------------------------------------------------
// 9. CODEBREAKER DUEL AI (1,296-Tuple Constraint Entropy Solver)
// -------------------------------------------------------------
export function getCyberBotCodebreakerGuess(
  history: CodebreakerGuess[],
  difficulty: BotDifficulty = 'pro',
  codeLength: number = 4,
  numColors: number = 6
): number[] {
  if (history.length === 0) {
    if (difficulty === 'master') return [0, 0, 1, 1];
    if (difficulty === 'pro') return [0, 1, 2, 3];
    return generateRandomCipher(codeLength, numColors);
  }

  if (difficulty === 'casual' && Math.random() < 0.35) {
    return generateRandomCipher(codeLength, numColors);
  }

  // Generate consistent candidate set from 6^4 = 1,296 codes
  const consistent: number[][] = [];
  const total = Math.pow(numColors, codeLength);
  for (let n = 0; n < total; n++) {
    const cand: number[] = [];
    let rem = n;
    for (let i = 0; i < codeLength; i++) {
      cand.push(rem % numColors);
      rem = Math.floor(rem / numColors);
    }
    let ok = true;
    for (const h of history) {
      const ev = evaluateCodeGuess(cand, h.code);
      if (ev.exact !== h.exact || ev.near !== h.near) {
        ok = false;
        break;
      }
    }
    if (ok) consistent.push(cand);
  }

  if (consistent.length === 0) return generateRandomCipher(codeLength, numColors);
  if (consistent.length === 1 || difficulty !== 'master') {
    return consistent[Math.floor(Math.random() * consistent.length)];
  }

  // Master: pick candidate among consistent pool minimizing worst-case remaining partition size
  const poolSample = consistent.length > 80 ? consistent.slice(0, 80) : consistent;
  let bestCand = poolSample[0];
  let bestWorstBucket = Infinity;

  for (const probe of poolSample) {
    const buckets: Record<string, number> = {};
    let worst = 0;
    for (const truth of poolSample) {
      const { exact, near } = evaluateCodeGuess(truth, probe);
      const key = `${exact}:${near}`;
      const cnt = (buckets[key] || 0) + 1;
      buckets[key] = cnt;
      if (cnt > worst) worst = cnt;
    }
    if (worst < bestWorstBucket) {
      bestWorstBucket = worst;
      bestCand = probe;
    }
  }

  return bestCand;
}

// -------------------------------------------------------------
// 10. NAVAL STRIKE AI (Target Axis Chase + Probability Heatmap)
// -------------------------------------------------------------
export function getCyberBotNavalMove(
  humanFleet: NavalShip[],
  botShots: NavalShot[],
  difficulty: BotDifficulty = 'pro',
  gridSize: number = 8
): number {
  const shotSet = new Set(botShots.map((s) => s.cell));
  const available: number[] = [];
  for (let i = 0; i < gridSize * gridSize; i++) {
    if (!shotSet.has(i)) available.push(i);
  }
  if (available.length === 0) return -1;

  // Identify damaged-but-unsunk ship hits to pursue cleanly
  const activeHits = botShots
    .filter((s) => s.result === 'hit')
    .map((s) => s.cell)
    .filter((cell) => !humanFleet.some((ship) => ship.sunk && ship.cells.includes(cell)));

  const shouldTarget = activeHits.length > 0 && (difficulty !== 'casual' || Math.random() < 0.75);

  if (shouldTarget) {
    const hitSet = new Set(activeHits);
    const priorityTargets: number[] = [];

    // Prefer extending collinear pairs along ship axis
    for (const c of activeHits) {
      const r = Math.floor(c / gridSize);
      const col = c % gridSize;
      if (col + 1 < gridSize && hitSet.has(c + 1)) {
        if (col + 2 < gridSize && !shotSet.has(c + 2)) priorityTargets.push(c + 2);
        if (col - 1 >= 0 && !shotSet.has(c - 1)) priorityTargets.push(c - 1);
      }
      if (r + 1 < gridSize && hitSet.has(c + gridSize)) {
        if (r + 2 < gridSize && !shotSet.has(c + 2 * gridSize)) priorityTargets.push(c + 2 * gridSize);
        if (r - 1 >= 0 && !shotSet.has(c - gridSize)) priorityTargets.push(c - gridSize);
      }
    }

    if (priorityTargets.length > 0) {
      return priorityTargets[Math.floor(Math.random() * priorityTargets.length)];
    }

    const adjTargets: number[] = [];
    for (const c of activeHits) {
      const r = Math.floor(c / gridSize);
      const col = c % gridSize;
      const neighbors = [
        r > 0 ? (r - 1) * gridSize + col : -1,
        r + 1 < gridSize ? (r + 1) * gridSize + col : -1,
        col > 0 ? r * gridSize + (col - 1) : -1,
        col + 1 < gridSize ? r * gridSize + (col + 1) : -1
      ];
      for (const n of neighbors) {
        if (n >= 0 && !shotSet.has(n)) adjTargets.push(n);
      }
    }
    if (adjTargets.length > 0) {
      return adjTargets[Math.floor(Math.random() * adjTargets.length)];
    }
  }

  if (difficulty === 'casual') {
    return available[Math.floor(Math.random() * available.length)];
  }

  // Pro uses checkerboard parity; Master computes full surviving-fleet placement heatmap
  if (difficulty === 'pro') {
    const parity = available.filter((idx) => (Math.floor(idx / gridSize) + (idx % gridSize)) % 2 === 0);
    const pool = parity.length > 0 ? parity : available;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const blocked = new Set(
    botShots
      .filter((s) => s.result === 'miss' || humanFleet.some((ship) => ship.sunk && ship.cells.includes(s.cell)))
      .map((s) => s.cell)
  );
  const survivingLengths = humanFleet.filter((s) => !s.sunk).map((s) => s.length);
  const heatmap = Array(gridSize * gridSize).fill(0);

  for (const len of survivingLengths) {
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c <= gridSize - len; c++) {
        let valid = true;
        for (let k = 0; k < len; k++) {
          if (blocked.has(r * gridSize + c + k)) { valid = false; break; }
        }
        if (valid) {
          for (let k = 0; k < len; k++) heatmap[r * gridSize + c + k] += 1;
        }
      }
    }
    for (let c = 0; c < gridSize; c++) {
      for (let r = 0; r <= gridSize - len; r++) {
        let valid = true;
        for (let k = 0; k < len; k++) {
          if (blocked.has((r + k) * gridSize + c)) { valid = false; break; }
        }
        if (valid) {
          for (let k = 0; k < len; k++) heatmap[(r + k) * gridSize + c] += 1;
        }
      }
    }
  }

  let bestScore = -1;
  let bestCells: number[] = [];
  for (const idx of available) {
    if (heatmap[idx] > bestScore) {
      bestScore = heatmap[idx];
      bestCells = [idx];
    } else if (heatmap[idx] === bestScore) {
      bestCells.push(idx);
    }
  }

  return bestCells[Math.floor(Math.random() * bestCells.length)] ?? available[0];
}

// -------------------------------------------------------------
// 11. NEON CHECKERS AI (Multi-Jump Aware Alpha-Beta Minimax)
// -------------------------------------------------------------
function evaluateCheckersState(state: NeonCheckersState, botUid: string): number {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const r = Math.floor(i / 8);
    const c = i % 8;
    const centerBonus = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 10 : 0;
    const advBonus = p.king
      ? 0
      : p.owner === state.p1Uid
      ? (7 - r) * 5
      : r * 5;
    const val = (p.king ? 190 : 100) + centerBonus + advBonus;
    score += p.owner === botUid ? val : -val;
  }
  return score;
}

function alphabetaCheckers(
  state: NeonCheckersState,
  depth: number,
  alpha: number,
  beta: number,
  botUid: string
): number {
  if (state.isGameOver) {
    return state.winnerUid === botUid ? 10000 + depth * 20 : -10000 - depth * 20;
  }
  if (depth <= 0) {
    return evaluateCheckersState(state, botUid);
  }

  const actor = state.currentTurn;
  const maximizing = actor === botUid;
  const { moves } = getLegalCheckersMoves(state.board, actor, state.p1Uid, state.mustContinueFrom);
  if (moves.length === 0) {
    return maximizing ? -9000 : 9000;
  }

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const next = applyCheckersMove(state, m.from, m.to, actor).newState;
      const val = alphabetaCheckers(next, depth - 1, alpha, beta, botUid);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const next = applyCheckersMove(state, m.from, m.to, actor).newState;
      const val = alphabetaCheckers(next, depth - 1, alpha, beta, botUid);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getCyberBotCheckersMove(
  state: NeonCheckersState,
  botUid: string,
  difficulty: BotDifficulty = 'pro'
): { fromIdx: number; toIdx: number } | null {
  const { moves } = getLegalCheckersMoves(state.board, botUid, state.p1Uid, state.mustContinueFrom);
  if (moves.length === 0) return null;

  if (difficulty === 'casual' && Math.random() < 0.45) {
    const pick = moves[Math.floor(Math.random() * moves.length)];
    return { fromIdx: pick.from, toIdx: pick.to };
  }

  const depth = difficulty === 'casual' ? 2 : difficulty === 'pro' ? 4 : 5;
  let bestScore = -Infinity;
  let bestMoves: { fromIdx: number; toIdx: number }[] = [];

  for (const m of moves) {
    const next = applyCheckersMove(state, m.from, m.to, botUid).newState;
    const score = alphabetaCheckers(next, depth - 1, -Infinity, Infinity, botUid);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [{ fromIdx: m.from, toIdx: m.to }];
    } else if (score === bestScore) {
      bestMoves.push({ fromIdx: m.from, toIdx: m.to });
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? { fromIdx: moves[0].from, toIdx: moves[0].to };
}

// -------------------------------------------------------------
// 12. LASER BOXES AI (Chain-Aware Dots & Boxes Strategy)
// -------------------------------------------------------------
function opensThreeSidedBox(
  hEdges: (string | null)[],
  vEdges: (string | null)[],
  kind: 'h' | 'v',
  index: number
): boolean {
  if (kind === 'h') {
    const r = Math.floor(index / BOX_COLS);
    const c = index % BOX_COLS;
    if (r > 0 && getBoxEdgeCount(hEdges, vEdges, r - 1, c) === 2) return true;
    if (r < BOX_ROWS && getBoxEdgeCount(hEdges, vEdges, r, c) === 2) return true;
  } else {
    const r = Math.floor(index / (BOX_COLS + 1));
    const c = index % (BOX_COLS + 1);
    if (c > 0 && getBoxEdgeCount(hEdges, vEdges, r, c - 1) === 2) return true;
    if (c < BOX_COLS && getBoxEdgeCount(hEdges, vEdges, r, c) === 2) return true;
  }
  return false;
}

export function getCyberBotLaserBoxesMove(
  state: LaserBoxesState,
  botUid: string,
  difficulty: BotDifficulty = 'pro'
): { kind: 'h' | 'v'; index: number } | null {
  const candidates: { kind: 'h' | 'v'; index: number; cap: number; risky: boolean }[] = [];

  for (let i = 0; i < NUM_H_EDGES; i++) {
    if (state.hEdges[i] === null) {
      candidates.push({
        kind: 'h',
        index: i,
        cap: countBoxesCompletedByEdge(state.hEdges, state.vEdges, 'h', i),
        risky: opensThreeSidedBox(state.hEdges, state.vEdges, 'h', i)
      });
    }
  }
  for (let i = 0; i < NUM_V_EDGES; i++) {
    if (state.vEdges[i] === null) {
      candidates.push({
        kind: 'v',
        index: i,
        cap: countBoxesCompletedByEdge(state.hEdges, state.vEdges, 'v', i),
        risky: opensThreeSidedBox(state.hEdges, state.vEdges, 'v', i)
      });
    }
  }

  if (candidates.length === 0) return null;

  const scoring = candidates.filter((c) => c.cap > 0);
  if (scoring.length > 0 && (difficulty !== 'casual' || Math.random() < 0.72)) {
    scoring.sort((a, b) => b.cap - a.cap);
    return { kind: scoring[0].kind, index: scoring[0].index };
  }

  const safe = candidates.filter((c) => !c.risky);
  if (safe.length > 0 && (difficulty !== 'casual' || Math.random() < 0.55)) {
    const pick = safe[Math.floor(Math.random() * safe.length)];
    return { kind: pick.kind, index: pick.index };
  }

  // On Master when forced to open a 3-sided box, simulate opponent's greedy capture cascade and pick smallest sacrifice
  if (difficulty === 'master' && candidates.length > 1) {
    let bestEdge = candidates[0];
    let minConceded = Infinity;
    for (const c of candidates.slice(0, 16)) {
      let sim = claimLaserBoxEdge(state, c.kind, c.index, botUid).newState;
      let conceded = 0;
      while (!sim.isGameOver && sim.currentTurn !== botUid) {
        let grabbed = false;
        for (let hi = 0; hi < NUM_H_EDGES && !grabbed; hi++) {
          if (sim.hEdges[hi] === null && countBoxesCompletedByEdge(sim.hEdges, sim.vEdges, 'h', hi) > 0) {
            const res = claimLaserBoxEdge(sim, 'h', hi, sim.currentTurn);
            sim = res.newState;
            conceded += res.capturedBoxes.length;
            grabbed = true;
          }
        }
        for (let vi = 0; vi < NUM_V_EDGES && !grabbed; vi++) {
          if (sim.vEdges[vi] === null && countBoxesCompletedByEdge(sim.hEdges, sim.vEdges, 'v', vi) > 0) {
            const res = claimLaserBoxEdge(sim, 'v', vi, sim.currentTurn);
            sim = res.newState;
            conceded += res.capturedBoxes.length;
            grabbed = true;
          }
        }
        if (!grabbed) break;
      }
      if (conceded < minConceded) {
        minConceded = conceded;
        bestEdge = c;
      }
    }
    return { kind: bestEdge.kind, index: bestEdge.index };
  }

  const fallback = candidates[Math.floor(Math.random() * candidates.length)];
  return { kind: fallback.kind, index: fallback.index };
}

// -------------------------------------------------------------
// 13. FIVE IN A ROW (GOMOKU 11x11) AI (Pattern & Fork Threat Solver)
// -------------------------------------------------------------
function scoreGomokuCell(board: (string | null)[], N: number, idx: number, uid: string): number {
  const r0 = Math.floor(idx / N);
  const c0 = idx % N;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  let total = 0;

  for (const [dr, dc] of dirs) {
    let count = 1;
    let openEnds = 0;

    for (const sign of [1, -1]) {
      let step = 1;
      while (step < 5) {
        const nr = r0 + dr * step * sign;
        const nc = c0 + dc * step * sign;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) break;
        const val = board[nr * N + nc];
        if (val === uid) {
          count++;
          step++;
        } else {
          if (val === null) openEnds++;
          break;
        }
      }
    }

    if (count >= 5) total += 100000;
    else if (count === 4 && openEnds === 2) total += 15000;
    else if (count === 4 && openEnds === 1) total += 2400;
    else if (count === 3 && openEnds === 2) total += 1800;
    else if (count === 3 && openEnds === 1) total += 220;
    else if (count === 2 && openEnds === 2) total += 160;
    else total += count * 12 + openEnds * 4;
  }

  return total;
}

export function getCyberBotGomokuMove(
  state: GomokuState,
  botUid: string,
  humanUid: string,
  difficulty: BotDifficulty = 'pro'
): number {
  const N = state.size || 11;
  const board = state.board;
  const center = Math.floor(N / 2) * N + Math.floor(N / 2);
  if (state.moveCount === 0 && board[center] === null) return center;

  const candidates: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (board[i] !== null) continue;
    const r = Math.floor(i / N);
    const c = i % N;
    let nearStone = false;
    for (let dr = -2; dr <= 2 && !nearStone; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr * N + nc] !== null) {
          nearStone = true;
          break;
        }
      }
    }
    if (nearStone) candidates.push(i);
  }

  if (candidates.length === 0) return board.findIndex((c) => c === null);

  if (difficulty === 'casual' && Math.random() < 0.35) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Direct win check
  for (const idx of candidates) {
    const test = [...board];
    test[idx] = botUid;
    if (checkGomokuWinner(test, N).winnerUid === botUid) return idx;
  }
  // Direct block check
  for (const idx of candidates) {
    const test = [...board];
    test[idx] = humanUid;
    if (checkGomokuWinner(test, N).winnerUid === humanUid) return idx;
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of candidates) {
    const attack = scoreGomokuCell(board, N, idx, botUid);
    const defense = scoreGomokuCell(board, N, idx, humanUid) * (difficulty === 'master' ? 0.96 : 0.88);
    const distCenter = Math.abs(Math.floor(idx / N) - N / 2) + Math.abs((idx % N) - N / 2);
    const score = attack + defense - distCenter * 2 + (difficulty === 'casual' ? Math.random() * 60 : 0);

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? candidates[0];
}

// -------------------------------------------------------------
// 14. MINE HUNTER DUEL AI (Logical Constraint Deduction Solver)
// -------------------------------------------------------------
export function getCyberBotMineDuelMove(
  state: MineDuelState,
  difficulty: BotDifficulty = 'pro'
): { cellIndex: number; mode: 'scan' | 'flag' } | null {
  const N = state.size || 9;
  const openTiles: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (!state.revealed[i] && state.claimedBy[i] === null) {
      openTiles.push(i);
    }
  }
  if (openTiles.length === 0) return null;

  const sureMines: number[] = [];
  const sureSafe: number[] = [];

  for (let i = 0; i < N * N; i++) {
    if (!state.revealed[i] || state.counts[i] === 0) continue;
    const r = Math.floor(i / N);
    const c = i % N;
    const hiddenNeighbors: number[] = [];
    let knownAdjMines = 0;

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const ni = nr * N + nc;
        if (state.claimedBy[ni] !== null) knownAdjMines++;
        else if (!state.revealed[ni]) hiddenNeighbors.push(ni);
      }
    }

    const remMines = state.counts[i] - knownAdjMines;
    if (hiddenNeighbors.length > 0) {
      if (remMines === hiddenNeighbors.length) {
        sureMines.push(...hiddenNeighbors);
      } else if (remMines === 0) {
        sureSafe.push(...hiddenNeighbors);
      }
    }
  }

  const detectChance = difficulty === 'master' ? 1.0 : difficulty === 'pro' ? 0.85 : 0.55;
  if (sureMines.length > 0 && Math.random() < detectChance) {
    return {
      cellIndex: sureMines[Math.floor(Math.random() * sureMines.length)],
      mode: 'flag'
    };
  }

  if (sureSafe.length > 0 && Math.random() < detectChance) {
    return {
      cellIndex: sureSafe[Math.floor(Math.random() * sureSafe.length)],
      mode: 'scan'
    };
  }

  // Otherwise pick an open tile cleanly to reveal safe frontier
  return {
    cellIndex: openTiles[Math.floor(Math.random() * openTiles.length)],
    mode: 'scan'
  };
}
