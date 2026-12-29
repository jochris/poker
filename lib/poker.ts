export type Phase = "lobby" | "preflop" | "flop" | "turn" | "river" | "showdown";
export interface Player {
  id: string; name: string; chips: number; bet: number; totalBet: number;
  folded: boolean; allIn: boolean; cards: string[]; lastAction: string; acted: boolean; inHand: boolean;
  isBot: boolean; aggression: number;
}
export interface Room {
  code: string; hostId: string; players: Player[]; phase: Phase; board: string[]; deck: string[];
  currentBet: number; minRaise: number; turn: number; dealer: number; handNo: number;
  winners: { id: string; name: string; amount: number; hand: string }[]; log: string[]; updatedAt: number; botActAt: number;
}
const RANKS = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
const SUITS = ["S","H","D","C"];
export const SB = 10, BB = 20, START_CHIPS = 1000;

function shuffledDeck(): string[] {
  const d = SUITS.flatMap(s => RANKS.map(r => r + s));
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
export function newRoom(code: string, hostId: string, name: string): Room {
  return { code, hostId, players: [newPlayer(hostId, name)], phase: "lobby", board: [], deck: [], currentBet: 0, minRaise: BB, turn: -1, dealer: -1, handNo: 0, winners: [], log: [`${name} membuat room`], updatedAt: Date.now(), botActAt: 0 };
}
export function newPlayer(id: string, name: string): Player {
  return { id, name: name.slice(0, 20) || "Player", chips: START_CHIPS, bet: 0, totalBet: 0, folded: false, allIn: false, cards: [], lastAction: "", acted: false, inHand: false, isBot: false, aggression: 1 };
}
const active = (r: Room) => r.players.filter(p => p.inHand && !p.folded);
const canAct = (p: Player) => p.inHand && !p.folded && !p.allIn && p.chips > 0;
function nextIdx(r: Room, from: number, pred: (p: Player) => boolean): number {
  for (let k = 1; k <= r.players.length; k++) { const i = (from + k) % r.players.length; if (pred(r.players[i])) return i; }
  return -1;
}
function put(p: Player, amount: number) {
  const a = Math.min(amount, p.chips); p.chips -= a; p.bet += a; p.totalBet += a;
  if (p.chips === 0) p.allIn = true; return a;
}
export function pot(r: Room) { return r.players.reduce((s, p) => s + p.totalBet, 0); }

export function startHand(r: Room): string | null {
  const seated = r.players.filter(p => p.chips > 0 || true);
  if (seated.length < 2) return "Butuh minimal 2 pemain";
  if (r.phase !== "lobby" && r.phase !== "showdown") return "Hand masih berjalan";
  for (const p of r.players) if (p.chips < BB) { p.chips = START_CHIPS; r.log.unshift(`${p.name} rebuy ${START_CHIPS}`); }
  r.dealer = nextIdx(r, r.dealer, () => true);
  r.deck = shuffledDeck(); r.board = []; r.winners = []; r.handNo++;
  r.currentBet = 0; r.minRaise = BB;
  for (const p of r.players) { p.bet = 0; p.totalBet = 0; p.folded = false; p.allIn = false; p.acted = false; p.inHand = true; p.lastAction = ""; p.cards = [r.deck.pop()!, r.deck.pop()!]; }
  const n = r.players.length;
  const sbIdx = n === 2 ? r.dealer : (r.dealer + 1) % n;
  const bbIdx = n === 2 ? (r.dealer + 1) % n : (r.dealer + 2) % n;
  put(r.players[sbIdx], SB); r.players[sbIdx].lastAction = `SB ${SB}`;
  put(r.players[bbIdx], BB); r.players[bbIdx].lastAction = `BB ${BB}`;
  r.currentBet = BB; r.phase = "preflop";
  r.turn = n === 2 ? r.dealer : nextIdx(r, bbIdx, canAct);
  if (r.turn < 0 || !canAct(r.players[r.turn])) return advance(r);
  r.log.unshift(`Hand #${r.handNo} dimulai, blind ${SB}/${BB}`);
  return null;
}

function streetDone(r: Room): boolean {
  const a = active(r);
  if (a.length <= 1) return true;
  return a.every(p => p.allIn || (p.acted && p.bet === r.currentBet));
}
function finishByFold(r: Room) {
  const w = active(r)[0]; const amount = pot(r); w.chips += amount;
  r.winners = [{ id: w.id, name: w.name, amount, hand: "menang, semua fold" }];
  r.phase = "showdown"; r.turn = -1; r.log.unshift(`${w.name} menang ${amount}`);
}
function advance(r: Room): string | null {
  if (active(r).length <= 1) { finishByFold(r); return null; }
  const order: Phase[] = ["preflop", "flop", "turn", "river"];
  let idx = order.indexOf(r.phase);
  while (idx < 3) {
    idx++;
    for (const p of r.players) { p.bet = 0; p.acted = false; if (p.inHand && !p.folded && p.lastAction) p.lastAction = ""; }
    r.currentBet = 0; r.minRaise = BB; r.phase = order[idx];
    if (r.phase === "flop") r.board.push(r.deck.pop()!, r.deck.pop()!, r.deck.pop()!);
    else r.board.push(r.deck.pop()!);
    r.log.unshift(r.phase === "flop" ? "Flop dibuka" : r.phase === "turn" ? "Turn dibuka" : "River dibuka");
    const t = nextIdx(r, r.dealer, canAct);
    if (t >= 0 && active(r).filter(canAct).length > 1) { r.turn = t; return null; }
    if (t >= 0 && active(r).some(p => p.allIn)) continue;
    if (t >= 0) { r.turn = t; return null; }
  }
  showdown(r); return null;
}
export function act(r: Room, playerId: string, move: string, amount = 0): string | null {
  if (r.phase === "lobby" || r.phase === "showdown") return "Hand belum berjalan";
  const i = r.players.findIndex(p => p.id === playerId);
  if (i < 0 || i !== r.turn) return "Bukan giliranmu";
  const p = r.players[i]; const toCall = r.currentBet - p.bet;
  if (move === "fold") { p.folded = true; p.lastAction = "Fold"; }
  else if (move === "check") { if (toCall > 0) return "Tidak bisa check, ada taruhan"; p.lastAction = "Check"; }
  else if (move === "call") { if (toCall <= 0) return "Tidak ada yang perlu di-call"; put(p, toCall); p.lastAction = p.allIn ? `All-in ${p.bet}` : `Call ${p.bet}`; }
  else if (move === "raise" || move === "allin") {
    const target = move === "allin" ? p.bet + p.chips : Math.floor(amount);
    if (target <= r.currentBet) return "Raise harus lebih besar dari taruhan sekarang";
    if (target - p.bet > p.chips) return "Chip tidak cukup";
    const raiseSize = target - r.currentBet;
    const isAllIn = target - p.bet === p.chips;
    if (!isAllIn && raiseSize < r.minRaise) return `Raise minimal ke ${r.currentBet + r.minRaise}`;
    if (raiseSize >= r.minRaise) { r.minRaise = raiseSize; for (const q of r.players) if (q !== p && canAct(q)) q.acted = false; }
    put(p, target - p.bet); r.currentBet = p.bet;
    p.lastAction = p.allIn ? `All-in ${p.bet}` : `Raise ${p.bet}`;
  } else return "Aksi tidak dikenal";
  p.acted = true;
  r.log.unshift(`${p.name}: ${p.lastAction}`); r.log = r.log.slice(0, 30);
  if (active(r).length <= 1) { finishByFold(r); return null; }
  if (streetDone(r)) return advance(r);
  r.turn = nextIdx(r, i, q => canAct(q) && (!q.acted || q.bet < r.currentBet));
  if (r.turn < 0) return advance(r);
  return null;
}

// Hand evaluation
const rankVal = (c: string) => RANKS.indexOf(c.slice(0, -1)) + 2;
const suitOf = (c: string) => c.slice(-1);
const NAMES = ["High card","Pair","Two pair","Three of a kind","Straight","Flush","Full house","Four of a kind","Straight flush"];
function eval5(cards: string[]): number[] {
  const ranks = cards.map(rankVal).sort((a, b) => b - a);
  const flush = cards.every(c => suitOf(c) === suitOf(cards[0]));
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    if (uniq.join() === "14,5,4,3,2") straightHigh = 5;
  }
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const tie = groups.map(g => g[0]);
  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, ...tie];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, ...tie];
  if (flush) return [5, ...ranks];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) return [3, ...tie];
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, ...tie];
  if (groups[0][1] === 2) return [1, ...tie];
  return [0, ...ranks];
}
function cmp(a: number[], b: number[]) { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
export function eval7(cards: string[]): { score: number[]; name: string } {
  let best: number[] = [-1];
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
    const five = cards.filter((_, i) => i !== a && i !== b);
    const s = eval5(five); if (cmp(s, best) > 0) best = s;
  }
  return { score: best, name: NAMES[best[0]] };
}
function showdown(r: Room) {
  r.phase = "showdown"; r.turn = -1;
  const contenders = active(r).map(p => ({ p, ...eval7([...p.cards, ...r.board]) }));
  const wins = new Map<string, { amount: number; hand: string }>();
  const levels = [...new Set(r.players.filter(p => p.totalBet > 0).map(p => p.totalBet))].sort((a, b) => a - b);
  let prev = 0;
  for (const level of levels) {
    const contributors = r.players.filter(p => p.totalBet >= level);
    const amount = (level - prev) * contributors.length; prev = level;
    const eligible = contenders.filter(c => c.p.totalBet >= level);
    if (!eligible.length || amount <= 0) continue;
    const best = eligible.reduce((m, c) => cmp(c.score, m.score) > 0 ? c : m);
    const winners = eligible.filter(c => cmp(c.score, best.score) === 0);
    const share = Math.floor(amount / winners.length); let rem = amount - share * winners.length;
    for (const w of winners) {
      const got = share + (rem-- > 0 ? 1 : 0); w.p.chips += got;
      const cur = wins.get(w.p.id) || { amount: 0, hand: w.name }; cur.amount += got; wins.set(w.p.id, cur);
    }
  }
  r.winners = [...wins.entries()].map(([id, w]) => ({ id, name: r.players.find(p => p.id === id)!.name, amount: w.amount, hand: w.hand }));
  for (const w of r.winners) r.log.unshift(`${w.name} menang ${w.amount} (${w.hand})`);
}

