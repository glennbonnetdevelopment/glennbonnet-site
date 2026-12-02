import { boardSvg, pegsFor, type PegSpec } from "./board";
import {
  playClick,
  playLock,
  playPeg,
  playRattle,
  playShot,
  playWhiff,
  playWin,
  setSoundEnabled,
  unlockAudio,
} from "./audio";
import {
  MATCH_BONUS,
  actionName,
  bandLabel,
  chooseAction,
  cloneDuel,
  coverAfter,
  drawModifier,
  freshDuel,
  illegalReason,
  isLegal,
  legalActions,
  rangeBand,
  realDie,
  resolveExchange,
  scoreDuel,
  woundTotal,
  type ActionId,
  type DuelState,
  type ExchangeResult,
  type Fighter,
  type Side,
} from "./engine";

type Mode = "pass" | "keeper";
type Phase = "title" | "pick" | "handoff" | "animating" | "result" | "duelend" | "matchend";

interface AppState {
  mode: Mode;
  phase: Phase;
  names: { north: string; south: string };
  sound: boolean;
  chips: boolean;
  bankroll: number;
  rounds: { north: number; south: number };
  points: { north: number; south: number };
  duelNo: number;
  exchanges: number;
  duel: DuelState;
  picker: Side;
  locked: { north?: ActionId; south?: ActionId };
  selected: ActionId | null;
  ante: boolean;
  log: string[];
  logFrom: number;
  banner: string;
  notes: string[];
  zoom: 1 | 2;
  replay: boolean;
}

const FAST = /(?:\?|&)fast=1(?:&|$)/.test(window.location.search);
const app: AppState = {
  mode: "pass",
  phase: "title",
  names: { north: "North", south: "South" },
  sound: true,
  chips: true,
  bankroll: 20,
  rounds: { north: 0, south: 0 },
  points: { north: 0, south: 0 },
  duelNo: 1,
  exchanges: 0,
  duel: freshDuel(),
  picker: "north",
  locked: {},
  selected: null,
  ante: false,
  log: [],
  logFrom: 0,
  banner: "",
  notes: [],
  zoom: 1,
  replay: false,
};

let seen = new Set<string>();
let skip = false;
let busy = false;
let booted = false;

function reduced(): boolean {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function sleep(ms: number): Promise<void> {
  return new Promise(function (resolve) {
    window.setTimeout(resolve, ms);
  });
}

function wait(ms: number): Promise<void> {
  if (FAST || skip || reduced()) return Promise.resolve();
  return sleep(ms);
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadStore(): void {
  try {
    const b = window.localStorage.getItem("dmd.bankroll");
    if (b != null && isFinite(Number(b))) app.bankroll = Math.max(0, Math.floor(Number(b)));
    const sound = window.localStorage.getItem("dmd.sound");
    if (sound === "0") app.sound = false;
    const chips = window.localStorage.getItem("dmd.chips");
    if (chips === "0") app.chips = false;
    const n = window.localStorage.getItem("dmd.north");
    const s = window.localStorage.getItem("dmd.south");
    if (n) app.names.north = n.slice(0, 18);
    if (s) app.names.south = s.slice(0, 18);
  } catch (err) {
    /* private mode */
  }
  setSoundEnabled(app.sound);
}

function saveStore(): void {
  try {
    window.localStorage.setItem("dmd.bankroll", String(app.bankroll));
    window.localStorage.setItem("dmd.sound", app.sound ? "1" : "0");
    window.localStorage.setItem("dmd.chips", app.chips ? "1" : "0");
    window.localStorage.setItem("dmd.north", app.names.north);
    window.localStorage.setItem("dmd.south", app.names.south);
  } catch (err) {
    /* ignore */
  }
}

function me(): Fighter {
  return app.picker === "north" ? app.duel.north : app.duel.south;
}

function readNames(): void {
  const n = document.getElementById("name-north") as HTMLInputElement | null;
  const s = document.getElementById("name-south") as HTMLInputElement | null;
  if (n) {
    const v = n.value.trim().slice(0, 18);
    app.names.north = v || (app.mode === "keeper" ? "You" : "North");
  }
  if (app.mode === "keeper") app.names.south = "The Saloon Keeper";
  else if (s) app.names.south = s.value.trim().slice(0, 18) || "South";
  saveStore();
}

export function start(): void {
  if (booted) return;
  booted = true;
  loadStore();
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    const promptEvent = event as unknown as { prompt: () => Promise<void> };
    const slot = document.getElementById("install-slot");
    if (slot) {
      slot.innerHTML = '<button type="button" class="ghost" data-act="install">Install the app</button>';
    }
    (window as unknown as { __dmdInstall?: { prompt: () => Promise<void> } }).__dmdInstall = promptEvent;
  });
  renderTitle();
}

function onKey(ev: KeyboardEvent): void {
  if (ev.key === "Escape") {
    const rules = document.getElementById("rules");
    if (rules && rules.parentNode) rules.parentNode.removeChild(rules);
    return;
  }
  if (app.phase !== "pick") return;
  const n = ev.key >= "1" && ev.key <= "7" ? Number(ev.key) - 1 : -1;
  if (n >= 0) {
    const id = order[n];
    if (isLegal(me(), id)) selectCard(id);
  } else if (ev.key === "Enter") {
    lockIn();
  }
}

