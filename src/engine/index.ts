import { createTicTacToeInitialState } from './tictactoeEngine';
import { createRPSInitialState } from './rpsEngine';
import { createConnectFourInitialState } from './connectFourEngine';
import { createReactionRushInitialState } from './reactionRushEngine';
import { createPongInitialState } from './pongEngine';
import { createCyberReversiInitialState } from './cyberReversiEngine';
import { createCodebreakerInitialState } from './codebreakerEngine';
import { createNavalStrikeInitialState } from './navalStrikeEngine';
import { createNeonCheckersInitialState } from './neonCheckersEngine';
import { createLaserBoxesInitialState } from './laserBoxesEngine';
import { createGomokuInitialState } from './gomokuEngine';
import { createHexDropInitialState } from './hexDropEngine';
import { createBlockDashInitialState } from './blockDashEngine';
import { createTileDashInitialState } from './tileDashEngine';
import { createMemoryMatchInitialState } from './memoryMatchEngine';
import { createNumberBlitzInitialState } from './numberBlitzEngine';
import { createTapFrenzyInitialState } from './tapFrenzyEngine';
import { createTankDuelInitialState } from './tankDuelEngine';
import { createSlapDuelInitialState } from './slapDuelEngine';
import { createKnifeMasterInitialState } from './knifeMasterEngine';
import { createFlappySpideyInitialState } from './flappySpideyEngine';
import { createCyber2048InitialState } from './cyber2048Engine';
import { createCyberSudokuInitialState } from './cyberSudokuEngine';
import { createLuckyDiceInitialState } from './luckyDiceEngine';

export function initializeGameState(gameId: string, playerUids: string[], targetScore: number = 3): any {
  switch (gameId) {
    case 'tictactoe':
      return createTicTacToeInitialState(playerUids);
    case 'rps':
      return createRPSInitialState(playerUids, targetScore);
    case 'connectfour':
      return createConnectFourInitialState(playerUids);
    case 'reactionrush':
      return createReactionRushInitialState(playerUids, targetScore);
    case 'pong':
      return createPongInitialState(playerUids, targetScore);
    case 'cyberreversi':
      return createCyberReversiInitialState(playerUids);
    case 'codebreaker':
      return createCodebreakerInitialState(playerUids);
    case 'navalstrike':
      return createNavalStrikeInitialState(playerUids);
    case 'neoncheckers':
      return createNeonCheckersInitialState(playerUids);
    case 'laserboxes':
      return createLaserBoxesInitialState(playerUids);
    case 'gomoku':
      return createGomokuInitialState(playerUids);
    case 'hexdrop':
      return createHexDropInitialState(playerUids, targetScore);
    case 'blockdash':
      return createBlockDashInitialState(playerUids, targetScore);
    case 'tiledash':
      return createTileDashInitialState(playerUids, targetScore);
    case 'memorymatch':
      return createMemoryMatchInitialState(playerUids);
    case 'numberblitz':
      return createNumberBlitzInitialState(playerUids, 60);
    case 'tapfrenzy':
      return createTapFrenzyInitialState(playerUids, targetScore);
    case 'tankduel':
      return createTankDuelInitialState(playerUids, targetScore);
    case 'slapduel':
      return createSlapDuelInitialState(playerUids, targetScore);
    case 'knifemaster':
      return createKnifeMasterInitialState(playerUids, targetScore);
    case 'flappyspidey':
      return createFlappySpideyInitialState(playerUids, targetScore);
    case 'cyber2048':
      return createCyber2048InitialState();
    case 'cybersudoku':
      return createCyberSudokuInitialState('casual');
    case 'luckydice':
      return createLuckyDiceInitialState(playerUids, targetScore, 3);
    default:
      return createTicTacToeInitialState(playerUids);
  }
}

export * from './tictactoeEngine';
export * from './rpsEngine';
export * from './connectFourEngine';
export * from './reactionRushEngine';
export * from './pongEngine';
export * from './cyberReversiEngine';
export * from './codebreakerEngine';
export * from './navalStrikeEngine';
export * from './neonCheckersEngine';
export * from './laserBoxesEngine';
export * from './gomokuEngine';
export * from './hexDropEngine';
export * from './blockDashEngine';
export * from './tileDashEngine';
export * from './memoryMatchEngine';
export * from './numberBlitzEngine';
export * from './tapFrenzyEngine';
export * from './tankDuelEngine';
export * from './slapDuelEngine';
export * from './knifeMasterEngine';
export * from './flappySpideyEngine';
export * from './cyber2048Engine';
export * from './cyberSudokuEngine';
export * from './luckyDiceEngine';