// ---------- Bots ----------
const BOT_NAMES = ["Raka", "Sinta", "Bimo", "Nadia", "Dimas", "Putri", "Fajar", "Laras"];
export function addBot(r: Room): string | null {
  if (r.players.length >= 6) return "Meja penuh (maks 6 pemain)";
  if (r.phase !== "lobby" && r.phase !== "showdown") return "Bot hanya bisa ditambah di antara hand";
  const used = new Set(r.players.map(p => p.name));
  const base = BOT_NAMES.find(n => !used.has(`Bot ${n}`)) || `Bot ${r.players.length + 1}`;
  const bot = newPlayer(`bot-${Math.random().toString(36).slice(2, 10)}`, base.startsWith("Bot ") ? base : `Bot ${base}`);
  bot.isBot = true;
  bot.aggression = 0.75 + Math.random() * 0.7;
  r.players.push(bot);
  r.log.unshift(`${bot.name} bergabung`);
  return null;
}
export function fillBots(r: Room): string | null {
  if (r.phase !== "lobby" && r.phase !== "showdown") return "Bot hanya bisa ditambah di antara hand";
  if (r.players.length >= 6) return "Meja penuh (maks 6 pemain)";
  while (r.players.length < 6) { const e = addBot(r); if (e) return e; }
  return null;
}
export function removeBot(r: Room): string | null {
  if (r.phase !== "lobby" && r.phase !== "showdown") return "Bot hanya bisa dihapus di antara hand";
  const i = r.players.map((p, idx) => ({ p, idx })).filter(x => x.p.isBot).pop()?.idx;
  if (i === undefined) return "Tidak ada bot di meja";
  r.log.unshift(`${r.players[i].name} keluar`);
  r.players.splice(i, 1);
  if (r.dealer >= r.players.length) r.dealer = r.players.length - 1;
  return null;
}

