import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  X,
  Bot,
  Play,
  Search,
  Users,
  Sparkles,
  Flame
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

const SPOTLIGHT_IDS = ['navalstrike', 'laserboxes', 'gomoku', 'mineduel', 'neoncheckers'];
const LONG_STRATEGY_IDS = new Set([
  'cyberreversi',
  'codebreaker',
  'navalstrike',
  'neoncheckers',
  'laserboxes',
  'gomoku',
  'mineduel',
  'connectfour',
  'memorymatch'
]);
const getDefaultRounds = (gameId: string) => (LONG_STRATEGY_IDS.has(gameId) ? 1 : 3);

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
  const [spotlightIdx, setSpotlightIdx] = useState<number>(0);

  const isFiltering = selectedCategory !== 'all' || searchQuery.trim().length > 0;

  const spotlightGames = SPOTLIGHT_IDS.map((id) => GAMES_CATALOG.find((g) => g.id === id)!).filter(Boolean);
  const activeSpotlight = spotlightGames[spotlightIdx % spotlightGames.length] || GAMES_CATALOG[0];

  // Live arcade carousel cycling every 4.5s on Home
  useEffect(() => {
    const id = window.setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % SPOTLIGHT_IDS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  const filteredGames = GAMES_CATALOG.filter((g) => {
    const matchesCat = selectedCategory === 'all' || g.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const featuredSideGames = [
    GAMES_CATALOG.find((g) => g.id === 'laserboxes')!,
    GAMES_CATALOG.find((g) => g.id === 'gomoku')!,
    GAMES_CATALOG.find((g) => g.id === 'mineduel')!,
    GAMES_CATALOG.find((g) => g.id === 'flappyspidey')!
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
    <div className="w-full max-w-7xl mx-auto flex flex-col gap-6 pb-10">
      {/* 1. COMPACT QUICK-START BAR */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-bold mb-1.5">
            <Flame className="w-3.5 h-3.5 fill-current animate-pulse" />
            <span>22 Instant Strategy & Arcade Games • Zero Downloads</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black font-['Outfit'] text-white tracking-tight">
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
              onCreateRoom(activeSpotlight.id, getDefaultRounds(activeSpotlight.id), true);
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
          className="console-bezel rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-xl animate-slide-up"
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

      {/* 3. ANIMATED SPOTLIGHT BENTO ROW (Auto-Rotating Interactive Showcase) */}
      {!isFiltering && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-black font-['Outfit'] text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
              <span>Featured Spotlight</span>
            </h2>
            <div className="flex items-center gap-1.5">
              {spotlightGames.map((sg, idx) => (
                <button
                  key={sg.id}
                  type="button"
                  onClick={() => setSpotlightIdx(idx)}
                  aria-label={`Preview ${sg.title}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === spotlightIdx % spotlightGames.length
                      ? 'w-7 bg-cyan-400'
                      : 'w-2 bg-slate-700 hover:bg-slate-500'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Animated Spotlight Hero Banner */}
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl group min-h-[240px]">
              <GameArtwork gameId={activeSpotlight.id} fill showBadge={false} className="rounded-none" />
              <div
                className="absolute inset-0 pointer-events-none transition-all duration-500"
                style={{
                  background: `radial-gradient(circle at 80% 25%, ${activeSpotlight.accentColor}40, transparent 55%), linear-gradient(to top, rgba(7,11,20,0.96) 15%, rgba(7,11,20,0.4) 60%, transparent 100%)`
                }}
              />

              <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow animate-pulse">
                  Live Arena
                </span>
                <span className="px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-white text-[10px] font-bold">
                  {activeSpotlight.difficulty}
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-['Outfit'] font-black text-2xl sm:text-3xl text-white leading-tight drop-shadow-md">
                    {activeSpotlight.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 mt-1 line-clamp-2 max-w-md">
                    {activeSpotlight.howToPlay}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundService.playClick();
                      onCreateRoom(activeSpotlight.id, getDefaultRounds(activeSpotlight.id), true);
                    }}
                    className="btn-arcade btn-arcade-cyan px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-black shadow-xl"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play Now</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2x2 Featured Quick Cards */}
            <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
              {featuredSideGames.map((g) => (
                <GameCard key={g.id} game={g} onSelect={handleCardTap} variant="compact" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. FULL RESPONSIVE GAME CATALOG */}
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
            className="console-bezel max-w-sm w-full p-5 sm:p-6 rounded-3xl border border-white/15 shadow-2xl flex flex-col gap-4 relative animate-slam-in"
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
                  onCreateRoom(id, getDefaultRounds(id), true);
                }}
                className="w-full py-3.5 px-4 rounded-2xl btn-arcade btn-arcade-cyan text-slate-950 font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer"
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
                  onCreateRoom(id, getDefaultRounds(id), false);
                }}
                className="w-full py-3.5 px-4 rounded-2xl btn-arcade btn-arcade-rose text-white font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer"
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
