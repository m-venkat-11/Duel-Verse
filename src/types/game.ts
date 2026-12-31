// Game Specific State Interfaces per PRD Specifications

// --- 1. Tic-Tac-Toe Duel ---
export interface TicTacToeState {
  board: (string | null)[]; // 9 cells: 0..8 (stores player UID)
  currentTurn: string;      // UID of active player
  symbols: Record<string, 'X' | 'O'>;
  winningLine: number[] | null; // e.g., [0, 1, 2]
  isDraw: boolean;
  history?: Record<string, number[]>; // player UID -> order of cell indices (FIFO max 3)
}

// --- 2. Rock Paper Scissors (Best of 5) ---
export type RPSChoice = 'rock' | 'paper' | 'scissors';
export interface RPSState {
  roundNumber: number;
  targetWins: number; // usually 3
  commits: Record<string, string | null>; // hashed or committed status
  choices: Record<string, RPSChoice | null>; // revealed after both commit
  roundWinner: string | 'draw' | null;
  phase: 'choosing' | 'revealed' | 'round_end';
  timerEnd: number; // epoch ms for round timeout
  roundScores: Record<string, number>;
}

// --- 3. Connect Four ---
export interface ConnectFourState {
  grid: (string | null)[][]; // 6 rows x 7 cols (grid[row][col] stores player UID)
  currentTurn: string;
  colors: Record<string, 'crimson' | 'amber'>;
  lastMove: { row: number; col: number } | null;
  winningCoords: [number, number][] | null;
  isDraw: boolean;
}

// --- 4. Reaction Rush ---
export interface ReactionRushState {
  round: number;
  phase: 'waiting_ready' | 'countdown' | 'signal_active' | 'round_result';
  signalScheduledAt: number; // Server epoch ms
  reactionTimes: Record<string, number | null>; // Milliseconds from signal
  falseStarts: Record<string, boolean>;
  roundWinner: string | null;
  targetWins: number;
  roundWins: Record<string, number>;
}

// --- 5. Pong Battle ---
export interface PongState {
  ballX: number; // 0..100 percentage
  ballY: number; // 0..100 percentage
  vx: number;
  vy: number;
  speed: number;
  paddles: Record<string, number>; // player UID -> X position (0..100)
  targetScore: number; // usually 5
  lastHitBy: string | null;
  roundState: 'serving' | 'rally' | 'scored';
  scorerUid: string | null;
}

// --- 6. Cyber Reversi (8x8 Strategic Territory Duel) ---
export interface CyberReversiState {
  board: (string | null)[]; // 64 squares (8x8)
  currentTurn: string;
  colors: Record<string, 'amber' | 'cyan'>;
  counts: Record<string, number>;
  validMoves: number[];
  lastMove: number | null;
  lastFlipped: number[];
  passedTurnNotice: string | null;
  moveCount: number;
  winnerUid: string | 'draw' | null;
  isGameOver: boolean;
}

// --- 6B. Codebreaker Duel (1v1 Deductive Cipher Race) ---
export interface CodebreakerGuess {
  code: number[];
  exact: number;
  near: number;
  timestamp: number;
}

export interface CodebreakerState {
  codeLength: number;
  maxAttempts: number;
  phase: 'setup' | 'cracking' | 'finished';
  secrets: Record<string, number[]>; // secret code owned by each player (for opponent to crack)
  locked: Record<string, boolean>;
  guesses: Record<string, CodebreakerGuess[]>;
  exhausted: Record<string, boolean>;
  winnerUid: string | 'draw' | null;
  lastEvent: { uid: string; kind: 'hit' | 'crack' | 'miss'; timestamp: number } | null;
}

// --- 6C. Naval Strike (8x8 Sonar Fleet Deduction Duel) ---
export interface NavalShip {
  id: string;
  name: string;
  length: number;
  cells: number[]; // indices 0..63
  hits: number[];
  sunk: boolean;
}

