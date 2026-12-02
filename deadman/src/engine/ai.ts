/**
 * Saloon policy. Sees the board (pegs, ammo, range) and nothing else.
 * It never receives the opponent's declared action.
 *
 * Mirrors the published Six-Shooter sim: close out of long range, take cover
 * when badly hurt, fan at point blank, aim on a wounded gun arm, and reload
 * only when the cylinder is empty. Otherwise stand firm and take the clean
 * shot. Both seats use it, so a fair duel is a coin flip. The Keeper's edge
 * is the House Drop and nothing else.
 */

import type { ActionId, DuelState, Side } from "./types";
import { coerceAction, isLegal, rangeBand, woundTotal } from "./rules";

export function saloonPolicy(side: Side, state: DuelState): ActionId {
  const me = side === "north" ? state.north : state.south;
  const band = rangeBand(state.paces);
  const wounds = woundTotal(me);
  const badlyHurt = me.head >= 2 || me.chest >= 4 || wounds >= 8;
  const canFan = isLegal(me, "fan");
  const canStep = isLegal(me, "step") && state.paces > 1;
  const canCover = isLegal(me, "cover");

  if (me.ammo <= 0) return "reload";
  if (band === "blank" && canFan) return "fan";
  if (badlyHurt && canCover && !me.cover) return "cover";
  if (me.gun > 0 && (band === "short" || band === "blank")) return "aim";
  if (band === "long" && canStep && !me.cover) return "step";
  return "stand";
}

/** Guarantee a legal card even if a future policy drifts. */
export function chooseAction(side: Side, state: DuelState): ActionId {
  return coerceAction(side === "north" ? state.north : state.south, saloonPolicy(side, state));
}
