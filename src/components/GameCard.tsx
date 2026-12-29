import React from 'react';
import { Play, Bot, Swords } from 'lucide-react';
import type { GameMetadata } from '../config/games';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';

interface GameCardProps {
  game: GameMetadata;
  isSelected?: boolean;
  onSelect: (gameId: string) => void;
  onPlayVsAi?: (gameId: string) => void;
  compact?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isSelected = false,
  onSelect,
  onPlayVsAi,
  compact = false
}) => {
  const isSolo =
    game.category === 'solo' ||
    game.id === 'flappyspidey' ||
    game.id === 'cyber2048' ||
    game.id === 'cybersudoku';

  const difficultyChip =
    game.difficulty === 'Intense'
      ? 'bg-rose-500/85 text-white border-rose-300/40'
      : game.difficulty === 'Reflex'
      ? 'bg-amber-500/90 text-slate-950 border-amber-200/50'
      : game.difficulty === 'Tactical'
      ? 'bg-cyan-500/90 text-slate-950 border-cyan-200/50'
      : 'bg-emerald-500/90 text-slate-950 border-emerald-200/50';

  return (
    <div
      className={`group arcade-cartridge relative rounded-2xl overflow-hidden flex flex-col justify-between ${
        isSelected ? 'ring-2 ring-cyan-400 border-cyan-400 -translate-y-1' : ''
      }`}
    >
      {/* Top Poster Canvas with Overlaid Cartridge Title */}
      <div
        className="relative cursor-pointer"
        onClick={() => {
          soundService.playClick();
          onSelect(game.id);
        }}
      >
        <GameArtwork gameId={game.id} size={compact ? 'sm' : 'md'} className="rounded-none border-0 border-b border-white/10" />

        {/* Difficulty Tag Top Right */}
        <div
          className={`absolute top-2 right-2 px-2 py-0.5 rounded-md border text-[9px] font-mono font-black uppercase shadow-md backdrop-blur-sm ${difficultyChip}`}
        >
          {game.difficulty}
        </div>

        {/* Bottom-Left Bold Cartridge Title Over Poster */}
        <div className="absolute inset-x-0 bottom-0 p-2.5 pt-6 bg-gradient-to-t from-[#070b17] via-[#070b17]/75 to-transparent pointer-events-none">
          <h3 className="font-['Outfit'] font-black text-base sm:text-lg text-white group-hover:text-cyan-300 transition-colors tracking-tight leading-tight truncate drop-shadow">
            {game.title}
          </h3>
        </div>
      </div>

      {/* Bottom Launch Strip */}
      <div className="p-2.5 pt-1.5 flex flex-col gap-2">
        <p className="text-[11px] text-slate-400 line-clamp-1 font-medium">
          {game.tagline}
        </p>

        <div className="flex items-center gap-1.5">
          {isSolo ? (
            <button
              onClick={() => {
                soundService.playClick();
                onSelect(game.id);
              }}
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 hover:brightness-110 border border-violet-300/40 text-white font-['Outfit'] font-black text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shadow-lg shadow-violet-600/25 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>PLAY SOLO</span>
            </button>
          ) : (
            <>
              {onPlayVsAi && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    soundService.playClick();
                    onPlayVsAi(game.id);
                  }}
                  className="flex-1 py-2 px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-400/40 text-cyan-300 font-['Outfit'] font-black text-xs flex items-center justify-center gap-1 transition active:scale-95 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>VS BOT</span>
                </button>
              )}

              <button
                onClick={() => {
                  soundService.playClick();
                  onSelect(game.id);
                }}
                className="flex-1 py-2 px-2 rounded-xl bg-gradient-to-r from-rose-600/80 to-violet-600/80 hover:brightness-110 border border-rose-400/40 text-white font-['Outfit'] font-black text-xs flex items-center justify-center gap-1 transition active:scale-95 shadow-md shadow-rose-600/20 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>2P ROOM</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
