import React, { useState } from 'react';
import {
  ArrowRight,
  X,
  Bot,
  Play,
  Search,
  Users
} from 'lucide-react';
import { GAMES_CATALOG, type GameCategory, type GameMetadata } from '../config/games';
import { GameCard } from './GameCard';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';
import { type LocalPlayerProfile } from '../services/player';
import type { BotDifficulty } from '../engine/cyberBotAi';

interface HomeViewProps {
  profile: LocalPlayerProfile;
  botDifficulty?: BotDifficulty;
  onSelectBotDifficulty?: (diff: BotDifficulty) => void;
  onCreateRoom: (gameId: string, maxRounds: number, withBot?: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenProfile: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onCreateRoom,
  onJoinRoom
}) => {
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showJoinBox, setShowJoinBox] = useState<boolean>(false);
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pickedGame, setPickedGame] = useState<GameMetadata | null>(null);

  const isFiltering = selectedCategory !== 'all' || searchQuery.trim().length > 0;

  const filteredGames = GAMES_CATALOG.filter((g) => {
    const matchesCat = selectedCategory === 'all' || g.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const featuredHeroGames = [
    GAMES_CATALOG.find((g) => g.id === 'tankduel')!,
    GAMES_CATALOG.find((g) => g.id === 'luckydice')!
  ].filter(Boolean);

  const featuredSideGames = [
    GAMES_CATALOG.find((g) => g.id === 'sumospin')!,
    GAMES_CATALOG.find((g) => g.id === 'slapduel')!,
    GAMES_CATALOG.find((g) => g.id === 'knifemaster')!,
    GAMES_CATALOG.find((g) => g.id === 'obstaclerush')!
  ].filter(Boolean);

  const handleCardTap = (gameId: string) => {
    soundService.playClick();
    const g = GAMES_CATALOG.find((item) => item.id === gameId);
    if (!g) return;

    const isSolo =
      g.category === 'solo' ||
      g.id === 'flappyspidey' ||
      g.id === 'cyber2048' ||
      g.id === 'cybersudoku';

    if (isSolo) {
      onCreateRoom(g.id, 1, false);
      return;
    }

    setPickedGame(g);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Please type a room code like DV-8492');
      return;
    }
    soundService.playClick();
    onJoinRoom(cleanCode);
  };

  const handlePasteCode = async () => {
    try {
      soundService.playClick();
      const text = await navigator.clipboard.readText();
      const match = text.match(/(DV-[A-Z0-9]{4,6}|[A-Z0-9]{4,6})/i);
      setRoomCodeInput(match ? match[0].toUpperCase() : text.trim().toUpperCase());
    } catch {}
  };

  const categories: { id: GameCategory; label: string; icon: string }[] = [
    { id: 'all', label: 'All Games', icon: '🎮' },
    { id: 'physics', label: 'Action', icon: '⚔️' },
    { id: 'reflex', label: 'Speed', icon: '⚡' },
    { id: 'foundational', label: 'Classics', icon: '🎲' },
    { id: 'brain', label: 'Brain', icon: '🧠' },
    { id: 'solo', label: 'Solo', icon: '🕹️' }
  ];

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col gap-6 sm:gap-7 pb-10">
      {/* 1. COMPACT QUICK-START BAR (Zero Clutter, CrazyGames Feel) */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black font-['Outfit'] text-white tracking-tight">
            Play Instant Games
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Battle the computer or send a room code to play live with a friend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onCreateRoom('tankduel', 3, true);
            }}
            className="btn-arcade btn-arcade-cyan px-5 py-2.5 min-h-[44px] text-sm font-black"
          >
            <Bot className="w-4 h-4" />
            <span>Quick Play</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              setShowJoinBox((prev) => !prev);
            }}
            className="px-4 py-2.5 min-h-[44px] rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-white font-['Outfit'] font-bold text-sm flex items-center gap-2 transition cursor-pointer"
          >
            <Users className="w-4 h-4 text-cyan-400" />
            <span>Join Room</span>
          </button>
        </div>
      </section>

      {/* Expandable Friend Code Input */}
      {showJoinBox && (
        <form
          onSubmit={handleJoinSubmit}
          className="console-bezel rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-xl"
        >
          <input
            type="text"
            maxLength={10}
            placeholder="Enter friend's room code (e.g. DV-8492)"
            value={roomCodeInput}
            onChange={(e) => {
              setRoomCodeInput(e.target.value.toUpperCase());
              setErrorMsg(null);
            }}
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono font-bold text-sm uppercase focus:outline-none focus:border-cyan-400"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePasteCode}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300 cursor-pointer"
            >
              Paste
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <span>Join</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        </form>
      )}

      {/* 2. CATEGORY PILLS & SEARCH BAR */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                soundService.playClick();
                setSelectedCategory(cat.id);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-['Outfit'] transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/25'
                  : 'bg-[#131a2b] text-slate-300 hover:bg-slate-800 border border-white/[0.08]'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search games..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#131a2b] border border-white/[0.08] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* 3. CRAZYGAMES-STYLE BENTO FEATURED ROW (Only on All Games view) */}
      {!isFiltering && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base sm:text-lg font-black font-['Outfit'] text-white tracking-tight">
            Featured Games
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {featuredHeroGames.slice(0, 1).map((g) => (
                <GameCard key={g.id} game={g} onSelect={handleCardTap} variant="hero" />
              ))}
            </div>
            <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
              {featuredSideGames.map((g) => (
                <GameCard key={g.id} game={g} onSelect={handleCardTap} variant="compact" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. FULL RESPONSIVE GAME CATALOG (2-col mobile → 3-col tablet → 4-col desktop) */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-black font-['Outfit'] text-white tracking-tight">
            {isFiltering
              ? `Results (${filteredGames.length})`
              : 'All Arcade Games'}
          </h2>
          {isFiltering && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="text-xs font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filteredGames.length === 0 ? (
          <div className="py-14 px-6 rounded-3xl console-bezel text-center">
            <p className="text-sm text-slate-400">
              No games found matching &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="mt-4 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Show All Games
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} onSelect={handleCardTap} />
            ))}
          </div>
        )}
      </section>

      {/* 5. CLEAN 2-CHOICE LAUNCH MODAL */}
      {pickedGame && (
        <div
          onClick={() => setPickedGame(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="console-bezel max-w-sm w-full p-5 sm:p-6 rounded-3xl border border-white/15 shadow-2xl flex flex-col gap-4 relative"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xl font-black font-['Outfit'] text-white">
                  {pickedGame.title}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {pickedGame.howToPlay}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickedGame(null)}
                className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shrink-0 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <GameArtwork gameId={pickedGame.id} showBadge={false} />

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundService.playClick();
                  const id = pickedGame.id;
                  setPickedGame(null);
                  onCreateRoom(id, 3, true);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
              >
                <Bot className="w-5 h-5" />
                <span>Play vs Computer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundService.playClick();
                  const id = pickedGame.id;
                  setPickedGame(null);
                  onCreateRoom(id, 3, false);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-violet-600 hover:brightness-110 text-white font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Invite a Friend</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
