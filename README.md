# chatapp — Aplikasi Komunikasi: Chat, Telepon & Video Call (Pribadi & Grup)

Implementasi tutorial **"Tutorial Membuat Aplikasi Komunikasi Chat, Telepon & Video Call (Pribadi & Grup)"** (Langkah 1–9), dibuat bisa dijalankan di satu komputer **tanpa Docker**.

Chat realtime, telepon & video call pribadi (WebRTC P2P), dan panggilan grup (LiveKit SFU atau mesh P2P).

---

## Fitur

| Fitur | Status |
|---|---|
| Daftar / masuk dengan JWT (bcrypt, token 7 hari) | ✅ |
| Cari user, mulai chat pribadi (idempoten) | ✅ |
| Chat pribadi & grup realtime (Socket.IO) | ✅ |
| Indikator "sedang mengetik" | ✅ |
| Status pesan: mengirim → terkirim → dibaca | ✅ (centang "dibaca" hanya di chat pribadi; di grup server belum melaporkan siapa yang membaca) |
| Kirim gambar & dokumen (maks 25 MB) | ✅ |
| Buat grup, info grup, tambah anggota (admin) | ✅ |
| Telepon & video call pribadi (WebRTC P2P) | ✅ |
| Panggilan grup (LiveKit SFU / mesh P2P) | ✅ |
| Riwayat panggilan (masuk/keluar/tak terjawab + durasi) | ✅ |
| Notifikasi push (FCM/APNs) | ❌ di luar cakupan |
| Enkripsi end-to-end, status/story, channel | ❌ di luar cakupan |

## Kebutuhan

- Node.js 20 atau lebih baru (diuji pada Node 26)
- **Tidak perlu Docker, PostgreSQL, Redis, atau akun cloud**

## Cara menjalankan

```bash
npm install     # pasang semua dependency (server + client)
npm run setup   # buat .env, siapkan database SQLite, isi data contoh
npm run dev     # jalankan server (:4000) dan client (:5173) sekaligus
```

Buka **http://localhost:5173**.

### Akun contoh (dari `npm run setup`)

| Email | Password |
|---|---|
| `ani@example.com` | `rahasia123` |
| `budi@example.com` | `rahasia123` |
| `citra@example.com` | `rahasia123` |

### Perintah lain

| Perintah | Fungsi |
|---|---|
| `npm test` | Jalankan seluruh test server (Jest + Supertest) |
| `npm run seed` | Isi ulang data contoh (aman dijalankan berulang) |
| `npm run migrate` | Buat migrasi baru setelah mengubah `schema.prisma` |
| `npm run dev:server` | Hanya server |
| `npm run dev:client` | Hanya client |

## Cara mendemokan

Demo dilakukan di **satu komputer**, dua browser/tab berbeda (satu jendela normal, satu jendela incognito agar sesi tidak bertabrakan).

1. Masuk sebagai `ani@example.com` di tab 1, `budi@example.com` di tab 2.
2. **Chat**: klik kontak di tab 1, kirim pesan — muncul di tab 2 tanpa refresh. Lihat indikator "sedang mengetik" dan centang biru setelah tab 2 membuka percakapan.
3. **Lampiran**: klik tombol lampiran, pilih gambar — tampil sebagai gelembung gambar.
4. **Grup**: tombol "Buat grup", pilih anggota, kirim pesan grup.
5. **Telepon pribadi**: buka chat dengan Budi di tab 1, klik tombol telepon. Tab 2 menampilkan layar panggilan masuk. Terima → suara tersambung. Ulangi dengan tombol video.
6. **Panggilan grup**: buka grup "Tim Tubes", klik "Mulai panggilan", gabung dari tab lain.
7. **Riwayat panggilan**: tab "Panggilan" menampilkan masuk/keluar/tak terjawab beserta durasi.

> Izin kamera/mikrofon hanya muncul di `localhost` atau HTTPS. Demo lewat alamat IP dari HP **tidak didukung**.

## Status verifikasi

Diuji pada Node 26 / Windows 11, dari **clone bersih** (`git archive`, tanpa `node_modules`, `.env`, atau database).

