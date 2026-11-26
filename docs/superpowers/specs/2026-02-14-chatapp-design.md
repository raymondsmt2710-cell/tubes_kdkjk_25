# Dokumen Desain — chatapp (WhatsApp-like)

Tanggal: 2026-02-14
Status: menunggu persetujuan (revisi 2 — setelah builder check)
Sumber: `Tutorial Membuat Aplikasi Komunikasi Chat, Telepon & Video Call (Pribadi & Grup).pdf` (Langkah 1–9)

## 1. Niat dan Alasan

Membangun aplikasi komunikasi bergaya WhatsApp sesuai tutorial PDF, sebagai **tugas kuliah (tubes) yang harus benar-benar bisa dijalankan di mesin pengembang** (Windows, Node 26, tanpa Docker).

Kenapa: nilai tubes biasanya menuntut aplikasi yang hidup saat didemokan, bukan sekadar kode. Karena itu setiap komponen yang di PDF butuh infrastruktur (PostgreSQL, Redis, LiveKit, S3, coturn, FCM) diganti padanan lokal yang **antarmuka/API-nya tetap sama**, sehingga kode dan arsitektur masih mencerminkan tutorial.

Yang dilihat penguji: aplikasi jalan lewat `npm run dev`, dua browser bisa chat realtime, telepon/video pribadi P2P berfungsi, dan panggilan grup berfungsi.

## 2. Tujuan

- Langkah 1–9 tutorial terimplementasi penuh dan berjalan.
- Dua user (dua tab/browser berbeda) dapat: register, login, cari user, chat pribadi realtime, buat grup, chat grup realtime, kirim gambar/file, melihat status mengetik, melihat centang terkirim/dibaca.
- Panggilan pribadi audio & video via WebRTC P2P tersambung, dengan mute, matikan kamera, tutup panggilan.
- Panggilan grup berjalan lewat LiveKit bila kredensial diisi, atau mesh P2P bila tidak.
- Riwayat panggilan dari tabel `Call` tampil di UI.
- Kode + dokumen bisa diserahkan sebagai tubes, termasuk `docker-compose.yml` dan skema Postgres yang sebenarnya.

## 3. Bukan Tujuan (non-goals)

- Mobile app (React Native/Expo). PDF membolehkan web; tubes cukup web.
- Push notification (FCM/APNs), karena butuh perangkat mobile dan akun Firebase.
- End-to-end encryption, status/story, channel, komunitas, pembayaran, AI.
- Skala produksi: multi-node Socket.IO, load balancer, CDN, monitoring.
- Fitur F2–F4 pada peta jalan PDF (lihat bagian 9).

## 4. Anti-tujuan (kegagalan walau secara teknis jalan)

- Aplikasi hanya jalan kalau Docker/akun cloud terpasang → **gagal**, karena tidak bisa didemokan di mesin ini.
- Chat terasa mati: tidak ada realtime, harus refresh manual → **gagal**, inti tugas ini.
- Kode setengah jadi: endpoint ada tapi UI tidak memakainya, atau tombol panggilan yang tidak pernah tersambung → **gagal**.
- Skema database berbeda dari PDF tanpa alasan → **gagal**, mengurangi nilai arsitektur.
- Rahasia (password, JWT) di-hardcode di kode → **gagal**.

## 5. Batasan (constraints)

- Windows, Node 26, npm 11, tanpa Docker. Git repo sudah ada (`tubes_kdkjk_25`).
- SQLite dipakai untuk pengembangan lokal; skema harus tetap valid untuk PostgreSQL.
- Kamera/mikrofon hanya di `localhost` atau HTTPS. Dev server jalan di `http://localhost:5173`.
- Satu mesin, dua browser/tab untuk menguji panggilan. Loopback WebRTC menyambung tanpa STUN/TURN.
- Tidak ada akses jaringan pihak ketiga saat demo; oleh karena itu fallback mesh wajib ada.

## 6. Pendekatan yang Dipertimbangkan

### 6.1 Stack client

| Pilihan | Trade-off |
|---|---|
| React Native + Expo | Sesuai nuansa PDF mobile; butuh development build untuk `react-native-webrtc` (bukan Expo Go), lambat didemokan, sulit diuji di mesin ini |
| **React + Vite (dipilih)** | Cepat, WebRTC API browser lengkap, mudah dibuka dua tab untuk uji panggilan, mudah dinilai penguji |

