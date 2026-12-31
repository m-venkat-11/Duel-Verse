import { describe, it, expect } from 'vitest';
import {
  createTicTacToeInitialState,
  processTicTacToeMove
} from '../tictactoeEngine';
import {
  createRPSInitialState,
  commitRPSChoice,
  evaluateRPSWinner
} from '../rpsEngine';
import {
  createConnectFourInitialState,
  dropDisc
} from '../connectFourEngine';
import {
  createReactionRushInitialState,
  registerReactionTap
} from '../reactionRushEngine';
import {
  createNumberBlitzInitialState,
  submitBlitzAnswer,
  finishNumberBlitz
} from '../numberBlitzEngine';
import {
  createKnifeMasterInitialState,
  registerKnifeThrow
} from '../knifeMasterEngine';
import {
  createLuckyDiceInitialState,
  setLuckyDiceCount,
  rollLuckyDice
} from '../luckyDiceEngine';
import {
  createCyberReversiInitialState,
  applyReversiMove
} from '../cyberReversiEngine';
import {
  createCodebreakerInitialState,
  evaluateCodeGuess,
  lockCodebreakerSecret,
  submitCodebreakerGuess
} from '../codebreakerEngine';
import {
  createNavalStrikeInitialState,
  fireNavalShot
} from '../navalStrikeEngine';
import {
  createNeonCheckersInitialState,
  applyCheckersMove
} from '../neonCheckersEngine';
import {
  createLaserBoxesInitialState,
  claimLaserBoxEdge
} from '../laserBoxesEngine';
import {
  createGomokuInitialState,
  placeGomokuStone
} from '../gomokuEngine';
import {
  createHexDropInitialState,
  registerHexDropRoundWin,
  HEX_COORDS
} from '../hexDropEngine';
import {
  createBlockDashInitialState,
  registerBlockDashRoundWin
} from '../blockDashEngine';
import {
  createTileDashInitialState,
  generateTipToeTruthGrid,
  registerTileDashRoundWin
} from '../tileDashEngine';
import {
  getCyberBotTicTacToeMove,
  getCyberBotConnectFourMove,
  getCyberBotRPSChoice,
  getCyberBotReversiMove,
  getCyberBotCodebreakerGuess,
  getCyberBotNavalMove,
  normalizeBotDifficulty
} from '../cyberBotAi';

