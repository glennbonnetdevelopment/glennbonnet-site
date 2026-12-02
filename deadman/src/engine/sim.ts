import type { DieFn, Side } from "./types";
import { chooseAction } from "./ai";
import { freshDuel, resolveExchange, scoreDuel } from "./rules";

export interface SimTally {
  duels: number;
  north: number;
  south: number;
  mutual: number;
  exchanges: number;
  capped: number;
}

export interface SimOptions {
  duels: number;
  houseDrop: boolean;
  /** Cap so a pathological policy cannot spin forever. */
  maxExchanges?: number;
  /** Skip log strings. The engine always builds them; this just ignores the cost of reading them. */
  northName?: string;
  southName?: string;
}

/**
 * Play many full duels. Both seats use the same non-cheating policy.
 * House Drop, when on, treats south as the Saloon Keeper.
 */
export function simulate(die: DieFn, options: SimOptions): SimTally {
  const maxExchanges = options.maxExchanges == null ? 48 : options.maxExchanges;
  const tally: SimTally = {
    duels: 0,
    north: 0,
    south: 0,
    mutual: 0,
    exchanges: 0,
    capped: 0,
  };

  for (let d = 0; d < options.duels; d++) {
    let state = freshDuel();
    let exchanges = 0;
    let winner: Side | "mutual" | "cap" = "cap";
    while (exchanges < maxExchanges) {
      const northAction = chooseAction("north", state);
      const southAction = chooseAction("south", state);
      const result = resolveExchange(state, northAction, southAction, die, {
        houseDrop: options.houseDrop,
        northName: options.northName,
        southName: options.southName,
      });
      exchanges += 1;
      state = { paces: result.paces, north: result.north, south: result.south };
      if (result.northDown || result.southDown) {
        const scored = scoreDuel(result.northDown, result.southDown, exchanges, result.north, result.south);
        winner = scored.winner === "none" ? "cap" : scored.winner;
        break;
      }
    }
    tally.duels += 1;
    tally.exchanges += exchanges;
    if (winner === "north") tally.north += 1;
    else if (winner === "south") tally.south += 1;
    else if (winner === "mutual") tally.mutual += 1;
    else tally.capped += 1;
  }

  return tally;
}