function onClick(ev: MouseEvent): void {
  const el = ev.target as HTMLElement | null;
  const actEl = climb(el, "data-act");
  if (!actEl) {
    const cardEl = climb(el, "data-card");
    if (cardEl && !cardEl.hasAttribute("disabled")) {
      const id = cardEl.getAttribute("data-card") as ActionId;
      selectCard(id);
    }
    return;
  }
  const act = actEl.getAttribute("data-act") || "";
  if (act === "mode") {
    readNames();
    app.mode = actEl.getAttribute("data-mode") === "keeper" ? "keeper" : "pass";
    if (app.mode === "keeper" && (app.names.north === "North" || app.names.north === "")) app.names.north = "You";
    renderTitle();
    return;
  }
  if (act === "chips") {
    readNames();
    app.chips = !app.chips;
    saveStore();
    renderTitle();
    return;
  }
  if (act === "refill") {
    app.bankroll = 20;
    saveStore();
    renderTitle();
    return;
  }
  if (act === "sound") {
    app.sound = !app.sound;
    setSoundEnabled(app.sound);
    saveStore();
    if (app.phase === "title") renderTitle();
    else {
      const b = document.getElementById("sound-btn");
      if (b) b.textContent = app.sound ? "Sound on" : "Sound off";
    }
    if (app.sound) {
      unlockAudio();
      playClick();
    }
    return;
  }
  if (act === "rules") {
    openRules();
    return;
  }
  if (act === "close-rules") {
    const rules = document.getElementById("rules");
    if (rules && rules.parentNode) rules.parentNode.removeChild(rules);
    return;
  }
  if (act === "install") {
    const holder = (window as unknown as { __dmdInstall?: { prompt: () => Promise<void> } }).__dmdInstall;
    if (holder) holder.prompt().catch(function () { /* ignore */ });
    return;
  }
  if (act === "deal") {
    readNames();
    unlockAudio();
    playLock();
    beginMatch();
    return;
  }
  if (act === "lock") {
    lockIn();
    return;
  }
  if (act === "skip") {
    skip = true;
    return;
  }
  if (act === "handoff") {
    app.phase = "pick";
    app.picker = "south";
    app.selected = null;
    playClick();
    refresh();
    return;
  }
  if (act === "next") {
    app.phase = "pick";
    app.picker = "north";
    app.selected = null;
    app.banner = "";
    app.locked = {};
    refresh();
    return;
  }
  if (act === "nextduel") {
    dealNext(app.replay);
    return;
  }
  if (act === "rematch") {
    beginMatch();
    return;
  }
  if (act === "saloon") {
    if (app.phase === "animating") return;
    app.notes = ["Leave this match? Chips still on the bar come back."];
    const ov = document.getElementById("overlay");
    if (!ov) return;
    ov.innerHTML =
      '<div class="panel"><h2>Back to the saloon?</h2><p>' +
      esc(app.notes[0]) +
      '</p><button type="button" class="ghost" data-act="stay">Stay</button><button type="button" class="blood" data-act="leave">Leave</button></div>';
    return;
  }
  if (act === "stay") {
    renderOverlay();
    return;
  }
  if (act === "leave") {
    if (app.ante) {
      app.bankroll += 1;
      app.ante = false;
      saveStore();
    }
    app.phase = "title";
    renderTitle();
    return;
  }
  if (act === "zoom") {
    app.zoom = app.zoom === 1 ? 2 : 1;
    const sc = document.getElementById("board-scroll");
    if (sc) sc.setAttribute("data-zoom", String(app.zoom));
    const z = document.getElementById("zoom-btn");
    if (z) z.textContent = app.zoom === 1 ? "Bigger board" : "Fit board";
    return;
  }
  if (act === "jump") {
    scrollBoard(actEl.getAttribute("data-jump") || "center");
  }
}

function climb(node: HTMLElement | null, attr: string): HTMLElement | null {
  let el: HTMLElement | null = node;
  while (el && el !== document.body) {
    if (el.getAttribute && el.getAttribute(attr) != null) return el;
    el = el.parentElement;
  }
  return null;
}

function beginMatch(): void {
  app.rounds = { north: 0, south: 0 };
  app.points = { north: 0, south: 0 };
  app.duelNo = 1;
  app.replay = false;
  app.exchanges = 0;
  app.duel = freshDuel();
  app.log = ["Ten paces. Six in the cylinder. Choose."];
  app.logFrom = 0;
  app.phase = "pick";
  app.picker = "north";
  app.locked = {};
  app.selected = null;
  app.banner = "";
  app.notes = [];
  app.ante = false;
  if (app.mode === "keeper") app.names.south = "The Saloon Keeper";
  stake();
  seen = new Set();
  mountPlay();
}

function dealNext(replay: boolean): void {
  if (!replay) app.duelNo += 1;
  app.replay = false;
  app.exchanges = 0;
  app.duel = freshDuel();
  app.phase = "pick";
  app.picker = "north";
  app.locked = {};
  app.selected = null;
  app.banner = "";
  app.notes = [];
  app.log.push(replay ? "— The duel is replayed. —" : "— Duel " + app.duelNo + " —");
  app.logFrom = app.log.length - 1;
  stake();
  seen = new Set();
  refresh();
  scrollBoard("center");
}

function stake(): void {
  app.ante = false;
  if (app.mode === "keeper" && app.chips && app.bankroll >= 1) {
    app.bankroll -= 1;
    app.ante = true;
    saveStore();
  }
}

