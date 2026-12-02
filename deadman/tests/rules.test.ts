import { describe, expect, it } from "vitest";
import {
  applyWound,
  dieFromRng,
  drawModifier,
  freshDuel,
  freshFighter,
  isDown,
  isLegal,
  legalActions,
  makeRng,
  rangeBand,
  resolveExchange,
  resolveShot,
  scoreDuel,
  scriptedDie,
  woundTotal,
  zoneFromSum,
} from "../src/engine/rules";
import type { Fighter } from "../src/engine/types";
import { chooseAction, saloonPolicy } from "../src/engine/ai";
import { simulate } from "../src/engine/sim";

function fighter(partial: Partial<Fighter>): Fighter {
  return { ...freshFighter(), ...partial };
}

describe("hit table", () => {
  it("maps every 2d6 sum", () => {
    expect(zoneFromSum(2)).toBe("hat");
    expect(zoneFromSum(3)).toBe("off");
    expect(zoneFromSum(4)).toBe("gun");
    expect(zoneFromSum(5)).toBe("leg");
    expect(zoneFromSum(6)).toBe("gut");
    expect(zoneFromSum(7)).toBe("gut");
    expect(zoneFromSum(8)).toBe("head");
    expect(zoneFromSum(9)).toBe("chest");
    expect(zoneFromSum(10)).toBe("chest");
    expect(zoneFromSum(11)).toBe("heart");
    expect(zoneFromSum(12)).toBe("heart");
  });

  it("places the sheet's peg counts", () => {
    const duel = freshDuel();
    duel.paces = 6;
    const cases: [number, number, string, number, string][] = [
      [1, 1, "hat", 0, "hat"],
      [1, 2, "off", 1, "off"],
      [1, 3, "gun", 1, "gun"],
      [2, 3, "leg", 1, "leg"],
      [3, 3, "gut", 2, "gut"],
      [3, 4, "gut", 2, "gut"],
      [4, 4, "head", 2, "head"],
      [4, 5, "chest", 3, "chest"],
      [4, 6, "chest", 3, "chest"],
      [5, 6, "heart", 3, "chest"],
      [6, 6, "heart", 3, "chest"],
    ];
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      // North wins the draw 12 to 2, then the scripted hit.
      const die = scriptedDie([6, 6, 1, 1, c[0], c[1]]);
      const result = resolveExchange(duel, "stand", "stand", die, { houseDrop: false });
      expect(result.shots.length).toBe(1);
      expect(result.shots[0].zone).toBe(c[2]);
      expect(result.shots[0].pegs).toBe(c[3]);
      if (c[2] === "hat") expect(woundTotal(result.south)).toBe(0);
      else expect(result.south[c[4] as "chest"]).toBe(c[3]);
    }
  });
});

