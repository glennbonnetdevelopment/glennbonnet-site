/**
 * Dead Man's Draw — Piapot Saloon, Six-Shooter rules.
 *
 * Self-contained. No DOM, no localStorage, no globals besides Math.
 * Two d6 for the Draw, two d6 again for the hit. House Drop is opt-in.
 *
 * Source: the Piapot rules sheet (Six-Shooter + Saloon Keeper).
 *   Draw is 2d6 + modifiers. Tied 8+ both fire. Tied 7 or less both miss.
 *   House Drop: tied 7+ only the Keeper (south) fires. Tied 6 or less both miss.
 *   Hit table: 2 hat, 3 off arm, 4 gun arm, 5 leg, 6–7 gut, 8 head,
 *   9–10 chest, 11–12 heart.
 */

import type {
  ActionId,
  DieFn,
  DrawRoll,
  DuelState,
  ExchangeOutcome,
  ExchangeResult,
  Fighter,
  ModifierPart,
  RangeBand,
  Shot,
  Side,
  Track,
  Zone,
} from "./types";
import { ACTIONS, TRACK_MAX } from "./types";

export function freshFighter(): Fighter {
  return {
    ammo: 6,
    cover: false,
    head: 0,
    chest: 0,
    gut: 0,
    gun: 0,
    off: 0,
    leg: 0,
  };
}

export function freshDuel(): DuelState {
  return { paces: 10, north: freshFighter(), south: freshFighter() };
}

export function cloneFighter(f: Fighter): Fighter {
  return {
    ammo: f.ammo,
    cover: f.cover,
    head: f.head,
    chest: f.chest,
    gut: f.gut,
    gun: f.gun,
    off: f.off,
    leg: f.leg,
  };
}

export function cloneDuel(s: DuelState): DuelState {
  return { paces: s.paces, north: cloneFighter(s.north), south: cloneFighter(s.south) };
}

export function otherSide(side: Side): Side {
  return side === "north" ? "south" : "north";
}

export function woundTotal(f: Fighter): number {
  return f.head + f.chest + f.gut + f.gun + f.off + f.leg;
}

export function isDown(f: Fighter): boolean {
  return f.head >= TRACK_MAX.head || f.chest >= TRACK_MAX.chest || woundTotal(f) >= 10;
}

export function rangeBand(paces: number): RangeBand {
  if (paces >= 8) return "long";
  if (paces >= 5) return "medium";
  if (paces >= 3) return "short";
  return "blank";
}

export function bandLabel(band: RangeBand): string {
  if (band === "long") return "long range";
  if (band === "medium") return "medium range";
  if (band === "short") return "short range";
  return "point blank";
}

export function actionName(action: ActionId): string {
  switch (action) {
    case "stand":
      return "Stand Firm";
    case "quick":
      return "Quick Draw";
    case "aim":
      return "Aim";
    case "fan":
      return "Fan the Hammer";
    case "cover":
      return "Take Cover";
    case "step":
      return "Step In";
    case "reload":
      return "Reload";
  }
}

export function zoneName(zone: Zone): string {
  switch (zone) {
    case "hat":
      return "Hat";
    case "off":
      return "Off arm";
    case "gun":
      return "Gun arm";
    case "leg":
      return "Leg";
    case "gut":
      return "Gut";
    case "head":
      return "Head";
    case "chest":
      return "Chest";
    case "heart":
      return "Heart";
  }
}

/** Pegs placed by a resolved zone. Hat is a miss. Heart and chest are 3. */
export function pegsForZone(zone: Zone): number {
  switch (zone) {
    case "hat":
      return 0;
    case "off":
    case "gun":
    case "leg":
      return 1;
    case "gut":
    case "head":
      return 2;
    case "chest":
    case "heart":
      return 3;
  }
}

export function zoneFromSum(sum: number): Zone {
  if (sum <= 2) return "hat";
  if (sum === 3) return "off";
  if (sum === 4) return "gun";
  if (sum === 5) return "leg";
  if (sum <= 7) return "gut";
  if (sum === 8) return "head";
  if (sum <= 10) return "chest";
  return "heart";
}

export function isLegal(f: Fighter, action: ActionId): boolean {
  if (f.ammo <= 0) return action === "reload";
  if (action === "fan") return f.ammo >= 3 && f.off === 0;
  if (action === "step" || action === "cover") return f.leg === 0;
  return true;
}

