import type { NavalShip, NavalShot, NavalStrikeState } from '../types/game';

export const NAVAL_GRID_SIZE = 10;

export const FLEET_TEMPLATES = [
  { id: 'carrier', name: 'Aircraft Carrier', length: 5 },
  { id: 'battleship', name: 'Battleship', length: 4 },
  { id: 'cruiser', name: 'Cruiser', length: 3 },
  { id: 'corvette', name: 'Corvette', length: 3 },
  { id: 'submarine', name: 'Submarine', length: 3 },
  { id: 'patrol', name: 'Patrol Boat', length: 2 }
];

export function canPlaceShipAt(
  existingShips: NavalShip[],
  shipId: string,
  startCell: number,
  length: number,
  horizontal: boolean,
  gridSize: number = NAVAL_GRID_SIZE
): number[] | null {
  const r0 = Math.floor(startCell / gridSize);
  const c0 = startCell % gridSize;
  const cells: number[] = [];

  for (let i = 0; i < length; i++) {
    const r = horizontal ? r0 : r0 + i;
    const c = horizontal ? c0 + i : c0;
    if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return null;
    cells.push(r * gridSize + c);
  }

  const occupied = new Set<number>();
  for (const s of existingShips) {
    if (s.id === shipId) continue;
    for (const cell of s.cells) occupied.add(cell);
  }

  for (const cell of cells) {
    if (occupied.has(cell)) return null;
  }
  return cells;
}

export function generateRandomFleet(gridSize: number = NAVAL_GRID_SIZE): NavalShip[] {
  const ships: NavalShip[] = [];

  for (const tmpl of FLEET_TEMPLATES) {
    let placedCells: number[] | null = null;
    for (let attempt = 0; attempt < 150; attempt++) {
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * gridSize);
      const c = Math.floor(Math.random() * gridSize);
      const candidate = canPlaceShipAt(ships, tmpl.id, r * gridSize + c, tmpl.length, horiz, gridSize);
      if (candidate) {
        placedCells = candidate;
        break;
      }
    }
    if (!placedCells) {
      // Deterministic fallback scan
      outer: for (let r = 0; r < gridSize; r++) {
        for (let c = 0; c < gridSize; c++) {
          for (const h of [true, false]) {
            const cand = canPlaceShipAt(ships, tmpl.id, r * gridSize + c, tmpl.length, h, gridSize);
            if (cand) {
              placedCells = cand;
              break outer;
            }
          }
        }
      }
    }
    ships.push({
      id: tmpl.id,
      name: tmpl.name,
      length: tmpl.length,
      cells: placedCells || [],
      hits: [],
      sunk: false
    });
  }

  return ships;
}

export function createNavalStrikeInitialState(playerUids: string[]): NavalStrikeState {
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const isBot = p2 === 'bot_rival' || p2.startsWith('bot_');

  return {
    gridSize: NAVAL_GRID_SIZE,
    phase: 'deploy',
    fleets: {
      [p1]: generateRandomFleet(NAVAL_GRID_SIZE),
      [p2]: generateRandomFleet(NAVAL_GRID_SIZE)
    },
    ready: {
      [p1]: false,
      [p2]: isBot
    },
    shots: {
      [p1]: [],
      [p2]: []
    },
    currentTurn: p1,
    lastShotInfo: null,
    winnerUid: null
  };
}

export function clampShipStartCell(
  startCell: number,
  length: number,
  horizontal: boolean,
  gridSize: number = NAVAL_GRID_SIZE
): number {
  let r = Math.floor(startCell / gridSize);
  let c = startCell % gridSize;
  if (horizontal) {
    c = Math.min(c, Math.max(0, gridSize - length));
  } else {
    r = Math.min(r, Math.max(0, gridSize - length));
  }
  return r * gridSize + c;
}