function handStrength(p: Player, board: string[]): number {
  const [a, b] = p.cards.map(rankVal).sort((x, y) => y - x);
  const suited = suitOf(p.cards[0]) === suitOf(p.cards[1]);
  if (board.length === 0) {
    if (a === b) return Math.min(0.95, 0.52 + a / 32);
    let s = (a + b - 4) / 48;
    if (a === 14) s += 0.14;
    if (suited) s += 0.05;
    if (a - b === 1) s += 0.04;
    if (a - b === 2) s += 0.02;
    return Math.max(0.05, Math.min(0.82, s));
  }
  const all = [...p.cards, ...board];
  let cat: number;
  if (all.length >= 7) cat = eval7(all).score[0];
  else if (all.length === 6) {
    cat = Math.max(...all.map((_, i) => eval5(all.filter((_, k) => k !== i))[0]));
  } else cat = eval5(all)[0];
  let s = [0.16, 0.46, 0.68, 0.8, 0.88, 0.92, 0.97, 0.99, 1][cat];
  if (cat === 1) s += (a - 7) / 100;
  if (cat === 0) s += a / 120;
  const suitCounts = new Map<string, number>();
  for (const c of all) suitCounts.set(suitOf(c), (suitCounts.get(suitOf(c)) || 0) + 1);
  if (cat < 5 && [...suitCounts.values()].some(n => n === 4)) s += 0.13;
  const ranks = new Set(all.map(rankVal));
  if (ranks.has(14)) ranks.add(1);
  let run = 0, bestRun = 0;
  for (let v = 1; v <= 14; v++) { run = ranks.has(v) ? run + 1 : 0; bestRun = Math.max(bestRun, run); }
  if (cat < 4 && bestRun === 4) s += 0.1;
  return Math.max(0.03, Math.min(1, s));
}

