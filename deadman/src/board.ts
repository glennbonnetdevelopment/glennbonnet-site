/**
 * Pegboard geometry. One list of holes drives both the engraved SVG
 * and the pegs that drop into those holes.
 *
 * Layout follows the Piapot Saloon laser board: rounds, a six-chamber
 * cylinder, open/cover, a spare-peg tray, Ten Paces, the tie plaque,
 * and two gunslingers with the Six-Shooter hit numbers burned beside
 * the tracks those numbers fill.
 */

import type { DuelState } from "./engine/types";
import { woundTotal } from "./engine/rules";

export const VW = 1600;
export const VH = 800;

export interface Hole {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface PegSpec {
  id: string;
  x: number;
  y: number;
  kind: "north" | "south" | "brass";
}

const holes: Hole[] = [];

function add(id: string, x: number, y: number, r: number): void {
  holes.push({ id, x, y, r });
}

function cylinder(prefix: string, cx: number, cy: number, ring: number): void {
  for (let i = 0; i < 6; i++) {
    const a = ((-90 + i * 60) * Math.PI) / 180;
    add(prefix + i, cx + Math.cos(a) * ring, cy + Math.sin(a) * ring, 12);
  }
}

function row(prefix: string, x0: number, y: number, n: number, step: number, r: number): void {
  for (let i = 0; i < n; i++) add(prefix + i, x0 + i * step, y, r);
}

// --- North bank ---
row("n-round-", 62, 186, 5, 40, 13);
cylinder("n-cyl-", 142, 292, 50);
add("n-open", 96, 408, 12);
add("n-cover", 188, 408, 12);
for (let i = 0; i < 14; i++) {
  const col = i % 2;
  const line = Math.floor(i / 2);
  add("n-spare-" + i, 96 + col * 92, 508 + line * 34, 11);
}

// --- South bank, same rhythm, read left to right ---
row("s-round-", 1378, 186, 5, 40, 13);
cylinder("s-cyl-", 1458, 292, 50);
add("s-open", 1412, 408, 12);
add("s-cover", 1504, 408, 12);
for (let i = 0; i < 14; i++) {
  const col = i % 2;
  const line = Math.floor(i / 2);
  add("s-spare-" + i, 1412 + col * 92, 508 + line * 34, 11);
}

// Ten Paces. 1 is on the left, 10 is on the right. The brass peg starts in 10.
for (let p = 1; p <= 10; p++) add("pace-" + p, 498 + (p - 1) * 64, 198, 13);

// Cowboy tracks, local to a figure that is stamped twice.
const NORTH = { x: 246, y: 318 };
const SOUTH = { x: 1004, y: 318 };

interface LocalHole {
  key: string;
  x: number;
  y: number;
}

const FIGURE: LocalHole[] = [
  { key: "head-0", x: 140, y: 118 },
  { key: "head-1", x: 174, y: 122 },
  { key: "head-2", x: 208, y: 118 },
  { key: "gun-0", x: 86, y: 214 },
  { key: "gun-1", x: 96, y: 252 },
  { key: "off-0", x: 268, y: 206 },
  { key: "off-1", x: 276, y: 244 },
  { key: "chest-0", x: 128, y: 214 },
  { key: "chest-1", x: 154, y: 222 },
  { key: "chest-2", x: 180, y: 226 },
  { key: "chest-3", x: 206, y: 222 },
  { key: "chest-4", x: 232, y: 214 },
  { key: "gut-0", x: 150, y: 300 },
  { key: "gut-1", x: 180, y: 308 },
  { key: "gut-2", x: 210, y: 300 },
  { key: "leg-0", x: 142, y: 368 },
  { key: "leg-1", x: 214, y: 368 },
];

for (let i = 0; i < FIGURE.length; i++) {
  const h = FIGURE[i];
  add("n-" + h.key, NORTH.x + h.x, NORTH.y + h.y, 12);
  add("s-" + h.key, SOUTH.x + h.x, SOUTH.y + h.y, 12);
}

const byId = new Map<string, Hole>();
for (let i = 0; i < holes.length; i++) byId.set(holes[i].id, holes[i]);

export function boardHoles(): Hole[] {
  return holes;
}

function holeMarkup(): string {
  let out = "";
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    out +=
      '<circle class="hole" data-hole="' +
      h.id +
      '" cx="' +
      round(h.x) +
      '" cy="' +
      round(h.y) +
      '" r="' +
      h.r +
      '"/>';
  }
  return out;
}

function round(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}