describe("hit transforms", () => {
  it("Quick Draw subtracts 1, and never goes below 2", () => {
    const hat = resolveShot("quick", "medium", false, scriptedDie([1, 1]));
    expect(hat.zone).toBe("hat");
    const off = resolveShot("quick", "medium", false, scriptedDie([1, 2]));
    expect(off.zone).toBe("hat");
    const gun = resolveShot("quick", "medium", false, scriptedDie([1, 3]));
    expect(gun.zone).toBe("off");
    const heart = resolveShot("quick", "medium", false, scriptedDie([6, 6]));
    expect(heart.zone).toBe("heart");
  });

  it("Aim rolls twice and keeps the higher total", () => {
    const shot = resolveShot("aim", "medium", false, scriptedDie([1, 1, 6, 5]));
    expect(shot.kept).toBe(11);
    expect(shot.zone).toBe("heart");
    expect(shot.throws.length).toBe(2);
  });

  it("long range turns a Heart into Chest, including after Quick Draw", () => {
    const plain = resolveShot("stand", "long", false, scriptedDie([6, 6]));
    expect(plain.zone).toBe("chest");
    const shifted = resolveShot("quick", "long", false, scriptedDie([6, 6]));
    expect(shifted.zone).toBe("chest");
  });

  it("short range rerolls a Hat once and keeps the second throw", () => {
    const recovered = resolveShot("stand", "short", false, scriptedDie([1, 1, 4, 5]));
    expect(recovered.zone).toBe("chest");
    const stillHat = resolveShot("stand", "short", false, scriptedDie([1, 1, 1, 1]));
    expect(stillHat.zone).toBe("hat");
    expect(stillHat.throws.length).toBe(2);
  });

  it("Quick Draw into a Hat is what short range rerolls", () => {
    const shot = resolveShot("quick", "short", false, scriptedDie([1, 2, 3, 3]));
    expect(shot.zone).toBe("gut");
  });

  it("point blank turns a Hat into an Off-arm graze", () => {
    const shot = resolveShot("stand", "blank", false, scriptedDie([1, 1]));
    expect(shot.zone).toBe("off");
  });

  it("cover turns 2–3 into a miss and a Heart into Chest", () => {
    expect(resolveShot("stand", "medium", true, scriptedDie([1, 1])).zone).toBe("hat");
    expect(resolveShot("stand", "medium", true, scriptedDie([1, 2])).zone).toBe("hat");
    expect(resolveShot("stand", "medium", true, scriptedDie([1, 3])).zone).toBe("gun");
    expect(resolveShot("stand", "medium", true, scriptedDie([6, 6])).zone).toBe("chest");
  });

  it("point-blank Hat becomes Off arm, then cover misses it", () => {
    const shot = resolveShot("stand", "blank", true, scriptedDie([1, 1]));
    expect(shot.zone).toBe("hat");
    expect(shot.pegs).toBe(0);
  });

  it("Quick Draw into a 3 misses against cover", () => {
    const shot = resolveShot("quick", "medium", true, scriptedDie([1, 3]));
    expect(shot.zone).toBe("hat");
  });
});

describe("draw modifiers", () => {
  const healthy = freshFighter();

  it("uses the sheet's action and range numbers", () => {
    expect(drawModifier("stand", healthy, "medium", false)).toBe(0);
    expect(drawModifier("quick", healthy, "medium", false)).toBe(2);
    expect(drawModifier("aim", healthy, "medium", false)).toBe(-1);
    // Long −1, Aim −1, and Aim gives the range penalty back. Net −1, not −2.
    expect(drawModifier("aim", healthy, "long", false)).toBe(-1);
    expect(drawModifier("fan", healthy, "medium", false)).toBe(-2);
    expect(drawModifier("fan", healthy, "blank", false)).toBe(2);
    expect(drawModifier("fan", healthy, "long", false)).toBe(-3);
    expect(drawModifier("cover", healthy, "medium", true)).toBe(-1);
    expect(drawModifier("stand", healthy, "long", false)).toBe(-1);
    expect(drawModifier("stand", healthy, "short", false)).toBe(1);
    expect(drawModifier("stand", healthy, "blank", false)).toBe(2);
    expect(drawModifier("quick", healthy, "blank", true)).toBe(3);
    expect(drawModifier("step", healthy, "short", false)).toBe(1);
  });

  it("stacks wounds and does not stack a second gut", () => {
    expect(drawModifier("stand", fighter({ gun: 1 }), "medium", false)).toBe(-1);
    expect(drawModifier("stand", fighter({ gun: 2 }), "medium", false)).toBe(-2);
    expect(drawModifier("stand", fighter({ gut: 1 }), "medium", false)).toBe(-1);
    expect(drawModifier("stand", fighter({ gut: 3 }), "medium", false)).toBe(-1);
    expect(drawModifier("stand", fighter({ leg: 1 }), "medium", false)).toBe(0);
    expect(drawModifier("stand", fighter({ leg: 2 }), "medium", false)).toBe(-1);
    expect(drawModifier("stand", fighter({ off: 2 }), "medium", false)).toBe(0);
    expect(drawModifier("stand", fighter({ gun: 2, gut: 2, leg: 2 }), "long", true)).toBe(-6);
  });
});

