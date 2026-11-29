# Bedah Fitur Keamanan — Aplikasi Chatapp

Dokumen ini membedah keamanan aplikasi berdasarkan **kode yang benar-benar ada di repo**, bukan teori umum. Setiap klaim menyebut lokasi file dan barisnya.

Untuk konteks tugas: aplikasi ini dibangun sebagai **demo tugas kuliah**, bukan sistem produksi. Karena itu ada dua kolom penilaian: *apa yang sudah diterapkan* dan *apa yang sengaja belum*.

---

## Ringkasan skor

| Area | Status | Tingkat |
|---|---|---|
| Hashing password | ✅ Diterapkan | Kuat |
| Manajemen sesi (JWT) | ⚠️ Sebagian | Sedang |
| Otorisasi per-resource | ✅ Diterapkan | Kuat |
| Validasi input | ✅ Diterapkan | Kuat |
| Proteksi XSS | ✅ Diterapkan | Kuat |
| Keamanan upload file | ⚠️ Sebagian | Sedang |
| Proteksi brute force | ❌ Belum | Lemah |
| Enkripsi end-to-end | ❌ Belum | Lemah |
| Keamanan transport | ⚠️ Kondisional | Sedang |
| Manajemen rahasia | ✅ Diterapkan | Kuat |

---

## 1. Hashing Password — ✅ Diterapkan

**Lokasi:** `server/src/routes/auth.ts:39` dan `:59`

```ts
const hash = await bcrypt.hash(password, 10);           // saat daftar
if (!user || !(await bcrypt.compare(password, user.password))) { ... }  // saat login
```

**Yang benar:**
- Password **tidak pernah disimpan sebagai teks biasa**. Yang masuk database adalah hash bcrypt.
- Salt otomatis dibuat bcrypt dan disimpan bersama hash — dua user dengan password sama menghasilkan hash berbeda.
- Cost factor `10` = 2¹⁰ putaran. Cukup untuk demo, memperlambat brute force.
- Perbandingan memakai `bcrypt.compare()` yang **timing-safe**, bukan `===`.
- Password **tidak pernah dikembalikan** ke client. `GET /api/auth/me` memakai `select` eksplisit tanpa kolom password (`auth.ts:73-80`), dan test memverifikasi `res.body.password` selalu `undefined`.

**Jawaban kalau dosen tanya "kenapa bukan MD5/SHA?"**
MD5 dan SHA dirancang untuk cepat. bcrypt dirancang untuk **lambat** dan punya cost factor yang bisa dinaikkan seiring hardware berkembang. Untuk password, kecepatan justru kelemahan.

**Keterbatasan:** `bcryptjs` adalah implementasi JavaScript murni, lebih lambat dari `bcrypt` native. Untuk demo ini justru menguntungkan (tidak perlu kompilasi di Windows), tapi di produksi sebaiknya pakai `bcrypt` native atau `argon2`.

---

## 2. Manajemen Sesi — ⚠️ Sebagian

**Lokasi:** `server/src/auth/token.ts:5`, `client/src/lib/storage.ts`

```ts
jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '7d' })
```

**Yang benar:**
- Token **ditandatangani** dengan HS256. Payload tidak bisa diubah tanpa secret — kalau user mengubah `sub` di token, tanda tangan tidak cocok dan `jwt.verify()` menolak.
- Ada **masa berlaku** 7 hari. Token kedaluwarsa otomatis ditolak.
- Secret diambil dari `process.env.JWT_SECRET`, **tidak di-hardcode**. Kalau kosong, server menolak start (`server/src/env.ts`).
- Token yang sama dipakai untuk REST **dan** Socket.IO — satu titik autentikasi, konsisten.

**Keterbatasan (disengaja, dan sudah didokumentasikan di README):**

| Masalah | Dampak | Mitigasi untuk produksi |
|---|---|---|
| Token disimpan di `localStorage` | Bisa dicuri lewat XSS (tapi lihat §5: tidak ada celah XSS) | Simpan di `httpOnly` cookie, atau memori + refresh token |
| Tidak ada refresh token | User harus login ulang tiap 7 hari | Access token 15 menit + refresh token yang dirotasi |
| Tidak ada revoke/logout server-side | Token yang sudah dicuri tetap sah sampai kedaluwarsa | Daftar hitam JWT di Redis, atau sesi di database |
| `expiresIn: '7d'` cukup panjang | Jendela penyalahgunaan lebih lebar | Perpendek jadi 15–60 menit |

