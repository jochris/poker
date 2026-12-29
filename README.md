# Astralune Poker

Multiplayer Texas Holdem web game, Next.js, chip virtual saja.
Room code 2-6 pemain, blind 10/20, fold/check/call/raise/all-in, flop/turn/river, showdown dengan side pot.

Kartu: Vector-Playing-Cards (public domain) https://github.com/notpeter/Vector-Playing-Cards, 52 kartu tanpa joker di public/cards.

Catatan: state room disimpan in-memory di server (polling API). Di Vercel serverless state bisa hilang saat instance restart atau beda instance, cocok untuk main bareng room kecil. Untuk skala besar perlu database/Redis + websocket.

Jalankan: npm install && npm run dev

Assets: cards public domain Vector-Playing-Cards. Dealer and casino table background generated original artwork for this project, no third party stock. Searched CC0 sources first, no suitable licensed dealer character found.

Host bisa menambah bot (Tambah Bot / Isi Meja) di lobby atau di antara hand, jadi bisa main sendiri lawan bot atau campuran teman + bot. Bot rebuy otomatis kalau chip habis.
