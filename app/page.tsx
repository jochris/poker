"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type P = { id: string; name: string; chips: number; bet: number; folded: boolean; allIn: boolean; lastAction: string; inHand: boolean; isBot: boolean; cards: string[] };
type Room = { code: string; hostId: string; phase: string; board: string[]; pot: number; currentBet: number; minRaise: number; turn: number; dealer: number; handNo: number; winners: { id: string; name: string; amount: number; hand: string }[]; log: string[]; players: P[] };

const SEATS: Record<number, { left: string; top: string }[]> = {
  1: [{ left: "50%", top: "96%" }],
  2: [{ left: "50%", top: "96%" }, { left: "50%", top: "13%" }],
  3: [{ left: "50%", top: "96%" }, { left: "12%", top: "28%" }, { left: "88%", top: "28%" }],
  4: [{ left: "50%", top: "96%" }, { left: "9%", top: "52%" }, { left: "50%", top: "13%" }, { left: "91%", top: "52%" }],
  5: [{ left: "50%", top: "96%" }, { left: "9%", top: "74%" }, { left: "14%", top: "24%" }, { left: "86%", top: "24%" }, { left: "91%", top: "74%" }],
  6: [{ left: "50%", top: "96%" }, { left: "9%", top: "75%" }, { left: "9%", top: "27%" }, { left: "50%", top: "13%" }, { left: "91%", top: "27%" }, { left: "91%", top: "75%" }],
};

const PHASE: Record<string, string> = { lobby: "Lobby", preflop: "Preflop", flop: "Flop", turn: "Turn", river: "River", showdown: "Showdown" };

function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const I = {
  copy: "M8 8h12v12H8z M4 4h12v12",
  check: "M4 12.5 9.5 18 20 6.5",
  leave: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  play: "M6 4l14 8-14 8z",
  x: "M18 6 6 18 M6 6l12 12",
  chip: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  bot: "M12 8V4 M8 4h8 M5 10h14v9H5z M9 14h.01 M15 14h.01 M9.5 17.5h5",
};

function Dealer({ compact }: { compact?: boolean }) {
  return (
    <div className={`dealer${compact ? " compact" : ""}`}>
      <img src="/assets/dealer.webp" alt="Bandar" draggable={false} />
      <span>Bandar</span>
    </div>
  );
}
function Card({ c, small }: { c: string; small?: boolean }) {
  if (c === "back") return <div className={`card back${small ? " small" : ""}`} aria-label="Kartu tertutup" />;
  return <img className={`card${small ? " small" : ""}`} src={`/cards/${c}.svg`} alt={c} draggable={false} />;
}