export function legalActions(f: Fighter): ActionId[] {
  const out: ActionId[] = [];
  for (let i = 0; i < ACTIONS.length; i++) {
    if (isLegal(f, ACTIONS[i])) out.push(ACTIONS[i]);
  }
  return out;
}

export function illegalReason(f: Fighter, action: ActionId): string | null {
  if (isLegal(f, action)) return null;
  if (f.ammo <= 0) return "Cylinder's empty. You have to reload.";
  if (action === "fan" && f.off > 0) return "Off arm is hit. You can't fan.";
  if (action === "fan" && f.ammo < 3) return "Need 3 bullets to fan the hammer.";
  if ((action === "step" || action === "cover") && f.leg > 0) {
    return "Leg wound. You can't step in or take cover.";
  }
  return "You can't do that.";
}

/** An illegal declaration becomes Stand Firm, or Reload when the gun is empty. */
export function coerceAction(f: Fighter, action: ActionId): ActionId {
  if (isLegal(f, action)) return action;
  if (f.ammo <= 0) return "reload";
  return "stand";
}

export function ammoCost(action: ActionId): number {
  if (action === "reload") return 0;
  if (action === "fan") return 3;
  return 1;
}

/**
 * Cover after the step-and-cover phase, before dice.
 * Fan and Step In leave cover. Take Cover puts you in it. Anything else keeps it.
 */
export function coverAfter(wasCover: boolean, action: ActionId): boolean {
  if (action === "fan" || action === "step") return false;
  if (action === "cover") return true;
  return wasCover;
}

export function modifierParts(
  action: ActionId,
  fighter: Fighter,
  band: RangeBand,
  inCover: boolean,
): ModifierPart[] {
  const shooting: ActionId = action === "step" ? "stand" : action;
  const parts: ModifierPart[] = [];
  const gun = Math.min(fighter.gun, 2);
  if (gun > 0) parts.push({ label: gun === 1 ? "gun arm" : "gun arm ×2", value: -gun });
  if (fighter.gut > 0) parts.push({ label: "gut", value: -1 });
  if (fighter.leg >= 2) parts.push({ label: "crippled leg", value: -1 });
  if (band === "long") parts.push({ label: "long range", value: -1 });
  else if (band === "short") parts.push({ label: "short range", value: 1 });
  else if (band === "blank") parts.push({ label: "point blank", value: 2 });
  if (shooting === "quick") parts.push({ label: "Quick Draw", value: 2 });
  if (shooting === "aim") {
    parts.push({ label: "Aim", value: -1 });
    if (band === "long") parts.push({ label: "Aim cancels long range", value: 1 });
  }
  if (shooting === "fan") {
    parts.push({ label: "Fan the Hammer", value: band === "blank" ? 0 : -2 });
  }
  if (inCover) parts.push({ label: "in cover", value: -1 });
  return parts;
}

export function sumParts(parts: ModifierPart[]): number {
  let m = 0;
  for (let i = 0; i < parts.length; i++) m += parts[i].value;
  return m;
}

export function drawModifier(
  action: ActionId,
  fighter: Fighter,
  band: RangeBand,
  inCover: boolean,
): number {
  return sumParts(modifierParts(action, fighter, band, inCover));
}

function roll2(die: DieFn): [number, number] {
  return [die(), die()];
}

function sum2(pair: [number, number]): number {
  return pair[0] + pair[1];
}

/**
 * One hit-zone resolution.
 * Order matches the sheet: Quick Draw shifts first (minimum 2), a short-range
 * Hat is rerolled once, long range turns a Heart into Chest, point blank turns
 * a Hat into an Off-arm graze, then cover swallows a 2–3 and turns a Heart
 * into Chest.
 */