function selectCard(id: ActionId): void {
  if (app.phase !== "pick") return;
  if (!isLegal(me(), id)) return;
  app.selected = id;
  playClick();
  const cards = document.getElementById("cards");
  if (cards) {
    const buttons = cards.querySelectorAll("button[data-card]");
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      if (b.getAttribute("data-card") === id) b.classList.add("selected");
      else b.classList.remove("selected");
    }
  }
  renderLock();
}

function lockIn(): void {
  if (app.phase !== "pick" || !app.selected || busy) return;
  if (!isLegal(me(), app.selected)) return;
  unlockAudio();
  playLock();
  if (app.mode === "keeper") {
    app.locked.north = app.selected;
    app.locked.south = chooseAction("south", app.duel);
    void resolveTurn();
    return;
  }
  if (app.picker === "north") {
    app.locked.north = app.selected;
    app.selected = null;
    app.phase = "handoff";
    refresh();
    return;
  }
  app.locked.south = app.selected;
  void resolveTurn();
}

async function resolveTurn(): Promise<void> {
  const north = app.locked.north;
  const south = app.locked.south;
  if (!north || !south || busy) return;
  busy = true;
  skip = false;
  app.phase = "animating";
  refresh();
  const before = cloneDuel(app.duel);
  let result: ExchangeResult;
  try {
    result = resolveExchange(before, north, south, realDie(), {
      houseDrop: app.mode === "keeper",
      northName: app.names.north,
      southName: app.names.south,
    });
  } catch (err) {
    app.banner = "The dice jammed. Try that exchange again.";
    app.phase = "pick";
    app.locked = {};
    busy = false;
    refresh();
    return;
  }
  const mid: DuelState = {
    paces: result.paces,
    north: cloneFighterCover(before.north, result.north.cover),
    south: cloneFighterCover(before.south, result.south.cover),
  };
  paintPegs(pegsFor(mid, app.rounds));
  if (mid.paces !== before.paces || mid.north.cover !== before.north.cover || mid.south.cover !== before.south.cover) {
    playPeg();
    await wait(420);
  }
  if (result.northDraw) {
    playRattle();
    await showDice(result.northDraw.dice, app.names.north + " draws " + result.northDraw.total);
  }
  if (result.southDraw) {
    playRattle();
    await showDice(result.southDraw.dice, app.names.south + " draws " + result.southDraw.total);
  }
  for (let i = 0; i < result.shots.length; i++) {
    const shot = result.shots[i];
    const who = shot.shooter === "north" ? app.names.north : app.names.south;
    for (let t = 0; t < shot.throws.length; t++) {
      await showDice(shot.throws[t], who + " · " + (shot.pegs ? "hit" : "miss"));
    }
    if (shot.pegs > 0) playShot();
    else playWhiff();
    await wait(180);
  }
  app.duel = { paces: result.paces, north: result.north, south: result.south };
  app.exchanges += 1;
  app.logFrom = app.log.length;
  for (let i = 0; i < result.log.length; i++) app.log.push(result.log[i]);
  app.banner = outcomeLine(result);
  hideDice();
  if (result.northDown || result.southDown) finishDuel(result);
  else {
    app.phase = "result";
    app.locked = { north: north, south: south };
  }
  paintPegs(pegsFor(app.duel, app.rounds));
  refresh();
  busy = false;
}

function cloneFighterCover(f: Fighter, cover: boolean): Fighter {
  return {
    ammo: f.ammo,
    cover: cover,
    head: f.head,
    chest: f.chest,
    gut: f.gut,
    gun: f.gun,
    off: f.off,
    leg: f.leg,
  };
}

function outcomeLine(result: ExchangeResult): string {
  if (result.outcome === "both") return "Both shots go off.";
  if (result.outcome === "miss") return "Both miss. The lead is spent.";
  if (result.outcome === "reload") return "Both guns are full again.";
  if (result.outcome === "north" || result.outcome === "north-auto") return app.names.north + " fires.";
  return app.names.south + " fires.";
}

function finishDuel(result: ExchangeResult): void {
  const scored = scoreDuel(result.northDown, result.southDown, app.exchanges, result.north, result.south);
  app.points.north += scored.northPoints;
  app.points.south += scored.southPoints;
  app.notes = scored.notes.slice();
  app.replay = scored.winner === "mutual";
  if (scored.winner === "north") app.rounds.north += 1;
  if (scored.winner === "south") app.rounds.south += 1;
  if (app.ante) {
    if (scored.winner === "north") {
      app.bankroll += 2;
      app.notes.push("The house pays your chip back, plus one. Bankroll " + app.bankroll + ".");
    } else if (scored.winner === "mutual") {
      app.bankroll += 1;
      app.notes.push("Push. Your chip comes back. Bankroll " + app.bankroll + ".");
    } else {
      app.notes.push("The house keeps the chip. Bankroll " + app.bankroll + ".");
    }
    app.ante = false;
    saveStore();
  }
  if (scored.winner === "mutual") {
    app.banner = "Both down. The duel is replayed. No rounds peg.";
    app.phase = "duelend";
    return;
  }
  const winner = scored.winner === "north" ? "north" : "south";
  const winnerName = app.names[winner];
  const loserName = app.names[winner === "north" ? "south" : "north"];
  app.banner = loserName + " is down. " + winnerName + " takes the duel.";
  if (app.rounds[winner] >= 2) {
    app.points[winner] += MATCH_BONUS;
    app.notes.push("Last Man Standing: +5.");
    app.banner = winnerName + " wins the match. The board never lies.";
    app.phase = "matchend";
    playWin();
    return;
  }
  app.phase = "duelend";
  playWin();
}

