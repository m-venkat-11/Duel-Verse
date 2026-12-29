// CyberBot Master AI Engine: High-performance, tactical, and adaptive game AI
// Supports 3 unified difficulty tiers: 'casual' | 'pro' | 'master'
// (with automatic normalization from legacy 'easy' | 'medium' | 'hard')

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
    sumospin: {
      turn: [
        { text: 'Boosting turbine RPM toward edge knockout...', mood: 'confident' },
        { text: 'Shrinking hazard perimeter locked!', mood: 'thinking' }
      ],
      win_round: [
        { text: 'RING OUT! Maximum knockback torque delivered.', mood: 'confident' }
      ],
      lose_round: [
        { text: 'Out-angled on the Dohyo rim! Rematch ready.', mood: 'defeated' }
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
    obstaclerush: {
      turn: [
        { text: 'Scanning laser gates, bumpers & turbo pads...', mood: 'thinking' }
      ],
      win_round: [
        { text: 'Crossed the finish arch at max velocity!', mood: 'confident' }
      ],
      lose_round: [
        { text: 'You hit the turbo lines cleanly! Nice run.', mood: 'defeated' }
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
