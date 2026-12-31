import type { AuthoritativeRoomState, PlayerSession, RoomAction } from '../../types/room';
import type { IRoomTransport } from './types';
import { initializeGameState } from '../../engine';
import { processTicTacToeMove, createTicTacToeInitialState } from '../../engine/tictactoeEngine';
import { commitRPSChoice, resetRPSNextRound } from '../../engine/rpsEngine';
import { dropDisc, createConnectFourInitialState } from '../../engine/connectFourEngine';
import { registerReactionTap, resetReactionNextRound } from '../../engine/reactionRushEngine';
import { updatePongPaddle, stepPongPhysics, resetPongServe } from '../../engine/pongEngine';
import { flipMemoryCard, clearPlayerFlips } from '../../engine/memoryMatchEngine';
import { submitBlitzAnswer, finishNumberBlitz } from '../../engine/numberBlitzEngine';
import { registerTugTap, resetTapWarRound, resolveTapWarTimeout } from '../../engine/tapFrenzyEngine';
import { applyReversiMove, createCyberReversiInitialState } from '../../engine/cyberReversiEngine';
import { lockCodebreakerSecret, submitCodebreakerGuess, createCodebreakerInitialState } from '../../engine/codebreakerEngine';
import {
  relocateNavalShip,
  randomizeNavalFleet,
  confirmNavalFleetReady,
  fireNavalShot,
  createNavalStrikeInitialState
} from '../../engine/navalStrikeEngine';
import { applyCheckersMove, createNeonCheckersInitialState } from '../../engine/neonCheckersEngine';
import { claimLaserBoxEdge, createLaserBoxesInitialState } from '../../engine/laserBoxesEngine';
import { placeGomokuStone, createGomokuInitialState } from '../../engine/gomokuEngine';
import { registerHexDropRoundWin, resetHexDropRound } from '../../engine/hexDropEngine';
import { registerBlockDashRoundWin, resetBlockDashRound } from '../../engine/blockDashEngine';
import { registerTileDashRoundWin, resetTileDashRound } from '../../engine/tileDashEngine';
import { registerTankKill, resetTankDuelRound } from '../../engine/tankDuelEngine';
import { registerSlapStrike, registerFalseDodge } from '../../engine/slapDuelEngine';
import { registerKnifeThrow, resetKnifeMasterRound } from '../../engine/knifeMasterEngine';
import {
  setLuckyDiceCount,
  updateLuckyDiceBet,
  submitLuckyDiceGuesses,
  rollLuckyDice,
  resetLuckyDiceNextRound
} from '../../engine/luckyDiceEngine';

function generateRoomCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `DV-${code}`;
}

export class BroadcastTransport implements IRoomTransport {
  private channels: Map<string, BroadcastChannel> = new Map();
  private listeners: Map<string, Set<(room: AuthoritativeRoomState) => void>> = new Map();
  private storagePrefix = 'duelverse_room_';

  private getChannel(roomId: string): BroadcastChannel {
    if (!this.channels.has(roomId)) {
      const channel = new BroadcastChannel(`duelverse_channel_${roomId}`);
      channel.onmessage = (event) => {
        const { type, room } = event.data;
        if (type === 'ROOM_UPDATE' && room) {
          this.notifyListeners(roomId, room);
        }
      };
      this.channels.set(roomId, channel);
    }
    return this.channels.get(roomId)!;
  }

  public getStoredRoomDirect(roomId: string): AuthoritativeRoomState | null {
    return this.getStoredRoom(roomId);
  }

