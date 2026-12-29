"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type P = { id: string; name: string; chips: number; bet: number; folded: boolean; allIn: boolean; lastAction: string; inHand: boolean; cards: string[] };
type Room = { code: string; hostId: string; phase: string; board: string[]; pot: number; currentBet: number; minRaise: number; turn: number; dealer: number; handNo: number; winners: { id: string; name: string; amount: number; hand: string }[]; log: string[]; players: P[] };

const SEATS = [
  { left: "50%", top: "88%" }, { left: "12%", top: "72%" }, { left: "10%", top: "30%" },
  { left: "50%", top: "14%" }, { left: "90%", top: "30%" }, { left: "88%", top: "72%" },
];

function Dealer() {
  return (
    <div className="dealer" title="Bandar">
      <svg viewBox="0 0 100 110" aria-label="Bandar">
        <path d="M20 110 Q22 72 50 70 Q78 72 80 110 Z" fill="#7c3aed" />
        <path d="M38 74 L50 96 L62 74 L56 70 L50 80 L44 70 Z" fill="#f5f3ff" />
        <circle cx="50" cy="42" r="24" fill="#f2c9a4" />
        <path d="M24 44 Q22 12 50 12 Q78 12 76 44 Q74 24 50 22 Q26 24 24 44Z" fill="#2b2118" />
        <path d="M24 40 Q20 78 30 88 L36 60Z M76 40 Q80 78 70 88 L64 60Z" fill="#2b2118" />
        <circle cx="41" cy="44" r="2.6" fill="#1f2937" /><circle cx="59" cy="44" r="2.6" fill="#1f2937" />
        <path d="M43 56 Q50 61 57 56" stroke="#b45309" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <circle cx="50" cy="13" r="4" fill="#fbbf24" />
      </svg>
      <span>Bandar</span>
    </div>
  );
}
function Card({ c, small }: { c: string; small?: boolean }) {
  if (c === "back") return <div className={`card back ${small ? "small" : ""}`} />;
  return <img className={`card ${small ? "small" : ""}`} src={`/cards/${c}.svg`} alt={c} draggable={false} />;
}