describe("ties, House Drop, and ammo", () => {
  function at(paces: number) {
    const duel = freshDuel();
    duel.paces = paces;
    return duel;
  }

  it("tied 8 or more: both fire", () => {
    const result = resolveExchange(at(6), "stand", "stand", scriptedDie([4, 4, 4, 4, 6, 6, 1, 1]), {
      houseDrop: false,
    });
    expect(result.outcome).toBe("both");
    expect(result.shots.length).toBe(2);
    expect(result.north.ammo).toBe(5);
    expect(result.south.ammo).toBe(5);
    expect(result.north.chest).toBe(0);
    expect(result.south.chest).toBe(3);
  });

  it("tied 7 or less: both miss and still spend a bullet", () => {
    const result = resolveExchange(at(6), "stand", "stand", scriptedDie([3, 4, 3, 4]), {
      houseDrop: false,
    });
    expect(result.outcome).toBe("miss");
    expect(result.shots.length).toBe(0);
    expect(result.north.ammo).toBe(5);
    expect(result.south.ammo).toBe(5);
    expect(result.northDraw && result.northDraw.total).toBe(7);
  });

  it("a lower tie also misses", () => {
    const result = resolveExchange(at(6), "stand", "stand", scriptedDie([1, 2, 1, 2]), {
      houseDrop: false,
    });
    expect(result.outcome).toBe("miss");
    expect(result.ammoSpent).toEqual({ north: 1, south: 1 });
  });

  it("House Drop: tied 7 or more, only the Keeper fires", () => {
    const seven = resolveExchange(at(6), "stand", "stand", scriptedDie([3, 4, 1, 6, 1, 2]), {
      houseDrop: true,
    });
    expect(seven.northDraw && seven.northDraw.total).toBe(7);
    expect(seven.outcome).toBe("south");
    expect(seven.shots.length).toBe(1);
    expect(seven.shots[0].shooter).toBe("south");
    expect(seven.north.ammo).toBe(6);
    expect(seven.south.ammo).toBe(5);
    expect(seven.north.off).toBe(1);

    const eight = resolveExchange(at(6), "fan", "stand", scriptedDie([5, 5, 4, 4, 2, 3]), {
      houseDrop: true,
    });
    expect(eight.northDraw && eight.northDraw.total).toBe(8);
    expect(eight.shots.length).toBe(1);
    expect(eight.north.ammo).toBe(6);
    expect(eight.south.ammo).toBe(5);
  });

  it("House Drop: tied 6 or less is still a both-miss", () => {
    const result = resolveExchange(at(6), "stand", "stand", scriptedDie([3, 3, 2, 4]), {
      houseDrop: true,
    });
    expect(result.northDraw && result.northDraw.total).toBe(6);
    expect(result.outcome).toBe("miss");
    expect(result.shots.length).toBe(0);
    expect(result.ammoSpent).toEqual({ north: 1, south: 1 });
  });

  it("the higher Draw fires and the loser keeps the bullet", () => {
    const result = resolveExchange(at(6), "quick", "stand", scriptedDie([3, 3, 5, 6, 4, 4]), {
      houseDrop: false,
    });
    expect(result.northDraw && result.northDraw.total).toBe(8);
    expect(result.southDraw && result.southDraw.total).toBe(11);
    expect(result.outcome).toBe("south");
    expect(result.north.ammo).toBe(6);
    expect(result.south.ammo).toBe(5);
    expect(result.shots.length).toBe(1);
  });

  it("Fan the Hammer spends 3 and rolls two hits only if it fires", () => {
    const win = resolveExchange(at(6), "fan", "stand", scriptedDie([6, 6, 1, 1, 4, 4, 5, 5]), {
      houseDrop: false,
    });
    expect(win.outcome).toBe("north");
    expect(win.shots.length).toBe(2);
    expect(win.north.ammo).toBe(3);
    expect(win.south.ammo).toBe(6);
    expect(win.south.head).toBe(2);
    expect(win.south.chest).toBe(3);

    const miss = resolveExchange(at(6), "fan", "fan", scriptedDie([6, 2, 6, 2]), {
      houseDrop: false,
    });
    // 8 − 2 = 6, tie under 8, both miss, each spends 3.
    expect(miss.northDraw && miss.northDraw.total).toBe(6);
    expect(miss.outcome).toBe("miss");
    expect(miss.north.ammo).toBe(3);
    expect(miss.south.ammo).toBe(3);
    expect(miss.shots.length).toBe(0);
  });

  it("a reload fills the cylinder and the other gun fires with no Draw roll", () => {
    const result = resolveExchange(at(6), "reload", "aim", scriptedDie([1, 2, 6, 6]), {
      houseDrop: false,
    });
    expect(result.outcome).toBe("south-auto");
    expect(result.northDraw).toBeNull();
    expect(result.southDraw).toBeNull();
    expect(result.north.ammo).toBe(6);
    expect(result.south.ammo).toBe(5);
    expect(result.shots.length).toBe(1);
    expect(result.shots[0].zone).toBe("heart");
  });

  it("two reloads and nobody shoots", () => {
    const hurt = at(6);
    hurt.north.ammo = 1;
    hurt.south.ammo = 2;
    const result = resolveExchange(hurt, "reload", "reload", scriptedDie([]), { houseDrop: false });
    expect(result.outcome).toBe("reload");
    expect(result.north.ammo).toBe(6);
    expect(result.south.ammo).toBe(6);
    expect(result.shots.length).toBe(0);
  });
});