export interface NavalShot {
  cell: number;
  result: 'hit' | 'miss' | 'sunk';
  shipId?: string;
}

export interface NavalStrikeState {
  gridSize: number;
  phase: 'deploy' | 'combat' | 'finished';
  fleets: Record<string, NavalShip[]>;
  ready: Record<string, boolean>;
  shots: Record<string, NavalShot[]>; // shots fired BY uid
  currentTurn: string;
  lastShotInfo: {
    shooterUid: string;
    cell: number;
    result: 'hit' | 'miss' | 'sunk';
    shipName?: string;
    timestamp: number;
  } | null;
  winnerUid: string | null;
}

// --- 6D. Neon Checkers (8x8 Mandatory-Jump & King Strategy) ---
export interface CheckersPiece {
  owner: string;
  king: boolean;
}

export interface NeonCheckersState {
  board: (CheckersPiece | null)[];
  currentTurn: string;
  p1Uid: string;
  p2Uid: string;
  colors: Record<string, 'amber' | 'cyan'>;
  mustContinueFrom: number | null;
  lastMove: { from: number; to: number; captured: number | null; ts: number } | null;
  capturedCounts: Record<string, number>;
  moveCount: number;
  winnerUid: string | 'draw' | null;
  isGameOver: boolean;
}

// --- 6E. Laser Boxes (Dots & Boxes 5x5 Territory Circuit) ---
export interface LaserBoxesState {
  rows: number;
  cols: number;
  hEdges: (string | null)[];
  vEdges: (string | null)[];
  boxes: (string | null)[];
  scores: Record<string, number>;
  colors: Record<string, 'amber' | 'cyan'>;
  currentTurn: string;
  p1Uid: string;
  p2Uid: string;
  lastMove: {
    kind: 'h' | 'v';
    index: number;
    actorUid: string;
    capturedBoxes: number[];
    ts: number;
  } | null;
  bonusTurn: boolean;
  winnerUid: string | 'draw' | null;
  isGameOver: boolean;
}

// --- 6F. Five in a Row (11x11 Gomoku) ---
export interface GomokuState {
  size: number;
  board: (string | null)[];
  currentTurn: string;
  p1Uid: string;
  p2Uid: string;
  colors: Record<string, 'amber' | 'cyan'>;
  lastMove: number | null;
  winningLine: number[] | null;
  moveCount: number;
  winnerUid: string | 'draw' | null;
  isGameOver: boolean;
}

// --- 6G. Hex-A-Drop (Stumble 3-Tier Falling Hex Survival) ---
export interface HexDropPlayerSync {
  x: number;
  y: number;
  layer: number;
  z: number;
  vz: number;
  facing: number;
  diving: boolean;
  eliminated: boolean;
  updatedAt: number;
}

export interface HexDropState {
  scores: Record<string, number>;
  targetScore: number;
  roundWinner: string | null;
  roundNumber: number;
  seed: number;
  players: Record<string, HexDropPlayerSync>;
  latestCracked?: { layer: number; hexIdx: number; actorUid: string; ts: number };
  lastRoundTs: number;
}

// --- 6H. Block Dash (Stumble Escalating Wall & Laser Survival) ---
export interface BlockDashPlayerSync {
  x: number;
  y: number;
  z: number;
  vz: number;
  diving: boolean;
  lives: number;
  updatedAt: number;
}

export interface BlockDashState {
  scores: Record<string, number>;
  lives: Record<string, number>;
  targetScore: number;
  roundWinner: string | null;
  roundNumber: number;
  seed: number;
  brokenBlocks: number[];
  players: Record<string, BlockDashPlayerSync>;
}

// --- 6I. Tip-Toe Crown (Stumble Mystery Tile Bridge Race) ---
export interface TileDashPlayerSync {
  x: number;
  y: number;
  z: number;
  vz: number;
  diving: boolean;
  stunnedUntil: number;
  updatedAt: number;
}

