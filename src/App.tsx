import React, { useEffect, useState, useCallback, useRef } from 'react';
import { getOrCreatePlayerProfile, updatePlayerStats, type LocalPlayerProfile } from './services/player';
import { soundService } from './services/sound';
import { activeTransport, type TransportConnectionStatus } from './services/transport';
import type { AuthoritativeRoomState } from './types/room';

import { Header } from './components/Header';
import { getGameMetadata } from './config/games';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { Scoreboard } from './components/Scoreboard';
import { ArenaStage } from './components/ArenaStage';
import { CountdownOverlay } from './components/CountdownOverlay';
import { RematchModal } from './components/RematchModal';
import { QRCodeModal } from './components/QRCodeModal';
import { ProfileModal } from './components/ProfileModal';
import { GameSwitcherModal } from './components/GameSwitcherModal';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { IntroScreen } from './components/IntroScreen';
import { ErrorBoundary } from './components/ErrorBoundary';

// Game View Components
import { TicTacToeView } from './components/games/TicTacToeView';
import { RPSView } from './components/games/RPSView';
import { ConnectFourView } from './components/games/ConnectFourView';
import { ReactionRushView } from './components/games/ReactionRushView';
import { PongView } from './components/games/PongView';
import { CyberReversiView } from './components/games/CyberReversiView';
import { CodebreakerView } from './components/games/CodebreakerView';
import { NavalStrikeView } from './components/games/NavalStrikeView';
import { NeonCheckersView } from './components/games/NeonCheckersView';
import { LaserBoxesView } from './components/games/LaserBoxesView';
import { GomokuView } from './components/games/GomokuView';
import { HexDropView } from './components/games/HexDropView';
import { BlockDashView } from './components/games/BlockDashView';
import { TileDashView } from './components/games/TileDashView';
import { MemoryMatchView } from './components/games/MemoryMatchView';
import { NumberBlitzView } from './components/games/NumberBlitzView';
import { TapFrenzyView } from './components/games/TapFrenzyView';
import { TankDuelView } from './components/games/TankDuelView';
import { SlapDuelView } from './components/games/SlapDuelView';
import { KnifeMasterView } from './components/games/KnifeMasterView';
import { FlappySpideyView } from './components/games/FlappySpideyView';
import { Cyber2048View } from './components/games/Cyber2048View';
import { CyberSudokuView } from './components/games/CyberSudokuView';
import { LuckyDiceView } from './components/games/LuckyDiceView';
import {
  getCyberBotTicTacToeMove,
  getCyberBotConnectFourMove,
  getCyberBotRPSChoice,
  getCyberBotReactionDelay,
  getCyberBotMathAnswer,
  getMemoryBotConfig,
  getCyberBotReversiMove,
  getCyberBotCodebreakerGuess,
  getCyberBotNavalMove,
  getCyberBotCheckersMove,
  getCyberBotLaserBoxesMove,
  getCyberBotGomokuMove,
  type BotDifficulty
} from './engine/cyberBotAi';