describe("range, cover, and illegal actions", () => {
  it("names the four range bands", () => {
    expect(rangeBand(10)).toBe("long");
    expect(rangeBand(8)).toBe("long");
    expect(rangeBand(7)).toBe("medium");
    expect(rangeBand(5)).toBe("medium");
    expect(rangeBand(4)).toBe("short");
    expect(rangeBand(3)).toBe("short");
    expect(rangeBand(2)).toBe("blank");
    expect(rangeBand(1)).toBe("blank");
  });

  it("Step In moves the peg first and shoots as Stand Firm at the new range", () => {
    const duel = freshDuel();
    const one = resolveExchange(duel, "step", "stand", scriptedDie([6, 5, 1, 1, 3, 3]), {
      houseDrop: false,
    });
    expect(one.paces).toBe(9);
    expect(one.band).toBe("long");
    expect(one.northDraw && one.northDraw.modifier).toBe(-1);
    expect(one.outcome).toBe("north");

    const both = resolveExchange(duel, "step", "step", scriptedDie([5, 4, 5, 4, 2, 2, 2, 2]), {
      houseDrop: false,
    });
    expect(both.paces).toBe(8);
    // 9 − 1 long range = 8, so the tie is high enough that both fire.
    expect(both.northDraw && both.northDraw.total).toBe(8);
    expect(both.outcome).toBe("both");
  });

  it("two steps never walk past 1", () => {
    const duel = freshDuel();
    duel.paces = 2;
    const result = resolveExchange(duel, "step", "step", scriptedDie([1, 1, 1, 1]), {
      houseDrop: false,
    });
    expect(result.paces).toBe(1);
    expect(result.band).toBe("blank");
    expect(result.northDraw && result.northDraw.modifier).toBe(2);
    expect(result.outcome).toBe("miss");
  });

  it("Take Cover is up before the incoming shot, and it lasts", () => {
    const duel = freshDuel();
    duel.paces = 6;
    const covered = resolveExchange(duel, "cover", "stand", scriptedDie([1, 1, 6, 6, 1, 2]), {
      houseDrop: false,
    });
    expect(covered.north.cover).toBe(true);
    expect(covered.outcome).toBe("south");
    expect(covered.shots[0].zone).toBe("hat");
    expect(covered.north.off).toBe(0);

    const still = resolveExchange(
      { paces: 6, north: covered.north, south: covered.south },
      "stand",
      "stand",
      scriptedDie([1, 1, 6, 6, 6, 6]),
      { houseDrop: false },
    );
    expect(still.north.cover).toBe(true);
    expect(still.northDraw && still.northDraw.modifier).toBe(-1);
    expect(still.shots[0].zone).toBe("chest");
  });

  it("Fan and Step In leave cover before dice", () => {
    const duel = freshDuel();
    duel.paces = 6;
    duel.north.cover = true;
    duel.south.cover = true;
    const fanned = resolveExchange(duel, "fan", "stand", scriptedDie([1, 1, 3, 3, 1, 2]), {
      houseDrop: false,
    });
    expect(fanned.north.cover).toBe(false);
    expect(fanned.south.cover).toBe(true);
    // North left cover, so South's 3 is not swallowed.
    expect(fanned.outcome).toBe("south");
    expect(fanned.north.off).toBe(1);

    const stepped = resolveExchange(duel, "stand", "step", scriptedDie([6, 6, 1, 1, 1, 2]), {
      houseDrop: false,
    });
    expect(stepped.south.cover).toBe(false);
    expect(stepped.paces).toBe(5);
    expect(stepped.south.off).toBe(1);
  });

  it("blocks Fan, Step, and Cover, and an empty gun must reload", () => {
    const off = fighter({ off: 1, ammo: 6 });
    expect(isLegal(off, "fan")).toBe(false);
    expect(legalActions(fighter({ ammo: 2 })).indexOf("fan")).toBe(-1);
    expect(isLegal(fighter({ leg: 1 }), "step")).toBe(false);
    expect(isLegal(fighter({ leg: 1 }), "cover")).toBe(false);
    expect(isLegal(fighter({ leg: 1 }), "fan")).toBe(true);
    expect(legalActions(fighter({ ammo: 0 }))).toEqual(["reload"]);

    const duel = freshDuel();
    duel.paces = 6;
    duel.north = fighter({ off: 1, ammo: 6 });
    duel.south = fighter({ ammo: 0 });
    const result = resolveExchange(duel, "fan", "stand", scriptedDie([4, 4, 3, 3]), {
      houseDrop: false,
    });
    expect(result.actions.north).toBe("stand");
    expect(result.actions.south).toBe("reload");
    expect(result.coerced.north).toBe(true);
    expect(result.coerced.south).toBe(true);
    expect(result.outcome).toBe("north-auto");
    expect(result.south.ammo).toBe(6);
  });

  it("does not mutate the duel you handed it", () => {
    const duel = freshDuel();
    const snapshot = JSON.stringify(duel);
    resolveExchange(duel, "fan", "step", scriptedDie([6, 6, 1, 1, 5, 5, 4, 4]), { houseDrop: false });
    expect(JSON.stringify(duel)).toBe(snapshot);
  });
});

