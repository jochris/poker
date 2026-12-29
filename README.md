# Astralune Poker

Multiplayer Texas Holdem web game, Next.js, chip virtual saja.
Room code 2-6 pemain, blind 10/20, fold/check/call/raise/all-in, flop/turn/river, showdown dengan side pot.

Kartu: Vector-Playing-Cards (public domain) https://github.com/notpeter/Vector-Playing-Cards, 52 kartu tanpa joker di public/cards.

Catatan: state room disimpan in-memory di server (polling API). Di Vercel serverless state bisa hilang saat instance restart atau beda instance, cocok untuk main bareng room kecil. Untuk skala besar perlu database/Redis + websocket.

Jalankan: npm install && npm run dev