Dipilih React + Vite. Alasan: tujuan utamanya tubes yang bisa didemokan; PDF sendiri membolehkan "React + Vite".

**Cara demo (diputuskan pemilik proyek): `localhost` saja, dua tab/browser di mesin yang sama**, di `http://localhost:5173`. Konsekuensi yang diterima: `getUserMedia` hanya berfungsi di `localhost`/HTTPS, jadi demo lewat IP LAN dari HP **tidak** didukung pada iterasi ini. README mencatat bahwa uji dua jaringan (Langkah 9 PDF) di luar cakupan. Bila nanti dibutuhkan, jalur yang sudah disiapkan: `vite --https` + mkcert; tidak dikerjakan sekarang.

### 6.2 Penyimpanan

| Pilihan | Trade-off |
|---|---|
| PostgreSQL + Redis via Docker (persis PDF) | Paling setia; **tidak bisa jalan di mesin ini** (Docker tidak terpasang) |
| **SQLite via Prisma, presence in-memory (dipilih)** | Langsung jalan; skema Prisma identik kecuali `provider`; Redis adapter tetap disediakan sebagai opsional |
| LowDB / JSON file | Jauh dari PDF, relasi dan query manual, tidak mencerminkan tutorial |

Dipilih SQLite + Prisma.

**Koreksi teknis penting:** `enum` Prisma (mis. `enum ConvType`) **tidak didukung** provider SQLite, sehingga `prisma validate`/`db:push` gagal bila enum dipertahankan. Karena itu:

- `server/prisma/schema.prisma` (dipakai demo) memakai **`String`** untuk `Conversation.type`, `ConversationMember.role`, `Message.type`, `Call.media`, dan `Call.status`, dengan **validasi nilai lewat Zod** di lapisan API (`'PRIVATE' | 'GROUP'`, `'audio' | 'video'`, `'text' | 'image' | 'file' | 'audio' | 'system'`, `'ringing' | 'ongoing' | 'ended' | 'missed'`, `'admin' | 'member'`). Constraint yang hilang dari database dikembalikan di lapisan aplikasi.
- `server/prisma/schema.postgres.prisma` disimpan sebagai artefak: skema **100% sesuai PDF dengan `enum` utuh**. README menyatakan jelas bahwa file ini **belum diuji jalan** (tidak ada Postgres di mesin ini) dan cara memakainya (`docker compose up`, ganti provider, `prisma migrate dev`).
- Semua perubahan dari skema PDF hanya `provider` + `enum`→`String`; nama model, nama field, relasi, `@@id`, dan `@@index` tidak diubah. **Tidak ada kolom tambahan.**

Karena memakai `String`, `prisma migrate dev` tetap bisa dipakai seperti PDF. Dengan begitu **`npm run migrate` (`prisma migrate dev`)** dipakai untuk membuat `prisma/migrations/` yang di-commit; `npm run setup` menjalankan `migrate deploy` + seed agar demo cepat dan deterministik.

### 6.3 Panggilan grup

| Pilihan | Upload per peserta | Jalan tanpa akun? |
|---|---|---|
| Mesh P2P (N−1 stream) | Berat mulai 4–5 orang | Ya |
| LiveKit Cloud | 1 stream | Tidak, butuh akun |
| **LiveKit + fallback mesh (dipilih)** | 1 stream kalau dikonfigurasi | Ya, lewat fallback |

Dipilih **LiveKit dengan fallback mesh, keduanya dibangun sebagai jalur nyata**. Ralat terhadap draf sebelumnya: mesh grup bukan "sudah ada dari Langkah 5" — Langkah 5 hanya P2P 1-on-1. Mesh grup adalah modul baru: N-way `RTCPeerConnection`, sinyal `groupcall:join|peers|signal|leave`, satu track per peserta, dikelola store terpisah. Kode Langkah 6 (endpoint token LiveKit, `livekit-client`, grid peserta, `ActiveSpeakersChanged`) juga ditulis lengkap. Pemilihan jalur otomatis: bila `LIVEKIT_URL/LIVEKIT_API_KEY/LIVEKIT_API_SECRET` terisi, client memakai LiveKit; bila kosong, client memakai mesh. Keduanya memenuhi "Langkah 6 terimplementasi". Demo aman dengan mesh 2–3 peserta; 4+ dianjurkan memakai LiveKit.