> **Poin penting:** JWT di sini adalah **token akses**, bukan enkripsi. Isinya (user id) bisa dibaca siapa saja yang memegangnya — itu memang by design. Yang dilindungi adalah **integritas** (tidak bisa dipalsukan), bukan kerahasiaan.

---

## 3. Otorisasi per-Resource — ✅ Diterapkan (ini yang paling sering dilupakan mahasiswa)

**Lokasi:** `server/src/lib/membership.ts`, dipakai di 5 tempat.

```ts
export async function assertMember(userId, conversationId): Promise<boolean> {
  const member = await prisma.conversationMember.findUnique({
    where: { userId_conversationId: { userId, conversationId } },
  });
  return Boolean(member);
}
```

Setiap endpoint yang menyentuh percakapan **memeriksa keanggotaan lebih dulu**:

| Endpoint | Baris | Perilaku bila bukan anggota |
|---|---|---|
| `GET /conversations/:id/messages` | `messages.ts:17` | `403` |
| `message:send` (socket) | `socket/chat.ts:52` | ack `{ error: 'forbidden' }`, **tidak disimpan** |
| `message:read` (socket) | `socket/chat.ts:91` | diabaikan |
| `groupcall:start` / `join` | `socket/groupcall.ts:50,75` | diabaikan |
| `POST /calls/:id/token` (LiveKit) | `routes/livekit.ts:23` | `403` |

**Ini menjawab serangan paling umum pada aplikasi chat: IDOR** (Insecure Direct Object Reference). Tanpa pemeriksaan ini, siapa pun yang tahu `conversationId` bisa membaca chat orang lain hanya dengan menebak UUID.

**Ada test yang membuktikannya:** `messages.test.ts` → "a non-member cannot read messages (403)", dan `socket.test.ts` → "sending to a conversation you are not a member of is refused and not stored". Yang kedua juga memverifikasi **tidak ada baris** yang masuk database.

**Peran admin juga diperiksa** (`routes/conversations.ts:101-105`):
```ts
if (!membership) return res.status(403).json({ error: 'Anda bukan anggota percakapan ini' });
if (membership.role !== 'admin') return res.status(403).json({ error: 'Hanya admin yang bisa menambah anggota' });
```

**Catatan desain yang saya ambil sadar:** `assertMember` query ke database **setiap** kali, bukan memakai cache room Socket.IO. Alasannya: anggota baru langsung bisa kirim pesan, dan anggota yang dikeluarkan **langsung kehilangan akses**. Cache akan membuat celah waktu.

---

## 4. Validasi Input — ✅ Diterapkan

**Lokasi:** seluruh `server/src/routes/*.ts` dan `server/src/socket/*.ts` memakai Zod.

```ts
const sendSchema = z.object({
  conversationId: z.string().min(1),
  type: messageTypeSchema,        // enum: 'text'|'image'|'file'|'audio'|'system'
  content: z.string().min(1).max(8000),
  tempId: z.string().optional(),
});
const parsed = sendSchema.safeParse(raw);
if (!parsed.success) return respond({ error: 'invalid' });
```

**Yang benar:**
- **Whitelist, bukan blacklist.** `type` hanya boleh nilai yang terdaftar. Nilai aneh seperti `"<script>"` atau `"video"` ditolak, bukan dibersihkan.
- **Batas panjang** ada di mana-mana: username 3–30, password min 6, nama grup max 60, pesan max 8000 karakter. Ini mencegah payload raksasa jadi serangan DoS.
- **Unicode dinormalisasi** dengan `.trim()` sebelum divalidasi, jadi `"  ani  "` tidak bisa menduplikasi akun.
- Validasi berjalan di **server**, bukan hanya di form HTML — form bisa dilewati dengan `curl`.

**Test yang membuktikan:** `socket.test.ts` → "a message with an invalid type is refused and not stored" — gagal di Zod, dan `prisma.message.count()` tetap 0.

---

## 5. Proteksi XSS — ✅ Diterapkan

Ini dua lapis, dan keduanya penting.

**Lapis 1 — React otomatis meng-escape.** Di seluruh `client/src`, **tidak ada satu pun** `dangerouslySetInnerHTML` atau `innerHTML` (saya cek dengan pencarian menyeluruh: 0 hasil). Pesan dirender sebagai teks:

```tsx
<span className="bubble-text">{msg.content}</span>
```