export function resolveShot(
  action: ActionId,
  band: RangeBand,
  targetCover: boolean,
  die: DieFn,
): { throws: [number, number][]; kept: number; zone: Zone; pegs: number; notes: string[] } {
  const shooting: ActionId = action === "step" ? "stand" : action;
  const notes: string[] = [];
  const throws: [number, number][] = [];

  let kept: number;
  if (shooting === "aim") {
    const a = roll2(die);
    const b = roll2(die);
    throws.push(a, b);
    const sa = sum2(a);
    const sb = sum2(b);
    kept = sa >= sb ? sa : sb;
    notes.push("Aim keeps " + kept + " from " + sa + " and " + sb);
  } else {
    const a = roll2(die);
    throws.push(a);
    kept = sum2(a);
  }

  let value = kept;
  if (shooting === "quick") {
    const shifted = value - 1;
    value = shifted < 2 ? 2 : shifted;
    notes.push("Quick Draw shifts the hit from " + kept + " to " + value);
  }

  if (band === "short" && value === 2) {
    const again = roll2(die);
    throws.push(again);
    value = sum2(again);
    notes.push("Short range rerolls the Hat: " + again[0] + "+" + again[1] + " = " + value);
  }

  let zone = zoneFromSum(value);

  if (band === "long" && zone === "heart") {
    zone = "chest";
    notes.push("Long range: Heart counts as Chest");
  }
  if (band === "blank" && zone === "hat") {
    zone = "off";
    notes.push("Point blank: Hat becomes an Off-arm graze");
  }
  if (targetCover) {
    if (zone === "hat" || zone === "off") {
      zone = "hat";
      notes.push("Cover: a 2 or 3 misses");
    } else if (zone === "heart") {
      zone = "chest";
      notes.push("Cover: Heart counts as Chest");
    }
  }

  return { throws, kept, zone, pegs: pegsForZone(zone), notes };
}

function pour(f: Fighter, track: Track, n: number): number {
  const space = TRACK_MAX[track] - f[track];
  const put = n < space ? n : space;
  f[track] += put;
  return n - put;
}

/** Place pegs. Overflow goes to chest, then head. Extra pegs with nowhere to sit are lost. */
export function applyWound(f: Fighter, zone: Zone): Fighter {
  const next = cloneFighter(f);
  const pegs = pegsForZone(zone);
  if (pegs <= 0 || zone === "hat") return next;

  const dest: Track = zone === "heart" ? "chest" : (zone as Track);
  let left = pour(next, dest, pegs);
  if (left > 0 && dest !== "chest") left = pour(next, "chest", left);
  if (left > 0 && dest !== "head") pour(next, "head", left);
  return next;
}

function formatRoll(dice: [number, number], parts: ModifierPart[], mod: number, total: number): string {
  const base = dice[0] + "+" + dice[1];
  if (parts.length === 0) return base + " = " + total;
  const bits: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const v = parts[i].value;
    if (v === 0) {
      bits.push(parts[i].label);
      continue;
    }
    const sign = v > 0 ? "+" : "";
    bits.push(sign + v + " " + parts[i].label);
  }
  const sign = mod > 0 ? "+" : "";
  return base + " " + bits.join(", ") + " (" + sign + mod + ") = " + total;
}

function shotLine(shot: Shot, targetName: string): string {
  const pairs: string[] = [];
  for (let i = 0; i < shot.throws.length; i++) {
    const t = shot.throws[i];
    pairs.push(t[0] + "+" + t[1] + "=" + (t[0] + t[1]));
  }
  const pegText =
    shot.pegs === 0
      ? "No wound."
      : shot.pegs === 1
        ? "1 peg."
        : shot.pegs + " pegs.";
  const extra = shot.notes.length ? " " + shot.notes.join(". ") + "." : "";
  return (
    targetName +
    ": " +
    pairs.join(", ") +
    "." +
    extra +
    " " +
    zoneName(shot.zone) +
    ". " +
    pegText
  );
}

export interface ResolveOptions {
  houseDrop: boolean;
  /** Display names for the log. */
  northName?: string;
  southName?: string;
}

/**
 * Resolve one simultaneous exchange.
 * Does not mutate `state`. South is the Saloon Keeper when houseDrop is set.
 */