## 7. Keputusan yang Sudah Diambil (bukan hasil kesepakatan)

Semua ini milik perancang dan bisa dikoreksi:

1. **Struktur monorepo**: `server/` dan `client/`, npm workspaces, satu perintah `npm run dev` dari root menjalankan keduanya.
2. **TypeScript** di server dan client.
3. **Auth**: JWT HS256, umur 7 hari (seperti PDF). Refresh token & rotasi (F1 peta jalan) **tidak** dikerjakan. Token di client disimpan di `localStorage` demi kesederhanaan demo, dengan catatan risiko di README (PDF menyarankan memori + refresh token).
4. **Hashing password**: `bcryptjs` (pure JS), bukan `bcrypt` native, supaya `npm install` tidak gagal kompilasi di Node 26 mesin penguji.
5. **Upload file**: `multipart/form-data` ke `POST /upload`, disimpan di `server/uploads/`, disajikan statis di `/uploads/<file>` lewat `express.static`. Batas 25 MB. Nama file diacak (UUID) + sanitasi ekstensi.
6. **Presence**: `Map<userId, Set<socketId>>` di memori. Kalau `REDIS_URL` diisi, adapter Redis dipakai dan set `online` disimpan di Redis seperti PDF. Untuk demo hanya satu jalur yang aktif; client tidak perlu tahu bedanya.
7. **Panggilan pribadi**: WebRTC P2P, sinyal `call:invite|accept|reject|signal|end` lewat Socket.IO, sesuai nama event di PDF. Timer "tidak dijawab" 30 detik mengisi status `missed`.
8. **Tabel `Call`** dipakai untuk riwayat panggilan; untuk grup, `Call` memakai `conversationId` grup. Arah panggilan ("masuk"/"keluar") **dihitung** dari `callerId === saya` saat query, bukan kolom baru. Durasi dihitung dari `startedAt`/`endedAt`. Nama lawan bicara diambil lewat query ke anggota conversation, karena skema PDF tidak punya relasi `Call`→`User`.
9. **`GET /calls`**: ditambahkan (tidak ada di tabel PDF, dibutuhkan layar 8). Parameter opsional `conversationId`; respons `{ id, conversationId, displayName, media, status, startedAt, endedAt, direction }`.
10. **State manager**: Zustand, sesuai saran PDF. Store: `auth`, `conversations`, `messages`, `presence`, `call`.
11. **Bahasa UI**: Indonesia.
12. **Styling**: CSS biasa dengan CSS variables bertema; tema terang/gelap mengikuti sistem lewat `prefers-color-scheme`.
13. **Validasi**: Zod untuk body request di endpoint utama (PDF F1 "Validasi & sanitasi input"). Nilai enum yang hilang dari SQLite divalidasi di sini.
14. **Testing: Jest + Supertest + ts-jest** (sesuai PDF): auth, conversations, messages, upload, dan satu uji integrasi Socket.IO dengan `socket.io-client`. WebRTC tidak diuji otomatis (butuh perangkat nyata) — diuji manual dengan dua tab.
15. **Port**: server `4000`, client `5173`. Client konek Socket.IO **langsung ke `http://localhost:4000`** dengan `cors` di server, tidak bergantung pada proxy Vite; REST lewat proxy Vite `/api` agar tidak ada masalah CORS/preflight di demo.
16. **Setup**: `npm run setup` di root = install → buat `.env` dari `.env.example` bila belum ada → `prisma generate` → `migrate deploy` → seed. `npm run dev` murni menyalakan server + client setelah setup.
17. **Seed**: `npm run seed` membuat 3 user contoh (password diketahui) + 1 grup + beberapa pesan, supaya demo cepat.
18. **Avatar**: skema PDF tidak punya `avatarUrl` di `Conversation`; grup memakai avatar inisial di client. `User.avatarUrl` tetap ada (dari skema PDF) tapi belum dipakai UI upload foto profil.
19. **Antrean/reconnect**: Socket.IO reconnect bawaan dipakai (tidak ada paket tambahan); pesan yang gagal terkirim ditandai dan bisa dikirim ulang manual.
20. **`docker-compose.yml` + `.env.example` Postgres/Redis/LiveKit** tetap dikirim sebagai artefak arsitektur, dengan README menjelaskan bahwa itu **opsional** dan bukan langkah wajib demo.

## 8. Bagian "How" yang Sudah Diputuskan (mengikuti PDF)