Kalau user mengirim `<img src=x onerror=alert(1)>`, React menampilkannya sebagai **teks**, bukan HTML. Tidak ada eksekusi.

**Lapis 2 — server tidak mempercayai input.** `content` dibatasi panjangnya dan tipenya divalidasi. Server tidak pernah merender HTML.

**SQL Injection — ✅ aman karena Prisma.** Semua query memakai Prisma dengan parameter terikat:

```ts
where: { AND: [{ id: { not: req.userId! } }, { OR: [{ username: { contains: q } }] }] }
```

Prisma meng-compile ini jadi prepared statement. Input `'; DROP TABLE User; --` akan diperlakukan sebagai **string pencarian**, bukan perintah SQL. Tidak ada string SQL yang dirakit manual di seluruh kode.

---

## 6. Keamanan Upload File — ⚠️ Sebagian

**Lokasi:** `server/src/routes/upload.ts`

**Yang benar:**
1. **Autentikasi sebelum upload.** `requireAuth` dipasang **sebelum** multer, jadi request tanpa token tidak pernah menulis file ke disk.
2. **Batas ukuran 25 MB**, ditangani multer dan dipetakan ke `413` dengan pesan Indonesia.
3. **Nama file diganti UUID.** File asli bernama `../../etc/passwd.png` tidak bisa menimpa file lain — **path traversal tertutup**.
4. **Ekstensi disanitasi** dengan regex ketat: `/^\.[a-z0-9]{1,10}$/`. Ekstensi aneh dibuang menjadi string kosong.
5. **Batas ukuran body JSON** juga ada: `express.json({ limit: '2mb' })`.

**Keterbatasan yang harus diakui:**

| Masalah | Risiko di demo | Solusi produksi |
|---|---|---|
| Tipe file dipercaya dari **ekstensi**, bukan isi | Rendah — tidak ada eksekusi server-side | Periksa **magic bytes** (`file-type`) |
| `uploads/` disajikan statis tanpa autentikasi | **Sedang** — siapa pun yang tahu URL file bisa mengaksesnya | Signed URL berbatas waktu (S3 presigned) |
| Tidak ada scan antivirus | Rendah untuk demo internal | ClamAV di worker |
| SVG belum dikenali sebagai gambar | Tidak ada masalah | — |

> **Poin jujur:** File di `uploads/` bersifat **publik jika URL-nya diketahui**. URL-nya UUID acak (tidak bisa ditebak), tapi ini **bukan kontrol akses**. Di produksi ini harus ditutup.

---

## 7. Proteksi Brute Force — ❌ Belum

**Fakta dari kode:** tidak ada `express-rate-limit`, tidak ada `helmet`, tidak ada captcha, tidak ada lockout.

```ts
// routes/auth.ts — tidak ada pembatas percobaan
if (!user || !(await bcrypt.compare(password, user.password))) {
  return res.status(401).json({ error: 'Email atau password salah' });
}
```

**Dampak:**
- Endpoint `POST /api/auth/login` bisa dipanggil ribuan kali per menit. bcrypt memperlambat tiap percobaan (±100 ms), tapi tidak menghentikan serangan paralel.
- Pesan error `"Email atau password salah"` **sudah benar** — tidak membedakan "email tidak ada" vs "password salah", sehingga tidak membocorkan email mana yang terdaftar.

**Kenapa belum:** untuk demo satu jaringan, ini di luar cakupan. Untuk produksi, ini **wajib** dan mudah:

```ts
import rateLimit from 'express-rate-limit';
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }));
```

**Untuk laporan:** sebutkan sebagai *known limitation* dengan rencana perbaikan yang konkret. Itu justru menunjukkan pemahaman.

---

## 8. Enkripsi End-to-End — ❌ Belum

**Fakta:** pesan disimpan **sebagai teks biasa** di database.

```ts
const msg = await prisma.message.create({
  data: { conversationId, senderId: userId, type, content },   // content = plaintext
});
```

Artinya: siapa pun yang punya akses ke file `dev.db` bisa membaca **seluruh isi percakapan**.

**Ini perbedaan terbesar dengan WhatsApp**, dan WhatsApp mengiklankannya sebagai fitur utama.

**Yang sudah ada (bukan E2EE):**
- **HTTPS/WSS** lewat tunnel → data terenkripsi **saat transit**.
- **DTLS-SRTP** bawaan WebRTC → media panggilan terenkripsi **saat transit**, peer-to-peer.
- Tapi **at rest** (tersimpan) = **tidak terenkripsi**.