function preview(action: ActionId): string {
  const fighter = me();
  if (action === "reload") return "No draw. Cylinder back to 6.";
  let paces = app.duel.paces;
  if (action === "step") paces = Math.max(1, paces - 1);
  const band = rangeBand(paces);
  const inCover = coverAfter(fighter.cover, action);
  const mod = drawModifier(action, fighter, band, inCover);
  const sign = mod > 0 ? "+" + mod : mod === 0 ? "0" : String(mod);
  const stepNote = action === "step" ? " if only you step" : "";
  return "Draw 2d6 " + sign + " · " + bandLabel(band) + stepNote;
}

const order: ActionId[] = ["stand", "quick", "aim", "fan", "cover", "step", "reload"];

const copy: Record<ActionId, { draw: string; ammo: string; extra: string; body: string }> = {
  stand: { draw: "0", ammo: "1", extra: "", body: "A clean shot. If you win the Draw, roll 2 dice on the hit table." },
  quick: { draw: "+2", ammo: "1", extra: "", body: "Faster on the drop. If you fire, subtract 1 from the hit, down to a minimum of 2." },
  aim: { draw: "−1", ammo: "1", extra: "", body: "Roll the hit twice and keep the higher. At long range this cancels the range penalty, so you sit at −1 instead of −2." },
  fan: { draw: "−2", ammo: "3", extra: "0 at point blank", body: "If you fire, roll the hit twice and apply both. You leave cover. Needs 3 bullets and a clean off arm." },
  cover: { draw: "−1", ammo: "1", extra: "", body: "The cover peg drops before the Draw. Incoming 2–3 miss, and a heart counts as chest. It lasts until you step in or fan." },
  step: { draw: "0", ammo: "1", extra: "", body: "Move one pace toward 1, then stand firm there. You leave cover. A leg wound blocks it." },
  reload: { draw: "—", ammo: "0", extra: "", body: "No draw. Fill the cylinder to 6. If the other gun is shooting, it fires on its own." },
};

function icon(id: ActionId): string {
  const common = 'viewBox="0 0 64 64" aria-hidden="true"';
  if (id === "stand") {
    return '<svg ' + common + '><rect x="16" y="8" width="10" height="36" rx="3" fill="#1c1008"/><rect x="38" y="8" width="10" height="36" rx="3" fill="#1c1008"/><rect x="14" y="40" width="14" height="8" rx="1" fill="#a67c2d"/><rect x="36" y="40" width="14" height="8" rx="1" fill="#a67c2d"/></svg>';
  }
  if (id === "quick") {
    return '<svg ' + common + '><path d="M8 40 L28 34 L26 42 Z" fill="#1c1008"/><path d="M24 30 H46 L52 36 H40 L38 46 H30 Z" fill="#1c1008"/><path d="M48 18 L58 14 M50 26 L62 24 M46 12 L54 6" stroke="#1c1008" stroke-width="2" fill="none"/></svg>';
  }
  if (id === "aim") {
    return '<svg ' + common + '><circle cx="32" cy="32" r="18" fill="none" stroke="#1c1008" stroke-width="3"/><circle cx="32" cy="32" r="8" fill="none" stroke="#1c1008" stroke-width="3"/><circle cx="32" cy="32" r="2" fill="#a61d24"/><path d="M32 6 V16 M32 48 V58 M6 32 H16 M48 32 H58" stroke="#1c1008" stroke-width="3"/></svg>';
  }
  if (id === "fan") {
    return '<svg ' + common + '><circle cx="30" cy="34" r="14" fill="none" stroke="#1c1008" stroke-width="3"/><circle cx="30" cy="34" r="3" fill="#1c1008"/><circle cx="30" cy="24" r="2" fill="#1c1008"/><circle cx="39" cy="29" r="2" fill="#1c1008"/><circle cx="39" cy="39" r="2" fill="#1c1008"/><circle cx="30" cy="44" r="2" fill="#1c1008"/><circle cx="21" cy="39" r="2" fill="#1c1008"/><circle cx="21" cy="29" r="2" fill="#1c1008"/><path d="M44 16 C52 12 58 18 56 26" fill="none" stroke="#1c1008" stroke-width="2"/><path d="M46 14 C56 8 64 18 60 28" fill="none" stroke="#1c1008" stroke-width="2"/></svg>';
  }
  if (id === "cover") {
    return '<svg ' + common + '><ellipse cx="32" cy="40" rx="18" ry="10" fill="none" stroke="#1c1008" stroke-width="3"/><path d="M14 40 V28 C14 16 50 16 50 28 V40" fill="none" stroke="#1c1008" stroke-width="3"/><path d="M22 28 H42 M24 22 H40" stroke="#1c1008" stroke-width="2"/></svg>';
  }
  if (id === "step") {
    return '<svg ' + common + '><path d="M14 40 L24 18 H36 L40 28 H52 L48 40 H34 L30 32 H22 Z" fill="#1c1008"/><path d="M18 44 H54" stroke="#1c1008" stroke-width="3"/><path d="M40 16 L52 8" stroke="#1c1008" stroke-width="2"/></svg>';
  }
  return '<svg ' + common + '><circle cx="32" cy="32" r="16" fill="none" stroke="#1c1008" stroke-width="3"/><circle cx="32" cy="32" r="3" fill="#1c1008"/><circle cx="32" cy="20" r="2.4" fill="#1c1008"/><circle cx="42.4" cy="26" r="2.4" fill="#1c1008"/><circle cx="42.4" cy="38" r="2.4" fill="#1c1008"/><circle cx="32" cy="44" r="2.4" fill="#1c1008"/><circle cx="21.6" cy="38" r="2.4" fill="#1c1008"/><circle cx="21.6" cy="26" r="2.4" fill="#1c1008"/></svg>';
}