describe("wounds and downs", () => {
  it("overflows a full track into chest, then head", () => {
    const gutFull = applyWound(fighter({ gut: 2, ammo: 6 }), "gut");
    expect(gutFull.gut).toBe(3);
    expect(gutFull.chest).toBe(1);

    const chestFull = applyWound(fighter({ chest: 4 }), "heart");
    expect(chestFull.chest).toBe(5);
    expect(chestFull.head).toBe(2);
    expect(isDown(chestFull)).toBe(true);

    const headFull = applyWound(fighter({ head: 2 }), "head");
    expect(headFull.head).toBe(3);
    expect(headFull.chest).toBe(1);
    expect(isDown(headFull)).toBe(true);
  });

  it("downs on a full head, a full chest, or 10 pegs", () => {
    expect(isDown(fighter({ head: 3 }))).toBe(true);
    expect(isDown(fighter({ chest: 5 }))).toBe(true);
    expect(isDown(fighter({ head: 2 }))).toBe(false);
    expect(isDown(fighter({ chest: 4 }))).toBe(false);
    const nine = fighter({ gut: 3, gun: 2, off: 2, leg: 2 });
    expect(woundTotal(nine)).toBe(9);
    expect(isDown(nine)).toBe(false);
    const ten = applyWound(nine, "gun");
    expect(ten.chest).toBe(1);
    expect(woundTotal(ten)).toBe(10);
    expect(isDown(ten)).toBe(true);
  });

  it("one hit cannot drop a fresh gunslinger, and a double fan can", () => {
    const duel = freshDuel();
    duel.paces = 2;
    const one = resolveExchange(duel, "stand", "reload", scriptedDie([6, 6]), { houseDrop: false });
    expect(one.southDown).toBe(false);
    expect(one.south.chest).toBe(3);

    const fan = resolveExchange(duel, "fan", "reload", scriptedDie([4, 5, 4, 6]), { houseDrop: false });
    expect(fan.south.chest).toBe(5);
    expect(fan.south.head).toBe(1);
    expect(fan.southDown).toBe(true);
    expect(fan.northDown).toBe(false);
  });

  it("a mutual down scores 2 each and a clean headshot scores the bonuses", () => {
    const mutual = scoreDuel(true, true, 4, freshFighter(), freshFighter());
    expect(mutual.winner).toBe("mutual");
    expect(mutual.northPoints).toBe(2);
    expect(mutual.southPoints).toBe(2);

    const winner = freshFighter();
    winner.gun = 2;
    const loser = freshFighter();
    loser.head = 3;
    const scored = scoreDuel(false, true, 3, winner, loser);
    expect(scored.winner).toBe("north");
    // 5 win + 3 headshot + 2 quick + 1 grit. Gun wounds spoil clean leather.
    expect(scored.northPoints).toBe(11);
    expect(scored.southPoints).toBe(0);
  });
});