| Yang diperiksa | Cara | Hasil |
|---|---|---|
| `npm install` → `npm run setup` → `npm run dev` tanpa langkah manual | clone bersih | ✅ server `:4000` + client `:5173` menyala |
| Suite test server | `npm test` (2× berturut-turut) | ✅ 58/58 lulus, 9 suite |
| Data demo tidak terhapus oleh test | seed lalu `npm test` lalu hitung user | ✅ 3 user (`ani`, `budi`, `citra`) tetap ada |
| Chat realtime (typing, kirim, ack, dibaca) | 2 client Socket.IO nyata | ✅ 4/4 |
| Panggilan pribadi (invite/accept/signal/end) | 2 client Socket.IO nyata | ✅ 4/4 |
| Penelepon membatalkan sebelum dijawab | 2 client Socket.IO nyata | ✅ berakhir `ended`, bukan `missed` |
| Panggilan grup mesh (start/join/signal/leave) | 2 client Socket.IO nyata | ✅ 4/4 |
| Menutup tab saat panggilan grup berjalan | tab ditutup tanpa `groupcall:leave` | ✅ peserta lain diberi tahu, panggilan berakhir |
| Riwayat panggilan (arah, media, durasi, akhir panggilan) | REST setelah panggilan | ✅ 2/2 |
| Upload + penyajian file + proxy | PNG 70 byte | ✅ HTTP 201, lalu 200 di `:4000` dan `:5173` |
| Login akun seed, daftar percakapan, pencarian user | REST | ✅ |

Total pemeriksaan end-to-end otomatis: **15/15 lulus**.

**Belum terverifikasi otomatis** (butuh kamera/mikrofon dan interaksi manusia):

- Negosiasi WebRTC sungguhan (`getUserMedia`, `RTCPeerConnection`, pertukaran video) sampai gambar muncul di kedua tab. Yang sudah terbukti otomatis hanya jalur sinyalnya.
- Tampilan visual tiap layar, indikator mengetik, dan centang biru di UI.
- Panggilan grup lewat **LiveKit SFU** dengan kredensial asli. Kode jalur LiveKit sudah lengkap (memetakan track per `participant.identity`, mendengarkan `ParticipantDisconnected` dan `ActiveSpeakersChanged`), tetapi **belum pernah dijalankan terhadap server LiveKit sungguhan** karena tidak ada kredensial di mesin ini.
- Panggilan dengan 3+ peserta mesh.

Langkah 1–7 di bagian "Cara mendemokan" adalah daftar yang perlu dijalankan manual sekali sebelum menyerahkan tugas.


## Mengaktifkan LiveKit (opsional)

Panggilan grup bisa memakai **mesh P2P** (bawaan, tanpa akun) atau **LiveKit SFU** (sesuai PDF Langkah 6, lebih hemat bandwidth untuk 4+ peserta).

Untuk memakai LiveKit, isi `.env`:

```
LIVEKIT_URL=wss://nama-proyek.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
```

Lalu restart server. Client otomatis memilih jalur SFU (`GET /api/calls/config` mengembalikan `livekit`). Tanpa kredensial, client memakai mesh.

## Arsitektur

```
client (React + Vite)  ──REST /api──▶  server (Express + TS)
        │                                    │
        └──Socket.IO :4000 (chat + sinyal)───┤
                                             ├─▶ PostgreSQL / SQLite (Prisma)
        panggilan pribadi: WebRTC P2P ◀──────┤
        panggilan grup: LiveKit SFU ─────────┘
```

- **Chat** lewat Socket.IO. Setiap percakapan = satu room; setiap user punya room `user:<id>` untuk sinyal panggilan.
- **Panggilan pribadi** = WebRTC P2P. Server hanya meneruskan `offer` / `answer` / `ICE candidate`.
- **Panggilan grup** = LiveKit SFU bila dikonfigurasi, selain itu mesh P2P.

### Pemetaan ke tutorial PDF

| Langkah PDF | Implementasi |
|---|---|
| 1. Persiapan proyek | `package.json` (workspaces), `scripts/setup.mjs`, `docker-compose.yml` (opsional) |
| 2. Desain database | `server/prisma/schema.prisma` |
| 3. Autentikasi & kontak | `server/src/auth/`, `server/src/routes/auth.ts`, `routes/users.ts` |
| 4. Chat realtime | `server/src/socket/chat.ts`, `client/src/screens/ChatRoomScreen.tsx` |
| 5. Telepon/video pribadi | `server/src/socket/calls.ts`, `client/src/webrtc/peer.ts`, `client/src/store/call.ts` |
| 6. Panggilan grup (SFU) | `server/src/routes/livekit.ts`, `server/src/socket/groupcall.ts`, `client/src/webrtc/mesh.ts` |
| 7. Notifikasi push | Tidak dikerjakan (butuh FCM/APNs & perangkat mobile) |
| 8. Antarmuka | `client/src/screens/` |
| 9. Testing | `server/src/__tests__/`, lihat bagian Testing di bawah |

## Skema database: SQLite vs PostgreSQL

Ada dua file skema:

