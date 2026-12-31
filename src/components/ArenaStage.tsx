import React, { useEffect, useState } from 'react';
import {
  Volume2,
  VolumeX,
  ArrowLeft,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Maximize2,
  Minimize2,
  SmilePlus
} from 'lucide-react';
import type { AuthoritativeRoomState } from '../types/room';
import type { BotDifficulty } from '../engine/cyberBotAi';
import { getGameMetadata } from '../config/games';
import type { LocalPlayerProfile } from '../services/player';
import { soundService } from '../services/sound';

interface ArenaStageProps {
  room: AuthoritativeRoomState;
  playerUid: string;
  playerStats?: LocalPlayerProfile['stats'];
  botDifficulty: BotDifficulty;
  onSetBotDifficulty: (diff: BotDifficulty) => void;
  onSendEmote?: (emoji: string) => void;
  onShowQR?: () => void;
  onOpenTestWindow?: () => void;
  onLeaveRoom: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  children: React.ReactNode;
}

const BOT_LABELS: Record<BotDifficulty, string> = {
  casual: 'Easy',
  pro: 'Normal',
  master: 'Hard'
};

const FULL_BLEED_IDS = new Set(['hexdrop', 'blockdash', 'tiledash', 'flappyspidey']);

// Unique atmospheric background world per game
const WORLD_THEMES: Record<string, string> = {
  cyberreversi: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(245, 158, 11, 0.25), rgba(10, 14, 24, 0.97) 74%)',
  codebreaker: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(139, 92, 246, 0.28), rgba(10, 9, 24, 0.97) 74%)',
  navalstrike: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(6, 182, 212, 0.28), rgba(4, 15, 28, 0.97) 74%)',
  neoncheckers: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(245, 158, 11, 0.24), rgba(14, 10, 24, 0.97) 74%)',
  laserboxes: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(6, 182, 212, 0.25), rgba(8, 12, 24, 0.97) 74%)',
  gomoku: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(245, 158, 11, 0.24), rgba(10, 14, 26, 0.97) 74%)',
  hexdrop: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(168, 85, 247, 0.28), rgba(15, 10, 30, 0.97) 74%)',
  blockdash: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(6, 182, 212, 0.28), rgba(15, 14, 34, 0.97) 74%)',
  tiledash: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(16, 185, 129, 0.26), rgba(14, 12, 32, 0.97) 74%)',
  tankduel: 'radial-gradient(ellipse 90% 65% at 50% 45%, rgba(180, 83, 9, 0.28), rgba(28, 18, 10, 0.96) 72%)',
  knifemaster: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(153, 27, 27, 0.28), rgba(20, 10, 12, 0.97) 74%)',
  slapduel: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(217, 119, 6, 0.26), rgba(20, 12, 24, 0.97) 72%)',
  luckydice: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(5, 150, 105, 0.28), rgba(3, 22, 16, 0.97) 74%)',
  pong: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(14, 165, 233, 0.28), rgba(4, 14, 24, 0.97) 72%)',
  flappyspidey: 'radial-gradient(ellipse 90% 65% at 50% 40%, rgba(249, 115, 22, 0.28), rgba(23, 14, 42, 0.97) 72%)',
  connectfour: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(37, 99, 235, 0.28), rgba(7, 14, 34, 0.97) 74%)',
  tapfrenzy: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(234, 179, 8, 0.24), rgba(20, 12, 24, 0.97) 74%)',
  reactionrush: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(16, 185, 129, 0.24), rgba(6, 18, 18, 0.97) 74%)',
  rps: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(168, 85, 247, 0.28), rgba(16, 9, 28, 0.97) 74%)',
  memorymatch: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(139, 92, 246, 0.26), rgba(12, 10, 28, 0.97) 74%)',
  numberblitz: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(6, 182, 212, 0.26), rgba(6, 18, 28, 0.97) 74%)',
  tictactoe: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(236, 72, 153, 0.22), rgba(16, 10, 28, 0.97) 74%)',
  cyber2048: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(124, 58, 237, 0.25), rgba(12, 10, 26, 0.97) 74%)',
  cybersudoku: 'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(14, 165, 233, 0.22), rgba(7, 16, 30, 0.97) 74%)'
};