function cardButton(id: ActionId, selected: boolean): string {
  const info = copy[id];
  const why = illegalReason(me(), id);
  const dis = why ? " disabled" : "";
  const sel = selected ? " selected" : "";
  return (
    '<button type="button" class="card' +
    sel +
    '" data-card="' +
    id +
    '"' +
    dis +
    ">" +
    '<p class="kicker">ACTION</p><h3>' +
    esc(actionName(id)) +
    '</h3><div class="stats"><div class="stat"><b>DRAW</b><span>' +
    info.draw +
    '</span></div><div class="stat"><b>AMMO</b><span>' +
    info.ammo +
    "</span></div></div>" +
    (info.extra ? '<p class="kicker">' + info.extra + "</p>" : "") +
    '<div class="icon">' +
    icon(id) +
    '</div><p class="body">' +
    info.body +
    '</p><p class="foot">SIX-SHOOTER</p>' +
    (why ? '<span class="why">' + esc(why) + "</span>" : "") +
    "</button>"
  );
}

function renderTitle(): void {
  const root = document.getElementById("app");
  if (!root) return;
  root.setAttribute("data-phase", "title");
  const keeper = app.mode === "keeper";
  root.innerHTML =
    '<main class="saloon">' +
    '<header class="mast"><p class="eyebrow">Piapot Saloon</p>' +
    '<h1 class="rye-word">PIA<span class="star"></span>POT</h1>' +
    '<p class="eyebrow">Dead Man\'s Draw</p></header>' +
    '<p class="lede">A Six-Shooter dice duel. Two dice for the draw, two dice for the hole it finds. First to two duels takes the match.</p>' +
    '<p class="quote">“Two souls, ten paces, six chambers, and a board that never lies.”</p>' +
    '<div class="mode-grid">' +
    modeButton("pass", "Pass &amp; play", "Two gunslingers, one phone. A handoff hides the pick.") +
    modeButton("keeper", "The Saloon Keeper", "You against the house. Tied 7 or higher, only the Keeper fires.") +
    "</div>" +
    '<div class="names"><label>Your name<input id="name-north" maxlength="18" autocomplete="nickname" value="' +
    esc(app.names.north) +
    '"/>' +
    "</label>" +
    (keeper
      ? ""
      : '<label>Their name<input id="name-south" maxlength="18" autocomplete="off" value="' +
        esc(app.names.south) +
        '"/></label>') +
    "</div>" +
    (keeper
      ? '<p class="fine house-note">House Drop: a tied draw of 7 or more and only the Keeper\'s gun goes off. Over a long night that is about an 11% edge, the Keeper winning roughly 55 or 56 duels in a hundred.</p>'
      : "") +
    '<div class="chip-row">' +
    '<button type="button" class="ghost" data-act="chips">' +
    (app.chips ? "Chips on" : "Chips off") +
    "</button>" +
    '<button type="button" class="ghost" data-act="refill">Refill to 20</button>' +
    "<p>Bankroll " +
    app.bankroll +
    ". Ante 1 against the Keeper. A win pays 1 to 1. Saved on this phone.</p></div>" +
    '<button type="button" class="brass deal" data-act="deal">Deal the cards</button>' +
    '<div class="title-actions">' +
    '<button type="button" class="ghost" data-act="rules">Rules</button>' +
    '<button type="button" class="ghost" data-act="sound">' +
    (app.sound ? "Sound on" : "Sound off") +
    "</button>" +
    '<span id="install-slot"></span></div>' +
    '<p class="fine">On an iPhone, open this in Safari, tap Share, then Add to Home Screen. It plays offline after that. Rye is used under the SIL Open Font License.</p>' +
    "</main>";
}

function modeButton(mode: Mode, title: string, blurb: string): string {
  const on = app.mode === mode ? " on" : "";
  return (
    '<button type="button" class="' +
    on +
    '" data-act="mode" data-mode="' +
    mode +
    '"><strong>' +
    title +
    "</strong><span>" +
    blurb +
    "</span></button>"
  );
}

function mountPlay(): void {
  const root = document.getElementById("app");
  if (!root) return;
  root.innerHTML =
    '<div class="play">' +
    '<header class="topbar"><h1 class="wordmark">Dead Man\'s Draw</h1><div class="tools">' +
    '<button type="button" id="sound-btn" data-act="sound">' +
    (app.sound ? "Sound on" : "Sound off") +
    '</button><button type="button" data-act="rules">Rules</button>' +
    '<button type="button" data-act="saloon">Saloon</button></div></header>' +
    '<section class="hud" id="hud"></section>' +
    '<div class="table"><div class="board-scroll" id="board-scroll" data-zoom="' +
    app.zoom +
    '"><div class="board-sizer"><div class="board-ratio">' +
    boardSvg() +
    '<div class="pegs" id="pegs"></div></div></div></div>' +
    '<p class="swipe-hint">Swipe the board. The holes are the real tracks.</p></div>' +
    '<div class="log" id="log" aria-live="polite"></div>' +
    '<div class="card-row" id="cards"></div>' +
    '<div class="lockbar" id="lockbar"></div>' +
    '<div id="overlay" class="veil"></div>' +
    '<div id="dice" class="dice-stage" hidden></div>' +
    "</div>";
  paintPegs(pegsFor(app.duel, app.rounds));
  refresh();
  window.setTimeout(function () {
    scrollBoard("center");
  }, 40);
}

