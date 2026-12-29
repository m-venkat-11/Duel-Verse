import React, { useState } from 'react';
import { Volume2, VolumeX, ArrowLeft, QrCode, Copy, Check, ExternalLink } from 'lucide-react';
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
  const isSolo =
    game.category === 'solo' ||
    game.id === 'flappyspidey' ||
    game.id === 'cyber2048' ||
    game.id === 'cybersudoku';

  const p1Score = p1 ? room.scores[p1.uid] || 0 : 0;
  const p2Score = p2 ? room.scores[p2.uid] || 0 : 0;

  const [activeTaunt, setActiveTaunt] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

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
    onSendEmote?.(emoji);
    setTimeout(() => setActiveTaunt(null), 1600);
  };

  return (
    <div className="w-full max-w-[1380px] mx-auto min-h-[calc(100dvh-1.25rem)] flex flex-col items-center justify-between gap-2.5 px-1 sm:px-2">
      {/* PAPERGAMES-INSPIRED SYMMETRICAL TOP HUD BAR (Zero overlap down to 320px) */}
      <div className="w-full console-bezel rounded-2xl px-3 sm:px-4 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 shrink-0">
        {/* Left: Back Button + Optional Room Code */}
        <div className="flex items-center gap-2 shrink-0 order-1">
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onLeaveRoom();
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-['Outfit'] font-bold text-xs active:scale-95 transition cursor-pointer"
            title="Back to Games"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-300 stroke-[2.5]" />
            <span className="hidden min-[400px]:inline sm:inline">Games</span>
          </button>

          {!isSolo && !isBotPlaying && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-[11px] font-mono font-bold text-cyan-300 transition cursor-pointer"
              title="Copy room code"
            >
              <span>{room.roomId}</span>
              {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
            </button>
          )}
        </div>

        {/* Center: Clean Matchup Scoreboard OR Solo Title */}
        {isSolo ? (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl led-well border border-violet-500/30 order-2">
            <span className="font-['Outfit'] font-black text-xs sm:text-sm text-white">{game.title}</span>
            <span className="text-[10px] font-bold text-violet-300 px-2 py-0.5 rounded-full bg-violet-500/20">
              Solo
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-4 py-1.5 rounded-xl led-well border border-white/10 order-2 shrink-0">
            {/* Player 1 */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="text-base sm:text-lg leading-none">{p1?.avatarId || '👤'}</span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-amber-300 max-w-[85px] truncate">
                {p1?.uid === playerUid ? 'You' : p1?.nickname || 'Player 1'}
              </span>
              <span className="min-w-[24px] sm:min-w-[28px] text-center px-1.5 sm:px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-['Outfit'] font-black text-sm sm:text-base leading-none tabular-nums">
                {p1Score}
              </span>
            </div>

            {/* Center Round Info */}
            <div className="flex flex-col items-center px-1 sm:px-2 text-center shrink-0">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-200 leading-none">
                R{room.currentRound}/{room.maxRounds}
              </span>
              <span className="hidden sm:block text-[10px] font-semibold text-slate-400 truncate max-w-[120px] mt-0.5">
                {game.title}
              </span>
            </div>

            {/* Player 2 */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="min-w-[24px] sm:min-w-[28px] text-center px-1.5 sm:px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-['Outfit'] font-black text-sm sm:text-base leading-none tabular-nums">
                {p2Score}
              </span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-cyan-300 max-w-[85px] truncate">
                {p2?.uid === playerUid ? 'You' : isBotPlaying ? 'Computer' : p2?.nickname || 'Friend'}
              </span>
              <span className="text-base sm:text-lg leading-none">{p2?.avatarId || '🤖'}</span>
            </div>
          </div>
        )}

        {/* Right: Desktop Bot Difficulty Pills, QR, Sound */}
        <div className="flex items-center gap-1.5 shrink-0 order-3">
          {!isSolo && isBotPlaying && (
            <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
              {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    onSetBotDifficulty(diff);
                  }}
                  title={`Computer Skill: ${BOT_LABELS[diff]}`}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    botDifficulty === diff
                      ? diff === 'master'
                        ? 'bg-rose-500 text-white'
                        : diff === 'pro'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-emerald-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {BOT_LABELS[diff]}
                </button>
              ))}
            </div>
          )}

          {!isSolo && !isBotPlaying && onShowQR && (
            <button
              type="button"
              onClick={onShowQR}
              className="w-8 h-8 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition cursor-pointer"
              title="Show QR Code"
            >
              <QrCode className="w-4 h-4" />
            </button>
          )}

          {!isSolo && !isBotPlaying && onOpenTestWindow && (
            <button
              type="button"
              onClick={onOpenTestWindow}
              className="hidden md:flex w-8 h-8 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-cyan-300 items-center justify-center transition cursor-pointer"
              title="Open 2nd Test Window"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              isMuted
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                : 'bg-slate-900 border-white/10 text-slate-200 hover:border-white/30'
            }`}
            title={isMuted ? 'Turn Sound On' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile-only clean second row for Computer skill (prevents overlap at 390px) */}
        {!isSolo && isBotPlaying && (
          <div className="flex sm:hidden w-full order-4 items-center justify-center gap-2 pt-1.5 border-t border-white/[0.06]">
            <span className="text-[11px] font-semibold text-slate-400">Computer:</span>
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-950 border border-white/10">
              {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    onSetBotDifficulty(diff);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    botDifficulty === diff
                      ? diff === 'master'
                        ? 'bg-rose-500 text-white'
                        : diff === 'pro'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-emerald-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {BOT_LABELS[diff]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Incoming Reaction Banner */}
      {incomingOppEmote && (
        <div className="px-4 py-1.5 rounded-full bg-cyan-950/90 border border-cyan-400/60 text-cyan-200 text-xs font-bold shadow-lg animate-bounce shrink-0">
          {p2?.uid === playerUid ? p1?.nickname : isBotPlaying ? 'Computer' : p2?.nickname}:{' '}
          <span className="text-base ml-1">{incomingOppEmote}</span>
        </div>
      )}

      {/* CENTERED, FULL-FOCUS GAME STAGE (Commands full laptop viewport!) */}
      <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0">
        {children}
      </div>

      {/* COMPACT BOTTOM BAR (Tip + Reactions) */}
      <div className="w-full max-w-5xl console-bezel rounded-2xl px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
        <p className="text-xs text-slate-300 font-medium flex-1 min-w-[200px] leading-snug">
          <span className="font-bold text-amber-300">How to play: </span>
          {game.howToPlay}
        </p>

        {!isSolo && (
          <div className="flex items-center gap-1.5 shrink-0">
            {activeTaunt && (
              <span className="text-[11px] font-bold text-amber-300 mr-1 animate-pulse">
                Sent!
              </span>
            )}
            {['🔥', '😎', '👍', '😂', '💥'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSendEmote(emoji)}
                className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 flex items-center justify-center text-sm hover:scale-110 active:scale-95 transition cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