export default function Home() {
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [raiseTo, setRaiseTo] = useState(40);
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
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
    }, 800);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, pid]);

  const meIdx = room?.players.findIndex(p => p.id === pid) ?? -1;
  const me = meIdx >= 0 ? room!.players[meIdx] : null;
  const myTurn = !!room && room.turn === meIdx && room.phase !== "lobby" && room.phase !== "showdown";
  const toCall = room && me ? room.currentBet - me.bet : 0;
  const minRaiseTo = room ? room.currentBet + room.minRaise : 40;
  const maxRaiseTo = me ? me.bet + me.chips : 0;
  useEffect(() => {
    if (myTurn) setRaiseTo(v => Math.min(Math.max(minRaiseTo, v), maxRaiseTo || minRaiseTo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, room?.currentBet]);

  if (!room) return (
    <main className="lobby">
      <div className="lobbyShell">
        <section className="lobbyIntro">
          <div className="brand"><span className="brandMark">A</span><span>Astralune Poker</span></div>
          <h1>Texas Holdem bareng teman.</h1>
          <p>Buat room, bagikan kodenya, main 2 sampai 6 pemain, atau sendiri lawan bot. Chip virtual, blind 10/20, mulai 1000 chip.</p>
          <ul className="facts">
            <li><Icon d={I.users} /> 2-6 pemain per room, bisa isi bot</li>
            <li><Icon d={I.chip} /> Chip virtual, tanpa uang asli</li>
            <li><Icon d={I.play} /> Langsung main di browser</li>
          </ul>
          <Dealer />
        </section>
        <section className="panel">
          <h2>Masuk meja</h2>
          <label>Nama kamu
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Nathan" maxLength={20} autoComplete="off" />
          </label>
          <button className="btn primary" disabled={!name.trim()} onClick={() => call({ action: "create" })}>Buat room</button>
          <div className="divider"><span>atau gabung room teman</span></div>
          <label>Kode room
            <input className="codeInput" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC12" maxLength={5} autoComplete="off" />
          </label>
          <button className="btn" disabled={!name.trim() || joinCode.length < 5} onClick={() => call({ action: "join", code: joinCode })}>Gabung</button>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      </div>
    </main>
  );

  const count = room.players.length;
  const ordered = room.players.map((p, i) => ({ p, i, seat: (i - meIdx + count) % count }));
  const lastLog = room.log[room.log.length - 1];

  return (
    <main className="game">
      <header className="hud">
        <div className="hudLeft">
          <span className="brandMark">A</span>
          <strong>Astralune Poker</strong>
          <span className="hudSep" />
          <button className="roomCode" title="Salin link room" onClick={async () => {
            await navigator.clipboard.writeText(`${location.origin}/?room=${room.code}`);
            setCopied(true); setTimeout(() => setCopied(false), 1600);
          }}>
            <span className="roomLabel">Room</span><b>{room.code}</b>
            <Icon d={copied ? I.check : I.copy} size={14} />
            {copied && <span className="copiedText">Tersalin</span>}
          </button>
        </div>
        <div className="hudRight">
          <span className="hudMeta hideMobile">Hand #{room.handNo || "-"}</span>
          <span className="phasePill">{PHASE[room.phase] || room.phase}</span>
          <span className="hudMeta hideMobile">{count}/6 pemain</span>
          <button className="iconBtn" title="Keluar room" aria-label="Keluar room" onClick={() => setConfirmLeave(true)}>
            <Icon d={I.leave} />
          </button>
        </div>
      </header>

      {error && <p className="error bar" role="alert">{error}</p>}

      <section className="tableWrap">
        <div className={`table players-${count}`}>
          <div className="tableFelt">
            <div className="feltLogo"><span>A</span><small>ASTRALUNE POKER</small></div>
          </div>
          <Dealer compact />
          <div className="center">
            <div className="pot"><span>Pot</span><b>{room.pot}</b></div>
            <div className="board">
              {room.board.map((c, i) => <Card key={i} c={c} />)}
            </div>
            {room.phase === "showdown" && room.winners.map(w => (
              <div key={w.id} className="winner">{w.name} menang {w.amount} · {w.hand}</div>
            ))}
            {room.phase === "lobby" && <div className="winner">Menunggu pemain · kode {room.code}</div>}
          </div>
          {ordered.map(({ p, i, seat }) => (
            <div key={p.id}
              className={`seat seat-${seat} ${parseInt(SEATS[count][seat].left) < 40 ? "side-left" : parseInt(SEATS[count][seat].left) > 60 ? "side-right" : "side-center"}${seat === 0 ? " hero" : ""}${parseInt(SEATS[count][seat].top) < 40 ? " flip" : ""}${room.turn === i && room.phase !== "lobby" && room.phase !== "showdown" ? " turn" : ""}${p.folded ? " folded" : ""}`}
              style={SEATS[count][seat]}>
              <div className="seatCards">
                {p.inHand && p.cards.map((c, k) => <Card key={k} c={c} small={p.id !== pid} />)}
              </div>
              <div className="seatBox">
                <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                <span className="seatText">
                  <b>{p.name}{p.id === pid ? " (kamu)" : ""}{p.isBot && <span className="botTag">Bot</span>}</b>
                  <span>{p.chips} chip{p.allIn ? " · all-in" : ""}</span>
                </span>
                {room.dealer === i && <span className="dealerBtn" title="Dealer">D</span>}
              </div>
              {(p.bet > 0 || p.lastAction) && (
                <div className="seatMeta">
                  {p.bet > 0 && <span className="betPill">{p.bet}</span>}
                  {p.lastAction && <span className="lastAction">{p.lastAction}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="controls">
        {(room.phase === "lobby" || room.phase === "showdown") && (
          <div className="startRow">
            {room.hostId === pid && room.players.length < 6 && (
              <button className="btn" onClick={() => call({ action: "addBot", code: room.code })}>
                <Icon d={I.bot} size={15} /> Tambah Bot
              </button>
            )}
            {room.hostId === pid && room.players.length < 6 && (
              <button className="btn" onClick={() => call({ action: "fillBots", code: room.code })}>Isi Meja</button>
            )}
            {room.hostId === pid && room.players.some(p => p.isBot) && (
              <button className="btn" onClick={() => call({ action: "removeBot", code: room.code })}>Hapus Bot</button>
            )}
            <button className="btn primary startBtn" disabled={room.players.length < 2} onClick={() => call({ action: "start", code: room.code })}>
              <Icon d={I.play} size={15} />
              {room.phase === "lobby" ? `Mulai · ${room.players.length}/6 pemain` : "Hand berikutnya"}
            </button>
          </div>
        )}
        {myTurn && me && (
          <div className="actionBar">
            {maxRaiseTo > room.currentBet && (
              <div className="raiseRow">
                <span className="raiseLabel">Raise ke</span>
                <input type="range" aria-label="Jumlah raise" min={Math.min(minRaiseTo, maxRaiseTo)} max={maxRaiseTo} step={10} value={Math.min(raiseTo, maxRaiseTo)} onChange={e => setRaiseTo(Number(e.target.value))} />
                <input type="number" aria-label="Jumlah raise" value={raiseTo} min={0} max={maxRaiseTo} onChange={e => setRaiseTo(Number(e.target.value))} />
                <div className="presets">
                  <button onClick={() => setRaiseTo(Math.min(minRaiseTo, maxRaiseTo))}>Min</button>
                  <button onClick={() => setRaiseTo(Math.min(Math.max(minRaiseTo, room.currentBet * 2), maxRaiseTo))}>2x</button>
                  <button onClick={() => setRaiseTo(Math.min(Math.max(minRaiseTo, room.pot), maxRaiseTo))}>Pot</button>
                </div>
              </div>
            )}
            <div className="actionBtns">
              <button className="btn danger" onClick={() => call({ action: "act", code: room.code, move: "fold" })}>Fold</button>
              {toCall <= 0
                ? <button className="btn" onClick={() => call({ action: "act", code: room.code, move: "check" })}>Check</button>
                : <button className="btn" onClick={() => call({ action: "act", code: room.code, move: "call" })}>Call {Math.min(toCall, me.chips)}</button>}
              {maxRaiseTo > room.currentBet && (
                <>
                  <button className="btn primary" onClick={() => call({ action: "act", code: room.code, move: "raise", amount: raiseTo })}>Raise {raiseTo}</button>
                  <button className="btn warn" onClick={() => call({ action: "act", code: room.code, move: "allin" })}>All-in {maxRaiseTo}</button>
                </>
              )}
            </div>
          </div>
        )}
        {!myTurn && room.phase !== "lobby" && room.phase !== "showdown" && (
          <span className="waiting"><span className="dot" />Menunggu {room.players[room.turn]?.name || "..."}</span>
        )}
      </section>

      <footer className="logBar">
        <button className="logToggle" onClick={() => setLogOpen(v => !v)} aria-expanded={logOpen}>
          <span className="logLast">{lastLog || "Belum ada aktivitas"}</span>
          <span className="logChevron">{logOpen ? "Tutup" : "Log"}</span>
        </button>
        {logOpen && (
          <div className="logList">
            {room.log.slice().reverse().map((l, i) => <div key={i}>{l}</div>)}
          </div>
        )}
      </footer>

      {confirmLeave && (
        <div className="overlay" onClick={() => setConfirmLeave(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Keluar room" onClick={e => e.stopPropagation()}>
            <div className="dialogHead">
              <h2>Keluar room?</h2>
              <button className="iconBtn" aria-label="Tutup" onClick={() => setConfirmLeave(false)}><Icon d={I.x} /></button>
            </div>
            <p>Kamu akan keluar dari room {room.code}. Chip di meja tidak tersimpan.</p>
            <div className="dialogBtns">
              <button className="btn" onClick={() => setConfirmLeave(false)}>Batal</button>
              <button className="btn danger" onClick={async () => { setConfirmLeave(false); await call({ action: "leave", code: room.code }); setRoom(null); }}>Keluar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