function refresh(): void {
  const root = document.getElementById("app");
  if (root) root.setAttribute("data-phase", app.phase);
  renderHud();
  renderLog();
  renderCards();
  renderLock();
  renderOverlay();
}

function pips(n: number, max: number): string {
  let s = "";
  for (let i = 0; i < max; i++) s += i < n ? "●" : "○";
  return s;
}

function renderHud(): void {
  const hud = document.getElementById("hud");
  if (!hud) return;
  const band = rangeBand(app.duel.paces);
  const n = app.duel.north;
  const s = app.duel.south;
  const prompt =
    app.phase === "pick"
      ? app.names[app.picker] + ", choose an action. The other side can't see it."
      : app.banner;
  hud.innerHTML =
    '<div class="hud-top"><span>Duel ' +
    app.duelNo +
    " · Exchange " +
    (app.phase === "pick" ? app.exchanges + 1 : Math.max(1, app.exchanges)) +
    '</span><span class="range">' +
    app.duel.paces +
    " paces · " +
    bandLabel(band) +
    "</span></div>" +
    '<div class="hud-pegs"><span class="dot-n">' +
    roundMarks(app.rounds.north) +
    '</span><span class="vs">first to 2</span><span class="dot-s">' +
    roundMarks(app.rounds.south) +
    "</span></div>" +
    fighterBlock(app.names.north, n, true) +
    fighterBlock(app.names.south, s, false) +
    (prompt ? '<p class="banner">' + esc(prompt) + "</p>" : "") +
    (app.mode === "keeper"
      ? '<p class="bankline">Bankroll ' + app.bankroll + (app.ante ? " · 1 chip on the bar" : "") + " · points " + app.points.north + "–" + app.points.south + "</p>"
      : '<p class="bankline">Points ' + app.points.north + "–" + app.points.south + "</p>") +
    '<div class="jump-row"><button type="button" data-act="jump" data-jump="north">North</button>' +
    '<button type="button" data-act="jump" data-jump="center">Street</button>' +
    '<button type="button" data-act="jump" data-jump="south">South</button>' +
    '<button type="button" id="zoom-btn" data-act="zoom">' +
    (app.zoom === 1 ? "Bigger board" : "Fit board") +
    "</button></div>";
}

function roundMarks(n: number): string {
  let s = "";
  for (let i = 0; i < 5; i++) s += i < n ? "●" : "○";
  return s;
}

function fighterBlock(name: string, f: Fighter, north: boolean): string {
  const cover = f.cover ? " · in cover" : "";
  return (
    '<div class="fighter ' +
    (north ? "north" : "south") +
    '"><strong>' +
    esc(name) +
    '</strong><span class="ammo">' +
    f.ammo +
    " in the gun" +
    cover +
    '</span><span class="wounds">Hd ' +
    pips(f.head, 3) +
    "  Ch " +
    pips(f.chest, 5) +
    "  Gt " +
    pips(f.gut, 3) +
    "  Gn " +
    pips(f.gun, 2) +
    "  Of " +
    pips(f.off, 2) +
    "  Lg " +
    pips(f.leg, 2) +
    " · " +
    woundTotal(f) +
    " wounds</span></div>"
  );
}

function renderLog(): void {
  const log = document.getElementById("log");
  if (!log) return;
  if (app.log.length === 0) {
    log.innerHTML = "<p>The street is quiet.</p>";
    return;
  }
  let html = "";
  const start = Math.max(0, app.log.length - 24);
  for (let i = start; i < app.log.length; i++) {
    const fresh = i >= app.logFrom ? " new" : "";
    const div = app.log[i].indexOf("—") === 0 ? " divider" : "";
    html += '<p class="' + fresh + div + '">' + esc(app.log[i]) + "</p>";
  }
  log.innerHTML = html;
  log.scrollTop = log.scrollHeight;
}

function renderCards(): void {
  const row = document.getElementById("cards");
  if (!row) return;
  if (app.phase === "handoff") {
    row.innerHTML = "";
    return;
  }
  if ((app.phase === "animating" || app.phase === "result" || app.phase === "duelend" || app.phase === "matchend") && app.locked.north && app.locked.south) {
    row.innerHTML =
      '<div class="reveal-cards">' +
      faced(app.locked.north, app.names.north) +
      faced(app.locked.south, app.names.south) +
      "</div>";
    return;
  }
  if (app.phase !== "pick") {
    row.innerHTML = "";
    return;
  }
  const legal = legalActions(me());
  if (!app.selected && legal.length === 1) app.selected = legal[0];
  let html = "";
  for (let i = 0; i < order.length; i++) {
    html += cardButton(order[i], app.selected === order[i]);
  }
  row.innerHTML = html;
}

function faced(id: ActionId, name: string): string {
  return '<div class="card"><p class="kicker">' + esc(name) + "</p><h3>" + esc(actionName(id)) + '</h3><div class="icon">' + icon(id) + "</div><p class=\"foot\">SIX-SHOOTER</p></div>";
}

