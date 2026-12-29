"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type P = { id: string; name: string; chips: number; bet: number; folded: boolean; allIn: boolean; lastAction: string; inHand: boolean; cards: string[] };
type Room = { code: string; hostId: string; phase: string; board: string[]; pot: number; currentBet: number; minRaise: number; turn: number; dealer: number; handNo: number; winners: { id: string; name: string; amount: number; hand: string }[]; log: string[]; players: P[] };

const SEATS: Record<number, { left: string; top: string }[]> = {
  1: [{ left: "50%", top: "95%" }],
  2: [{ left: "50%", top: "95%" }, { left: "50%", top: "10%" }],
  3: [{ left: "50%", top: "95%" }, { left: "11%", top: "29%" }, { left: "89%", top: "29%" }],
  4: [{ left: "50%", top: "95%" }, { left: "8%", top: "52%" }, { left: "50%", top: "10%" }, { left: "92%", top: "52%" }],
  5: [{ left: "50%", top: "95%" }, { left: "8%", top: "73%" }, { left: "13%", top: "25%" }, { left: "87%", top: "25%" }, { left: "92%", top: "73%" }],
  6: [{ left: "50%", top: "95%" }, { left: "8%", top: "74%" }, { left: "8%", top: "27%" }, { left: "50%", top: "10%" }, { left: "92%", top: "27%" }, { left: "92%", top: "74%" }],
};

function Dealer() {
  return (
    <div className="dealer" title="Bandar">
      <img src="/assets/dealer.webp" alt="Bandar" draggable={false} />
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

  const count = room.players.length;
  const ordered = room.players.map((p, i) => ({ p, i, seat: (i - meIdx + count) % count }));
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
        <div className={`table players-${count}`}>
          <div className="tableFelt"><div className="feltLogo"><span>A</span><small>ASTRALUNE POKER</small></div></div>
          <Dealer />
          <div className="center">
            <div className="pot">Pot {room.pot}</div>
            <div className="board">
              {room.board.map((c, i) => <Card key={i} c={c} />)}
              
            </div>
            {room.phase === "showdown" && room.winners.map(w => <div key={w.id} className="winner">{w.name} menang {w.amount} ({w.hand})</div>)}
            {room.phase === "lobby" && <div className="winner">Menunggu pemain, bagikan kode {room.code}</div>}
          </div>
          {ordered.map(({ p, i, seat }) => (
            <div key={p.id} className={`seat seat-${seat} ${parseInt(SEATS[count][seat].top) < 40 ? "flip" : ""} ${room.turn === i ? "turn" : ""} ${p.folded ? "folded" : ""}`} style={SEATS[count][seat]}>
              <div className="seatCards">{p.inHand && p.cards.map((c, k) => <Card key={k} c={c} small={p.id !== pid} />)}</div>
              <div className="seatBox">
                <b><i className="avatar">{p.name.slice(0,1).toUpperCase()}</i>{p.name}{p.id === pid ? " (kamu)" : ""}{room.dealer === i ? " D" : ""}</b>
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