export default function Home() {
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [raiseTo, setRaiseTo] = useState(40);
  const pidRef = useRef("");
  if (!pidRef.current && typeof window !== "undefined") {
    pidRef.current = localStorage.getItem("poker-pid") || Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("poker-pid", pidRef.current);
  }
  const pid = pidRef.current;

  const call = useCallback(async (body: Record<string, unknown>) => {
    setError("");
    const res = await fetch("/api/room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ playerId: pid, name, ...body }) });
    const data = await res.json();
    if (!res.ok) { setError(data.error || "Gagal"); return null; }
    setRoom(data); localStorage.setItem("poker-code", data.code); localStorage.setItem("poker-name", name);
    return data as Room;
  }, [pid, name]);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("room");
    if (q) setJoinCode(q.toUpperCase());
    setName(localStorage.getItem("poker-name") || "");
  }, []);

  useEffect(() => {
    if (!room) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/room?code=${room.code}&playerId=${pid}`, { cache: "no-store" });
      if (res.ok) setRoom(await res.json());
    }, 1000);
    return () => clearInterval(t);
  }, [room?.code, pid]);

  const meIdx = room?.players.findIndex(p => p.id === pid) ?? -1;
  const me = meIdx >= 0 ? room!.players[meIdx] : null;
  const myTurn = !!room && room.turn === meIdx && room.phase !== "lobby" && room.phase !== "showdown";
  const toCall = room && me ? room.currentBet - me.bet : 0;
  const minRaiseTo = room ? room.currentBet + room.minRaise : 40;
  const maxRaiseTo = me ? me.bet + me.chips : 0;
  useEffect(() => { if (myTurn) setRaiseTo(Math.min(Math.max(minRaiseTo, raiseTo), maxRaiseTo || minRaiseTo)); }, [myTurn, room?.currentBet]);

  if (!room) return (
    <main className="lobby">
      <div className="panel">
        <Dealer />
        <h1>Astralune Poker</h1>
        <p>Texas Holdem multiplayer 2-6 pemain. Chip virtual, blind 10/20, mulai 1000 chip.</p>
        <label>Nama kamu<input value={name} onChange={e => setName(e.target.value)} placeholder="Nathan" maxLength={20} /></label>
        <button className="primary" disabled={!name.trim()} onClick={() => call({ action: "create" })}>Buat Room</button>
        <div className="or">atau gabung room teman</div>
        <label>Kode room<input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC12" maxLength={5} /></label>
        <button disabled={!name.trim() || joinCode.length < 5} onClick={() => call({ action: "join", code: joinCode })}>Gabung</button>
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );

  const ordered = room.players.map((p, i) => ({ p, i, seat: (i - meIdx + room.players.length) % 6 }));
  return (
    <main className="game">
      <header>
        <strong>Astralune Poker</strong>
        <span>Room <b>{room.code}</b></span>
        <button onClick={() => navigator.clipboard.writeText(`${location.origin}/?room=${room.code}`)}>Salin link</button>
        <span>Hand #{room.handNo || "-"} | {room.phase}</span>
        <button onClick={async () => { await call({ action: "leave", code: room.code }); setRoom(null); }}>Keluar</button>
      </header>
      {error && <p className="error bar">{error}</p>}
      <section className="tableWrap">
        <div className="table">
          <Dealer />
          <div className="center">
            <div className="pot">Pot {room.pot}</div>
            <div className="board">
              {room.board.map((c, i) => <Card key={i} c={c} />)}
              {Array.from({ length: 5 - room.board.length }).map((_, i) => <div key={i} className="card empty" />)}
            </div>
            {room.phase === "showdown" && room.winners.map(w => <div key={w.id} className="winner">{w.name} menang {w.amount} ({w.hand})</div>)}
            {room.phase === "lobby" && <div className="winner">Menunggu pemain, bagikan kode {room.code}</div>}
          </div>
          {ordered.map(({ p, i, seat }) => (
            <div key={p.id} className={`seat ${room.turn === i ? "turn" : ""} ${p.folded ? "folded" : ""}`} style={SEATS[seat]}>
              <div className="seatCards">{p.inHand && p.cards.map((c, k) => <Card key={k} c={c} small={p.id !== pid} />)}</div>
              <div className="seatBox">
                <b>{p.name}{p.id === pid ? " (kamu)" : ""}{room.dealer === i ? " D" : ""}</b>
                <span>{p.chips} chip{p.bet ? ` | bet ${p.bet}` : ""}</span>
                {p.lastAction && <em>{p.lastAction}</em>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="controls">
        {(room.phase === "lobby" || room.phase === "showdown") && (
          <button className="primary big" disabled={room.players.length < 2} onClick={() => call({ action: "start", code: room.code })}>
            {room.phase === "lobby" ? `Mulai (${room.players.length}/6 pemain)` : "Hand berikutnya"}
          </button>
        )}
        {myTurn && me && <>
          <button className="danger" onClick={() => call({ action: "act", code: room.code, move: "fold" })}>Fold</button>
          {toCall <= 0
            ? <button onClick={() => call({ action: "act", code: room.code, move: "check" })}>Check</button>
            : <button onClick={() => call({ action: "act", code: room.code, move: "call" })}>Call {Math.min(toCall, me.chips)}</button>}
          {maxRaiseTo > room.currentBet && <>
            <input type="range" min={Math.min(minRaiseTo, maxRaiseTo)} max={maxRaiseTo} step={10} value={raiseTo} onChange={e => setRaiseTo(Number(e.target.value))} />
            <input type="number" value={raiseTo} min={0} max={maxRaiseTo} onChange={e => setRaiseTo(Number(e.target.value))} />
            <button className="primary" onClick={() => call({ action: "act", code: room.code, move: "raise", amount: raiseTo })}>Raise ke {raiseTo}</button>
            <button className="warn" onClick={() => call({ action: "act", code: room.code, move: "allin" })}>All-in {maxRaiseTo}</button>
          </>}
        </>}
        {!myTurn && room.phase !== "lobby" && room.phase !== "showdown" && <span>Menunggu {room.players[room.turn]?.name || "..."}</span>}
      </section>
      <aside className="log">{room.log.map((l, i) => <div key={i}>{l}</div>)}</aside>
    </main>
  );
}