function figureArt(): string {
  return (
    '<g class="burn">' +
    '<path d="M10,96 C58,74 112,64 174,62 C240,60 300,72 346,100 C298,80 236,72 174,74 C108,76 52,84 10,96 Z"/>' +
    '<path d="M122,72 C126,30 148,14 174,14 C204,14 228,32 232,74"/>' +
    '<path d="M146,36 C162,24 192,24 208,38"/>' +
    '<ellipse cx="174" cy="116" rx="30" ry="34"/>' +
    '<path d="M160,146 L162,164 M188,146 L186,164"/>' +
    '<path d="M112,170 C98,196 92,246 104,308 C128,328 222,328 246,308 C258,246 252,196 238,170 C214,192 136,192 112,170 Z"/>' +
    '<path d="M174,184 L174,306"/>' +
    '<path d="M120,248 H230"/>' +
    '<path d="M118,184 C82,206 64,246 60,286"/>' +
    '<path d="M232,184 C270,204 294,240 302,278"/>' +
    '<path d="M60,280 L28,286 L30,298 L50,292 L50,314 L38,316 L38,328 L56,324 L62,300 L84,292 Z"/>' +
    '<path d="M132,316 C122,348 116,376 112,400"/>' +
    '<path d="M112,400 L92,412 L132,414 L140,392"/>' +
    '<path d="M214,316 C226,348 234,376 240,400"/>' +
    '<path d="M240,400 L260,412 L220,414 L210,392"/>' +
    '<path d="M174,162 C166,154 154,156 154,166 C154,178 174,190 174,190 C174,190 194,178 194,166 C194,156 182,154 174,162 Z"/>' +
    "</g>"
  );
}

function figureLabels(): string {
  return (
    '<g class="label tiny">' +
    '<text x="248" y="52">2 HAT</text>' +
    '<text x="236" y="108">8 HEAD</text>' +
    '<text x="4" y="200">GUN</text>' +
    '<text x="4" y="218">ARM 4</text>' +
    '<text x="292" y="186">OFF</text>' +
    '<text x="292" y="204">ARM 3</text>' +
    '<text x="174" y="154" text-anchor="middle">11-12 HEART</text>' +
    '<text x="174" y="274" text-anchor="middle">9-10 CHEST</text>' +
    '<text x="174" y="334" text-anchor="middle">6-7 GUT</text>' +
    '<text x="174" y="356" text-anchor="middle">5 LEG</text>' +
    "</g>"
  );
}