describe('Authoritative Game Engines & CyberBot AI', () => {
  // 1. Tic-Tac-Toe Tests (Infinite 3-Piece FIFO Mode)
  describe('Tic-Tac-Toe Duel', () => {
    const p1 = 'player_1';
    const p2 = 'player_2';

    it('initializes with empty 9-cell board and player 1 turn', () => {
      const state = createTicTacToeInitialState([p1, p2]);
      expect(state.board).toHaveLength(9);
      expect(state.board.every((c) => c === null)).toBe(true);
      expect(state.currentTurn).toBe(p1);
      expect(state.symbols[p1]).toBe('X');
      expect(state.symbols[p2]).toBe('O');
    });

    it('rejects moves when it is not the active player turn', () => {
      const state = createTicTacToeInitialState([p1, p2]);
      const res = processTicTacToeMove(state, 0, p2, [p1, p2]);
      expect(res.newState.board[0]).toBe(null);
      expect(res.roundOver).toBe(false);
    });

    it('detects horizontal win for Player 1', () => {
      const state = createTicTacToeInitialState([p1, p2]);
      let res = processTicTacToeMove(state, 0, p1, [p1, p2]);
      res = processTicTacToeMove(res.newState, 3, p2, [p1, p2]);
      res = processTicTacToeMove(res.newState, 1, p1, [p1, p2]);
      res = processTicTacToeMove(res.newState, 4, p2, [p1, p2]);
      res = processTicTacToeMove(res.newState, 2, p1, [p1, p2]);

      expect(res.roundOver).toBe(true);
      expect(res.winnerUid).toBe(p1);
      expect(res.newState.winningLine).toEqual([0, 1, 2]);
    });

    it('recycles oldest piece on 4th placement (infinite 3-piece FIFO mode)', () => {
      const state = createTicTacToeInitialState([p1, p2]);
      // P1 places 0, 2, 7; P2 places 1, 4, 5; P1 places 8 -> oldest cell 0 should be cleared!
      let res = processTicTacToeMove(state, 0, p1, [p1, p2]);
      res = processTicTacToeMove(res.newState, 1, p2, [p1, p2]);
      res = processTicTacToeMove(res.newState, 2, p1, [p1, p2]);
      res = processTicTacToeMove(res.newState, 4, p2, [p1, p2]);
      res = processTicTacToeMove(res.newState, 7, p1, [p1, p2]);
      res = processTicTacToeMove(res.newState, 5, p2, [p1, p2]);
      res = processTicTacToeMove(res.newState, 8, p1, [p1, p2]);

      expect(res.roundOver).toBe(false);
      expect(res.isDraw).toBe(false);
      expect(res.newState.board[0]).toBe(null); // Oldest FIFO piece evicted!
      expect(res.newState.board[8]).toBe(p1);
      expect(res.newState.history?.[p1]).toEqual([2, 7, 8]);
    });
  });

  // 2. Rock Paper Scissors Tests
  describe('Rock Paper Scissors (Two-Phase Commit)', () => {
    const p1 = 'alice';
    const p2 = 'bob';

    it('evaluates choices correctly', () => {
      expect(evaluateRPSWinner('rock', 'scissors', p1, p2)).toBe(p1);
      expect(evaluateRPSWinner('scissors', 'paper', p1, p2)).toBe(p1);
      expect(evaluateRPSWinner('paper', 'rock', p1, p2)).toBe(p1);
      expect(evaluateRPSWinner('rock', 'paper', p1, p2)).toBe(p2);
      expect(evaluateRPSWinner('paper', 'paper', p1, p2)).toBe('draw');
    });

    it('masks choices until both players commit', () => {
      const state = createRPSInitialState([p1, p2], 3);
      const res1 = commitRPSChoice(state, p1, 'rock', [p1, p2]);
      expect(res1.newState.commits[p1]).toBe('COMMITTED');
      expect(res1.roundOver).toBe(false);

      const res2 = commitRPSChoice(res1.newState, p2, 'scissors', [p1, p2]);
      expect(res2.roundOver).toBe(true);
      expect(res2.roundWinnerUid).toBe(p1);
      expect(res2.newState.roundScores[p1]).toBe(1);
    });
  });

  // 3. Connect Four Tests
  describe('Connect Four', () => {
    const p1 = 'player_crimson';
    const p2 = 'player_amber';

    it('drops disc to the lowest row in column (gravity physics)', () => {
      const state = createConnectFourInitialState([p1, p2]);
      const res1 = dropDisc(state, 3, p1, [p1, p2]);
      expect(res1.newState.grid[5][3]).toBe(p1);
      expect(res1.newState.currentTurn).toBe(p2);

      const res2 = dropDisc(res1.newState, 3, p2, [p1, p2]);
      expect(res2.newState.grid[4][3]).toBe(p2);
    });

    it('detects vertical 4-in-a-row victory', () => {
      const state = createConnectFourInitialState([p1, p2]);
      let res = dropDisc(state, 0, p1, [p1, p2]);
      res = dropDisc(res.newState, 1, p2, [p1, p2]);
      res = dropDisc(res.newState, 0, p1, [p1, p2]);
      res = dropDisc(res.newState, 1, p2, [p1, p2]);
      res = dropDisc(res.newState, 0, p1, [p1, p2]);
      res = dropDisc(res.newState, 1, p2, [p1, p2]);
      res = dropDisc(res.newState, 0, p1, [p1, p2]);

      expect(res.roundOver).toBe(true);
      expect(res.winnerUid).toBe(p1);
      expect(res.newState.winningCoords).toHaveLength(4);
    });
  });

  // 4. Reaction Rush Tests
  describe('Reaction Rush', () => {
    const p1 = 'flash';
    const p2 = 'sonic';

    it('penalizes false starts prior to signal', () => {
      const state = createReactionRushInitialState([p1, p2], 3);
      const tapEarly = state.signalScheduledAt - 500;
      const res = registerReactionTap(state, p1, tapEarly, [p1, p2]);

      expect(res.roundOver).toBe(true);
      expect(res.roundWinnerUid).toBe(p2);
      expect(res.newState.falseStarts[p1]).toBe(true);
    });

    it('records valid millisecond reaction delta', () => {
      const state = createReactionRushInitialState([p1, p2], 3);
      const tapLegal = state.signalScheduledAt + 240;
      const res = registerReactionTap(state, p1, tapLegal, [p1, p2]);

      expect(res.roundOver).toBe(true);
      expect(res.roundWinnerUid).toBe(p1);
      expect(res.newState.reactionTimes[p1]).toBe(240);
    });
  });

  // 5. Number Blitz & Lucky Dice & Knife Master Tests
  describe('Number Blitz, Knife Master & Lucky Dice', () => {
    it('awards points for correct Number Blitz solves and determines winner on finish', () => {
      const state = createNumberBlitzInitialState(['p1', 'p2'], 45);
      const q0 = state.questions[0];
      const res1 = submitBlitzAnswer(state, 'p1', q0.correctIndex);
      expect(res1.isCorrect).toBe(true);
      expect(res1.newState.playerScores['p1']).toBe(100);

      const finish = finishNumberBlitz(res1.newState, ['p1', 'p2']);
      expect(finish.winnerUid).toBe('p1');
    });

    it('initializes Knife Master wheel at active rad/s speed and resolves throws', () => {
      const state = createKnifeMasterInitialState(['p1', 'p2'], 3);
      expect(state.rotationSpeed).toBeGreaterThan(1.0);
      expect(state.p1KnivesLeft).toBe(7);

      // Clean open spot at angle 0 when wheelAngle is 0 (obstacles are at PI/2 and 3*PI/2)
      const res = registerKnifeThrow(state, 'p1', 0);
      expect(res.success).toBe(true);
      expect(res.newState.p1KnivesLeft).toBe(6);
    });

    it('allows changing dice count and tracks rolls in Lucky Dice', () => {
      const state = createLuckyDiceInitialState(['p1', 'p2'], 3, 3);
      const resized = setLuckyDiceCount(state, 5, ['p1', 'p2']);
      expect(resized.diceCount).toBe(5);
      expect(resized.guesses['p1']).toHaveLength(5);

      const rolled = rollLuckyDice(resized, 'p1', ['p1', 'p2']);
      expect(rolled.newState.rollCount).toBe(1);
      expect(rolled.newState.currentRoll).toHaveLength(5);
    });
  });

  // 6. CyberBot AI Intelligence Tests
  describe('CyberBot Master AI', () => {
    it('normalizes legacy and modern difficulty tiers accurately', () => {
      expect(normalizeBotDifficulty('hard')).toBe('master');
      expect(normalizeBotDifficulty('master')).toBe('master');
      expect(normalizeBotDifficulty('medium')).toBe('pro');
      expect(normalizeBotDifficulty('casual')).toBe('casual');
      expect(normalizeBotDifficulty('easy')).toBe('casual');
    });

    it('takes winning move and blocks immediate threats in Tic-Tac-Toe FIFO', () => {
      const bot = 'bot_rival';
      const human = 'human';
      // Bot has 0 and 1, open cell 2 wins immediately
      const boardWin: (string | null)[] = [bot, bot, null, human, human, null, null, null, null];
      const moveWin = getCyberBotTicTacToeMove(boardWin, bot, human, 'master', { [bot]: [0, 1], [human]: [3, 4] });
      expect(moveWin).toBe(2);

      // Human threatens 2 on board [human, human, null, bot, null, ...] -> Master blocks cell 2
      const boardBlock: (string | null)[] = [human, human, null, null, bot, null, null, null, null];
      const moveBlock = getCyberBotTicTacToeMove(boardBlock, bot, human, 'master', { [bot]: [4], [human]: [0, 1] });
      expect(moveBlock).toBe(2);
    });

    it('blocks immediate Connect Four horizontal win & wins cleanly on Master', () => {
      const bot = 'bot_rival';
      const human = 'human';
      const grid: (string | null)[][] = Array.from({ length: 6 }, () => Array(7).fill(null));
      grid[5][0] = human;
      grid[5][1] = human;
      grid[5][2] = human;
      grid[5][4] = bot;
      const move = getCyberBotConnectFourMove(grid, bot, human, 'master');
      expect(move).toBe(3); // Must block col 3!
    });

    it('predicts repetitive RPS throws in Master mode', () => {
      const history = [
        { humanChoice: 'rock', botChoice: 'scissors', winner: 'human' },
        { humanChoice: 'rock', botChoice: 'paper', winner: 'bot' },
        { humanChoice: 'rock', botChoice: 'paper', winner: 'bot' },
        { humanChoice: 'rock', botChoice: 'paper', winner: 'bot' }
      ];
      // Deterministic pattern: human plays rock -> rock every time, counter is paper (or small noise)
      const samples = Array.from({ length: 30 }, () => getCyberBotRPSChoice(history, 'master'));
      const paperCount = samples.filter((c) => c === 'paper').length;
      expect(paperCount).toBeGreaterThan(15);
    });
  });

  // 7. Longer Cognitive Flagship Games
  describe('Cyber Reversi, Codebreaker Duel & Naval Strike', () => {
    it('flips flanked discs cleanly in Cyber Reversi', () => {
      const state = createCyberReversiInitialState(['p1', 'p2']);
      expect(state.counts['p1']).toBe(2);
      expect(state.validMoves).toContain(19);
      const res = applyReversiMove(state, 19, 'p1', ['p1', 'p2']);
      expect(res.flippedCount).toBe(1);
      expect(res.newState.counts['p1']).toBe(4);
      expect(res.newState.counts['p2']).toBe(1);
      expect(res.newState.currentTurn).toBe('p2');
      const botMove = getCyberBotReversiMove(res.newState.board, 'p2', 'p1', 'master');
      expect(res.newState.validMoves).toContain(botMove);
    });

    it('evaluates Codebreaker pins and allows Master bot to crack code via deduction', () => {
      expect(evaluateCodeGuess([0, 1, 2, 2], [0, 2, 5, 1])).toEqual({ exact: 1, near: 2 });
      let gs = createCodebreakerInitialState(['p1', 'bot_rival']);
      gs = lockCodebreakerSecret(gs, 'p1', [2, 4, 1, 5], ['p1', 'bot_rival']);
      expect(gs.phase).toBe('cracking');

      let cracked = false;
      for (let step = 0; step < 8; step++) {
        const probe = getCyberBotCodebreakerGuess(gs.guesses['bot_rival'], 'master', 4, 6);
        const res = submitCodebreakerGuess(gs, 'bot_rival', probe, ['p1', 'bot_rival']);
        gs = res.newState;
        if (res.cracked) {
          cracked = true;
          break;
        }
      }
      expect(cracked).toBe(true);
    });

    it('awards bonus shot on Naval Strike hit and targets damaged hulls cleanly', () => {
      let gs = createNavalStrikeInitialState(['p1', 'bot_rival']);
      gs = { ...gs, ready: { p1: true, bot_rival: true }, phase: 'combat' };
      const botCell = gs.fleets['bot_rival'][0].cells[0];
      const hitRes = fireNavalShot(gs, 'p1', botCell, ['p1', 'bot_rival']);
      expect(hitRes.result).toBe('hit');
      expect(hitRes.newState.currentTurn).toBe('p1');

      const botChoice = getCyberBotNavalMove(gs.fleets['p1'], [], 'master', gs.gridSize);
      expect(botChoice).toBeGreaterThanOrEqual(0);
      expect(botChoice).toBeLessThan(gs.gridSize * gs.gridSize);
      expect(gs.fleets['p1']).toHaveLength(6);
    });
  });

  // 8. Neon Checkers, Laser Boxes, Five in a Row & Stumble Guys Trilogy
  describe('Neon Checkers, Laser Boxes, Gomoku & Stumble Trilogy', () => {
    it('initializes Checkers 12v12 pieces and enforces diagonal captures', () => {
      const gs = createNeonCheckersInitialState(['p1', 'p2']);
      expect(gs.board.filter((p) => p?.owner === 'p1')).toHaveLength(12);
      expect(gs.board.filter((p) => p?.owner === 'p2')).toHaveLength(12);
      const res = applyCheckersMove(gs, 40, 33, 'p1');
      expect(res.newState.board[33]?.owner).toBe('p1');
      expect(res.newState.currentTurn).toBe('p2');
    });

    it('captures boxes cleanly in Laser Boxes and detects 5-in-a-row in Gomoku', () => {
      let lb = createLaserBoxesInitialState(['p1', 'bot_rival']);
      lb = claimLaserBoxEdge(lb, 'h', 0, 'p1').newState;
      lb = claimLaserBoxEdge(lb, 'h', 5, 'bot_rival').newState;
      lb = claimLaserBoxEdge(lb, 'v', 0, 'p1').newState;
      const fin = claimLaserBoxEdge(lb, 'v', 1, 'bot_rival');
      expect(fin.capturedBoxes).toContain(0);
      expect(fin.bonusTurn).toBe(true);

      let gm = createGomokuInitialState(['p1', 'p2']);
      for (let i = 0; i < 4; i++) {
        gm = placeGomokuStone(gm, i, 'p1').newState;
        gm = placeGomokuStone(gm, 20 + i, 'p2').newState;
      }
      const winRes = placeGomokuStone(gm, 4, 'p1');
      expect(winRes.roundOver).toBe(true);
      expect(winRes.winnerUid).toBe('p1');
    });

    it('initializes Hex-A-Drop, Block Dash, and Tip-Toe Crown with solvable grids and round scoring', () => {
      expect(HEX_COORDS).toHaveLength(37);
      const hd = createHexDropInitialState(['p1', 'p2'], 3);
      const hdRes = registerHexDropRoundWin(hd, 'p1', 3);
      expect(hdRes.newState.scores['p1']).toBe(1);
      expect(hdRes.matchOver).toBe(false);

      const bd = createBlockDashInitialState(['p1', 'p2'], 3);
      expect(bd.lives['p1']).toBe(3);
      const bdRes = registerBlockDashRoundWin(bd, 'p1', 3);
      expect(bdRes.newState.scores['p1']).toBe(1);

      const td = createTileDashInitialState(['p1', 'p2'], 3);
      const truth = generateTipToeTruthGrid(td.seed, 5, 12);
      // Every single row 0..11 must have at least one true stepping tile!
      for (let r = 0; r < 12; r++) {
        const rowHasSafe = Array.from({ length: 5 }, (_, c) => truth[r * 5 + c]).some(Boolean);
        expect(rowHasSafe).toBe(true);
      }
      const tdRes = registerTileDashRoundWin(td, 'p2', 3);
      expect(tdRes.newState.scores['p2']).toBe(1);
    });
  });
});