function renderLock(): void {
  const bar = document.getElementById("lockbar");
  if (!bar) return;
  if (app.phase === "pick") {
    if (!app.selected) {
      bar.innerHTML = '<button type="button" class="brass" disabled>Choose an action</button>';
      return;
    }
    bar.innerHTML =
      '<button type="button" class="brass" data-act="lock">Lock in ' +
      esc(actionName(app.selected)) +
      '<span class="subline">' +
      esc(preview(app.selected)) +
      "</span></button>";
    return;
  }
  if (app.phase === "animating") {
    bar.innerHTML = '<button type="button" class="ghost" data-act="skip">Skip the dice</button>';
    return;
  }
  if (app.phase === "result") {
    bar.innerHTML = '<button type="button" class="brass" data-act="next">Next exchange</button>';
    return;
  }
  bar.innerHTML = "";
}

function renderOverlay(): void {
  const ov = document.getElementById("overlay");
  if (!ov) return;
  if (app.phase === "handoff") {
    ov.innerHTML =
      '<div class="panel"><p class="eyebrow">Pass the phone</p><h2>' +
      esc(app.names.south) +
      '\'s draw</h2><p>' +
      esc(app.names.north) +
      ', look away. The card stays hidden until you both have chosen.</p>' +
      '<button type="button" class="brass" data-act="handoff">I\'m ' +
      esc(app.names.south) +
      ". Deal me in.</button></div>";
    return;
  }
  if (app.phase === "duelend" || app.phase === "matchend") {
    const notes = app.notes
      .map(function (n) {
        return "<p>" + esc(n) + "</p>";
      })
      .join("");
    const btn =
      app.phase === "matchend"
        ? '<button type="button" class="brass" data-act="rematch">Another match</button><button type="button" class="ghost" data-act="leave">Back to the saloon</button>'
        : '<button type="button" class="brass" data-act="nextduel">' +
          (app.replay ? "Replay the duel" : "Next duel") +
          "</button>";
    ov.innerHTML =
      '<div class="panel"><h2>' +
      esc(app.banner) +
      "</h2>" +
      notes +
      "<p>Rounds " +
      app.rounds.north +
      "–" +
      app.rounds.south +
      " · Points " +
      app.points.north +
      "–" +
      app.points.south +
      "</p>" +
      btn +
      "</div>";
    return;
  }
  ov.innerHTML = "";
}

function paintPegs(specs: PegSpec[]): void {
  const layer = document.getElementById("pegs");
  if (!layer) return;
  let html = "";
  let freshIndex = 0;
  for (let i = 0; i < specs.length; i++) {
    const p = specs[i];
    const fresh = !seen.has(p.id);
    const delay = fresh ? freshIndex * (specs.length > 20 ? 16 : 45) : 0;
    if (fresh) freshIndex += 1;
    html +=
      '<i class="peg ' +
      p.kind +
      (fresh ? " drop" : "") +
      '" style="left:' +
      p.x +
      "%;top:" +
      p.y +
      "%;animation-delay:" +
      delay +
      'ms"></i>';
  }
  layer.innerHTML = html;
  const next = new Set<string>();
  for (let i = 0; i < specs.length; i++) next.add(specs[i].id);
  seen = next;
}

function scrollBoard(which: string): void {
  const el = document.getElementById("board-scroll");
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  const x = which === "north" ? 0 : which === "south" ? max : max / 2;
  try {
    el.scrollTo({ left: x, top: 0, behavior: reduced() || FAST ? "auto" : "smooth" });
  } catch (err) {
    el.scrollLeft = x;
  }
}

const PIPS: number[][] = [
  [],
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];

function dieHtml(face: number, tumbling: boolean): string {
  const marks = PIPS[face] || PIPS[1];
  let cells = "";
  for (let i = 0; i < 9; i++) {
    let on = false;
    for (let k = 0; k < marks.length; k++) if (marks[k] === i) on = true;
    cells += '<i class="' + (on ? "on" : "off") + '"></i>';
  }
  return '<div class="die' + (tumbling ? " tumble" : "") + '" role="img" aria-label="' + face + '">' + cells + "</div>";
}

async function showDice(pair: [number, number], caption: string): Promise<void> {
  const el = document.getElementById("dice");
  if (!el) return;
  el.hidden = false;
  if (!reduced() && !FAST && !skip) {
    const started = Date.now();
    while (Date.now() - started < 640 && !skip) {
      const a = 1 + Math.floor(Math.random() * 6);
      const b = 1 + Math.floor(Math.random() * 6);
      el.innerHTML = '<div class="dice-row">' + dieHtml(a, true) + dieHtml(b, true) + '</div><p class="cap">' + esc(caption) + "</p>";
      await sleep(80);
    }
  }
  el.innerHTML = '<div class="dice-row">' + dieHtml(pair[0], false) + dieHtml(pair[1], false) + '</div><p class="cap">' + esc(caption) + "</p>";
  await wait(380);
}

function hideDice(): void {
  const el = document.getElementById("dice");
  if (!el) return;
  el.hidden = true;
  el.innerHTML = "";
}

function openRules(): void {
  if (document.getElementById("rules")) return;
  const el = document.createElement("div");
  el.id = "rules";
  el.className = "sheet";
  el.innerHTML = rulesHtml();
  document.body.appendChild(el);
}