**Kalau dosen tanya:** perbedaan *encryption in transit* vs *end-to-end encryption* vs *encryption at rest* adalah pertanyaan klasik, dan aplikasi ini sengaja memilih hanya yang pertama. PDF sumber menempatkan E2EE di fase F3 dan mencatat bahwa menambahkannya belakangan berarti mengubah cara pesan disimpan dan dicari.

---

## 9. Keamanan Transport — ⚠️ Kondisional

**Fakta:** aplikasi bisa diakses lewat tiga cara dengan tingkat keamanan berbeda.

| Cara akses | Terenkripsi? | Kamera/mikrofon |
|---|---|---|
| `https://xxx.trycloudflare.com` | ✅ TLS | ✅ |
| `http://localhost:5173` | Loopback, tidak keluar jaringan | ✅ |
| `http://192.168.x.x:5173` | ❌ **teks biasa di jaringan** | ❌ diblokir browser |

**Poin penting:** kalau temanmu mengakses lewat IP LAN, isi chat **bisa disadap** oleh siapa pun di WiFi yang sama, karena HTTP tidak terenkripsi.

**Mitigasi:** gunakan tunnel HTTPS. Ini alasan kuat mengapa tunnel bukan sekadar kemudahan, tapi juga **kebutuhan keamanan**.

---

## 10. Manajemen Rahasia — ✅ Diterapkan

**Fakta:**
- `.env` ada di `.gitignore` → **tidak pernah ter-push ke GitHub**. Saya verifikasi ini secara eksplisit sebelum push.
- `.env.example` disediakan dengan nilai placeholder, bukan nilai asli.
- `env.ts` **melempar error** bila `JWT_SECRET` kosong — gagal cepat, bukan diam-diam memakai secret default yang bisa ditebak.

```ts
function required(name: string): string {
  if (!value || value.trim() === '') {
    throw new Error(`Environment variable ${name} belum diisi...`);
  }
}
```

**Ini penting:** banyak aplikasi mahasiswa punya `JWT_SECRET = "secret123"` di kode. Kalau secret bisa ditebak, penyerang bisa **membuat token palsu untuk user mana pun** — otorisasi sekuat apa pun jadi tidak berarti.

---

## 11. Pemeriksaan Tambahan di Lapisan Socket.IO

Socket.IO sering jadi titik lemah karena terpisah dari middleware Express. Di aplikasi ini:

| Kontrol | Lokasi | Fungsi |
|---|---|---|
| Autentikasi handshake | `socket/index.ts:9-13` | Token diverifikasi **sebelum** koneksi diterima |
| Handler didaftarkan sebelum `await` | `socket/index.ts:21-25` | Menutup race condition (bug nyata yang pernah terjadi) |
| Ack ganda dicegah | `socket/chat.ts:37-42` | `respond` hanya bisa dipanggil sekali |
| Relay sinyal dibatasi peserta | `socket/groupcall.ts` | Hanya antar peserta call yang sama |

**Bug yang pernah ada dan sudah diperbaiki:** handler `message:send` dulu dipasang **setelah** `await joinUserRooms()`, sehingga pesan yang dikirim tepat saat `connect` hilang tanpa error. Ini bukan celah keamanan, tapi contoh mengapa urutan inisialisasi penting.

---

## 12. Daftar Perbaikan bila Dipakai Produksi

Diurutkan dari yang paling penting:

| # | Perbaikan | Alasan |
|---|---|---|
| 1 | **E2EE** (Signal Protocol: X3DH + Double Ratchet) | Server tidak boleh bisa membaca pesan |
| 2 | **Rate limiting + helmet** | Cegah brute force & hardening header |
| 3 | **Token di httpOnly cookie** + refresh token | Tutup jalur pencurian token via XSS |
| 4 | **Signed URL untuk file** | Tutup akses file publik |
| 5 | **Wajib HTTPS** (redirect + HSTS) | Cegah penyadapan di jaringan |
| 6 | **Enkripsi at-rest** untuk database | Lindungi bila file DB bocor |
| 7 | **Audit log** + monitoring | Deteksi penyalahgunaan |
| 8 | **Verifikasi magic bytes** pada upload | Cegah file menyamar |

---

## 13. Beberapa Jebakan Berpikir untuk Mahasiswa

**"Aplikasi aman karena memakai HTTPS."**
HTTPS hanya melindungi data **saat berjalan**. Data yang tersimpan tetap terbaca.