export function App() {
  const [profile, setProfile] = useState<LocalPlayerProfile>(getOrCreatePlayerProfile);
  const [room, setRoom] = useState<AuthoritativeRoomState | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(soundService.getMuted());
  const [showCountdown, setShowCountdown] = useState<boolean>(false);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    // If user opened with direct room invite link, bypass intro directly into room
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('room') || sp.get('join')) return false;
    }
    return true;
  });
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('pro');
  const rpsHistoryRef = useRef<Array<{ humanChoice: string; botChoice: string; winner: string | null }>>([]);
  const lastRecordedRpsRoundRef = useRef<number>(0);
  const cardMemoryRef = useRef<Map<number, string>>(new Map());
  const prevMatchKeyRef = useRef<string>('');

  // Modals state
  const [showQRModal, setShowQRModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showSwitcherModal, setShowSwitcherModal] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<TransportConnectionStatus>('idle');
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const lastCountdownTsRef = useRef<number>(0);
  const prevPlayerCountRef = useRef<number>(1);

  // Toast notifications state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: ToastMessage['type'], title: string, message?: string) => {
    const id = 'toast_' + Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Toggle master sound
  const handleToggleMute = () => {
    const muted = soundService.toggleMute();
    setIsMuted(muted);
  };

  // Check URL query param for deep-link room join (?room= or ?join=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room') || params.get('join');
    if (roomParam && !room) {
      handleJoinRoom(roomParam.toUpperCase());
    }
  }, []);

  const roomRef = React.useRef<AuthoritativeRoomState | null>(room);
  roomRef.current = room;

  // Subscribe to P2P transport link status
  useEffect(() => {
    if (!activeTransport.subscribeStatus) return;
    return activeTransport.subscribeStatus((status) => setConnectionStatus(status));
  }, []);

  // Sync 3-2-1 countdown on Guest when Host starts match, and toast on Friend join
  useEffect(() => {
    if (!room) {
      prevPlayerCountRef.current = 0;
      lastCountdownTsRef.current = 0;
      return;
    }
    const count = Object.keys(room.players).length;
    if (count > prevPlayerCountRef.current && count >= 2) {
      const opp = Object.values(room.players).find((p) => p.uid !== profile.uid);
      if (opp && !opp.uid.includes('bot')) {
        addToast('success', `${opp.nickname} Joined!`, 'Both phones linked P2P.');
        soundService.playScore();
      }
    }
    prevPlayerCountRef.current = count;

    if (room.countdownEndsAt && room.countdownEndsAt > lastCountdownTsRef.current && room.status !== 'playing') {
      lastCountdownTsRef.current = room.countdownEndsAt;
      setShowCountdown(true);
    }
  }, [room?.players, room?.countdownEndsAt, room?.status, profile.uid]);

  // Room Subscription & Heartbeat listener
  useEffect(() => {
    if (!room) return;

    // Heartbeat every 3s using live ref to avoid stale closures
    const heartbeatTimer = setInterval(() => {
      const live = roomRef.current;
      if (!live) return;
      activeTransport.sendHeartbeat(live.roomId, profile.uid);
      if (live.players['bot_rival']) {
        activeTransport.sendHeartbeat(live.roomId, 'bot_rival');
      }
    }, 3000);

    // Subscribe to authoritative room updates
    const unsubscribe = activeTransport.subscribe(room.roomId, (updatedRoom) => {
      setRoom(updatedRoom);
    });

    return () => {
      clearInterval(heartbeatTimer);
      unsubscribe();
    };
  }, [room?.roomId, profile.uid]);

  // Handle Match Results Stats Update
  useEffect(() => {
    if (room && room.status === 'match_end') {
      if (room.matchWinnerUid === profile.uid) {
        updatePlayerStats('win');
        setProfile(getOrCreatePlayerProfile());
      } else if (room.matchWinnerUid === 'draw') {
        updatePlayerStats('draw');
        setProfile(getOrCreatePlayerProfile());
      } else if (room.matchWinnerUid && room.matchWinnerUid !== profile.uid) {
        updatePlayerStats('loss');
        setProfile(getOrCreatePlayerProfile());
      }
    }
  }, [room?.status, room?.matchWinnerUid, profile.uid]);

  // Reset per-match AI memories cleanly when entering a new room, game, or rematch
  useEffect(() => {
    const matchKey = room ? `${room.roomId}:${room.selectedGameId}:${room.status === 'playing' && room.currentRound === 1 ? 'fresh' : ''}` : '';
    if (!room) {
      rpsHistoryRef.current = [];
      lastRecordedRpsRoundRef.current = 0;
      cardMemoryRef.current.clear();
      prevMatchKeyRef.current = '';
      return;
    }
    if (room.roomId + ':' + room.selectedGameId !== prevMatchKeyRef.current) {
      prevMatchKeyRef.current = room.roomId + ':' + room.selectedGameId;
      rpsHistoryRef.current = [];
      lastRecordedRpsRoundRef.current = 0;
      cardMemoryRef.current.clear();
    }
    // Clear Memory Match cache if all cards are newly reset (e.g. rematch)
    if (room.selectedGameId === 'memorymatch' && room.gameState?.cards) {
      const anyFlipped = Object.values(room.gameState.playerFlips || {}).some((fl: any) => fl?.length > 0);
      const anyMatched = room.gameState.cards.some((c: any) => c.isMatched);
      if (!anyFlipped && !anyMatched && cardMemoryRef.current.size > 0) {
        cardMemoryRef.current.clear();
      }
    }
  }, [room?.roomId, room?.selectedGameId, room?.gameState?.cards, room?.status]);

  // AI Practice Rival Move Dispatcher (Master-tier competitive AI for ALL games)
  useEffect(() => {
    if (!room || room.status !== 'playing' || !room.players['bot_rival'] || !room.gameState) return;
    const botUid = 'bot_rival';
    const gs = room.gameState;

    // 1. Tic-Tac-Toe (FIFO-Aware Alpha-Beta Minimax, snappy 220ms delay)
    if (room.selectedGameId === 'tictactoe' && gs.currentTurn === botUid && !gs.winningLine && !gs.isDraw) {
      const choice = getCyberBotTicTacToeMove(gs.board, botUid, profile.uid, botDifficulty, gs.history);
      if (choice !== -1) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'TICTACTOE_MOVE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { cellIndex: choice, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 220);
        return () => clearTimeout(timer);
      }
    }

    // 2. Connect Four (6-Ply Alpha-Beta Minimax on Master, fast 240ms drop)
    if (room.selectedGameId === 'connectfour' && gs.currentTurn === botUid && !gs.winningCoords) {
      const choice = getCyberBotConnectFourMove(gs.grid, botUid, profile.uid, botDifficulty);
      if (choice !== -1) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'CONNECTFOUR_DROP',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { col: choice, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 240);
        return () => clearTimeout(timer);
      }
    }

    // 3. Rock Paper Scissors (Markov & Behavioral Meta-Strategy — tracks every round even on repeats!)
    if (room.selectedGameId === 'rps') {
      const roundNum = gs.roundNumber || 1;
      if (gs.phase === 'revealed' && gs.choices[profile.uid] && gs.choices[botUid]) {
        if (lastRecordedRpsRoundRef.current !== roundNum) {
          lastRecordedRpsRoundRef.current = roundNum;
          rpsHistoryRef.current.push({
            humanChoice: gs.choices[profile.uid],
            botChoice: gs.choices[botUid],
            winner: gs.roundWinner === profile.uid ? 'human' : gs.roundWinner === botUid ? 'bot' : null
          });
        }
      } else if (gs.phase === 'choosing' && !gs.commits[botUid]) {
        const choice = getCyberBotRPSChoice(rpsHistoryRef.current, botDifficulty);
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'RPS_CHOOSE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { choice, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 180);
        return () => clearTimeout(timer);
      }
    }

    // 4. Reaction Rush (Esports ~185ms reflex on Master)
    if (room.selectedGameId === 'reactionrush' && gs.phase === 'countdown' && !gs.reactionTimes?.[botUid]) {
      const delayUntilSignal = Math.max(0, gs.signalScheduledAt - Date.now());
      const botReactionMs = getCyberBotReactionDelay(botDifficulty);
      const timer = setTimeout(() => {
        activeTransport.dispatchAction({
          type: 'REACTION_TAP',
          roomId: room.roomId,
          playerUid: botUid,
          payload: { tapTimestamp: Date.now(), actingUid: botUid },
          timestamp: Date.now()
        });
      }, delayUntilSignal + botReactionMs);
      return () => clearTimeout(timer);
    }

    // 5. Number Blitz (Mental math scaled by Casual / Pro / Master)
    if (room.selectedGameId === 'numberblitz') {
      const botQIdx = gs.playerQuestionIndex?.[botUid] || 0;
      const q = gs.questions?.[botQIdx];
      if (q && (!gs.endTime || Date.now() < gs.endTime)) {
        const { chosenIndex, delayMs } = getCyberBotMathAnswer(q.correctIndex, botDifficulty);
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'BLITZ_ANSWER',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { chosenIndex, actingUid: botUid },
            timestamp: Date.now()
          });
        }, delayMs);
        return () => clearTimeout(timer);
      }
    }

    // 6. Memory Match (Skill-tiered recall + reaction speed)
    if (room.selectedGameId === 'memorymatch') {
      const { rememberChance, flipDelayMs } = getMemoryBotConfig(botDifficulty);

      gs.cards?.forEach((c: any, idx: number) => {
        const isFlippedByHuman = gs.playerFlips?.[profile.uid]?.includes(idx);
        const isFlippedByBot = gs.playerFlips?.[botUid]?.includes(idx);
        if ((isFlippedByHuman || isFlippedByBot || c.isMatched) && !cardMemoryRef.current.has(idx)) {
          if (c.isMatched || Math.random() < rememberChance) {
            cardMemoryRef.current.set(idx, c.pairId);
          }
        }
      });

      const flips = gs.playerFlips?.[botUid] || [];
      if (flips.length < 2) {
        let chosenCardIndex = -1;
        const unmatched = gs.cards
          ?.map((c: any, idx: number) => (!c.isMatched && !flips.includes(idx) ? idx : -1))
          .filter((idx: number) => idx !== -1);

        if (unmatched && unmatched.length > 0) {
          if (flips.length === 1) {
            const card1 = gs.cards[flips[0]];
            if (card1) {
              for (const [knownIdx, pairId] of cardMemoryRef.current.entries()) {
                if (knownIdx !== flips[0] && pairId === card1.pairId && !gs.cards[knownIdx]?.isMatched) {
                  chosenCardIndex = knownIdx;
                  break;
                }
              }
            }
          } else if (flips.length === 0) {
            const pairMap: Record<string, number[]> = {};
            for (const [knownIdx, pairId] of cardMemoryRef.current.entries()) {
              if (!gs.cards[knownIdx]?.isMatched) {
                if (!pairMap[pairId]) pairMap[pairId] = [];
                pairMap[pairId].push(knownIdx);
              }
            }
            for (const indices of Object.values(pairMap)) {
              if (indices.length >= 2) {
                chosenCardIndex = indices[0];
                break;
              }
            }
          }

          if (chosenCardIndex === -1) {
            const unvisited = unmatched.filter((idx: number) => !cardMemoryRef.current.has(idx));
            chosenCardIndex = unvisited.length > 0
              ? unvisited[Math.floor(Math.random() * unvisited.length)]
              : unmatched[Math.floor(Math.random() * unmatched.length)];
          }

          const timer = setTimeout(() => {
            activeTransport.dispatchAction({
              type: 'MEMORY_FLIP',
              roomId: room.roomId,
              playerUid: botUid,
              payload: { cardIndex: chosenCardIndex, actingUid: botUid },
              timestamp: Date.now()
            });
          }, flipDelayMs);
          return () => clearTimeout(timer);
        }
      }
    }

    // 7. Cyber Reversi (Alpha-Beta Minimax Strategy)
    if (room.selectedGameId === 'cyberreversi' && gs.currentTurn === botUid && !gs.isGameOver) {
      const move = getCyberBotReversiMove(gs.board, botUid, profile.uid, botDifficulty);
      if (move !== -1) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'REVERSI_MOVE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { cellIndex: move, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 580);
        return () => clearTimeout(timer);
      }
    }

    // 8. Naval Strike (Probability Heatmap + Axis Chase Torpedoes)
    if (room.selectedGameId === 'navalstrike' && gs.phase === 'combat' && gs.currentTurn === botUid && !gs.winnerUid) {
      const targetCell = getCyberBotNavalMove(
        gs.fleets?.[profile.uid] || [],
        gs.shots?.[botUid] || [],
        botDifficulty,
        gs.gridSize || 8
      );
      if (targetCell !== -1) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'NAVAL_FIRE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { cell: targetCell, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 780);
        return () => clearTimeout(timer);
      }
    }

    // 9. Neon Checkers (Multi-Jump Alpha-Beta Minimax)
    if (room.selectedGameId === 'neoncheckers' && gs.currentTurn === botUid && !gs.isGameOver) {
      const move = getCyberBotCheckersMove(gs, botUid, botDifficulty);
      if (move) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'CHECKERS_MOVE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { fromIdx: move.fromIdx, toIdx: move.toIdx, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 560);
        return () => clearTimeout(timer);
      }
    }

    // 10. Laser Boxes (Dots & Boxes AI)
    if (room.selectedGameId === 'laserboxes' && gs.currentTurn === botUid && !gs.isGameOver) {
      const edge = getCyberBotLaserBoxesMove(gs, botUid, botDifficulty);
      if (edge) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'BOXES_CLAIM_EDGE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { kind: edge.kind, index: edge.index, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 520);
        return () => clearTimeout(timer);
      }
    }

    // 11. Five in a Row (Gomoku 11x11 Pattern AI)
    if (room.selectedGameId === 'gomoku' && gs.currentTurn === botUid && !gs.isGameOver) {
      const cell = getCyberBotGomokuMove(gs, botUid, profile.uid, botDifficulty);
      if (cell !== -1) {
        const timer = setTimeout(() => {
          activeTransport.dispatchAction({
            type: 'GOMOKU_PLACE',
            roomId: room.roomId,
            playerUid: botUid,
            payload: { cellIndex: cell, actingUid: botUid },
            timestamp: Date.now()
          });
        }, 540);
        return () => clearTimeout(timer);
      }
    }

    // Real-time physics/reflex/Stumble games & Lucky Dice execute their synced AI loops inside their own view components
    // so animations never get cut off by duplicate timers.
  }, [room?.status, room?.gameState, room?.selectedGameId, room?.roomId, room?.players, botDifficulty]);

  // Dedicated timer for simultaneous Codebreaker Duel so human guesses never reset the bot clock
  useEffect(() => {
    if (
      !room ||
      room.status !== 'playing' ||
      room.selectedGameId !== 'codebreaker' ||
      !room.players['bot_rival'] ||
      !room.gameState
    ) {
      return;
    }
    const botUid = 'bot_rival';
    const gs = room.gameState;
    if (gs.phase !== 'cracking' || gs.exhausted?.[botUid] || gs.winnerUid) return;

    const botHist = gs.guesses?.[botUid] || [];
    const probeDelay =
      botHist.length === 0
        ? 2400
        : botDifficulty === 'master'
        ? 3600
        : botDifficulty === 'pro'
        ? 4600
        : 6000;

    const timer = setTimeout(() => {
      const nextGuess = getCyberBotCodebreakerGuess(botHist, botDifficulty, gs.codeLength || 4, 6);
      activeTransport.dispatchAction({
        type: 'CODEBREAKER_GUESS',
        roomId: room.roomId,
        playerUid: botUid,
        payload: { guessCode: nextGuess, actingUid: botUid },
        timestamp: Date.now()
      });
    }, probeDelay);
    return () => clearTimeout(timer);
  }, [
    room?.status,
    room?.selectedGameId,
    room?.roomId,
    room?.players,
    room?.gameState?.phase,
    room?.gameState?.guesses?.bot_rival?.length,
    room?.gameState?.exhausted?.bot_rival,
    room?.gameState?.winnerUid,
    botDifficulty
  ]);

  // Create Room Flow (Supports withBot for instant practice launch)
  const handleCreateRoom = async (gameId: string, maxRounds: number = 3, withBot: boolean = false) => {
    try {
      const playerSession = {
        uid: profile.uid,
        nickname: profile.nickname,
        avatarId: profile.avatarId,
        role: 'host' as const,
        isReady: true,
        isConnected: true,
        lastPing: Date.now(),
        clientVersion: '1.0.0',
        stats: profile.stats
      };

      const newRoomId = await activeTransport.createRoom(playerSession, gameId, maxRounds);
      const newUrl = `${window.location.pathname}?room=${newRoomId}`;
      window.history.pushState({ room: newRoomId }, '', newUrl);

      const isSoloGame = getGameMetadata(gameId)?.category === 'solo' || gameId === 'flappyspidey' || gameId === 'cyber2048' || gameId === 'cybersudoku';
      if (isSoloGame) {
        // Solo Arcade games start immediately with 0 waiting and no bot
        await activeTransport.startGame(newRoomId);
      } else if (withBot) {
        const botPlayer = {
          uid: 'bot_rival',
          nickname: 'CyberBot ⚡',
          avatarId: '🤖',
          role: 'guest' as const,
          isReady: true,
          isConnected: true,
          lastPing: Date.now(),
          clientVersion: '1.0.0',
          stats: { wins: 0, losses: 0, draws: 0 }
        };
        await activeTransport.joinRoom(newRoomId, botPlayer);
        await activeTransport.dispatchAction({
          type: 'SET_BOT_DIFFICULTY',
          roomId: newRoomId,
          playerUid: profile.uid,
          payload: { difficulty: botDifficulty },
          timestamp: Date.now()
        });
        const needsCountdown = ['tankduel', 'slapduel', 'knifemaster', 'pong', 'tapfrenzy', 'reactionrush', 'numberblitz', 'hexdrop', 'blockdash', 'tiledash'].includes(gameId);
        if (needsCountdown) {
          await activeTransport.dispatchAction({
            type: 'COUNTDOWN_START',
            roomId: newRoomId,
            playerUid: profile.uid,
            payload: {},
            timestamp: Date.now()
          });
          setShowCountdown(true);
        } else {
          await activeTransport.startGame(newRoomId);
        }
      }

      // Initialize room state cleanly via single managed snapshot without leaking duplicate listeners
      const snap = activeTransport.getRoomSnapshot?.(newRoomId);
      if (snap) {
        setRoom(snap);
      } else {
        let initialUnsub: (() => void) | null = null;
        initialUnsub = activeTransport.subscribe(newRoomId, (r) => {
          setRoom(r);
          if (initialUnsub) {
            initialUnsub();
            initialUnsub = null;
          }
        });
      }
    } catch (e) {
      console.error('Failed to create room:', e);
      addToast('warning', 'Room Error', 'Unable to initialize arena room.');
    }
  };

  // Join Room Flow with Automatic Code Normalization & Visual Reconnect Overlay
  const handleJoinRoom = async (roomId: string) => {
    const clean = roomId.trim().toUpperCase();
    const normalizedRoomId = clean.startsWith('DV-') ? clean : `DV-${clean}`;
    setJoiningRoomId(normalizedRoomId);
    setJoinError(null);

    try {
      const playerSession = {
        uid: profile.uid,
        nickname: profile.nickname,
        avatarId: profile.avatarId,
        role: 'guest' as const,
        isReady: false,
        isConnected: true,
        lastPing: Date.now(),
        clientVersion: '1.0.0',
        stats: profile.stats
      };

      const res = await activeTransport.joinRoom(normalizedRoomId, playerSession);
      if (res.success) {
        setJoiningRoomId(null);
        setJoinError(null);
        const newUrl = `${window.location.pathname}?room=${normalizedRoomId}`;
        window.history.pushState({ room: normalizedRoomId }, '', newUrl);

        const snap = activeTransport.getRoomSnapshot?.(normalizedRoomId);
        if (snap) {
          setRoom(snap);
        } else {
          let initialUnsub: (() => void) | null = null;
          initialUnsub = activeTransport.subscribe(normalizedRoomId, (r) => {
            setRoom(r);
            if (initialUnsub) {
              initialUnsub();
              initialUnsub = null;
            }
          });
        }
      } else {
        setJoinError(res.error || 'Could not reach host room.');
      }
    } catch (e: any) {
      console.error('Failed to join room:', e);
      setJoinError(e?.message || 'Connection error while joining room.');
    }
  };

  // Leave Room Flow
  const handleLeaveRoom = async () => {
    if (!room) return;
    soundService.playClick();
    await activeTransport.leaveRoom(room.roomId, profile.uid);
    setRoom(null);
    window.history.pushState({}, '', window.location.pathname);
  };

  // Ready Toggle
  const handleToggleReady = async () => {
    if (!room) return;
    await activeTransport.toggleReady(room.roomId, profile.uid);
  };

  // Start Game with Synchronized 3-2-1 Countdown
  const handleStartGame = async () => {
    if (!room) return;
    setShowCountdown(true);
    await activeTransport.dispatchAction({
      type: 'COUNTDOWN_START',
      roomId: room.roomId,
      playerUid: profile.uid,
      payload: {},
      timestamp: Date.now()
    });
  };

  const handleCountdownComplete = async () => {
    setShowCountdown(false);
    if (!room) return;
    if (room.hostUid === profile.uid) {
      await activeTransport.startGame(room.roomId);
    }
  };

  // Dispatch game action to authoritative engine
  const handleDispatchAction = useCallback(
    (actionType: string, payload: any, actingUid?: string) => {
      if (actionType === 'leave') {
        handleLeaveRoom();
        return;
      }
      if (!room) return;
      const effectiveUid = actingUid || payload?.actingUid || payload?.playerUid || profile.uid;
      const enrichedPayload =
        actionType === 'RPS_CHOOSE' && room.players['bot_rival'] && effectiveUid === profile.uid
          ? {
              ...payload,
              botFallbackChoice: getCyberBotRPSChoice(rpsHistoryRef.current, botDifficulty),
              actingUid: effectiveUid
            }
          : {
              ...payload,
              actingUid: effectiveUid
            };

      activeTransport.dispatchAction({
        type: actionType,
        roomId: room.roomId,
        playerUid: effectiveUid,
        payload: enrichedPayload,
        timestamp: Date.now(),
        expectedVersion: room.stateVersion
      });
    },
    [room?.roomId, room?.stateVersion, room?.players, profile.uid, botDifficulty]
  );

  const handleSetBotDifficulty = useCallback(
    (diff: BotDifficulty) => {
      setBotDifficulty(diff);
      if (roomRef.current) {
        activeTransport.dispatchAction({
          type: 'SET_BOT_DIFFICULTY',
          roomId: roomRef.current.roomId,
          playerUid: profile.uid,
          payload: { difficulty: diff },
          timestamp: Date.now()
        });
      }
    },
    [profile.uid]
  );

  const handleSendEmote = useCallback(
    (emoji: string) => {
      if (!roomRef.current) return;
      activeTransport.dispatchAction({
        type: 'SEND_EMOTE',
        roomId: roomRef.current.roomId,
        playerUid: profile.uid,
        payload: { emoji },
        timestamp: Date.now()
      });
    },
    [profile.uid]
  );

  // Rematch Vote
  const handleVoteRematch = async () => {
    if (!room) return;
    await activeTransport.voteRematch(room.roomId, profile.uid);
  };

  // Switch Game
  const handleSwitchGame = async (newGameId: string) => {
    if (!room) return;
    await activeTransport.switchGame(room.roomId, newGameId);
  };

  // Reset to Lobby
  const handleReturnToLobby = async () => {
    if (!room) return;
    await activeTransport.resetRoomToLobby(room.roomId);
  };

  // Update Match Configuration (Target Score & Bot Skill)
  const handleUpdateMatchConfig = async (maxRounds: number, difficulty?: string) => {
    if (!room) return;
    if (difficulty) {
      setBotDifficulty(difficulty as BotDifficulty);
    }
    await activeTransport.updateMatchConfig(room.roomId, maxRounds, difficulty);
  };

  // Test in second window (instant dual-player simulation)
  const handleOpenTestWindow = () => {
    if (!room) return;
    const testUrl = `${window.location.origin}${window.location.pathname}?room=${room.roomId}&simulate=1`;
    window.open(testUrl, '_blank', 'width=450,height=800');
  };

  // Add AI Practice Rival for single-screen testing
  const handleAddBotRival = async () => {
    if (!room) return;
    const botSession = {
      uid: 'bot_rival',
      nickname: 'CyberBot 🤖',
      avatarId: '🤖',
      role: 'guest' as const,
      isReady: true,
      isConnected: true,
      lastPing: Date.now(),
      clientVersion: '1.0.0',
      stats: { wins: 0, losses: 0, draws: 0 }
    };
    await activeTransport.joinRoom(room.roomId, botSession);
  };

  // Render appropriate game canvas
  const renderGameView = () => {
    if (!room || !room.gameState) return null;

    switch (room.selectedGameId) {
      case 'tictactoe':
        return (
          <TicTacToeView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'rps':
        return (
          <RPSView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'connectfour':
        return (
          <ConnectFourView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'reactionrush':
        return (
          <ReactionRushView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'pong':
        return (
          <PongView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'cyberreversi':
        return (
          <CyberReversiView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'codebreaker':
        return (
          <CodebreakerView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'navalstrike':
        return (
          <NavalStrikeView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'neoncheckers':
        return (
          <NeonCheckersView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'laserboxes':
        return (
          <LaserBoxesView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'gomoku':
        return (
          <GomokuView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'hexdrop':
        return (
          <HexDropView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'blockdash':
        return (
          <BlockDashView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'tiledash':
        return (
          <TileDashView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'memorymatch':
        return (
          <MemoryMatchView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'numberblitz':
        return (
          <NumberBlitzView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'tapfrenzy':
        return (
          <TapFrenzyView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'tankduel':
        return (
          <TankDuelView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'slapduel':
        return (
          <SlapDuelView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'knifemaster':
        return (
          <KnifeMasterView
            room={room}
            playerUid={profile.uid}
            botDifficulty={botDifficulty}
            onDispatchAction={handleDispatchAction}
          />
        );

      case 'flappyspidey':
        return (
          <FlappySpideyView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'cyber2048':
        return (
          <Cyber2048View
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'cybersudoku':
        return (
          <CyberSudokuView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      case 'luckydice':
        return (
          <LuckyDiceView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
      default:
        return (
          <TicTacToeView
            room={room}
            playerUid={profile.uid}
            onDispatchAction={handleDispatchAction}
          />
        );
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-primary)] text-slate-100 selection:bg-cyan-500 selection:text-slate-950">
      {/* Cinematic Intro Title Animation Screen */}
      {showIntro && (
        <IntroScreen onEnter={() => setShowIntro(false)} />
      )}

      {/* Header Bar (Shown on Home & Lobby; hidden in active gameplay so ArenaStage provides one clean slim Console HUD) */}
      {(!room || room.status === 'waiting' || room.status === 'ready') && (
        <Header
          room={room}
          playerUid={profile.uid}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onShowQR={() => setShowQRModal(true)}
          onOpenTestWindow={handleOpenTestWindow}
          onLeaveRoom={handleLeaveRoom}
          onOpenProfile={() => setShowProfileModal(true)}
          onShowIntro={() => setShowIntro(true)}
          onQuickJoinRoom={handleJoinRoom}
          playerAvatar={profile.avatarId}
          playerNickname={profile.nickname}
          playerWins={profile.stats.wins}
        />
      )}

      {/* Main Content Area */}
      <main
        className={`flex-1 flex flex-col items-center w-full ${
          room && room.status !== 'waiting' && room.status !== 'ready'
            ? 'p-2 sm:p-3 justify-start'
            : 'px-4 sm:px-6 lg:px-8 py-4 sm:py-6'
        }`}
      >
        {!room ? (
          // Landing & Home View
          <HomeView
            profile={profile}
            botDifficulty={botDifficulty}
            onSelectBotDifficulty={handleSetBotDifficulty}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onOpenProfile={() => setShowProfileModal(true)}
          />
        ) : room.status === 'waiting' || room.status === 'ready' ? (
          // Lobby View
          <LobbyView
            room={room}
            playerUid={profile.uid}
            connectionStatus={connectionStatus}
            onToggleReady={handleToggleReady}
            onStartGame={handleStartGame}
            onOpenGameSwitcher={() => setShowSwitcherModal(true)}
            onOpenQR={() => setShowQRModal(true)}
            onOpenTestWindow={handleOpenTestWindow}
            onAddBotRival={handleAddBotRival}
            onLeaveRoom={handleLeaveRoom}
            onUpdateMatchConfig={handleUpdateMatchConfig}
            botDifficulty={botDifficulty}
            onSelectBotDifficulty={handleSetBotDifficulty}
            onNotifyToast={addToast}
          />
        ) : (
          // Active Gameplay View with Full Arena Framing & Crash ErrorBoundary
          <ErrorBoundary onResetToHome={handleLeaveRoom}>
            <ArenaStage
              room={room}
              playerUid={profile.uid}
              playerStats={profile.stats}
              botDifficulty={botDifficulty}
              onSetBotDifficulty={handleSetBotDifficulty}
              onSendEmote={handleSendEmote}
              onShowQR={() => setShowQRModal(true)}
              onOpenTestWindow={handleOpenTestWindow}
              onLeaveRoom={handleLeaveRoom}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
            >
              {renderGameView()}
            </ArenaStage>
          </ErrorBoundary>
        )}
      </main>

      {/* Synchronized 3-2-1 Countdown Overlay */}
      {showCountdown && (
        <CountdownOverlay onComplete={handleCountdownComplete} />
      )}

      {/* Universal Rematch & Match Results Modal */}
      {room && !showSwitcherModal && (room.status === 'match_end' || room.status === 'round_end') && (
        <RematchModal
          room={room}
          playerUid={profile.uid}
          onVoteRematch={handleVoteRematch}
          onSwitchGame={() => setShowSwitcherModal(true)}
          onReturnToLobby={handleReturnToLobby}
        />
      )}

      {/* QR Code Scanner Modal */}
      {room && (
        <QRCodeModal
          roomId={room.roomId}
          isOpen={showQRModal}
          onClose={() => setShowQRModal(false)}
        />
      )}

      {/* Player Profile Modal */}
      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        profile={profile}
        onUpdateProfile={(updated) => setProfile(updated)}
      />

      {/* Game Switcher Modal */}
      {room && (
        <GameSwitcherModal
          isOpen={showSwitcherModal}
          onClose={() => setShowSwitcherModal(false)}
          currentGameId={room.selectedGameId}
          onSelectGame={handleSwitchGame}
        />
      )}

      {/* P2P Room Connecting / Retry Overlay */}
      {joiningRoomId && !room && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="glass-panel max-w-sm w-full p-6 rounded-3xl border border-cyan-500/40 text-center shadow-2xl">
            {!joinError ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center mx-auto mb-4">
                  <span className="w-6 h-6 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                </div>
                <h3 className="text-lg font-black font-['Outfit'] text-white">
                  Connecting to {joiningRoomId}...
                </h3>
                <p className="text-xs text-slate-400 mt-2 font-mono">
                  Linking P2P across devices. Make sure your friend has DuelVerse open!
                </p>
              </>
            ) : (
              <>
                <div className="text-3xl mb-3">📡</div>
                <h3 className="text-lg font-black font-['Outfit'] text-rose-400">
                  Could Not Reach {joiningRoomId}
                </h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">{joinError}</p>
                <div className="flex gap-2 mt-5">
                  <button
                    onClick={() => {
                      setJoiningRoomId(null);
                      setJoinError(null);
                      window.history.pushState({}, '', window.location.pathname);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                  >
                    Home
                  </button>
                  <button
                    onClick={() => handleJoinRoom(joiningRoomId)}
                    className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-xs font-black text-slate-950"
                  >
                    Retry Connect
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Instant Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
