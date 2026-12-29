import React, { useState } from 'react';

interface GameArtworkProps {
  gameId: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showBadge?: boolean;
}

const COVER_MAP: Record<string, { image: string; fallbackGradient: string; title: string }> = {
  luckydice: {
    image: '/assets/lucky_dice_cover.jpg',
    fallbackGradient: 'from-amber-500 via-orange-600 to-rose-600',
    title: 'Lucky Dice Clash'
  },
  obstaclerush: {
    image: '/assets/obstacle_rush_cover.jpg',
    fallbackGradient: 'from-orange-600 via-amber-500 to-rose-600',
    title: 'Obstacle Rush'
  },
  connectfour: {
    image: '/assets/connect_four_cover.jpg',
    fallbackGradient: 'from-blue-600 via-cyan-500 to-indigo-700',
    title: 'Connect Four'
  },
  reactionrush: {
    image: '/assets/reaction_rush_cover.jpg',
    fallbackGradient: 'from-emerald-600 via-teal-500 to-cyan-500',
    title: 'Reaction Rush'
  },
  pong: {
    image: '/assets/pong_battle_cover.jpg',
    fallbackGradient: 'from-purple-600 via-fuchsia-500 to-pink-600',
    title: 'Pong Battle'
  },
  tictactoe: {
    image: '/assets/tictactoe_cover.jpg',
    fallbackGradient: 'from-pink-600 via-rose-500 to-amber-500',
    title: 'Tic-Tac-Toe Duel'
  },
  rps: {
    image: '/assets/rps_cover.jpg',
    fallbackGradient: 'from-amber-600 via-orange-500 to-red-600',
    title: 'RPS Showdown'
  },
  memorymatch: {
    image: '/assets/memory_match_cover.jpg',
    fallbackGradient: 'from-violet-600 via-purple-500 to-cyan-600',
    title: 'Memory Match'
  },
  numberblitz: {
    image: '/assets/number_blitz_cover.jpg',
    fallbackGradient: 'from-cyan-600 via-blue-500 to-teal-600',
    title: 'Number Blitz'
  },
  tapfrenzy: {
    image: '/assets/tap_frenzy_cover.jpg',
    fallbackGradient: 'from-yellow-500 via-amber-600 to-rose-600',
    title: 'Tap Frenzy'
  },
  tankduel: {
    image: '/assets/tank_duel_cover.jpg',
    fallbackGradient: 'from-emerald-600 via-teal-500 to-cyan-600',
    title: 'Tank Duel'
  },
  slapduel: {
    image: '/assets/slap_duel_cover.jpg',
    fallbackGradient: 'from-rose-600 via-red-500 to-amber-600',
    title: 'Slap Duel'
  },
  knifemaster: {
    image: '/assets/knife_master_cover.jpg',
    fallbackGradient: 'from-cyan-600 via-teal-500 to-emerald-600',
    title: 'Knife Master'
  },
  sumospin: {
    image: '/assets/sumo_spinners_cover.jpg',
    fallbackGradient: 'from-amber-600 via-orange-500 to-red-600',
    title: 'Sumo Spinners'
  },
  flappyspidey: {
    image: '/assets/flappy_spidey_cover.jpg',
    fallbackGradient: 'from-red-600 via-rose-500 to-blue-600',
    title: 'Flappy Spidey'
  },
  cyber2048: {
    image: '/assets/cyber_2048_cover.jpg',
    fallbackGradient: 'from-cyan-500 via-purple-600 to-amber-500',
    title: 'Cyber 2048'
  },
  cybersudoku: {
    image: '/assets/cyber_sudoku_cover.jpg',
    fallbackGradient: 'from-indigo-600 via-violet-600 to-cyan-500',
    title: 'Cyber Sudoku'
  }
};

export const GameArtwork: React.FC<GameArtworkProps> = ({
  gameId,
  className = '',
  showBadge = true
}) => {
  const [hasError, setHasError] = useState(false);
  const data = COVER_MAP[gameId] || COVER_MAP.obstaclerush;
  const isSolo =
    gameId === 'flappyspidey' ||
    gameId === 'cyber2048' ||
    gameId === 'cybersudoku' ||
    gameId.includes('spidey') ||
    gameId.includes('2048') ||
    gameId.includes('sudoku');

  return (
    <div
      className={`relative w-full aspect-[16/9] overflow-hidden rounded-xl border border-white/10 shadow-lg bg-slate-900 ${className}`}
    >
      {!hasError ? (
        <img
          src={data.image}
          alt={data.title}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover object-center group-hover:scale-105 group-hover:brightness-110 transition-all duration-300 select-none"
          loading="lazy"
        />
      ) : (
        <div className={`w-full h-full bg-gradient-to-tr ${data.fallbackGradient} flex items-center justify-center p-4 text-center`}>
          <span className="font-['Outfit'] font-black text-white text-lg drop-shadow-md">
            {data.title}
          </span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-[#070b17]/90 via-transparent to-white/5 pointer-events-none" />

      {showBadge && (
        isSolo ? (
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-violet-950/90 backdrop-blur-md border border-violet-400/50 text-[9px] font-black uppercase tracking-wider text-violet-200 font-mono shadow-md">
            🕹️ SOLO
          </div>
        ) : (
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-cyan-400/35 text-[9px] font-black uppercase tracking-wider text-cyan-200 font-mono shadow-md">
            ⚔️ 1v1
          </div>
        )
      )}
    </div>
  );
};
