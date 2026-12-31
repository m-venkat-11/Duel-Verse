export type GameCategory = 'all' | 'solo' | 'foundational' | 'physics' | 'reflex' | 'brain';

export interface GameMetadata {
  id: string;
  title: string;
  tagline: string;
  howToPlay: string;
  category: 'solo' | 'foundational' | 'physics' | 'reflex' | 'brain';
  playersRange: string;
  estDurationSec: number;
  difficulty: 'Easy' | 'Skill' | 'Fast' | 'Action';
  accentColor: string;
  accentGradient: string;
  description: string;
  featured?: boolean;
  playable: boolean;
}

export const GAMES_CATALOG: GameMetadata[] = [
  {
    id: 'luckydice',
    title: 'Lucky Dice Clash',
    tagline: 'Pick numbers 1–6 & spin the dice first',
    howToPlay: 'Choose 1 to 5 dice, pick your lucky numbers (1–6), and take turns rolling. First to match all their dice wins!',
    category: 'foundational',
    playersRange: '1v1 • Turn-based',
    estDurationSec: 60,
    difficulty: 'Easy',
    accentColor: '#F59E0B',
    accentGradient: 'from-amber-400 via-orange-500 to-rose-500',
    description: 'Choose 1–5 dice, pick your lucky numbers, and take turns rolling. Match all your numbers first to win!',
    featured: true,
    playable: true
  },
  {
    id: 'tankduel',
    title: 'Tank Duel',
    tagline: 'Drive & bounce shots off walls',
    howToPlay: 'Move your tank, hide behind walls, and shoot your opponent 3 times to win the round.',
    category: 'physics',
    playersRange: '1v1 • Live Action',
    estDurationSec: 90,
    difficulty: 'Action',
    accentColor: '#10B981',
    accentGradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    description: 'Move around barriers, grab power-ups, and hit your opponent 3 times with bouncing shots!',
    featured: true,
    playable: true
  },
  {
    id: 'cyberreversi',
    title: 'Cyber Reversi',
    tagline: 'Trap rival discs between yours to flip them',
    howToPlay: 'Place a disc so 1 or more rival discs sit in a straight line (row, column, or diagonal) between your new disc and another of your discs. Every glowing dot shows how many discs you will flip!',
    category: 'brain',
    playersRange: '1v1 • Strategy',
    estDurationSec: 210,
    difficulty: 'Skill',
    accentColor: '#F59E0B',
    accentGradient: 'from-amber-500 via-orange-500 to-cyan-500',
    description: 'Trap rows, columns, or diagonals of rival discs between two of yours to flip territory across all 64 squares!',
    featured: true,
    playable: true
  },
  {
    id: 'codebreaker',
    title: 'Codebreaker Duel',
    tagline: 'Crack your rival’s 4-color secret code first',
    howToPlay: 'Set a 4-color secret code, then guess your rival’s code using clues: Green ✓ Exact means right color & spot; Amber ⇄ Moved means right color in a different spot!',
    category: 'brain',
    playersRange: '1v1 • Deduction',
    estDurationSec: 180,
    difficulty: 'Skill',
    accentColor: '#8B5CF6',
    accentGradient: 'from-violet-500 via-fuchsia-500 to-cyan-500',
    description: 'Use Green Exact & Amber Moved logic clues to crack your opponent’s 4-crystal secret code before they crack yours!',
    featured: true,
    playable: true
  },
  {
    id: 'slapduel',
    title: 'Slap Duel',
    tagline: 'Tap to slap fast or dodge in time',
    howToPlay: 'When attacking: slap or use a fake-out. When defending: wait for the swing and tap Dodge!',
    category: 'reflex',
    playersRange: '1v1 • Reflex',
    estDurationSec: 60,
    difficulty: 'Fast',
    accentColor: '#EF4444',
    accentGradient: 'from-rose-500 via-red-600 to-amber-600',
    description: 'The classic Red Hands game! Slap your rival before they pull back, or dodge their strike.',
    featured: true,
    playable: true
  },
  {
    id: 'knifemaster',
    title: 'Knife Master',
    tagline: 'Throw knives without hitting others',
    howToPlay: 'Tap or press Space to throw your knives into the spinning wheel without hitting blades already stuck in it.',
    category: 'physics',
    playersRange: '1v1 • Timing',
    estDurationSec: 60,
    difficulty: 'Skill',
    accentColor: '#06B6D4',
    accentGradient: 'from-cyan-500 via-teal-600 to-emerald-600',
    description: 'Throw all 7 knives into the spinning wheel cleanly without hitting any other blades.',
    featured: true,
    playable: true
  },
  {
    id: 'navalstrike',
    title: 'Naval Strike',
    tagline: 'Hunt & sink the hidden enemy fleet on sonar',
    howToPlay: 'Position your 4 warships, then scan enemy waters with sonar shots. Hits earn an immediate bonus salvo!',
    category: 'brain',
    playersRange: '1v1 • Tactics',
    estDurationSec: 210,
    difficulty: 'Skill',
    accentColor: '#06B6D4',
    accentGradient: 'from-cyan-500 via-blue-600 to-emerald-500',
    description: 'Tactical 8×8 naval fleet battle! Deduce ship layouts by probability, sink every warship first to win.',
    featured: true,
    playable: true
  },
  {
    id: 'neoncheckers',
    title: 'Neon Checkers',
    tagline: 'Capture rivals & crown diagonal Kings',
    howToPlay: 'Move diagonally onto dark squares, jump over rival discs to capture them, and reach the opposite side to unlock Kings!',
    category: 'brain',
    playersRange: '1v1 • Strategy',
    estDurationSec: 240,
    difficulty: 'Skill',
    accentColor: '#F59E0B',
    accentGradient: 'from-amber-500 via-yellow-500 to-cyan-500',
    description: 'Classic 8×8 tactical Checkers with mandatory multi-jumps, explosive captures, and crowned Kings!',
    featured: true,
    playable: true
  },
  {
    id: 'mancala',
    title: 'Prism Mancala',
    tagline: 'Sow crystal trails for extra turns & captures',
    howToPlay: 'Pick a bottom bowl to sow crystals counter-clockwise. Land your final crystal in Your Pot for a Bonus Turn, or land in an empty bowl to capture across the board!',
    category: 'brain',
    playersRange: '1v1 • Tactics',
    estDurationSec: 180,
    difficulty: 'Skill',
    accentColor: '#A855F7',
    accentGradient: 'from-amber-400 via-fuchsia-500 to-cyan-500',
    description: 'Strategic crystal sowing! Chain extra turns and sweep rival crystals into your golden pot.',
    featured: true,
    playable: true
  },
  {
    id: 'connectfour',
    title: 'Connect Four',
    tagline: 'Drop discs to make 4 in a row',
    howToPlay: 'Take turns dropping colored discs into any column. First to line up 4 in any direction wins!',
    category: 'foundational',
    playersRange: '1v1 • Turn-based',
    estDurationSec: 120,
    difficulty: 'Skill',
    accentColor: '#06B6D4',
    accentGradient: 'from-cyan-500 via-blue-600 to-indigo-600',
    description: 'Tap any column to drop a disc. Make 4 in a row horizontally, vertically, or diagonally to win.',
    featured: true,
    playable: true
  },
  {
    id: 'pong',
    title: 'Pong Battle',
    tagline: 'Hit the puck into your rival’s goal',
    howToPlay: 'Slide your paddle anywhere in your half to block shots and smash the puck into the top goal.',
    category: 'physics',
    playersRange: '1v1 • Live Action',
    estDurationSec: 90,
    difficulty: 'Fast',
    accentColor: '#8B5CF6',
    accentGradient: 'from-violet-500 via-purple-600 to-pink-600',
    description: 'Fast air-hockey battle! Drag your mallet to block shots and score goals.',
    featured: false,
    playable: true
  },
  {
    id: 'tapfrenzy',
    title: 'Tap Frenzy',
    tagline: 'Tap fast to push the beam over',
    howToPlay: 'Tap the big button as fast as you can! Push the center orb all the way to your rival’s side.',
    category: 'reflex',
    playersRange: '1v1 • Speed',
    estDurationSec: 40,
    difficulty: 'Fast',
    accentColor: '#EAB308',
    accentGradient: 'from-yellow-400 via-amber-500 to-orange-600',
    description: 'Tap as fast as possible to overpower your opponent in a tug-of-war clash!',
    featured: false,
    playable: true
  },
  {
    id: 'reactionrush',
    title: 'Reaction Rush',
    tagline: 'Tap the instant it turns GREEN',
    howToPlay: 'Wait patiently while it says WAIT. The instant the pad flashes GREEN, tap faster than your rival!',
    category: 'reflex',
    playersRange: '1v1 • Reflex',
    estDurationSec: 45,
    difficulty: 'Fast',
    accentColor: '#10B981',
    accentGradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    description: 'Wait for the green light, then tap instantly! Tapping early loses the round.',
    featured: true,
    playable: true
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe+',
    tagline: 'Max 3 marks each — no draws!',
    howToPlay: 'Get 3 in a row to win. Each player only keeps 3 marks on the board—your 4th move removes your oldest mark.',
    category: 'foundational',
    playersRange: '1v1 • Turn-based',
    estDurationSec: 45,
    difficulty: 'Easy',
    accentColor: '#EC4899',
    accentGradient: 'from-pink-500 via-rose-600 to-violet-600',
    description: 'Classic 3x3 Tic-Tac-Toe with a twist: max 3 marks per player so every game has a winner!',
    featured: false,
    playable: true
  },
  {
    id: 'rps',
    title: 'Rock Paper Scissors',
    tagline: 'Pick secretly, reveal together',
    howToPlay: 'Choose Rock, Paper, or Scissors. Choices stay hidden until both players pick!',
    category: 'foundational',
    playersRange: '1v1 • Quick',
    estDurationSec: 60,
    difficulty: 'Easy',
    accentColor: '#F59E0B',
    accentGradient: 'from-amber-400 via-orange-500 to-rose-500',
    description: 'Pick Rock, Paper, or Scissors at the same time to win the round!',
    featured: false,
    playable: true
  },
  {
    id: 'memorymatch',
    title: 'Memory Match',
    tagline: 'Find matching pairs fastest',
    howToPlay: 'Flip 2 cards at a time on the shared board. Match the most pairs before the board clears!',
    category: 'brain',
    playersRange: '1v1 • Memory',
    estDurationSec: 75,
    difficulty: 'Skill',
    accentColor: '#A855F7',
    accentGradient: 'from-purple-500 via-fuchsia-600 to-pink-600',
    description: 'Flip cards to find matching pairs faster than your opponent!',
    featured: false,
    playable: true
  },
  {
    id: 'numberblitz',
    title: 'Number Blitz',
    tagline: 'Fast math race against the clock',
    howToPlay: 'Solve math questions quickly! Streaks earn bonus points. Highest score after 45s wins.',
    category: 'brain',
    playersRange: '1v1 • Speed Math',
    estDurationSec: 45,
    difficulty: 'Skill',
    accentColor: '#3B82F6',
    accentGradient: 'from-blue-500 via-cyan-600 to-teal-500',
    description: 'Answer quick math questions in 45 seconds. Build streaks for bonus points!',
    featured: false,
    playable: true
  },
  {
    id: 'flappyspidey',
    title: 'Flappy Spidey',
    tagline: 'Tap to swing through towers',
    howToPlay: 'Tap the screen or press Space to swing upward through tower gaps and collect glowing orbs.',
    category: 'solo',
    playersRange: 'Single Player',
    estDurationSec: 60,
    difficulty: 'Fast',
    accentColor: '#EF4444',
    accentGradient: 'from-red-600 via-rose-500 to-blue-600',
    description: 'Tap or press Space to swing between city towers and beat your high score!',
    featured: true,
    playable: true
  },
  {
    id: 'cyber2048',
    title: 'Cyber 2048',
    tagline: 'Slide & merge matching tiles',
    howToPlay: 'Swipe, drag, or use Arrow/WASD keys to combine matching numbers (2+2=4) until you reach 2048!',
    category: 'solo',
    playersRange: 'Single Player',
    estDurationSec: 120,
    difficulty: 'Skill',
    accentColor: '#8B5CF6',
    accentGradient: 'from-cyan-500 via-purple-600 to-amber-500',
    description: 'Slide tiles together to double numbers and reach the 2048 tile!',
    featured: true,
    playable: true
  },
  {
    id: 'cybersudoku',
    title: 'Sudoku',
    tagline: 'Classic 6×6 or 9×9 number puzzle',
    howToPlay: 'Fill every row, column, and box with unique numbers. Choose 6×6 Quick mode or 9×9 Classic!',
    category: 'solo',
    playersRange: 'Single Player',
    estDurationSec: 180,
    difficulty: 'Skill',
    accentColor: '#06B6D4',
    accentGradient: 'from-indigo-600 via-violet-600 to-cyan-500',
    description: 'Solve 6×6 quick puzzles or classic 9×9 Sudoku with helpful notes & hints.',
    featured: true,
    playable: true
  }
];

export function getGameMetadata(gameId: string): GameMetadata {
  return GAMES_CATALOG.find((g) => g.id === gameId) || GAMES_CATALOG[0];
}