| File | Dipakai | Keterangan |
|---|---|---|
| `server/prisma/schema.prisma` | ✅ demo | `provider = "sqlite"`, enum diganti `String` (SQLite tidak mendukung enum Prisma) |
| `server/prisma/schema.postgres.prisma` | ❌ belum diuji | Skema **100% sesuai PDF** dengan `enum ConvType` utuh |

Nama model, nama field, relasi, `@@id`, dan `@@index` **identik** dengan PDF. Tidak ada kolom tambahan. Nilai enum divalidasi di lapisan aplikasi dengan Zod.

Untuk memakai PostgreSQL sesuai PDF (butuh Docker):

```bash
docker compose up -d postgres
# di server/prisma/: ganti schema.prisma dengan schema.postgres.prisma
# set DATABASE_URL=postgresql://postgres:secret@localhost:5432/chatapp
npx prisma migrate dev
```

> `schema.postgres.prisma` disertakan sebagai artefak arsitektur dan **belum pernah dijalankan** — mesin pengembangan tidak memiliki PostgreSQL.

## Testing

```bash
npm test
```

Mencakup: auth (register/login/me, duplikat, token tidak sah), pencarian user, pembuatan percakapan pribadi & grup, izin admin, riwayat pesan dengan pagination, upload (termasuk batas 25 MB), Socket.IO (kirim pesan, anggota bukan peserta ditolak, tipe pesan tidak sah ditolak, typing, read receipt, presence), sinyal panggilan pribadi (invite/accept/reject/signal/end, tak terjawab → `missed` setelah 30 detik), dan panggilan grup (token LiveKit, `groupcall:start/join/signal/leave`).

WebRTC tidak diuji otomatis karena butuh kamera/mikrofon nyata — diuji manual lewat langkah demo di atas.

Test memakai database terpisah (`server/prisma/test.db`) yang dibuat otomatis oleh `jest.global-setup.ts`, sehingga **menjalankan test tidak pernah menghapus data demo** di `dev.db`.

## Batasan yang diketahui

- **Demo hanya di `localhost`.** `getUserMedia` diblokir browser di alamat non-HTTPS, jadi membuka dari HP lewat IP LAN tidak akan bisa memakai kamera/mikrofon.
- **Token disimpan di `localStorage`.** Cukup untuk demo; untuk produksi PDF menyarankan token di memori + refresh token.
- **Belum ada refresh token**, masa berlaku token 7 hari.
- **Mesh P2P nyaman untuk 2–3 peserta.** Untuk 4+ gunakan LiveKit.
- **Tanpa push notification**, sehingga pesan dan panggilan hanya sampai bila aplikasi terbuka.
- **Presence disimpan di memori**, tidak bertahan bila server di-restart, dan tidak mendukung lebih dari satu instance server.
- **File upload disimpan di `server/uploads/`**, bukan S3.
- **`schema.postgres.prisma` belum diuji jalan** (tidak ada PostgreSQL di mesin pengembangan).
- Peta jalan pengembangan lanjutan (≈190 fitur, F1–F4) pada PDF **belum dikerjakan**.
- **Centang "dibaca" di grup tidak ditampilkan.** Server hanya mengirim `message:read { conversationId, userId }` tanpa menghitung pembaca per pesan, jadi menampilkan ✓✓ biru di grup akan berbohong. Chat pribadi menampilkan ✓✓ biru.
- **Panggilan grup LiveKit belum diuji terhadap server sungguhan.** Jalur kode lengkap, tetapi hanya jalur mesh yang sudah diverifikasi jalan.
- **Pesan bisa "menggantung" di status "mengirim"** bila koneksi putus tepat setelah server menyimpan pesan; tidak ada timeout ack yang mengubahnya menjadi "gagal".

## Struktur repo

```
├── package.json              # workspaces + script dev/setup/test
├── scripts/setup.mjs         # siapkan .env, database, seed
├── docker-compose.yml        # OPSIONAL: Postgres + Redis + LiveKit
├── docs/superpowers/         # dokumen desain & rencana kerja
├── server/
│   ├── prisma/               # skema, migrasi, seed
│   └── src/
│       ├── auth/             # token & middleware
│       ├── routes/           # REST
│       ├── socket/           # Socket.IO: chat, panggilan, presence
│       ├── lib/              # serialize, membership
│       └── __tests__/
└── client/
    └── src/
        ├── screens/          # 8 layar UI
        ├── components/       # panggilan, avatar
        ├── store/            # Zustand: auth, chat, call
        ├── webrtc/           # peer (pribadi) & mesh (grup)
        └── lib/              # api, socket, format
```