function rulesHtml(): string {
  return (
    '<article><button type="button" class="ghost" data-act="close-rules">Close</button>' +
    "<h2>Six-Shooter rules</h2>" +
    "<p>Dead Man's Draw is a best-of-three duel. Each exchange you both pick one action in secret, roll two dice for the Draw, and the winner rolls two dice again to see where the lead lands. Pegs remember the cylinder, the wounds, the distance, and the duels already taken.</p>" +
    "<h3>An exchange</h3><ol>" +
    "<li>If your cylinder is empty you must reload. You can't fan with fewer than 3 bullets or an off-arm wound. A leg wound blocks Step In and Take Cover.</li>" +
    "<li>Both actions are chosen together. On one phone, North locks a card, then the phone is passed.</li>" +
    "<li>Step In moves the Ten Paces peg one hole toward 1 before any dice, two holes if you both step, and never past 1. Stepping or fanning pulls your cover peg. Take Cover puts the peg in before the Draw.</li>" +
    "<li>Each shooter rolls 2d6 and adds every modifier. A reload does not roll, and fills the cylinder to 6. If only one of you is reloading, the other fires with no Draw.</li>" +
    "<li>The higher total fires and spends ammo. Tied 8 or more, both fire. Tied 7 or less, both miss, but anyone who meant to fire still spends the round. Fan spends 3 and, if it fires, rolls two hits. The loser of a Draw keeps the bullet.</li>" +
    "<li>Place the pegs, spill a full track into the chest and then the head, then see if anyone is down.</li></ol>" +
    "<h3>Actions</h3><table><thead><tr><th>Action</th><th>Draw</th><th>Ammo</th><th></th></tr></thead><tbody>" +
    "<tr><td>Stand Firm</td><td>0</td><td>1</td><td>A clean shot.</td></tr>" +
    "<tr><td>Quick Draw</td><td>+2</td><td>1</td><td>Subtract 1 from the hit, minimum 2.</td></tr>" +
    "<tr><td>Aim</td><td>−1</td><td>1</td><td>Two hit rolls, keep the higher. Cancels the long-range penalty.</td></tr>" +
    "<tr><td>Fan the Hammer</td><td>−2, or 0 at point blank</td><td>3</td><td>Two hits. Leaves cover.</td></tr>" +
    "<tr><td>Take Cover</td><td>−1</td><td>1</td><td>Incoming 2–3 miss. A heart counts as chest.</td></tr>" +
    "<tr><td>Step In</td><td>0</td><td>1</td><td>Close one pace, then stand firm. Leaves cover.</td></tr>" +
    "<tr><td>Reload</td><td>—</td><td>0</td><td>Fill to 6. They fire automatically if they're shooting.</td></tr>" +
    "</tbody></table>" +
    "<h3>Range</h3><p>Long is 8–10 (−1 Draw, and a heart counts as chest). Medium is 5–7. Short is 3–4 (+1, and a hat is rerolled once). Point blank is 1–2 (+2, a hat becomes an off-arm graze, and Fan loses its Draw penalty).</p>" +
    "<h3>Hit table</h3><table><thead><tr><th>2d6</th><th>Zone</th><th>Pegs</th><th>Effect</th></tr></thead><tbody>" +
    "<tr><td>2</td><td>Hat</td><td>0</td><td>Dust and a ruined hat.</td></tr>" +
    "<tr><td>3</td><td>Off arm</td><td>1</td><td>Can't fan for the rest of the duel.</td></tr>" +
    "<tr><td>4</td><td>Gun arm</td><td>1</td><td>−1 Draw per peg, maximum −2.</td></tr>" +
    "<tr><td>5</td><td>Leg</td><td>1</td><td>Can't step or take cover. A second peg is also −1 Draw.</td></tr>" +
    "<tr><td>6–7</td><td>Gut</td><td>2</td><td>−1 Draw. It does not stack.</td></tr>" +
    "<tr><td>8</td><td>Head</td><td>2</td><td>Three holes in the head and you are down.</td></tr>" +
    "<tr><td>9–10</td><td>Chest</td><td>3</td><td>Five holes in the chest and you are down.</td></tr>" +
    "<tr><td>11–12</td><td>Heart</td><td>3</td><td>Three pegs in the chest. Long range or cover counts it as a chest hit.</td></tr>" +
    "</tbody></table>" +
    "<p>A full track spills into the chest, then the head. You are down when the head is full, the chest is full, or you have 10 wound pegs. One hit cannot drop a fresh gunslinger. A fan is two hits, and it can. If you both go down on the same exchange, it's a mutual down: 2 points each, no rounds peg, and the duel is replayed.</p>" +
    "<h3>Wounds on the Draw</h3><p>Gun arm is −1 per peg. Gut is −1 once. The second leg peg is −1. Cover, yours or just taken, is −1, and it also spoils incoming 2s and 3s. Aim at long range pays the −1 for aiming and not the extra −1 for range.</p>" +
    "<h3>Scoring</h3><p>Win the duel, 5. Headshot finish, +3. Won in 3 exchanges or fewer, +2. Won without a wound, +2. Won with both gun-arm holes filled, +1. The match winner also takes +5, once, for last one standing. First to 2 duel wins takes the match.</p>" +
    "<h3>The Saloon Keeper</h3><p>The Keeper sits the South bank and plays the same actions you do, from the pegs on the board, never from your hidden card. House Drop: on a tied total of 7 or more, only the Keeper fires. A tied 6 or less is still a both-miss. Chips are even money, ante 1. The edge is about 11%.</p>" +
    '<p class="fine">Rye by Astigmatic, used under the SIL Open Font License. The license ships with this site as fonts/Rye-OFL.txt.</p>' +
    '<button type="button" class="brass" data-act="close-rules">Back to the street</button></article>'
  );
}