export interface TileDashState {
  cols: number;
  rows: number;
  seed: number;
  scores: Record<string, number>;
  targetScore: number;
  roundWinner: string | null;
  roundNumber: number;
  revealedTrue: number[];
  latestShattered?: { tileIdx: number; ts: number };
  players: Record<string, TileDashPlayerSync>;
}

// --- 7. Memory Match Duel ---
export interface MemoryCard {
  id: number;
  pairId: number;
  icon: string;
  isMatched: boolean;
  matchedBy: string | null;
}

export interface MemoryMatchState {
  cards: MemoryCard[]; // 16 cards (8 pairs)
  playerFlips: Record<string, number[]>; // Indices flipped by player
  scores: Record<string, number>;
}

// --- 8. Number Blitz ---
export interface MathQuestion {
  id: string;
  expression: string;
  options: number[];
  correctIndex: number;
}

export interface NumberBlitzState {
  timeRemaining: number;
  questions: MathQuestion[];
  playerQuestionIndex: Record<string, number>;
  playerScores: Record<string, number>;
  streaks: Record<string, number>;
  endTime: number;
}

// --- 9. Tap Frenzy ---
export interface FrenzyTarget {
  id: string;
  type: 'coin' | 'spark' | 'bomb';
  x: number; // percentage 5..95
  y: number; // percentage 10..90
  points: number;
  expiresAt: number;
}

export interface TapFrenzyState {
  endTime: number;
  targets: FrenzyTarget[];
  scores: Record<string, number>;
  frozenUntil: Record<string, number>;
}

// --- 14. Flappy Spidey Avenger ---
export interface SpideyObstacle {
  id: string;
  x: number;
  width: number;
  topHeight: number;
  gap: number;
  passed: boolean;
  hasReactor: boolean;
  reactorY?: number;
  reactorCollected?: boolean;
}

export interface FlappySpideyState {
  playerUid: string;
  phase: 'ready' | 'playing' | 'gameover';
  score: number;
  highScore: number;
  distance: number;
  scores: Record<string, number>;
  targetScore: number;
}

// --- 15. Cyber 2048 ---
export interface Cyber2048State {
  grid: number[][];
  score: number;
  bestScore: number;
  previousGrid?: number[][];
  previousScore?: number;
  canUndo: boolean;
  won: boolean;
  gameOver: boolean;
  keepPlaying: boolean;
}

// --- 16. Cyber Sudoku ---
export type SudokuDifficulty = 'casual' | 'tactical' | 'hacker' | 'master';
export type SudokuVariant = 'classic' | 'mini6x6' | 'diagonalX';

export interface SudokuCell {
  row: number;
  col: number;
  value: number;
  solution: number;
  initial: boolean;
  notes: number[];
  error?: boolean;
  isDiagonal?: boolean;
}

export interface CyberSudokuState {
  grid: SudokuCell[][];
  size: number;
  boxRows: number;
  boxCols: number;
  difficulty: SudokuDifficulty;
  variant: SudokuVariant;
  mistakes: number;
  maxMistakes: number;
  timeSeconds: number;
  completed: boolean;
  canUndo: boolean;
  history: { row: number; col: number; prevValue: number; prevNotes: number[] }[];
}

// --- 17. Lucky Dice Clash ---
export interface LuckyDiceState {
  diceCount: number; // 1 to 5 (default 3)
  phase: 'setup' | 'guessing' | 'rolling' | 'round_end';
  currentTurn: string; // active player UID who rolls next
  guesses: Record<string, number[]>; // playerUid -> array of guessed numbers [n1, n2, n3] (1..6)
  cleared: Record<string, boolean[]>; // playerUid -> array of cleared booleans [false, true, false]
  currentRoll: number[]; // rolled values of the dice e.g. [4, 2, 6]
  roundWinnerUid: string | null;
  roundScores: Record<string, number>;
  targetWins: number;
  rollCount: number;
  lastRolledBy: string | null;
  recentMatches?: { uid: string; dieIndex: number; value: number }[];
}