describe("saloon policy", () => {
  it("only looks at the board, and every card it plays is legal", () => {
    const duel = freshDuel();
    expect(saloonPolicy("north", duel)).toBe("step");
    duel.north.ammo = 0;
    expect(chooseAction("north", duel)).toBe("reload");
    duel.north = freshFighter();
    duel.paces = 1;
    expect(chooseAction("north", duel)).toBe("fan");
    duel.north.gun = 1;
    duel.paces = 4;
    expect(chooseAction("north", duel)).toBe("aim");
    duel.north = fighter({ chest: 4, ammo: 6 });
    duel.paces = 6;
    expect(chooseAction("north", duel)).toBe("cover");
    duel.north.off = 1;
    duel.paces = 1;
    expect(chooseAction("north", duel)).not.toBe("fan");
    expect(isLegal(duel.north, chooseAction("north", duel))).toBe(true);
  });
});

describe("monte carlo", () => {
  it("equal policies split a fair duel, and the house wins about 55–56%", () => {
    const fair = simulate(dieFromRng(makeRng(20261130)), { duels: 8000, houseDrop: false });
    const house = simulate(dieFromRng(makeRng(20261130)), { duels: 8000, houseDrop: true });
    const fairDecisive = fair.north + fair.south;
    const northShare = fair.north / fairDecisive;
    const keeperShare = house.south / house.duels;
    const meanFair = fair.exchanges / fair.duels;
    // Surfaced so a drift is obvious in the test log.
    console.log(
      JSON.stringify({
        fairNorth: fair.north,
        fairSouth: fair.south,
        fairMutual: fair.mutual,
        fairCapped: fair.capped,
        northShare: Math.round(northShare * 1000) / 10,
        meanFair: Math.round(meanFair * 10) / 10,
        keeperWins: house.south,
        playerWins: house.north,
        houseMutual: house.mutual,
        keeperShare: Math.round(keeperShare * 1000) / 10,
      }),
    );
    expect(fair.capped).toBe(0);
    expect(house.capped).toBe(0);
    expect(northShare).toBeGreaterThan(0.47);
    expect(northShare).toBeLessThan(0.53);
    expect(keeperShare).toBeGreaterThan(0.54);
    expect(keeperShare).toBeLessThan(0.575);
  });
});
