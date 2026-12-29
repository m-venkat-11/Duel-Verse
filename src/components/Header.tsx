import React, { useState } from 'react';
import { Volume2, VolumeX, QrCode, Copy, Check, ExternalLink, ArrowLeft } from 'lucide-react';
import { soundService } from '../services/sound';
import type { AuthoritativeRoomState } from '../types/room';

interface HeaderProps {
  room: AuthoritativeRoomState | null;
  playerUid: string;
  isMuted: boolean;
  onToggleMute: () => void;
  onShowQR: () => void;
  onOpenTestWindow: () => void;
  onLeaveRoom: () => void;
  onOpenProfile: () => void;
  onShowIntro?: () => void;
  onQuickJoinRoom?: (roomId: string) => void;
  playerAvatar: string;
  playerNickname: string;
  playerWins?: number;
}

export const Header: React.FC<HeaderProps> = ({
  room,
  playerUid,
  isMuted,
  onToggleMute,
  onShowQR,
  onOpenTestWindow,
  onLeaveRoom,
  onOpenProfile,
  onShowIntro,
  playerAvatar,
  playerNickname
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!room) return;
    soundService.playClick();
    navigator.clipboard.writeText(room.roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const opponent = room ? Object.values(room.players).find((p) => p.uid !== playerUid) : null;

  return (
    <header className="safe-top w-full border-b border-white/10 bg-[#070b17]/95 backdrop-blur-xl sticky top-0 z-40 px-3 sm:px-6 py-2.5 shadow-md">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
        {/* Left: Back button (when inside Lobby) or Clean Logo */}
        {room ? (
          <button
            onClick={() => {
              soundService.playClick();
              onLeaveRoom();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-['Outfit'] font-bold text-xs sm:text-sm transition active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Games</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onShowIntro?.();
            }}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-cyan-400/50 shadow bg-slate-950 shrink-0">
              <img src="/assets/duelverse_logo.jpg" alt="DuelVerse" className="w-full h-full object-cover" />
            </div>
            <span className="font-black text-xl tracking-tight text-white font-['Outfit'] group-hover:text-cyan-300 transition-colors">
              DUEL<span className="text-cyan-400">VERSE</span>
            </span>
          </button>
        )}

        {/* Center (Only inside Lobby): Room Code + Player Status */}
        {room && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-white hover:border-cyan-400 transition text-xs font-mono font-bold"
              title="Copy room code"
            >
              <span className="text-cyan-300">{room.roomId}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            <span className="hidden sm:inline text-xs font-medium text-slate-300">
              {opponent ? '2 / 2 Players Ready' : '1 / 2 Waiting'}
            </span>
          </div>
        )}

        {/* Right: Sound + Room Tools + Profile */}
        <div className="flex items-center gap-2 shrink-0">
          {room && (
            <>
              <button
                onClick={onOpenTestWindow}
                className="hidden lg:flex px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-xs font-medium text-cyan-300 items-center gap-1.5 transition"
                title="Open 2nd window to test 2 players"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>2P Test</span>
              </button>
              <button
                onClick={onShowQR}
                className="w-9 h-9 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition"
                title="Show QR Code"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            onClick={onToggleMute}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
              isMuted
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-400'
                : 'bg-slate-900 border-white/10 text-slate-200 hover:border-white/30'
            }`}
            title={isMuted ? 'Turn Sound On' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/15 hover:border-cyan-400 transition"
            title="Change Name & Avatar"
          >
            <span className="text-lg leading-none">{playerAvatar}</span>
            <span className="hidden sm:inline text-xs font-bold text-white font-['Outfit'] max-w-[100px] truncate">
              {playerNickname}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
