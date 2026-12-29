import React, { useMemo, useState } from 'react';
import { Volume2, VolumeX, Bot, ArrowLeft, QrCode, Copy, Check, ExternalLink } from 'lucide-react';
import type { AuthoritativeRoomState } from '../types/room';
import type { BotDifficulty } from '../engine/cyberBotAi';
import { getCyberBotSpeech } from '../engine/cyberBotAi';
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

  // Stabilized Bot commentary
  const speechEvent = p2Score > p1Score ? 'win_round' : p1Score > p2Score ? 'lose_round' : 'turn';
  const botSpeech = useMemo(
    () => getCyberBotSpeech(room.selectedGameId, speechEvent, p2Score > p1Score),
    [room.selectedGameId, speechEvent, room.currentRound, p1Score, p2Score, botDifficulty]
  );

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
    setTimeout(() => setActiveTaunt(null), 1800);
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center gap-2.5 px-1 sm:px-3">
      {/* =================================================================== */}
      {/* SINGLE UNIFIED CONSOLE ARENA HUD BAR (No Stacked Bars!)             */}
      {/* =================================================================== */}
      <div className="w-full console-bezel rounded-2xl px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2">
        {/* Left: Exit + Room Code / Solo Tag */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => {
              soundService.playClick();
              onLeaveRoom();
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-600/35 hover:bg-violet-600/60 border border-violet-400/50 text-white font-['Outfit'] font-black text-xs active:scale-95 transition cursor-pointer"
            title="Exit to Arcade Library"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-violet-200 stroke-[3]" />
            <span>Exit</span>
          </button>

          {!isSolo && !isBotPlaying && (
            <button
              onClick={handleCopyCode}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-[11px] font-mono font-bold text-cyan-300 transition cursor-pointer"
              title="Copy room invite code"
            >
              <span>{room.roomId}</span>
              {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
            </button>
          )}
        </div>

        {/* Center: Clean LED Versus Scoreboard OR Solo Title */}
        {isSolo ? (
          <div className="flex items-center gap-2 px-4 py-1 rounded-xl led-well border border-violet-500/30">
            <span className="text-xs">🕹️</span>
            <span className="font-['Outfit'] font-black text-sm text-white tracking-wide">{game.title}</span>
            <span className="text-[10px] font-mono font-bold text-violet-300 px-1.5 py-0.5 rounded bg-violet-500/20">SOLO</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-4 py-1 rounded-xl led-well border border-white/10">
            {/* P1 */}
            <div className="flex items-center gap-1.5">
              <span className="text-base sm:text-lg leading-none">{p1?.avatarId || '👤'}</span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-amber-300 max-w-[85px] truncate">
                {p1?.uid === playerUid ? 'YOU' : p1?.nickname || 'P1'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-['Outfit'] font-black text-base sm:text-lg leading-none tabular-nums">
                {p1Score}
              </span>
            </div>

            {/* Center Round */}
            <div className="flex flex-col items-center px-1 sm:px-2">
              <span className="text-[9px] font-mono font-black text-violet-300 tracking-wider uppercase leading-none">
                R{room.currentRound}/{room.maxRounds}
              </span>
              <span className="hidden sm:block text-[10px] font-['Outfit'] font-bold text-slate-400 truncate max-w-[115px] mt-0.5">
                {game.title}
              </span>
            </div>

            {/* P2 */}
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-['Outfit'] font-black text-base sm:text-lg leading-none tabular-nums">
                {p2Score}
              </span>
              <span className="hidden md:inline text-xs font-['Outfit'] font-black text-cyan-300 max-w-[85px] truncate">
                {p2?.uid === playerUid ? 'YOU' : p2?.nickname || 'CyberBot'}
              </span>
              <span className="text-base sm:text-lg leading-none">{p2?.avatarId || '🤖'}</span>
            </div>
          </div>
        )}

        {/* Right: Quick Controls (Bot Skill, QR/2P Test, Sound) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isSolo && isBotPlaying && (
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-950 border border-cyan-500/30">
              {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  onClick={() => {
                    soundService.playClick();
                    onSetBotDifficulty(diff);
                  }}
                  title={`Bot AI: ${diff}`}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-black uppercase transition cursor-pointer ${
                    botDifficulty === diff
                      ? diff === 'master'
                        ? 'bg-rose-500 text-white shadow'
                        : diff === 'pro'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'bg-emerald-400 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{diff[0]}</span>
                  <span className="hidden sm:inline">{diff}</span>
                </button>
              ))}
            </div>
          )}

          {!isSolo && !isBotPlaying && onShowQR && (
            <button
              onClick={onShowQR}
              className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition cursor-pointer"
              title="Room QR Invite"
            >
              <QrCode className="w-4 h-4" />
            </button>
          )}

          {!isSolo && !isBotPlaying && onOpenTestWindow && (
            <button
              onClick={onOpenTestWindow}
              className="hidden md:flex w-8 h-8 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400 text-cyan-300 items-center justify-center transition cursor-pointer"
              title="Dual Window 2P Test"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onToggleMute}
            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              isMuted
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:text-white'
            }`}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Incoming Reaction Banner */}
      {incomingOppEmote && (
        <div className="px-4 py-1 rounded-full bg-cyan-950/90 border border-cyan-400/60 text-cyan-200 text-xs font-mono font-bold shadow-lg animate-bounce">
          {p2?.uid === playerUid ? p1?.nickname : p2?.nickname}: <span className="text-base ml-1">{incomingOppEmote}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* FULL-FOCUS CENTERED GAME STAGE (Zero Cramped Sidebars!)            */}
      {/* =================================================================== */}
      <div className="w-full flex flex-col items-center justify-center">
        {children}
      </div>

      {/* =================================================================== */}
      {/* COMPACT BOTTOM CONSOLE TRAY (Reactions + Live Bot Feed)             */}
      {/* =================================================================== */}
      {!isSolo && (
        <div className="w-full max-w-2xl console-bezel rounded-2xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Bot Speech or Match Info */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Bot className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="text-[11px] font-mono text-slate-300 italic truncate">
              {isBotPlaying ? `"${botSpeech.text}"` : `Live 60Hz P2P Match • ${game.title}`}
            </span>
          </div>

          {/* Quick Emotes */}
          <div className="flex items-center gap-1 shrink-0">
            {activeTaunt && (
              <span className="text-[10px] font-mono font-bold text-amber-300 mr-1 animate-pulse">
                Sent {activeTaunt}
              </span>
            )}
            {['🔥', '😎', '⚡', '👏', '💥'].map((emoji) => (
              <button
                key={emoji}
                onClick={() => handleSendEmote(emoji)}
                className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 flex items-center justify-center text-sm hover:scale-110 active:scale-95 transition cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