export function resolveExchange(
  state: DuelState,
  northDeclared: ActionId,
  southDeclared: ActionId,
  die: DieFn,
  options: ResolveOptions,
): ExchangeResult {
  const northName = options.northName || "North";
  const southName = options.southName || "South";
  const log: string[] = [];

  const nAct = coerceAction(state.north, northDeclared);
  const sAct = coerceAction(state.south, southDeclared);
  const nCoerced = nAct !== northDeclared;
  const sCoerced = sAct !== southDeclared;

  if (nCoerced) {
    log.push(northName + " can't play " + actionName(northDeclared) + ", so it's " + actionName(nAct) + ".");
  }
  if (sCoerced) {
    log.push(southName + " can't play " + actionName(southDeclared) + ", so it's " + actionName(sAct) + ".");
  }

  let steps = 0;
  if (nAct === "step") steps += 1;
  if (sAct === "step") steps += 1;
  const paces = Math.max(1, state.paces - steps);
  const band = rangeBand(paces);

  let north = cloneFighter(state.north);
  let south = cloneFighter(state.south);
  north.cover = coverAfter(state.north.cover, nAct);
  south.cover = coverAfter(state.south.cover, sAct);

  if (steps === 1) {
    const who = nAct === "step" ? northName : southName;
    log.push(who + " steps in. The peg moves to " + paces + ".");
  } else if (steps === 2) {
    log.push("Both step in. The peg moves to " + paces + ".");
  }
  if (nAct === "cover" && !state.north.cover) log.push(northName + " drops a peg in Cover.");
  if (sAct === "cover" && !state.south.cover) log.push(southName + " drops a peg in Cover.");
  if (nAct === "fan" && state.north.cover) log.push(northName + " leaves cover to fan the hammer.");
  if (sAct === "fan" && state.south.cover) log.push(southName + " leaves cover to fan the hammer.");
  if (nAct === "step" && state.north.cover) log.push(northName + " leaves cover.");
  if (sAct === "step" && state.south.cover) log.push(southName + " leaves cover.");

  log.push(actionName(nAct) + " for " + northName + ". " + actionName(sAct) + " for " + southName + ".");

  const northReloads = nAct === "reload";
  const southReloads = sAct === "reload";

  let northDraw: DrawRoll | null = null;
  let southDraw: DrawRoll | null = null;
  let outcome: ExchangeOutcome;
  let northFires = false;
  let southFires = false;
  let northSpend = false;
  let southSpend = false;

  if (northReloads && southReloads) {
    outcome = "reload";
    north.ammo = 6;
    south.ammo = 6;
    log.push("Both reload. Cylinders back to six. Nobody fires.");
  } else if (northReloads) {
    outcome = "south-auto";
    north.ammo = 6;
    southFires = true;
    southSpend = true;
    log.push(northName + " reloads to six. " + southName + " fires with no Draw.");
  } else if (southReloads) {
    outcome = "north-auto";
    south.ammo = 6;
    northFires = true;
    northSpend = true;
    log.push(southName + " reloads to six. " + northName + " fires with no Draw.");
  } else {
    const nParts = modifierParts(nAct, state.north, band, north.cover);
    const sParts = modifierParts(sAct, state.south, band, south.cover);
    const nMod = sumParts(nParts);
    const sMod = sumParts(sParts);
    const nd = roll2(die);
    const sd = roll2(die);
    const nTotal = nd[0] + nd[1] + nMod;
    const sTotal = sd[0] + sd[1] + sMod;
    northDraw = { dice: nd, modifier: nMod, parts: nParts, total: nTotal };
    southDraw = { dice: sd, modifier: sMod, parts: sParts, total: sTotal };
    log.push(northName + " rolls " + formatRoll(nd, nParts, nMod, nTotal) + ".");
    log.push(southName + " rolls " + formatRoll(sd, sParts, sMod, sTotal) + ".");

    if (nTotal > sTotal) {
      outcome = "north";
      northFires = true;
      northSpend = true;
      log.push(northName + " wins the Draw and fires.");
    } else if (sTotal > nTotal) {
      outcome = "south";
      southFires = true;
      southSpend = true;
      log.push(southName + " wins the Draw and fires.");
    } else if (options.houseDrop) {
      if (nTotal >= 7) {
        outcome = "south";
        southFires = true;
        southSpend = true;
        log.push("Tie at " + nTotal + ". House Drop: only the Saloon Keeper fires.");
      } else {
        outcome = "miss";
        northSpend = true;
        southSpend = true;
        log.push("Tie at " + nTotal + ". Both miss, and the lead is still spent.");
      }
    } else if (nTotal >= 8) {
      outcome = "both";
      northFires = true;
      southFires = true;
      northSpend = true;
      southSpend = true;
      log.push("Tie at " + nTotal + ". Both shots go off.");
    } else {
      outcome = "miss";
      northSpend = true;
      southSpend = true;
      log.push("Tie at " + nTotal + ". Both miss, and the lead is still spent.");
    }
  }

  const shots: Shot[] = [];

  function fire(shooter: Side, action: ActionId, targetCover: boolean, target: Fighter, targetName: string): Fighter {
    const volley = action === "fan" ? 2 : 1;
    let body = target;
    for (let i = 0; i < volley; i++) {
      const hit = resolveShot(action, band, targetCover, die);
      const shot: Shot = {
        shooter,
        action,
        throws: hit.throws,
        kept: hit.kept,
        zone: hit.zone,
        pegs: hit.pegs,
        notes: hit.notes,
      };
      shots.push(shot);
      body = applyWound(body, hit.zone);
      const prefix = volley === 2 ? (i === 0 ? "First barrel. " : "Second barrel. ") : "";
      log.push(prefix + shotLine(shot, targetName));
    }
    return body;
  }

  // North's lead lands first, then South's. Down is checked only after both.
  if (northFires) {
    south = fire("north", nAct, south.cover, south, southName);
  }
  if (southFires) {
    north = fire("south", sAct, north.cover, north, northName);
  }

  const spent = { north: 0, south: 0 };
  if (northSpend && !northReloads) {
    spent.north = ammoCost(nAct);
    north.ammo -= spent.north;
    if (north.ammo < 0) north.ammo = 0;
  }
  if (southSpend && !southReloads) {
    spent.south = ammoCost(sAct);
    south.ammo -= spent.south;
    if (south.ammo < 0) south.ammo = 0;
  }

  const northDown = isDown(north);
  const southDown = isDown(south);
  if (northDown && southDown) log.push("Both gunslingers are down.");
  else if (northDown) log.push(northName + " is down.");
  else if (southDown) log.push(southName + " is down.");

  return {
    pacesBefore: state.paces,
    paces,
    band,
    declared: { north: northDeclared, south: southDeclared },
    actions: { north: nAct, south: sAct },
    coerced: { north: nCoerced, south: sCoerced },
    northDraw,
    southDraw,
    outcome,
    shots,
    ammoSpent: spent,
    north,
    south,
    northDown,
    southDown,
    log,
  };
}