  private getStoredRoom(roomId: string): AuthoritativeRoomState | null {
    try {
      const data = localStorage.getItem(`${this.storagePrefix}${roomId}`);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  private saveAndBroadcast(room: AuthoritativeRoomState) {
    room.updatedAt = Date.now();
    room.stateVersion += 1;
    try {
      localStorage.setItem(`${this.storagePrefix}${room.roomId}`, JSON.stringify(room));
    } catch {
      // Storage quota or policy fallback
    }

    const channel = this.getChannel(room.roomId);
    channel.postMessage({ type: 'ROOM_UPDATE', room });
    this.notifyListeners(room.roomId, room);
  }

  private notifyListeners(roomId: string, room: AuthoritativeRoomState) {
    const subs = this.listeners.get(roomId);
    if (subs) {
      subs.forEach((cb) => cb(room));
    }
  }

  public async createRoom(
    hostPlayer: PlayerSession,
    initialGameId: string,
    maxRounds: number = 3
  ): Promise<string> {
    const roomId = generateRoomCode();
    const now = Date.now();

    hostPlayer.role = 'host';
    hostPlayer.isReady = true;
    hostPlayer.isConnected = true;
    hostPlayer.lastPing = now;

    const initialGameState = initializeGameState(initialGameId, [hostPlayer.uid], maxRounds);

    const room: AuthoritativeRoomState = {
      roomId,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + 60 * 60 * 1000,
      status: 'waiting',
      maxPlayers: 2,
      selectedGameId: initialGameId,
      currentRound: 1,
      maxRounds,
      stateVersion: 1,
      hostUid: hostPlayer.uid,
      players: {
        [hostPlayer.uid]: hostPlayer
      },
      scores: {
        [hostPlayer.uid]: 0
      },
      rematchVotes: {},
      gameConfig: {
        difficulty: 'master',
        roundDurationSec: 60
      },
      gameState: initialGameState
    };

    this.saveAndBroadcast(room);
    return roomId;
  }

  public async joinRoom(
    roomId: string,
    player: PlayerSession
  ): Promise<{ success: boolean; error?: string }> {
    const formattedId = roomId.toUpperCase().trim();
    const room = this.getStoredRoom(formattedId);

    if (!room) {
      return { success: false, error: 'Room not found. Check the room code and try again.' };
    }

    const now = Date.now();
    const existingPlayer = room.players[player.uid];

    if (!existingPlayer && Object.keys(room.players).length >= room.maxPlayers) {
      return { success: false, error: 'Room is already full.' };
    }

    if (existingPlayer) {
      // Reconnection of existing player
      existingPlayer.isConnected = true;
      existingPlayer.lastPing = now;
      existingPlayer.nickname = player.nickname;
      existingPlayer.avatarId = player.avatarId;
    } else {
      // New guest joining
      player.role = 'guest';
      player.isReady = false;
      player.isConnected = true;
      player.lastPing = now;
      room.players[player.uid] = player;
      room.scores[player.uid] = 0;
    }

    // Initialize game state only for fresh lobby join (preserve live match if reconnecting!)
    const playerUids = Object.keys(room.players);
    if (!existingPlayer && (room.status === 'waiting' || room.status === 'ready' || !room.gameState)) {
      room.gameState = initializeGameState(room.selectedGameId, playerUids, room.maxRounds || 3);
    }

    this.saveAndBroadcast(room);
    return { success: true };
  }

  public async leaveRoom(roomId: string, playerUid: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room) return;

    delete room.players[playerUid];
    delete room.scores[playerUid];
    delete room.rematchVotes[playerUid];

    const remainingUids = Object.keys(room.players);
    if (remainingUids.length === 0) {
      // Clean up empty room
      localStorage.removeItem(`${this.storagePrefix}${roomId}`);
      return;
    }

    // Host migration if host left
    if (room.hostUid === playerUid && remainingUids.length > 0) {
      room.hostUid = remainingUids[0];
      room.players[remainingUids[0]].role = 'host';
    }

    room.status = 'waiting';
    this.saveAndBroadcast(room);
  }

  public subscribe(roomId: string, onUpdate: (room: AuthoritativeRoomState) => void): () => void {
    if (!this.listeners.has(roomId)) {
      this.listeners.set(roomId, new Set());
    }
    this.listeners.get(roomId)!.add(onUpdate);

    // Initial delivery if state already exists
    const room = this.getStoredRoom(roomId);
    if (room) {
      onUpdate(room);
    }

    // Ensure channel is listening
    this.getChannel(roomId);

    return () => {
      const subs = this.listeners.get(roomId);
      if (subs) {
        subs.delete(onUpdate);
        if (subs.size === 0) {
          this.listeners.delete(roomId);
          const ch = this.channels.get(roomId);
          if (ch) {
            ch.close();
            this.channels.delete(roomId);
          }
        }
      }
    };
  }

  public async toggleReady(roomId: string, playerUid: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room || !room.players[playerUid]) return;

    room.players[playerUid].isReady = !room.players[playerUid].isReady;

    const allReady = Object.values(room.players).every((p) => p.isReady);
    const hasEnoughPlayers = Object.keys(room.players).length >= 2;

    if (allReady && hasEnoughPlayers && room.status === 'waiting') {
      room.status = 'ready';
    } else if (!allReady && room.status === 'ready') {
      room.status = 'waiting';
    }

    this.saveAndBroadcast(room);
  }

  public async startGame(roomId: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room) return;

    const playerUids = Object.keys(room.players);
    room.gameState = initializeGameState(room.selectedGameId, playerUids, room.maxRounds || 3);
    room.status = 'playing';
    room.currentRound = 1;
    room.roundWinnerUid = null;
    room.matchWinnerUid = null;
    room.rematchVotes = {};
    room.countdownEndsAt = null;

