import { NextRequest, NextResponse } from "next/server";
import { Room, newRoom, newPlayer, startHand, act, view, addBot, fillBots, removeBot, tickBots } from "@/lib/poker";

export const dynamic = "force-dynamic";
// In-memory store: cocok untuk room kecil di Vercel, state hilang saat instance restart / beda instance.
const g = globalThis as unknown as { __rooms?: Map<string, Room> };
const rooms: Map<string, Room> = g.__rooms ?? (g.__rooms = new Map());

function code(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = ""; for (let i = 0; i < 5; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(c) ? code() : c;
}
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function GET(req: NextRequest) {
  const c = (req.nextUrl.searchParams.get("code") || "").toUpperCase();
  const pid = req.nextUrl.searchParams.get("playerId") || "";
  const room = rooms.get(c);
  if (!room) return err("Room tidak ditemukan (mungkin server restart, buat room baru)", 404);
  tickBots(room);
  return NextResponse.json(view(room, pid));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { action, playerId, name, move, amount } = body;
  if (!playerId) return err("playerId wajib");
  if (action === "create") {
    const room = newRoom(code(), playerId, String(name || "Player"));
    rooms.set(room.code, room);
    return NextResponse.json(view(room, playerId));
  }
  const c = String(body.code || "").toUpperCase();
  const room = rooms.get(c);
  if (!room) return err("Room tidak ditemukan (mungkin server restart, buat room baru)", 404);
  room.updatedAt = Date.now();
  if (action === "join") {
    if (!room.players.some(p => p.id === playerId)) {
      if (room.players.length >= 6) return err("Room penuh (maks 6 pemain)");
      if (room.phase !== "lobby" && room.phase !== "showdown") return err("Hand sedang berjalan, tunggu hand berikutnya");
      room.players.push(newPlayer(playerId, String(name || "Player")));
      room.log.unshift(`${name || "Player"} bergabung`);
    }
  } else if (action === "addBot" || action === "fillBots" || action === "removeBot") {
    if (room.hostId !== playerId) return err("Hanya host yang bisa mengatur bot");
    const e = action === "addBot" ? addBot(room) : action === "fillBots" ? fillBots(room) : removeBot(room);
    if (e) return err(e);
  } else if (action === "start") {
    if (!room.players.some(p => p.id === playerId)) return err("Kamu belum di room ini");
    const e = startHand(room); if (e) return err(e);
  } else if (action === "act") {
    const e = act(room, playerId, String(move || ""), Number(amount || 0)); if (e) return err(e);
  } else if (action === "leave") {
    const p = room.players.find(p => p.id === playerId);
    if (p && room.phase !== "lobby" && room.phase !== "showdown" && p.inHand && !p.folded) {
      if (room.players[room.turn]?.id === playerId) act(room, playerId, "fold");
      else p.folded = true;
    }
    room.players = room.players.filter(p => p.id !== playerId);
    if (room.hostId === playerId) room.hostId = (room.players.find(p => !p.isBot) || room.players[0])?.id || "";
    if (!room.players.some(p => !p.isBot)) { rooms.delete(c); return NextResponse.json({ left: true }); }
  } else return err("Action tidak dikenal");
  tickBots(room);
  return NextResponse.json(view(room, playerId));
}