export const ArenaStage: React.FC<ArenaStageProps> = ({
  room,
  playerUid,
  botDifficulty,
  onSetBotDifficulty,
  onSendEmote,
  onShowQR,
  onOpenTestWindow,
  onLeaveRoom,
  isMuted,
  onToggleMute,
  children
}) => {
  const players = Object.values(room.players);
  const p1 = players[0];
  const p2 = players[1];

  const isBotPlaying = Boolean(room.players['bot_rival'] || p2?.uid === 'bot_rival');
  const game = getGameMetadata(room.selectedGameId);
  const isFullBleed = FULL_BLEED_IDS.has(game.id);
  const isSolo =
    game.category === 'solo' ||
    game.id === 'flappyspidey' ||
    game.id === 'cyber2048' ||
    game.id === 'cybersudoku';

  const p1Score = p1 ? room.scores[p1.uid] || 0 : 0;
  const p2Score = p2 ? room.scores[p2.uid] || 0 : 0;

  const [activeTaunt, setActiveTaunt] = useState<string | null>(null);
  const [showEmotesMenu, setShowEmotesMenu] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    soundService.playClick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const incomingOppEmote =
    room.lastEmote &&
    room.lastEmote.uid !== playerUid &&
    Date.now() - room.lastEmote.timestamp < 3200
      ? room.lastEmote.emoji
      : null;

  const handleCopyCode = () => {
    soundService.playClick();
    navigator.clipboard.writeText(room.roomId);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSendEmote = (emoji: string) => {
    soundService.playClick();
    setActiveTaunt(emoji);
    setShowEmotesMenu(false);
    onSendEmote?.(emoji);
    setTimeout(() => setActiveTaunt(null), 1600);
  };

  const cycleDifficulty = () => {
    soundService.playClick();
    const order: BotDifficulty[] = ['casual', 'pro', 'master'];
    const next = order[(order.indexOf(botDifficulty) + 1) % order.length];
    onSetBotDifficulty(next);
  };

  const worldBg = WORLD_THEMES[game.id] || WORLD_THEMES.tankduel;

  return (
    <div
      className={`fixed inset-0 z-30 w-screen h-[100dvh] flex flex-col items-center ${
        isFullBleed
          ? 'overflow-hidden p-0'
          : 'overflow-y-auto overflow-x-hidden px-1 sm:px-4 pt-12 sm:pt-14 pb-2'
      }`}
      style={{ background: worldBg }}
    >
      {/* FLOATING SINGLE-ROW HUD (Leaves 100% of screen free on Full-Bleed worlds & Portrait Mobile!) */}
      <div className="fixed top-0 inset-x-0 z-40 px-2 sm:px-4 pt-1.5 sm:pt-2.5 flex items-center justify-between gap-1.5 pointer-events-none">
        {/* Left: Minimal Exit + Room Code */}
        <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onLeaveRoom();
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-white font-['Outfit'] font-bold text-xs active:scale-95 transition cursor-pointer shadow-lg"
            title="Exit to Games"
          >
            <ArrowLeft className="w-3.5 h-3.5 stroke-[2.8]" />
            <span className="hidden min-[420px]:inline">Exit</span>
          </button>

          {!isSolo && !isBotPlaying && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-cyan-400/35 hover:border-cyan-300 text-[11px] font-mono font-bold text-cyan-200 transition cursor-pointer shadow-lg"
              title="Copy room code"
            >
              <span>{room.roomId}</span>
              {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-300" />}
            </button>
          )}
        </div>

        {/* Center: Floating Esports VS Scoreboard Pill */}
        {isSolo ? (
          <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 shadow-lg pointer-events-auto">
            <span className="font-['Outfit'] font-black text-xs sm:text-sm text-white tracking-wide">
              {game.title}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-4 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 shadow-xl shrink-0 pointer-events-auto">
            <div className="flex items-center gap-1">
              <span className="text-sm sm:text-lg leading-none">{p1?.avatarId || '👤'}</span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-amber-300 max-w-[85px] truncate">
                {p1?.uid === playerUid ? 'YOU' : p1?.nickname || 'P1'}
              </span>
              <span className="min-w-[22px] text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-['Outfit'] font-black text-xs sm:text-sm leading-tight tabular-nums shadow">
                {p1Score}
              </span>
            </div>

            <span className="text-[10px] sm:text-[11px] font-['Outfit'] font-black text-white/80 tracking-wider px-0.5">
              R{room.currentRound}/{room.maxRounds}
            </span>

            <div className="flex items-center gap-1">
              <span className="min-w-[22px] text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-xs sm:text-sm leading-tight tabular-nums shadow">
                {p2Score}
              </span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-cyan-300 max-w-[85px] truncate">
                {p2?.uid === playerUid ? 'YOU' : isBotPlaying ? 'BOT' : p2?.nickname || 'P2'}
              </span>
              <span className="text-sm sm:text-lg leading-none">{p2?.avatarId || '🤖'}</span>
            </div>
          </div>
        )}

        {/* Right: Single-Row Compact Skill + Reactions + Fullscreen + Mute */}
        <div className="flex items-center gap-1 shrink-0 pointer-events-auto relative">
          {!isSolo && isBotPlaying && (
            <>
              {/* Desktop 3-pill selector */}
              <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 shadow-lg">
                {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      soundService.playClick();
                      onSetBotDifficulty(diff);
                    }}
                    className={`px-2 py-1 rounded-full text-[10px] font-['Outfit'] font-black transition cursor-pointer ${
                      botDifficulty === diff
                        ? diff === 'master'
                          ? 'bg-rose-500 text-white shadow'
                          : diff === 'pro'
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-emerald-400 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {BOT_LABELS[diff]}
                  </button>
                ))}
              </div>

              {/* Mobile single compact tap-to-cycle badge (saves full second header row!) */}
              <button
                type="button"
                onClick={cycleDifficulty}
                className={`sm:hidden px-2 py-1 rounded-full text-[10px] font-['Outfit'] font-black border shadow cursor-pointer ${
                  botDifficulty === 'master'
                    ? 'bg-rose-500 border-rose-300 text-white'
                    : botDifficulty === 'pro'
                    ? 'bg-amber-400 border-yellow-200 text-slate-950'
                    : 'bg-emerald-400 border-emerald-200 text-slate-950'
                }`}
                title="Tap to change Bot skill"
              >
                {BOT_LABELS[botDifficulty]}
              </button>
            </>
          )}

          {!isSolo && !isBotPlaying && onShowQR && (
            <button
              type="button"
              onClick={onShowQR}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/60 border border-white/15 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition cursor-pointer shadow-lg"
              title="Show QR Code"
            >
              <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          )}

          {!isSolo && !isBotPlaying && onOpenTestWindow && (
            <button
              type="button"
              onClick={onOpenTestWindow}
              className="hidden md:flex w-8 h-8 rounded-full bg-black/60 border border-white/15 hover:border-cyan-400 text-cyan-300 items-center justify-center transition cursor-pointer shadow-lg"
              title="Open 2nd Test Window"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          {!isSolo && (
            <button
              type="button"
              onClick={() => setShowEmotesMenu((p) => !p)}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-amber-300 hover:bg-black/80 flex items-center justify-center transition cursor-pointer shadow-lg"
              title="Send Reaction"
            >
              {activeTaunt ? <span className="text-sm">{activeTaunt}</span> : <SmilePlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white hover:bg-black/80 flex items-center justify-center transition cursor-pointer shadow-lg"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer shadow-lg ${
              isMuted
                ? 'bg-rose-500/80 border-rose-300 text-white'
                : 'bg-black/60 border-white/15 text-white hover:bg-black/80'
            }`}
            title={isMuted ? 'Turn Sound On' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>

          {showEmotesMenu && !isSolo && (
            <div className="absolute right-0 top-10 flex items-center gap-1 p-1.5 rounded-2xl bg-black/85 backdrop-blur-md border border-white/15 shadow-2xl">
              {['🔥', '😎', '👍', '😂', '💥'].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleSendEmote(emoji)}
                  className="w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center text-base active:scale-90 transition cursor-pointer"
                  aria-label={`Send ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Incoming Reaction Pop */}
      {incomingOppEmote && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full bg-black/80 border border-cyan-400/70 text-white text-sm font-black shadow-2xl animate-bounce pointer-events-none">
          {p2?.uid === playerUid ? p1?.nickname : isBotPlaying ? 'BOT' : p2?.nickname}{' '}
          <span className="text-lg ml-1">{incomingOppEmote}</span>
        </div>
      )}

      {/* GAME STAGE: 100% Full-Bleed for 3D / Spidey OR Clean Full-Height Viewport for Boards */}
      {isFullBleed ? (
        <div className="w-full h-full relative">{children}</div>
      ) : (
        <div className="w-full max-w-[1400px] flex-1 min-h-0 flex flex-col items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
};