export function boardSvg(): string {
  return (
    '<svg class="board-svg" viewBox="0 0 ' +
    VW +
    " " +
    VH +
    '" role="img" aria-label="Dead Man\'s Draw pegboard. North on the left, South on the right, Ten Paces down the middle.">' +
    "<defs>" +
    '<radialGradient id="holeShade" cx="35%" cy="30%" r="75%">' +
    '<stop offset="0%" stop-color="#3a2416"/>' +
    '<stop offset="55%" stop-color="#140c08"/>' +
    '<stop offset="100%" stop-color="#050302"/>' +
    "</radialGradient>" +
    '<pattern id="street" width="9" height="9" patternUnits="userSpaceOnUse">' +
    '<path d="M-1,1 L1,-1 M0,9 L9,0 M8,10 L10,8" stroke="#2a160c" stroke-width="1.1"/>' +
    "</pattern>" +
    "</defs>" +
    '<rect class="frame" x="14" y="14" width="1572" height="772" rx="26"/>' +
    '<path class="burn flourish" d="M40,36 C62,48 70,70 58,86 C52,68 58,52 78,46"/>' +
    '<path class="burn flourish" d="M1560,36 C1538,48 1530,70 1542,86 C1548,68 1542,52 1522,46"/>' +
    '<text class="rye title-pia" x="690" y="86" text-anchor="end">PIA</text>' +
    '<circle class="burn" cx="800" cy="64" r="15"/>' +
    '<circle cx="800" cy="64" r="4" fill="#24140c"/>' +
    '<text class="rye title-pot" x="910" y="86" text-anchor="start">POT</text>' +
    '<text class="label banner" x="800" y="114" text-anchor="middle">★  SALOON  ★</text>' +
    '<text class="label sub" x="800" y="136" text-anchor="middle">DEAD MAN\'S DRAW</text>' +
    '<text class="label bank" x="62" y="158">NORTH</text>' +
    '<text class="label small" x="62" y="174">ROUNDS WON</text>' +
    '<text class="label small" x="142" y="228" text-anchor="middle">CYLINDER</text>' +
    '<circle class="burn" cx="142" cy="292" r="74"/>' +
    '<circle cx="142" cy="292" r="5" fill="#24140c"/>' +
    '<text class="label tiny" x="96" y="432" text-anchor="middle">OPEN</text>' +
    '<text class="label tiny" x="188" y="432" text-anchor="middle">COVER</text>' +
    '<rect class="burn tray" x="48" y="458" width="188" height="300" rx="8"/>' +
    '<text class="label tiny" x="142" y="478" text-anchor="middle">SPARE PEGS</text>' +
    '<text class="label bank" x="1538" y="158" text-anchor="end">SOUTH</text>' +
    '<text class="label small" x="1538" y="174" text-anchor="end">ROUNDS WON</text>' +
    '<text class="label small" x="1458" y="228" text-anchor="middle">CYLINDER</text>' +
    '<circle class="burn" cx="1458" cy="292" r="74"/>' +
    '<circle cx="1458" cy="292" r="5" fill="#24140c"/>' +
    '<text class="label tiny" x="1412" y="432" text-anchor="middle">OPEN</text>' +
    '<text class="label tiny" x="1504" y="432" text-anchor="middle">COVER</text>' +
    '<rect class="burn tray" x="1364" y="458" width="188" height="300" rx="8"/>' +
    '<text class="label tiny" x="1458" y="478" text-anchor="middle">SPARE PEGS</text>' +
    '<rect class="burn plaque" x="470" y="150" width="660" height="100" rx="10"/>' +
    paceNumbers() +
    '<text class="label tiny" x="800" y="232" text-anchor="middle">★  TEN PACES  ★</text>' +
    '<rect class="burn plaque" x="610" y="262" width="380" height="132" rx="8"/>' +
    '<text class="label plaque" x="800" y="286" text-anchor="middle">ROLL 2 DICE</text>' +
    '<text class="label plaque" x="800" y="308" text-anchor="middle">TIED 8+    BOTH FIRE</text>' +
    '<text class="label plaque" x="800" y="328" text-anchor="middle">TIED 7-    BOTH MISS</text>' +
    '<text class="label plaque" x="800" y="352" text-anchor="middle">SALOON KEEPER</text>' +
    '<text class="label plaque" x="800" y="374" text-anchor="middle">TIED 7+    HOUSE FIRES</text>' +
    '<rect class="street" x="690" y="420" width="220" height="340" rx="4"/>' +
    '<g transform="translate(' +
    NORTH.x +
    " " +
    NORTH.y +
    ')">' +
    figureArt() +
    figureLabels() +
    "</g>" +
    '<g transform="translate(' +
    SOUTH.x +
    " " +
    SOUTH.y +
    ')">' +
    figureArt() +
    figureLabels() +
    "</g>" +
    holeMarkup() +
    "</svg>"
  );
}

function paceNumbers(): string {
  let out = "";
  for (let p = 1; p <= 10; p++) {
    const x = 498 + (p - 1) * 64;
    out += '<text class="label tiny" x="' + x + '" y="178" text-anchor="middle">' + p + "</text>";
  }
  return out;
}

function spareCount(ammo: number, wounds: number, cover: boolean, rounds: number): number {
  const used = ammo + wounds + (cover ? 1 : 0) + rounds;
  const left = 20 - used;
  if (left < 0) return 0;
  if (left > 14) return 14;
  return left;
}

export function pegsFor(duel: DuelState, rounds: { north: number; south: number }): PegSpec[] {
  const out: PegSpec[] = [];
  function push(id: string, kind: PegSpec["kind"]): void {
    const h = byId.get(id);
    if (!h) return;
    out.push({ id: id, x: (h.x / VW) * 100, y: (h.y / VH) * 100, kind: kind });
  }
  function side(prefix: "n" | "s", kind: "north" | "south", ammo: number, body: DuelState["north"], won: number): void {
    for (let i = 0; i < won && i < 5; i++) push(prefix + "-round-" + i, kind);
    for (let i = 0; i < ammo && i < 6; i++) push(prefix + "-cyl-" + i, kind);
    if (body.cover) push(prefix + "-cover", kind);
    const tracks: Array<[string, number]> = [
      ["head", body.head],
      ["gun", body.gun],
      ["off", body.off],
      ["chest", body.chest],
      ["gut", body.gut],
      ["leg", body.leg],
    ];
    for (let t = 0; t < tracks.length; t++) {
      const name = tracks[t][0];
      const n = tracks[t][1];
      for (let i = 0; i < n; i++) push(prefix + "-" + name + "-" + i, kind);
    }
    const spare = spareCount(ammo, woundTotal(body), body.cover, won);
    for (let i = 0; i < spare; i++) push(prefix + "-spare-" + i, kind);
  }
  side("n", "north", duel.north.ammo, duel.north, rounds.north);
  side("s", "south", duel.south.ammo, duel.south, rounds.south);
  const pace = duel.paces < 1 ? 1 : duel.paces > 10 ? 10 : duel.paces;
  push("pace-" + pace, "brass");
  return out;
}