export function relocateNavalShip(
  state: NavalStrikeState,
  playerUid: string,
  shipId: string,
  startCell: number,
  horizontal: boolean
): NavalStrikeState {
  if (state.phase !== 'deploy' || state.ready[playerUid]) return state;
  const fleet = state.fleets[playerUid];
  if (!fleet) return state;

  const target = fleet.find((s) => s.id === shipId);
  if (!target) return state;

  const clampedStart = clampShipStartCell(startCell, target.length, horizontal, state.gridSize);
  const nextCells = canPlaceShipAt(fleet, shipId, clampedStart, target.length, horizontal, state.gridSize);
  if (!nextCells) return state;

  return {
    ...state,
    fleets: {
      ...state.fleets,
      [playerUid]: fleet.map((s) => (s.id === shipId ? { ...s, cells: nextCells } : s))
    }
  };
}

export function randomizeNavalFleet(state: NavalStrikeState, playerUid: string): NavalStrikeState {
  if (state.phase !== 'deploy' || state.ready[playerUid]) return state;
  return {
    ...state,
    fleets: {
      ...state.fleets,
      [playerUid]: generateRandomFleet(state.gridSize)
    }
  };
}

export function confirmNavalFleetReady(
  state: NavalStrikeState,
  playerUid: string,
  playerUids: string[]
): NavalStrikeState {
  if (state.phase !== 'deploy') return state;
  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const nextReady = { ...state.ready, [playerUid]: true };
  const bothReady = Boolean(nextReady[p1] && nextReady[p2]);

  return {
    ...state,
    ready: nextReady,
    phase: bothReady ? 'combat' : 'deploy'
  };
}

export function fireNavalShot(
  state: NavalStrikeState,
  shooterUid: string,
  targetCell: number,
  playerUids: string[]
): {
  newState: NavalStrikeState;
  result: 'hit' | 'miss' | 'sunk' | 'invalid';
  roundOver: boolean;
  winnerUid: string | null;
} {
  if (state.phase !== 'combat' || state.currentTurn !== shooterUid || state.winnerUid) {
    return {
      newState: state,
      result: 'invalid',
      roundOver: state.phase === 'finished',
      winnerUid: state.winnerUid
    };
  }
  if (targetCell < 0 || targetCell >= state.gridSize * state.gridSize) {
    return { newState: state, result: 'invalid', roundOver: false, winnerUid: null };
  }

  const prevShots = state.shots[shooterUid] || [];
  if (prevShots.some((s) => s.cell === targetCell)) {
    return { newState: state, result: 'invalid', roundOver: false, winnerUid: null };
  }

  const p1 = playerUids[0] || 'p1';
  const p2 = playerUids[1] || 'p2';
  const defenderUid = shooterUid === p1 ? p2 : p1;
  const defenderFleet = state.fleets[defenderUid] || [];

  let hitShip: NavalShip | undefined;
  const updatedDefenderFleet = defenderFleet.map((ship) => {
    if (ship.cells.includes(targetCell)) {
      const nextHits = ship.hits.includes(targetCell) ? ship.hits : [...ship.hits, targetCell];
      const isSunk = nextHits.length >= ship.length;
      const updated = { ...ship, hits: nextHits, sunk: isSunk };
      hitShip = updated;
      return updated;
    }
    return ship;
  });

  const shotResult: NavalShot['result'] = hitShip ? (hitShip.sunk ? 'sunk' : 'hit') : 'miss';
  const nextShots: NavalShot[] = [
    ...prevShots,
    { cell: targetCell, result: shotResult, shipId: hitShip?.id }
  ];

  const allDefenderSunk = updatedDefenderFleet.length > 0 && updatedDefenderFleet.every((s) => s.sunk);
  const nextTurn = allDefenderSunk
    ? shooterUid
    : shotResult === 'miss'
    ? defenderUid
    : shooterUid; // Direct Hit earns an immediate bonus follow-up shot!

  return {
    newState: {
      ...state,
      phase: allDefenderSunk ? 'finished' : 'combat',
      fleets: {
        ...state.fleets,
        [defenderUid]: updatedDefenderFleet
      },
      shots: {
        ...state.shots,
        [shooterUid]: nextShots
      },
      currentTurn: nextTurn,
      lastShotInfo: {
        shooterUid,
        cell: targetCell,
        result: shotResult,
        shipName: hitShip?.name,
        timestamp: Date.now()
      },
      winnerUid: allDefenderSunk ? shooterUid : null
    },
    result: shotResult,
    roundOver: allDefenderSunk,
    winnerUid: allDefenderSunk ? shooterUid : null
  };
}