**"Aplikasi aman karena password di-hash."**
Hashing hanya melindungi password. Pesan, file, dan token tetap perlu perlindungan sendiri.

**"Aplikasi aman karena tidak ada tombol untuk masuk ke chat orang lain."**
UI bukan kontrol keamanan. Penyerang tidak memakai UI — mereka memakai `curl`. Perlindungan harus di **server**, dan itulah fungsi `assertMember`.

**"JWT itu enkripsi."**
JWT itu **tanda tangan**, bukan enkripsi. Isinya bisa dibaca siapa pun. Yang dijaga hanya bahwa isinya tidak bisa diubah.

**"Validasi di form sudah cukup."**
Form bisa dilewati sepenuhnya dengan `curl`. Validasi wajib di server — dan di aplikasi ini ada di server (Zod).

**"UUID susah ditebak, jadi aman."**
*Security by obscurity*. UUID memang sulit ditebak, tapi bukan kontrol akses. Yang benar adalah tetap memeriksa keanggotaan, seperti yang dilakukan `assertMember`.

---

## 14. Ringkasan untuk Presentasi (30 detik)

> "Aplikasi ini menerapkan hashing password dengan bcrypt, autentikasi JWT dengan masa berlaku, otorisasi per-percakapan yang mencegah IDOR, validasi input server-side dengan Zod, dan proteksi XSS lewat auto-escaping React disertai query berparameter Prisma yang mencegah SQL injection.
>
> Yang belum diterapkan dan saya nyatakan terbuka: enkripsi end-to-end, rate limiting, dan penyimpanan token di cookie httpOnly. Ketiganya sudah saya daftar beserta rencana perbaikannya. Untuk tugas ini saya memilih menyelesaikan fungsionalitas realtime dan panggilan WebRTC lebih dulu, sesuai pembagian fase pada tutorial."

---

## Lampiran — Cara Membuktikan Klaim di Dokumen Ini

Semua poin di bawah **sudah dijalankan** dan hasilnya dicatat.

### Hasil uji langsung (12/12 lulus)

| # | Yang dibuktikan | Hasil nyata |
|---|---|---|
| 1 | Password di database bukan teks biasa | `$2a$10$cXy4S...` (hash bcrypt, 60 karakter) |
| 2 | Login password salah ditolak | `401` |
| 3 | Akses tanpa token ditolak | `401` |
| 4 | Token dengan tanda tangan palsu ditolak | `401` |
| 5 | IDOR: bukan anggota baca chat → ditolak | `403` |
| 6 | Socket: kirim ke percakapan orang lain ditolak | `{ error: "forbidden" }` |
| 7 | Pesan penyusup **tidak tersimpan** di database | `count = 0` |
| 8 | Tipe pesan `"<script>"` ditolak | `{ error: "invalid" }` |
| 9 | Pesan 20.000 karakter ditolak (batas 8.000) | `{ error: "invalid" }` |
| 10 | XSS tersimpan sebagai string biasa | `content` identik, tidak dieksekusi |
| 11 | Bukan admin menambah anggota → ditolak | `403` |
| 12 | **Rate limiting TIDAK ada** (pembuktian kelemahan) | 15 login gagal berturut-turut → `401` semua, **tidak ada `429`** |

Poin 12 penting: dokumen ini **membuktikan kelemahannya juga**, bukan hanya kelebihannya.

### Perintah manual untuk demo

```bash
# 1. Lihat password ter-hash (bukan teks biasa)
cd server && npx prisma studio        # buka tabel User

# 2. Pastikan tidak ada rahasia ter-commit
git log --all --full-history -- .env  # harus kosong

# 3. Uji IDOR (pakai token user yang BUKAN anggota)
curl -H "Authorization: Bearer <token>" http://localhost:4000/api/conversations/<id>/messages
# -> 403

# 4. Uji XSS: kirim pesan berisi
#    <img src=x onerror=alert(1)>
# -> tampil sebagai teks, tidak ada popup

# 5. Uji tidak adanya rate limit
for i in $(seq 1 20); do
  curl -s -o /dev/null -w "%{http_code} " -X POST http://localhost:4000/api/auth/login \
    -H "Content-Type: application/json" -d '{"email":"ani@example.com","password":"salah"}'
done
# -> "401 401 401 ..." tanpa 429 = tidak ada pembatas
```

Seluruh kontrol di atas juga tercakup dalam suite test otomatis: **58 test** di `server/src/__tests__/`.