export interface DuelScore {
  winner: Side | "mutual" | "none";
  northPoints: number;
  southPoints: number;
  notes: string[];
}

/** Points for a finished duel. Mutual downs score 2 each and award no round. */
export function scoreDuel(
  northDown: boolean,
  southDown: boolean,
  exchanges: number,
  north: Fighter,
  south: Fighter,
): DuelScore {
  const notes: string[] = [];
  if (northDown && southDown) {
    notes.push("Mutual down. 2 points each. The duel is replayed. No rounds peg.");
    return { winner: "mutual", northPoints: 2, southPoints: 2, notes };
  }
  if (!northDown && !southDown) {
    return { winner: "none", northPoints: 0, southPoints: 0, notes };
  }
  const winner: Side = southDown && !northDown ? "north" : "south";
  const winnerBody = winner === "north" ? north : south;
  const loserBody = winner === "north" ? south : north;
  let points = 5;
  notes.push("Win the duel: 5.");
  if (loserBody.head >= TRACK_MAX.head) {
    points += 3;
    notes.push("Headshot finish: +3.");
  }
  if (exchanges <= 3) {
    points += 2;
    notes.push("Won in " + exchanges + " exchanges: +2.");
  }
  if (woundTotal(winnerBody) === 0) {
    points += 2;
    notes.push("Clean leather: +2.");
  }
  if (winnerBody.gun >= 2) {
    points += 1;
    notes.push("Grit: +1.");
  }
  return {
    winner,
    northPoints: winner === "north" ? points : 0,
    southPoints: winner === "south" ? points : 0,
    notes,
  };
}

/** Last Man Standing, awarded once to the gunslinger who takes the match. */
export const MATCH_BONUS = 5;

export function realDie(): DieFn {
  return function () {
    return 1 + Math.floor(Math.random() * 6);
  };
}

/** Mulberry32. Returns floats in [0, 1). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dieFromRng(rng: () => number): DieFn {
  return function () {
    return 1 + Math.floor(rng() * 6);
  };
}

/** Scripted faces. Throws if the queue runs dry, so a short script fails loud. */
export function scriptedDie(faces: number[]): DieFn {
  let i = 0;
  return function () {
    if (i >= faces.length) {
      throw new Error("scripted die ran out at index " + i);
    }
    const face = faces[i];
    i += 1;
    return face;
  };
}
