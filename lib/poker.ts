export type Phase = "lobby" | "preflop" | "flop" | "turn" | "river" | "showdown";
export interface Player {
  id: string; name: string; chips: number; bet: number; totalBet: number;
  folded: boolean; allIn: boolean; cards: string[]; lastAction: string; acted: boolean; inHand: boolean;
}
export interface Room {
  code: string; hostId: string; players: Player[]; phase: Phase; board: string[]; deck: string[];
  currentBet: number; minRaise: number; turn: number; dealer: number; handNo: number;
  winners: { id: string; name: string; amount: number; hand: string }[]; log: string[]; updatedAt: number;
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
  return { code, hostId, players: [newPlayer(hostId, name)], phase: "lobby", board: [], deck: [], currentBet: 0, minRaise: BB, turn: -1, dealer: -1, handNo: 0, winners: [], log: [`${name} membuat room`], updatedAt: Date.now() };
}
export function newPlayer(id: string, name: string): Player {
  return { id, name: name.slice(0, 20) || "Player", chips: START_CHIPS, bet: 0, totalBet: 0, folded: false, allIn: false, cards: [], lastAction: "", acted: false, inHand: false };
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
export function view(r: Room, playerId: string) {
  const reveal = r.phase === "showdown" && r.board.length === 5;
  return {
    code: r.code, hostId: r.hostId, phase: r.phase, board: r.board, pot: pot(r),
    currentBet: r.currentBet, minRaise: r.minRaise, turn: r.turn, dealer: r.dealer,
    handNo: r.handNo, winners: r.winners, log: r.log.slice(0, 12), blinds: [SB, BB],
    players: r.players.map(p => ({
      id: p.id, name: p.name, chips: p.chips, bet: p.bet, totalBet: p.totalBet, folded: p.folded,
      allIn: p.allIn, lastAction: p.lastAction, inHand: p.inHand,
      cards: p.id === playerId || (reveal && !p.folded && p.inHand) ? p.cards : p.cards.map(() => "back"),
    })),
  };
}
