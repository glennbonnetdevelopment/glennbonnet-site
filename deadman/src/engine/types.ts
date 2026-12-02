/** Six-Shooter Dead Man's Draw. Pure types — no DOM. */

export type Side = "north" | "south";

export type ActionId =
  | "stand"
  | "quick"
  | "aim"
  | "fan"
  | "cover"
  | "step"
  | "reload";

export type RangeBand = "long" | "medium" | "short" | "blank";

/** Hit-table zones. Heart and chest both pour into the chest track. */
export type Zone =
  | "hat"
  | "off"
  | "gun"
  | "leg"
  | "gut"
  | "head"
  | "chest"
  | "heart";

export type Track = "head" | "chest" | "gut" | "gun" | "off" | "leg";

export interface Fighter {
  ammo: number;
  cover: boolean;
  head: number;
  chest: number;
  gut: number;
  gun: number;
  off: number;
  leg: number;
}

export interface DuelState {
  paces: number;
  north: Fighter;
  south: Fighter;
}

/** Returns a face from 1 to 6. */
export type DieFn = () => number;

export interface ModifierPart {
  label: string;
  value: number;
}

export interface DrawRoll {
  dice: [number, number];
  modifier: number;
  parts: ModifierPart[];
  total: number;
}

export interface Shot {
  shooter: Side;
  action: ActionId;
  /** Each entry is one 2d6 throw. Aim keeps the higher of two throws. */
  throws: [number, number][];
  kept: number;
  zone: Zone;
  pegs: number;
  notes: string[];
}

export type ExchangeOutcome =
  | "north"
  | "south"
  | "both"
  | "miss"
  | "north-auto"
  | "south-auto"
  | "reload";

export interface ExchangeResult {
  pacesBefore: number;
  paces: number;
  band: RangeBand;
  declared: { north: ActionId; south: ActionId };
  actions: { north: ActionId; south: ActionId };
  coerced: { north: boolean; south: boolean };
  northDraw: DrawRoll | null;
  southDraw: DrawRoll | null;
  outcome: ExchangeOutcome;
  shots: Shot[];
  ammoSpent: { north: number; south: number };
  north: Fighter;
  south: Fighter;
  northDown: boolean;
  southDown: boolean;
  log: string[];
}

export const TRACK_MAX: Record<Track, number> = {
  head: 3,
  chest: 5,
  gut: 3,
  gun: 2,
  off: 2,
  leg: 2,
};

export const ACTIONS: ActionId[] = [
  "stand",
  "quick",
  "aim",
  "fan",
  "cover",
  "step",
  "reload",
];