function botMove(r: Room, p: Player) {
  const toCall = r.currentBet - p.bet;
  const strength = handStrength(p, r.board) + (Math.random() - 0.5) * 0.08;
  const agg = p.aggression;
  const bluff = Math.random() < 0.03;
  const maxTo = p.bet + p.chips;
  const raiseTo = (target: number) => {
    const t = Math.min(maxTo, Math.max(r.currentBet + r.minRaise, Math.round(target / 10) * 10));
    if (t > r.currentBet) return act(r, p.id, t >= maxTo ? "allin" : "raise", t);
    return null;
  };
  if (toCall <= 0) {
    if ((strength > 0.68 / agg || bluff) && maxTo > r.currentBet && Math.random() < 0.8) {
      const bet = Math.max(BB * 2, Math.round(pot(r) * (0.5 + strength * 0.6) * agg / 10) * 10);
      if (!raiseTo(p.bet + bet)) return;
    }
    act(r, p.id, "check"); return;
  }
  const callFrac = toCall / Math.max(1, p.chips + toCall);
  if (strength > 0.82 || (bluff && toCall <= BB * 4)) {
    if (maxTo > r.currentBet && Math.random() < 0.85 && !raiseTo(r.currentBet + Math.max(r.minRaise, pot(r) * 0.6 * agg))) return;
    act(r, p.id, "call"); return;
  }
  if (strength > 0.66 && maxTo > r.currentBet && Math.random() < 0.3 * agg) {
    if (!raiseTo(r.currentBet + r.minRaise)) return;
  }
  const potOdds = toCall / Math.max(1, pot(r) + toCall);
  if (strength > potOdds + 0.18 || (strength > 0.4 && callFrac < 0.06) || toCall <= BB && strength > 0.32) {
    act(r, p.id, "call"); return;
  }
  act(r, p.id, "fold");
}

export function tickBots(r: Room) {
  if (r.phase === "lobby" || r.phase === "showdown") { r.botActAt = 0; return; }
  const p = r.players[r.turn];
  if (!p?.isBot) { r.botActAt = 0; return; }
  const now = Date.now();
  if (!r.botActAt) { r.botActAt = now + 800; return; }
  if (now < r.botActAt) return;
  r.botActAt = 0;
  botMove(r, p);
  const next = r.players[r.turn];
  if (next?.isBot && (r.phase as Phase) !== "showdown") r.botActAt = Date.now() + 800;
}

export function view(r: Room, playerId: string) {
  const reveal = r.phase === "showdown" && r.board.length === 5;
  return {
    code: r.code, hostId: r.hostId, phase: r.phase, board: r.board, pot: pot(r),
    currentBet: r.currentBet, minRaise: r.minRaise, turn: r.turn, dealer: r.dealer,
    handNo: r.handNo, winners: r.winners, log: r.log.slice(0, 12), blinds: [SB, BB],
    players: r.players.map(p => ({
      id: p.id, name: p.name, chips: p.chips, bet: p.bet, totalBet: p.totalBet, folded: p.folded,
      allIn: p.allIn, lastAction: p.lastAction, inHand: p.inHand, isBot: p.isBot,
      cards: p.id === playerId || (reveal && !p.folded && p.inHand) ? p.cards : p.cards.map(() => "back"),
    })),
  };
}