- Pembagian jalur: chat & sinyal lewat Socket.IO; media pribadi P2P; media grup lewat LiveKit.
- Chat pribadi dan grup memakai tabel `Conversation` yang sama, dibedakan `type`; chat pribadi = conversation 2 anggota. Logika kirim pesan ditulis sekali.
- Setiap conversation = satu room Socket.IO; user di-`join` ke semua room-nya saat konek, plus room `user:<id>` untuk notifikasi & sinyal panggilan.
- Event Socket.IO mengikuti nama di PDF: `message:send`, `message:new`, `typing`, `message:read`, `presence`, `call:invite`, `call:incoming`, `call:accept`, `call:accepted`, `call:reject`, `call:rejected`, `call:signal`, `call:end`, `call:ended`, `groupcall:start`, `groupcall:incoming`.
- Optimistic UI dengan `tempId` + ack, status "mengirim" → "terkirim".
- `POST /conversations/private` idempoten (tidak membuat duplikat).
- Centang "dibaca" dihitung dari `ConversationMember.lastReadAt >= Message.createdAt` — **tanpa tabel atau kolom tambahan**. Jumlah belum dibaca di `GET /conversations` juga dihitung dari `lastReadAt`, bukan tabel baru.
- Endpoint REST minimum sesuai tabel PDF: `GET /users/search`, `POST /conversations/private`, `POST /conversations/group`, `POST /conversations/:id/members`, `GET /conversations`, `GET /conversations/:id/messages?before=`, `POST /upload`, ditambah `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /calls`, `POST /calls/:conversationId/token`.

## 9. Yang Diserahkan ke Builder (sisa pekerjaan)

- Struktur folder, penamaan modul, dan pemisahan file persisnya.
- Detail komponen React dan tata letak tiap layar.
- Skema validasi Zod per endpoint.
- Isi `README.md` (cara jalan, akun seed, catatan keterbatasan).
- Susunan test dan fixture-nya.
- Penanganan kasus tepi: user offline saat panggilan, izin kamera ditolak, koneksi putus saat panggilan, grup tanpa gambar, autoplay nada dering diblokir browser.
- Penataan nada dering panggilan masuk (file kecil di `client/public/` + `AudioContext` setelah interaksi user).

## 10. Peta Jalan PDF — Di Luar Cakupan

Peta jalan 4 fase (≈190 fitur, 14 area) **tidak** dikerjakan pada iterasi ini. Yang sudah tercakup tanpa usaha tambahan: validasi input (F1), status online (F1), daftar percakapan dasar (F1), chat grup dasar (F1). Bila tubes dinilai lebih tinggi dengan fitur F1 (reply/forward, hapus pesan, draft, arsip/pin/bisukan, peran admin grup), itu jadi iterasi berikutnya dan perlu persetujuan baru.

## 11. Definisi Selesai (definition of done)

1. Dari repo bersih: `npm install` → `npm run setup` (buat `.env`, migrate, seed) → `npm run dev`. Server di `:4000`, client di `:5173`, tanpa langkah manual lain dan tanpa Docker.
2. Dua browser di `localhost`: register A dan B, A mencari B, keduanya chat realtime; pesan muncul tanpa refresh, indikator mengetik jalan, centang berubah dari "mengirim" → "terkirim" → "dibaca".
3. Buat grup dari UI, kirim pesan grup, anggota baru melihat riwayat.
4. Kirim gambar lewat tombol lampiran, tampil di gelembung chat.
5. A telepon B (audio) dari browser A → layar panggilan masuk muncul di browser B → terima → suara tersambung; ulangi dengan video; mute dan matikan kamera bekerja.
6. Panggilan grup dari sebuah grup: tanpa kredensial LiveKit tersambung lewat mesh (uji 3 tab); dengan kredensial LiveKit terisi, tersambung lewat SFU dan tampil grid peserta.
7. Riwayat panggilan menampilkan masuk/keluar/tak terjawab + durasi.
8. `npm test` di `server` lulus: auth, conversations, messages, upload, dan satu uji Socket.IO.
9. README menjelaskan cara menjalankan, akun seed, perbedaan skema SQLite vs Postgres beserta status "belum diuji" untuk yang Postgres, dan batasan (tanpa push notification, tanpa LAN/HTTPS, token di `localStorage`, mesh aman ≤3 peserta).
