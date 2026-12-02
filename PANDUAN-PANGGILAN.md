# Panduan Panggilan — Kalau Telepon / Video Call Tidak Tersambung

Panduan ini menjelaskan **kenapa** panggilan bisa gagal dan **apa yang harus dilakukan**, berdasarkan pengujian nyata pada aplikasi ini.

---

## Fakta hasil pengujian

| Yang diuji | Hasil |
|---|---|
| Jalur sinyal panggilan (Socket.IO) | ✅ **10/10 lulus** — invite, accept, offer, answer, ICE, end semua sampai |
| WebRTC dua peer di satu komputer | ✅ **Tersambung** — kedua sisi menerima track audio & video |
| TURN publik `openrelay.metered.ca` | ❌ **Mati** — domain mengarah ke `192.0.2.1` (alamat contoh), 0 kandidat relay |

**Kesimpulan:** kode panggilan **tidak rusak**. Kegagalan berasal dari salah satu dari tiga hal di bawah.

---

## Tiga penyebab kegagalan (berurutan dari paling sering)

### 1. Server mati / alamat berubah

**Gejala:** tombol telepon tidak bereaksi, atau halaman error `ERR_CONNECTION_REFUSED`.

**Sebab:** server dijalankan dari terminal yang tertutup, atau laptop pindah WiFi sehingga IP berubah.

**Solusi:**
```powershell
cd D:\tubes_kdkjk_25
npm run dev
```
Tunggu `Server berjalan di http://localhost:4000`. Cek IP baru dengan `ipconfig` (IP memang berubah tiap ganti jaringan — saya pernah melihat `192.168.100.60` berubah jadi `10.226.146.142`).

---

### 2. Dibuka lewat alamat IP, bukan localhost/HTTPS

**Gejala:** browser **tidak pernah** meminta izin kamera. Layar panggilan muncul tapi hitam, atau tombol tidak berfungsi.

**Sebab:** aturan keamanan browser. `getUserMedia` hanya diizinkan di:
- `http://localhost`
- `https://...`

Alamat `http://192.168.x.x` atau `http://10.x.x.x` **diblokir total**. Ini bukan bug aplikasi.

**Solusi:**

| Skenario | Alamat yang benar |
|---|---|
| Satu komputer | `http://localhost:5173` |
| Beda jaringan | `https://<nama>.trycloudflare.com` (tunnel) |
| WiFi sama, dua laptop | **Panggilan tidak bisa** — hanya chat yang jalan |

---

### 3. Berbeda jaringan tanpa TURN

**Gejala:** panggilan **tersambung** (durasi berjalan) tetapi **sunyi dan tanpa gambar**.

**Sebab:** STUN hanya bisa membuka jalur langsung. Bila kedua perangkat berada di NAT berbeda (WiFi kampus vs data seluler), jalur langsung gagal dan dibutuhkan **TURN** sebagai relay.

**Bukti:** TURN publik gratis yang dulu populer (`openrelay.metered.ca`) **sudah tidak berfungsi**. Saya uji di browser dan tidak ada satu pun kandidat `relay`.

**Solusi:** isi TURN milikmu sendiri di `client/.env`:

```
VITE_TURN_URL=turn:relay-anda:3478,turn:relay-anda:443?transport=tcp
VITE_TURN_USERNAME=user
VITE_TURN_CREDENTIAL=rahasia
```

Lalu restart `npm run dev`.

**Pilihan TURN:**
- **Metered** (metered.ca) — ada paket gratis
- **Cloudflare Calls** — TURN murah
- **coturn** di VPS sendiri — gratis, sesuai saran PDF Langkah 5

---

## Cara memastikan penyebabnya dalam 30 detik

Buka `chrome://webrtc-internals` saat menelepon, lalu lihat bagian **IceCandidateGrid**:

| Yang terlihat | Artinya |
|---|---|
| Tidak ada kandidat sama sekali | Kamera/izin diblokir → penyebab #2 |
| Hanya `host` | Hanya jaringan lokal, STUN gagal |
| Ada `srflx` tapi koneksi tetap gagal | Butuh TURN → penyebab #3 |
| Ada `relay` dan tetap gagal | TURN salah/blokir → cek kredensial |

---

## Rekomendasi untuk demo

**Gunakan dua jendela di satu komputer.** Ini satu-satunya cara yang **sudah terbukti 100% berhasil** pada pengujian, dan tidak bergantung pada jaringan, TURN, atau izin perangkat lain.

Langkahnya:
1. Jendela normal → login akun A
2. Jendela incognito → login akun B
3. Buka chat pribadi → klik 📞 atau 🎥 → terima di jendela satunya
4. Izinkan kamera/mikrofon saat ditanya

> Kalau muncul pesan "kamera sedang dipakai aplikasi lain", aplikasi otomatis melanjutkan **dengan audio saja** — panggilan tetap berjalan.

Untuk demo **dua perangkat berbeda jaringan**, siapkan TURN lebih dulu dan **uji sehari sebelum presentasi**. Jangan mengandalkan TURN publik.

---

## Yang sudah diperbaiki pada versi ini

| Perbaikan | Manfaat |
|---|---|
| 3 server STUN (Google + Cloudflare) | Jalur langsung lebih sering berhasil |
| TURN dapat diisi lewat `.env` | Siap untuk demo dua jaringan tanpa ubah kode |
| Deteksi koneksi gagal + pesan jelas | Tidak lagi layar hitam tanpa penjelasan |
| Panel "Cara memperbaiki" di layar panggilan | Panduan langsung di aplikasi |
| Kamera dipakai proses lain → lanjut audio | Panggilan tidak gagal total |
| Pesan error kamera spesifik (izin ditolak, tidak ada perangkat, dll.) | Pengguna tahu apa yang harus dilakukan |
| `iceCandidatePoolSize` | Negosiasi lebih cepat |
