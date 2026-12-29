import React, { useState } from 'react';
import {
  Copy,
  Check,
  Play,
  QrCode,
  Share2,
  Grid,
  Bot,
  LogOut,
  Minus,
  Plus,
  ExternalLink
} from 'lucide-react';
import { getGameMetadata } from '../config/games';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';
import type { AuthoritativeRoomState } from '../types/room';
import type { TransportConnectionStatus } from '../services/transport/types';

interface LobbyViewProps {
  room: AuthoritativeRoomState;
  playerUid: string;
  connectionStatus?: TransportConnectionStatus;
  onToggleReady: () => void;
  onStartGame: () => void;
  onOpenQR: () => void;
  onOpenGameSwitcher: () => void;
  onLeaveRoom: () => void;
  onOpenTestWindow?: () => void;
  onAddBotRival?: () => void;
  onUpdateMatchConfig?: (maxRounds: number, difficulty?: string) => void;
  botDifficulty?: 'casual' | 'pro' | 'master';
  onSelectBotDifficulty?: (diff: 'casual' | 'pro' | 'master') => void;
  onNotifyToast?: (type: 'success' | 'info' | 'warning', title: string, msg?: string) => void;
}

const BOT_LEVEL_LABELS: Record<'casual' | 'pro' | 'master', string> = {
  casual: 'Easy',
  pro: 'Normal',
  master: 'Hard'
};

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  playerUid,
  connectionStatus,
  onToggleReady,
  onStartGame,
  onOpenQR,
  onOpenGameSwitcher,
  onLeaveRoom,
  onOpenTestWindow,
  onAddBotRival,
  onUpdateMatchConfig,
  botDifficulty,
  onSelectBotDifficulty,
  onNotifyToast
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const game = getGameMetadata(room.selectedGameId);
  const isHost = room.hostUid === playerUid;
  const players = Object.values(room.players);
  const p1 = players[0];
  const p2 = players[1];

  const mySession = room.players[playerUid];
  const isMyReady = Boolean(mySession?.isReady);
  const hasBotRival = Boolean(room.players['bot_rival'] || p2?.uid.includes('bot'));
  const bothReady = players.length >= 2 && players.every((p) => p.isReady && p.isConnected);

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.roomId}`
      : '';

  const handleWhatsAppShare = () => {
    soundService.playClick();
    const text = `Play ${game.title} with me on DuelVerse!\nRoom Code: ${room.roomId}\nTap to join: ${joinUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleCopyLink = () => {
    soundService.playClick();
    navigator.clipboard.writeText(joinUrl);
    setCopiedLink(true);
    onNotifyToast?.('success', 'Link Copied', 'Send it to your friend to join.');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    soundService.playClick();
    navigator.clipboard.writeText(room.roomId);
    setCopiedCode(true);
    onNotifyToast?.('success', 'Code Copied', `Room code: ${room.roomId}`);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleNativeShare = async () => {
    soundService.playClick();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Play ${game.title} on DuelVerse`,
          text: `Join room ${room.roomId} to play ${game.title}!`,
          url: joinUrl
        });
      } catch {
        // User cancelled
      }
    } else {
      handleCopyLink();
    }
  };

  const connectionLabel =
    connectionStatus === 'connected_p2p'
      ? 'Friend Connected'
      : connectionStatus === 'reconnecting'
      ? 'Reconnecting...'
      : hasBotRival
      ? 'Ready vs Computer'
      : 'Waiting for friend';

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 flex flex-col gap-4">
      {/* STEP 1: ROOM CODE & INVITE */}
      <section className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                connectionStatus === 'connected_p2p' || hasBotRival
                  ? 'bg-emerald-400'
                  : connectionStatus === 'reconnecting'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-cyan-400 animate-pulse'
              }`}
            />
            <span className="text-xs font-bold text-slate-300">{connectionLabel}</span>
          </div>

          <span className="text-xs font-semibold text-slate-400">
            {players.length} of 2 players in room
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <button
            onClick={handleCopyCode}
            className="w-full sm:w-auto flex items-center justify-center gap-3 px-5 py-2.5 rounded-2xl bg-slate-950 border border-cyan-500/40 hover:border-cyan-400 transition active:scale-95 cursor-pointer"
            title="Tap to copy room code"
          >
            <span className="text-xs font-semibold text-slate-400">Room Code</span>
            <span className="text-xl sm:text-2xl font-black font-mono tracking-widest text-cyan-300">
              {room.roomId}
            </span>
            {copiedCode ? (
              <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
            ) : (
              <Copy className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={handleCopyLink}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>

            <button
              onClick={handleWhatsAppShare}
              className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-xs font-bold text-emerald-300 transition cursor-pointer"
            >
              WhatsApp
            </button>

            <button
              onClick={onOpenQR}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-violet-300 hover:text-white transition cursor-pointer"
              title="Show QR Code"
            >
              <QrCode className="w-4 h-4" />
            </button>

            <button
              onClick={handleNativeShare}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 hover:text-white transition cursor-pointer"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>

            {onOpenTestWindow && !hasBotRival && (
              <button
                onClick={onOpenTestWindow}
                className="hidden sm:flex px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-300 hover:text-white items-center gap-1.5 transition cursor-pointer"
                title="Open a second window to test 2 players on one device"
              >
                <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                <span>Test 2P</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* STEP 2: PLAYERS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Player 1 */}
        <div className="glass-card rounded-3xl p-4 border border-amber-400/30 bg-amber-950/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-3xl shrink-0">
              {p1 ? p1.avatarId : '👤'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-['Outfit'] font-black text-lg text-white truncate">
                  {p1?.nickname || 'Host'}
                </span>
                {p1?.uid === playerUid && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold">
                    You
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">Host</p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 ${
              p1?.isReady
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {p1?.isReady ? 'Ready' : 'Waiting'}
          </span>
        </div>

        {/* Player 2 or Add Computer */}
        <div
          className={`glass-card rounded-3xl p-4 border flex items-center justify-between gap-3 ${
            p2
              ? 'border-cyan-400/30 bg-cyan-950/10'
              : 'border-dashed border-slate-700 bg-slate-900/50'
          }`}
        >
          {p2 ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-3xl shrink-0">
                  {p2.avatarId}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-['Outfit'] font-black text-lg text-white truncate">
                      {p2.nickname}
                    </span>
                    {p2.uid === playerUid && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">
                        You
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    {hasBotRival ? 'Computer' : 'Friend'}
                  </p>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 ${
                  p2.isReady
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {p2.isReady ? 'Ready' : 'Waiting'}
              </span>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Empty Seat</p>
                <p className="text-xs text-slate-400">Share code above or play Computer</p>
              </div>
              {onAddBotRival && (
                <button
                  onClick={() => {
                    soundService.playClick();
                    onAddBotRival();
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-xs flex items-center gap-1.5 shrink-0 transition active:scale-95 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>Play Computer</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* STEP 3: SELECTED GAME & SIMPLE OPTIONS */}
      <section className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-24 sm:w-28 aspect-[16/9] rounded-xl overflow-hidden shrink-0 border border-white/15">
              <GameArtwork gameId={game.id} size="sm" />
            </div>
            <div className="min-w-0">
              <h3 className="font-['Outfit'] font-black text-lg sm:text-xl text-white truncate">
                {game.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5 line-clamp-2">
                {game.howToPlay}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              soundService.playClick();
              onOpenGameSwitcher();
            }}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer"
          >
            <Grid className="w-4 h-4 text-violet-400" />
            <span>Change Game</span>
          </button>
        </div>

        {/* Simple Points-to-Win & Bot Level Row */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">Points to Win:</span>
            {isHost ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    soundService.playClick();
                    onUpdateMatchConfig?.(Math.max(1, (room.maxRounds || 3) - 1));
                  }}
                  disabled={(room.maxRounds || 3) <= 1}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-['Outfit'] font-black text-sm">
                  First to {room.maxRounds || 3}
                </span>
                <button
                  onClick={() => {
                    soundService.playClick();
                    onUpdateMatchConfig?.(Math.min(10, (room.maxRounds || 3) + 1));
                  }}
                  disabled={(room.maxRounds || 3) >= 10}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="px-3 py-1 rounded-lg bg-slate-800 text-amber-300 font-bold text-xs">
                First to {room.maxRounds || 3}
              </span>
            )}
          </div>

          {hasBotRival && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-400 mr-1">Computer:</span>
              {(['casual', 'pro', 'master'] as const).map((diff) => {
                const active = (botDifficulty || 'pro') === diff;
                return (
                  <button
                    key={diff}
                    disabled={!isHost}
                    onClick={() => {
                      soundService.playClick();
                      onSelectBotDifficulty?.(diff);
                      onUpdateMatchConfig?.(room.maxRounds || 3, diff);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      active
                        ? 'bg-cyan-500 text-slate-950'
                        : isHost
                        ? 'bg-slate-800 text-slate-300 hover:text-white cursor-pointer'
                        : 'bg-slate-900 text-slate-500 cursor-default'
                    }`}
                  >
                    {BOT_LEVEL_LABELS[diff]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* START / READY BUTTONS */}
      <div className="flex flex-col sm:flex-row items-stretch gap-3">
        {!isHost && (
          <button
            onClick={() => {
              soundService.playClick();
              onToggleReady();
            }}
            className={`flex-1 min-h-[54px] rounded-2xl font-['Outfit'] font-black text-base flex items-center justify-center gap-2 border-2 transition active:scale-95 cursor-pointer ${
              isMyReady
                ? 'bg-emerald-600/20 border-emerald-400 text-emerald-300'
                : 'bg-cyan-500 border-cyan-400 text-slate-950'
            }`}
          >
            <Check className="w-5 h-5 stroke-[3]" />
            <span>{isMyReady ? 'Ready! Waiting for Host' : 'Tap When Ready'}</span>
          </button>
        )}

        {isHost && (
          <>
            <button
              onClick={() => {
                soundService.playClick();
                onToggleReady();
              }}
              className={`sm:w-44 min-h-[54px] rounded-2xl font-['Outfit'] font-bold text-sm flex items-center justify-center gap-2 border transition active:scale-95 cursor-pointer ${
                isMyReady
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{isMyReady ? 'Ready ✓' : 'Set Ready'}</span>
            </button>

            <button
              onClick={() => {
                soundService.playClick();
                onStartGame();
              }}
              className={`flex-1 btn-arcade btn-arcade-rose min-h-[54px] text-lg font-black flex items-center justify-center gap-2.5 shadow-xl cursor-pointer ${
                bothReady ? 'shadow-rose-500/40' : ''
              }`}
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Start Game</span>
            </button>
          </>
        )}
      </div>

      <div className="flex justify-center">
        <button
          onClick={() => {
            soundService.playClick();
            onLeaveRoom();
          }}
          className="text-xs font-semibold text-slate-400 hover:text-rose-400 transition flex items-center gap-1.5 py-1.5 px-3 rounded-lg cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave Room</span>
        </button>
      </div>
    </div>
  );
};