    this.saveAndBroadcast(room);
  }

  public async sendHeartbeat(roomId: string, playerUid: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room || !room.players[playerUid]) return;

    const now = Date.now();
    room.players[playerUid].lastPing = now;
    room.players[playerUid].isConnected = true;

    // Check opponent connection status (grace period: 25s without ping)
    Object.values(room.players).forEach((p) => {
      // Practice AI bots are locally simulated and never disconnect
      if (p.uid === 'bot_rival' || p.uid.startsWith('bot_') || p.nickname.includes('Bot')) {
        p.isConnected = true;
        p.lastPing = now;
        return;
      }
      if (p.uid !== playerUid && now - p.lastPing > 25000) {
        p.isConnected = false;
      }
    });

    this.saveAndBroadcast(room);
  }

  public async voteRematch(roomId: string, playerUid: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room) return;

    room.rematchVotes[playerUid] = true;
    if (room.players['bot_rival'] || Object.keys(room.players).some(uid => uid.startsWith('bot_'))) {
      room.rematchVotes['bot_rival'] = true;
    }

    const playerUids = Object.keys(room.players);
    const bothVoted = playerUids.length >= 2 && playerUids.every((uid) => room.rematchVotes[uid]);

    if (bothVoted) {
      // Reset match completely
      playerUids.forEach((uid) => {
        room.scores[uid] = 0;
        room.players[uid].isReady = true;
      });
      room.rematchVotes = {};
      room.currentRound = 1;
      room.roundWinnerUid = null;
      room.matchWinnerUid = null;
      room.gameState = initializeGameState(room.selectedGameId, playerUids, room.maxRounds || 3);
      room.status = 'playing';
    }

    this.saveAndBroadcast(room);
  }

  public async switchGame(roomId: string, newGameId: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room) return;

    const playerUids = Object.keys(room.players);
    playerUids.forEach((uid) => {
      room.scores[uid] = 0;
      room.players[uid].isReady = true;
    });

    room.selectedGameId = newGameId;
    room.maxRounds = [
      'cyberreversi',
      'codebreaker',
      'navalstrike',
      'neoncheckers',
      'laserboxes',
      'gomoku',
      'connectfour',
      'memorymatch'
    ].includes(newGameId)
      ? 1
      : Math.max(room.maxRounds || 3, 3);
    room.rematchVotes = {};
    room.currentRound = 1;
    room.roundWinnerUid = null;
    room.matchWinnerUid = null;
    room.gameState = initializeGameState(newGameId, playerUids, room.maxRounds);
    room.status = 'playing';

    this.saveAndBroadcast(room);
  }

  public async resetRoomToLobby(roomId: string): Promise<void> {
    const room = this.getStoredRoom(roomId);
    if (!room) return;

    const playerUids = Object.keys(room.players);
    playerUids.forEach((uid) => {
      room.scores[uid] = 0;
      room.players[uid].isReady = false;
    });
    room.status = 'waiting';
    room.rematchVotes = {};
    room.roundWinnerUid = null;
    room.matchWinnerUid = null;
    room.gameState = initializeGameState(room.selectedGameId, playerUids, room.maxRounds || 3);

    this.saveAndBroadcast(room);
  }

  public async updateMatchConfig(roomId: string, maxRounds: number, difficulty?: string): Promise<void> {
    const formattedId = roomId.toUpperCase().trim();
    const room = this.getStoredRoom(formattedId);
    if (!room) return;

    const roundsChanged = maxRounds !== room.maxRounds;
    room.maxRounds = maxRounds;
    if (difficulty) {
      room.gameConfig.difficulty = difficulty as any;
    }
    const playerUids = Object.keys(room.players);
    if (roundsChanged && room.status !== 'playing') {
      room.gameState = initializeGameState(room.selectedGameId, playerUids, maxRounds);
    }
    room.updatedAt = Date.now();
    this.saveAndBroadcast(room);
  }

  public async dispatchAction(action: RoomAction): Promise<void> {
    const room = this.getStoredRoom(action.roomId);
    if (!room) return;

    const playerUids = Object.keys(room.players);
    const { type, payload } = action;
    const playerUid = payload?.actingUid || payload?.playerUid || action.playerUid;

    // Authoritative Action Reducers
    switch (type) {
      // --- Match Configuration Update ---
      case 'SET_MATCH_CONFIG': {
        const { maxRounds, difficulty } = payload;
        if (maxRounds && maxRounds !== room.maxRounds) {
          room.maxRounds = maxRounds;
          if (room.status !== 'playing') {
            room.gameState = initializeGameState(room.selectedGameId, playerUids, maxRounds);
          }
        }
        if (difficulty) {
          room.gameConfig.difficulty = difficulty;
        }
        break;
      }

      case 'SET_BOT_DIFFICULTY': {
        if (payload?.difficulty) {
          room.gameConfig.difficulty = payload.difficulty;
        }
        break;
      }

      case 'SEND_EMOTE': {
        if (payload?.emoji) {
          room.lastEmote = {
            uid: playerUid,
            emoji: String(payload.emoji).slice(0, 8),
            timestamp: Date.now()
          };
        }
        break;
      }
      // --- Tic-Tac-Toe Move ---
      case 'TICTACTOE_MOVE': {
        const { cellIndex } = payload;
        const res = processTicTacToeMove(room.gameState, cellIndex, playerUid, playerUids);
        room.gameState = res.newState;

        if (res.roundOver) {
          if (res.winnerUid) {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            if (room.scores[res.winnerUid] >= room.maxRounds) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              // Smooth auto-advance to next round after 1.8 seconds
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createTicTacToeInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 1800);
            }
          } else if (res.isDraw) {
            room.roundWinnerUid = 'draw';
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = createTicTacToeInitialState(playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1800);
          }
        }
        break;
      }

      // --- Rock Paper Scissors Choice ---
      case 'RPS_CHOOSE': {
        const { choice, botFallbackChoice } = payload;
        const res = commitRPSChoice(room.gameState, playerUid, choice, playerUids, botFallbackChoice);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid && res.roundWinnerUid !== 'draw') {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
        }

        if (res.matchOver && res.matchWinnerUid) {
          room.roundWinnerUid = res.matchWinnerUid;
          room.status = 'match_end';
          room.matchWinnerUid = res.matchWinnerUid;
        } else if (res.roundOver) {
          room.roundWinnerUid = res.roundWinnerUid;
          // Auto advance to next RPS round in 2 seconds
          setTimeout(() => {
            const currentRoom = this.getStoredRoom(action.roomId);
            if (currentRoom && currentRoom.status === 'playing') {
              currentRoom.currentRound += 1;
              currentRoom.roundWinnerUid = null;
              currentRoom.gameState = resetRPSNextRound(currentRoom.gameState);
              this.saveAndBroadcast(currentRoom);
            }
          }, 2000);
        }
        break;
      }

      // --- Connect Four Drop ---
      case 'CONNECTFOUR_DROP': {
        const { col } = payload;
        const res = dropDisc(room.gameState, col, playerUid, playerUids);
        room.gameState = res.newState;

        if (res.roundOver) {
          if (res.winnerUid) {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            if (room.scores[res.winnerUid] >= room.maxRounds) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              // Smooth auto-advance to next round after 1.8 seconds
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createConnectFourInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 1800);
            }
          } else if (res.isDraw) {
            room.roundWinnerUid = 'draw';
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = createConnectFourInitialState(playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1800);
          }
        }
        break;
      }

      // --- Reaction Rush Tap ---
      case 'REACTION_TAP': {
        const { tapTimestamp } = payload;
        const res = registerReactionTap(room.gameState, playerUid, tapTimestamp, playerUids);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid) {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
        }

        if (res.matchOver && res.matchWinnerUid) {
          room.matchWinnerUid = res.matchWinnerUid;
          room.status = 'match_end';
        } else if (res.roundOver) {
          room.roundWinnerUid = res.roundWinnerUid;
          // Next round after 2.5s
          setTimeout(() => {
            const currentRoom = this.getStoredRoom(action.roomId);
            if (currentRoom && currentRoom.status === 'playing') {
              currentRoom.currentRound += 1;
              currentRoom.roundWinnerUid = null;
              currentRoom.gameState = resetReactionNextRound(currentRoom.gameState);
              this.saveAndBroadcast(currentRoom);
            }
          }, 2500);
        }
        break;
      }

      // --- Pong Paddle Move (Supports 2D xPos + yPos) & Host Ball Sync ---
      case 'PONG_PADDLE': {
        const { xPos, yPos } = payload;
        if (!room.gameState) room.gameState = {};
        if (yPos !== undefined) {
          room.gameState.paddles = {
            ...room.gameState.paddles,
            [playerUid]: {
              x: Math.max(8, Math.min(92, xPos)),
              y: Math.max(5, Math.min(95, yPos))
            }
          };
        } else {
          room.gameState = updatePongPaddle(room.gameState, playerUid, xPos);
        }
        break;
      }

      case 'PONG_BALL': {
        if (!room.gameState) room.gameState = {};
        room.gameState.ball = {
          x: payload.x,
          y: payload.y,
          vx: payload.vx,
          vy: payload.vy,
          speed: payload.speed,
          ts: Date.now()
        };
        break;
      }

      case 'COUNTDOWN_START': {
        room.countdownEndsAt = Date.now() + 3000;
        break;
      }

      // --- Tank Duel Live Sync & Kills ---
      case 'TANK_SYNC': {
        if (!room.gameState) room.gameState = {};
        if (!room.gameState.tanks) room.gameState.tanks = {};
        room.gameState.tanks[playerUid] = {
          x: payload.x,
          y: payload.y,
          angle: payload.angle,
          turretAngle: payload.turretAngle,
          hp: payload.hp,
          alive: payload.alive,
          updatedAt: Date.now()
        };
        break;
      }

      case 'TANK_FIRE': {
        if (!room.gameState) room.gameState = {};
        room.gameState.lastShot = {
          id: payload.id,
          ownerUid: playerUid,
          x: payload.x,
          y: payload.y,
          vx: payload.vx,
          vy: payload.vy,
          timestamp: Date.now()
        };
        break;
      }

      case 'TANK_KILL':
      case 'TANK_HIT': {
        const { killerUid, victimUid } = payload;
        const targetGoal = room.maxRounds || room.gameState?.targetScore || 3;
        const res = registerTankKill(room.gameState, killerUid, victimUid, targetGoal);
        room.gameState = res.newState;
        if (!res.alreadyResolved && killerUid && room.players[killerUid]) {
          room.scores[killerUid] = (room.scores[killerUid] || 0) + 1;
          if (res.matchOver || room.scores[killerUid] >= targetGoal) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || killerUid;
          } else {
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = resetTankDuelRound(currentRoom.gameState);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1800);
          }
        }
        break;
      }

      // --- Pong Goal (Authoritative) ---
      case 'PONG_GOAL': {
        const { scorerUid } = payload;
        if (scorerUid) {
          room.scores[scorerUid] = (room.scores[scorerUid] || 0) + 1;
          const targetScore = room.maxRounds || room.gameState?.targetScore || 5;
          if (room.scores[scorerUid] >= targetScore) {
            room.status = 'match_end';
            room.matchWinnerUid = scorerUid;
          }
        }
        break;
      }

      // --- Pong Step Physics (Host dispatches) ---
      case 'PONG_STEP': {
        const res = stepPongPhysics(room.gameState, playerUids, room.scores);
        room.gameState = res.newState;

        if (res.scored && res.scorerUid) {
          room.scores[res.scorerUid] = (room.scores[res.scorerUid] || 0) + 1;
          if (res.matchOver) {
            room.status = 'match_end';
            room.matchWinnerUid = res.winnerUid;
          } else {
            // Serve reset after 1.5s
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.gameState = resetPongServe(currentRoom.gameState);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1500);
          }
        }
        break;
      }

      // --- Memory Match Flip ---
      case 'MEMORY_FLIP': {
        const { cardIndex } = payload;
        const res = flipMemoryCard(room.gameState, playerUid, cardIndex);
        room.gameState = res.newState;

        if (res.mismatched) {
          // Re-flip back after 800ms
          setTimeout(() => {
            const currentRoom = this.getStoredRoom(action.roomId);
            if (currentRoom) {
              currentRoom.gameState = clearPlayerFlips(currentRoom.gameState, playerUid);
              this.saveAndBroadcast(currentRoom);
            }
          }, 800);
        }

        if (res.gameComplete) {
          if (res.winnerUid && res.winnerUid !== 'draw') {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.matchWinnerUid = res.winnerUid;
          }
          room.status = 'match_end';
        }
        break;
      }

      // --- Number Blitz Answer & Completion ---
      case 'BLITZ_ANSWER':
      case 'NUMBERBLITZ_ANSWER': {
        const { chosenIndex } = payload;
        const res = submitBlitzAnswer(room.gameState, playerUid, chosenIndex);
        room.gameState = res.newState;
        const totalQs = room.gameState?.questions?.length || 30;
        const allPlayersFinished = playerUids.length > 0 && playerUids.every(
          (uid) => (room.gameState?.playerQuestionIndex?.[uid] || 0) >= totalQs
        );
        const timerExpired = room.gameState?.endTime && Date.now() >= room.gameState.endTime;
        if (room.status === 'playing' && (allPlayersFinished || timerExpired)) {
          const { winnerUid } = finishNumberBlitz(room.gameState, playerUids);
          if (winnerUid && winnerUid !== 'draw') {
            room.scores[winnerUid] = (room.scores[winnerUid] || 0) + 1;
          }
          room.matchWinnerUid = winnerUid;
          room.status = 'match_end';
        }
        break;
      }

      case 'BLITZ_FINISH': {
        if (room.status === 'playing' && room.gameState) {
          const { winnerUid } = finishNumberBlitz(room.gameState, playerUids);
          if (winnerUid && winnerUid !== 'draw') {
            room.scores[winnerUid] = (room.scores[winnerUid] || 0) + 1;
          }
          room.matchWinnerUid = winnerUid;
          room.status = 'match_end';
        }
        break;
      }

      // --- Tap War / Tap Frenzy Mash ---
      case 'TAP_WAR_MASH':
      case 'FRENZY_TAP':
      case 'TAPFRENZY_TAP': {
        const { p1Uid, multiplier } = payload;
        const res = registerTugTap(room.gameState, playerUid, p1Uid || playerUids[0], multiplier || 1.0, playerUids);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid) {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
          const targetWins = room.maxRounds || room.gameState?.targetWins || 3;
          if (res.matchOver || room.scores[res.roundWinnerUid] >= targetWins) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || res.roundWinnerUid;
          } else {
            // Auto-advance round after 1.6s
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = resetTapWarRound(currentRoom.gameState);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1600);
          }
        }
        break;
      }

      case 'TAP_WAR_TIMEOUT': {
        const p1 = playerUids[0] || 'p1';
        const p2 = playerUids[1] || 'bot_rival';
        const res = resolveTapWarTimeout(room.gameState, p1, p2);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid) {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
          const targetWins = room.maxRounds || room.gameState?.targetWins || 3;
          if (res.matchOver || room.scores[res.roundWinnerUid] >= targetWins) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || res.roundWinnerUid;
          } else {
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = resetTapWarRound(currentRoom.gameState);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1600);
          }
        }
        break;
      }

      // --- Cyber Reversi (8x8 Territory Duel) ---
      case 'REVERSI_MOVE': {
        const { cellIndex } = payload;
        const res = applyReversiMove(room.gameState, cellIndex, playerUid, playerUids);
        room.gameState = res.newState;
        if (res.roundOver) {
          if (res.winnerUid && res.winnerUid !== 'draw') {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            const targetGoal = room.maxRounds || 1;
            if (room.scores[res.winnerUid] >= targetGoal) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createCyberReversiInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 2000);
            }
          } else {
            room.roundWinnerUid = 'draw';
            room.status = 'match_end';
            room.matchWinnerUid = 'draw';
          }
        }
        break;
      }

      // --- Codebreaker Duel ---
      case 'CODEBREAKER_LOCK': {
        const { secretCode } = payload;
        room.gameState = lockCodebreakerSecret(room.gameState, playerUid, secretCode, playerUids);
        break;
      }

      case 'CODEBREAKER_GUESS': {
        const { guessCode } = payload;
        const res = submitCodebreakerGuess(room.gameState, playerUid, guessCode, playerUids);
        room.gameState = res.newState;
        if (res.roundOver) {
          if (res.winnerUid && res.winnerUid !== 'draw') {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            const targetGoal = room.maxRounds || 1;
            if (room.scores[res.winnerUid] >= targetGoal) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createCodebreakerInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 2000);
            }
          } else {
            room.roundWinnerUid = 'draw';
            room.status = 'match_end';
            room.matchWinnerUid = 'draw';
          }
        }
        break;
      }

      // --- Naval Strike ---
      case 'NAVAL_PLACE_SHIP': {
        const { shipId, startCell, horizontal } = payload;
        room.gameState = relocateNavalShip(room.gameState, playerUid, shipId, startCell, horizontal);
        break;
      }

      case 'NAVAL_RANDOMIZE': {
        room.gameState = randomizeNavalFleet(room.gameState, playerUid);
        break;
      }

      case 'NAVAL_READY': {
        room.gameState = confirmNavalFleetReady(room.gameState, playerUid, playerUids);
        break;
      }

      case 'NAVAL_FIRE': {
        const { cell } = payload;
        const res = fireNavalShot(room.gameState, playerUid, cell, playerUids);
        room.gameState = res.newState;
        if (res.roundOver && res.winnerUid) {
          room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
          room.roundWinnerUid = res.winnerUid;
          const targetGoal = room.maxRounds || 1;
          if (room.scores[res.winnerUid] >= targetGoal) {
            room.status = 'match_end';
            room.matchWinnerUid = res.winnerUid;
          } else {
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = createNavalStrikeInitialState(playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 2200);
          }
        }
        break;
      }

      // --- Neon Checkers ---
      case 'CHECKERS_MOVE': {
        const { fromIdx, toIdx } = payload;
        const res = applyCheckersMove(room.gameState, fromIdx, toIdx, playerUid);
        room.gameState = res.newState;
        if (res.roundOver && res.winnerUid) {
          room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
          room.roundWinnerUid = res.winnerUid;
          const targetGoal = room.maxRounds || 1;
          if (room.scores[res.winnerUid] >= targetGoal) {
            room.status = 'match_end';
            room.matchWinnerUid = res.winnerUid;
          } else {
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = createNeonCheckersInitialState(playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 2000);
          }
        }
        break;
      }

      // --- Laser Boxes (Dots & Boxes) ---
      case 'BOXES_CLAIM_EDGE': {
        const { kind, index } = payload;
        const res = claimLaserBoxEdge(room.gameState, kind, index, playerUid);
        room.gameState = res.newState;
        if (res.roundOver) {
          if (res.winnerUid && res.winnerUid !== 'draw') {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            const targetGoal = room.maxRounds || 1;
            if (room.scores[res.winnerUid] >= targetGoal) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createLaserBoxesInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 2000);
            }
          } else {
            room.roundWinnerUid = 'draw';
            room.status = 'match_end';
            room.matchWinnerUid = 'draw';
          }
        }
        break;
      }

      // --- Five in a Row (Gomoku 11x11) ---
      case 'GOMOKU_PLACE': {
        const { cellIndex } = payload;
        const res = placeGomokuStone(room.gameState, cellIndex, playerUid);
        room.gameState = res.newState;
        if (res.roundOver) {
          if (res.winnerUid && res.winnerUid !== 'draw') {
            room.scores[res.winnerUid] = (room.scores[res.winnerUid] || 0) + 1;
            room.roundWinnerUid = res.winnerUid;
            const targetGoal = room.maxRounds || 1;
            if (room.scores[res.winnerUid] >= targetGoal) {
              room.status = 'match_end';
              room.matchWinnerUid = res.winnerUid;
            } else {
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing') {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  currentRoom.gameState = createGomokuInitialState(playerUids);
                  this.saveAndBroadcast(currentRoom);
                }
              }, 2000);
            }
          } else {
            room.roundWinnerUid = 'draw';
            room.status = 'match_end';
            room.matchWinnerUid = 'draw';
          }
        }
        break;
      }

      // --- Stumble Trilogy (Hex-A-Drop, Block Dash, Tip-Toe Crown) ---
      case 'STUMBLE_SYNC': {
        const { game, state: pSync } = payload;
        if (room.gameState && room.selectedGameId === game) {
          room.gameState = {
            ...room.gameState,
            players: {
              ...(room.gameState.players || {}),
              [playerUid]: pSync
            }
          };
        }
        break;
      }

      case 'HEXDROP_STEP': {
        if (room.gameState && room.selectedGameId === 'hexdrop') {
          room.gameState = {
            ...room.gameState,
            latestCracked: {
              layer: payload.layer,
              hexIdx: payload.hexIdx,
              actorUid: playerUid,
              ts: Date.now()
            }
          };
        }
        break;
      }

      case 'TILEDASH_REVEAL': {
        if (room.gameState && room.selectedGameId === 'tiledash') {
          const prev = Array.isArray(room.gameState.revealedTrue) ? room.gameState.revealedTrue : [];
          if (!prev.includes(payload.tileIdx)) {
            room.gameState = {
              ...room.gameState,
              revealedTrue: [...prev, payload.tileIdx]
            };
          }
        }
        break;
      }

      case 'STUMBLE_ROUND_WIN': {
        const winnerUid = payload.winnerUid;
        const targetGoal = room.maxRounds || room.gameState?.targetScore || 3;
        if (!winnerUid) break;

        let res:
          | { newState: any; alreadyResolved: boolean; matchOver: boolean; matchWinnerUid: string | null }
          | null = null;

        if (room.selectedGameId === 'hexdrop') {
          res = registerHexDropRoundWin(room.gameState, winnerUid, targetGoal);
        } else if (room.selectedGameId === 'blockdash') {
          res = registerBlockDashRoundWin(room.gameState, winnerUid, targetGoal);
        } else if (room.selectedGameId === 'tiledash') {
          res = registerTileDashRoundWin(room.gameState, winnerUid, targetGoal);
        }

        if (res) {
          room.gameState = res.newState;
          if (!res.alreadyResolved && room.players[winnerUid]) {
            room.scores[winnerUid] = (room.scores[winnerUid] || 0) + 1;
            room.roundWinnerUid = winnerUid;
            if (res.matchOver || room.scores[winnerUid] >= targetGoal) {
              room.status = 'match_end';
              room.matchWinnerUid = res.matchWinnerUid || winnerUid;
            } else {
              const gId = room.selectedGameId;
              setTimeout(() => {
                const currentRoom = this.getStoredRoom(action.roomId);
                if (currentRoom && currentRoom.status === 'playing' && currentRoom.selectedGameId === gId) {
                  currentRoom.currentRound += 1;
                  currentRoom.roundWinnerUid = null;
                  if (gId === 'hexdrop') {
                    currentRoom.gameState = resetHexDropRound(currentRoom.gameState, playerUids);
                  } else if (gId === 'blockdash') {
                    currentRoom.gameState = resetBlockDashRound(currentRoom.gameState, playerUids);
                  } else if (gId === 'tiledash') {
                    currentRoom.gameState = resetTileDashRound(currentRoom.gameState, playerUids);
                  }
                  this.saveAndBroadcast(currentRoom);
                }
              }, 1900);
            }
          }
        }
        break;
      }

      // --- Slap Duel Online Sync (Telegraph, Feint, Dodge) & Strike ---
      case 'SLAP_TELEGRAPH': {
        if (room.gameState) {
          const now = Date.now();
          room.gameState = {
            ...room.gameState,
            telegraphTimestamp: now,
            lastActionTimestamp: now,
            lastEvent: { type: 'telegraph', actorUid: playerUid, timestamp: now }
          };
        }
        break;
      }

      case 'SLAP_FEINT': {
        if (room.gameState) {
          const now = Date.now();
          room.gameState = {
            ...room.gameState,
            lastActionTimestamp: now,
            lastEvent: { type: 'feint', actorUid: playerUid, timestamp: now }
          };
        }
        break;
      }

      case 'SLAP_DODGE': {
        if (room.gameState) {
          const now = Date.now();
          const teleTs = room.gameState.telegraphTimestamp || 0;
          if (now - teleTs < 750) {
            // Timed cleanly during attacker's swing!
            room.gameState = {
              ...room.gameState,
              defenderDodgeUntil: now + 520,
              lastActionTimestamp: now,
              lastEvent: { type: 'dodged', actorUid: playerUid, timestamp: now }
            };
          } else {
            const res = registerFalseDodge(room.gameState, playerUid);
            room.gameState = res.newState;
          }
        }
        break;
      }

      case 'SLAP_STRIKE': {
        const { attackerUid, isDodging } = payload;
        const targetGoal = room.maxRounds || room.gameState?.targetScore || 3;
        const effectiveDodge = Boolean(isDodging) || ((room.gameState?.defenderDodgeUntil || 0) > Date.now());
        const res = registerSlapStrike(room.gameState, attackerUid, effectiveDodge, targetGoal);
        room.gameState = {
          ...res.newState,
          telegraphTimestamp: 0,
          defenderDodgeUntil: 0
        };

        if (res.landed && attackerUid && room.players[attackerUid]) {
          room.scores[attackerUid] = (room.scores[attackerUid] || 0) + 1;
          if (res.matchOver || room.scores[attackerUid] >= targetGoal) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || attackerUid;
          }
        }
        break;
      }

      // --- Slap Duel False Dodge ---
      case 'SLAP_FALSE_DODGE': {
        const { defenderUid } = payload;
        const res = registerFalseDodge(room.gameState, defenderUid);
        room.gameState = res.newState;
        break;
      }

      // --- Knife Master Throw ---
      case 'KNIFE_THROW': {
        const { wheelAngle } = payload;
        const res = registerKnifeThrow(room.gameState, playerUid, wheelAngle);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid) {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
          const targetGoal = room.maxRounds || room.gameState?.targetScore || 3;
          if (res.matchOver || room.scores[res.roundWinnerUid] >= targetGoal) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || res.roundWinnerUid;
          } else {
            // Reset blades for next round after 1.8s while preserving scores!
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = resetKnifeMasterRound(currentRoom.gameState, playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 1800);
          }
        }
        break;
      }



      // --- Lucky Dice Clash ---
      case 'LUCKY_DICE_SET_COUNT': {
        const { diceCount } = payload;
        room.gameState = setLuckyDiceCount(room.gameState, diceCount, playerUids);
        break;
      }

      case 'LUCKY_DICE_CHANGE_BET': {
        const { dieIndex, newBet } = payload;
        room.gameState = updateLuckyDiceBet(room.gameState, playerUid, dieIndex, newBet);
        break;
      }

      case 'LUCKY_DICE_SUBMIT_GUESS': {
        const { guesses } = payload;
        room.gameState = submitLuckyDiceGuesses(room.gameState, playerUid, guesses, playerUids);
        break;
      }

      case 'LUCKY_DICE_ROLL': {
        const res = rollLuckyDice(room.gameState, playerUid, playerUids);
        room.gameState = res.newState;

        if (res.roundOver && res.roundWinnerUid) {
          room.scores[res.roundWinnerUid] = (room.scores[res.roundWinnerUid] || 0) + 1;
          const targetWins = room.maxRounds || room.gameState?.targetWins || 3;
          if (res.matchOver || room.scores[res.roundWinnerUid] >= targetWins) {
            room.status = 'match_end';
            room.matchWinnerUid = res.matchWinnerUid || res.roundWinnerUid;
          } else {
            // Auto advance to next dice round in 2 seconds
            setTimeout(() => {
              const currentRoom = this.getStoredRoom(action.roomId);
              if (currentRoom && currentRoom.status === 'playing') {
                currentRoom.currentRound += 1;
                currentRoom.roundWinnerUid = null;
                currentRoom.gameState = resetLuckyDiceNextRound(currentRoom.gameState, playerUids);
                this.saveAndBroadcast(currentRoom);
              }
            }, 2000);
          }
        }
        break;
      }

      // --- Advance to next round ---
      case 'NEXT_ROUND': {
        room.currentRound += 1;
        room.status = 'playing';
        room.roundWinnerUid = null;
        room.gameState = initializeGameState(room.selectedGameId, playerUids, room.maxRounds || 3);
        break;
      }

      default:
        break;
    }

    room.lastAction = {
      playerId: playerUid,
      actionType: type,
      payload,
      timestamp: Date.now()
    };

    this.saveAndBroadcast(room);
  }
}
