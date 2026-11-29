# Tutorial Chatapp — Chat, Telepon & Video Call dengan Akun Baru

Tutorial ini memandu dari nol: **membuat akun baru**, lalu **chat**, **telepon suara**, dan **video call**.

Semua langkah di bawah sudah diuji otomatis dengan dua akun baru (24 pemeriksaan, semuanya lulus) di mode lokal maupun lewat tunnel HTTPS.

---

## Bagian 0 — Menyiapkan dua "orang"

Kamu butuh dua sesi login berbeda di satu komputer. Cara paling rapi:

| Sesi | Jendela | Akun |
|---|---|---|
| Orang A | Jendela browser **normal** | Akun pertama |
| Orang B | Jendela **incognito** (Ctrl+Shift+N) | Akun kedua |

> Kenapa incognito? Supaya token login tidak bertabrakan. Kalau pakai dua tab biasa, keduanya akan masuk sebagai orang yang sama.

Kalau temanmu ikut dari laptop lain, dia cukup membuka alamat yang kamu berikan (lihat `PANDUAN-TUNNEL.md` kalau beda jaringan).

**Alamat aplikasi:**
- Di komputer sendiri: `http://localhost:5173`
- Dari laptop lain (WiFi sama): `http://<IP-laptop-server>:5173`
- Beda tempat: `https://<nama>.trycloudflare.com` (dari `cloudflared`)

---

## Bagian 1 — Membuat Akun Baru

1. Buka alamat aplikasi. Kamu akan melihat halaman **masuk**.
2. Klik tab **"Daftar"** di dalam kartu.
3. Isi:
   - **Username** — minimal 3 karakter, tanpa spasi. Contoh: `rina`
   - **Email** — harus belum pernah dipakai. Contoh: `rina@example.com`
   - **Password** — minimal 6 karakter. Contoh: `rahasia123`
4. Klik tombol **"Daftar"**.

Aplikasi langsung memasukkanmu ke halaman utama — kamu **tidak perlu login ulang**.

> **Akun berhasil dibuat kalau** kamu sudah melihat daftar percakapan (masih kosong) dan namamu di pojok kiri atas.

### Kalau ada pesan kesalahan

| Pesan | Artinya |
|---|---|
| `Username minimal 3 karakter` | Username terlalu pendek |
| `Username sudah dipakai` | Ganti username lain |
| `Email sudah terdaftar` | Email ini sudah punya akun — pakai email lain, atau login saja |
| `Password minimal 6 karakter` | Password terlalu pendek |
| `Email tidak valid` | Format email salah (harus ada `@`) |

### Lakukan hal yang sama untuk akun kedua

Di jendela **incognito**, ulangi langkah 1–4 dengan data berbeda, misalnya:

| | Akun A (jendela normal) | Akun B (incognito) |
|---|---|---|
| Username | `rina` | `don` |
| Email | `rina@example.com` | `don@example.com` |
| Password | `rahasia123` | `rahasia123` |

---

## Bagian 2 — Chat

### 2.1 Memulai percakapan

1. Di jendela **A**, ketik username akun B (`don`) di kolom pencarian **"Cari atau mulai chat baru…"**.
2. Setelah ±0,3 detik muncul bagian **"PENGGUNA DITEMUKAN"** berisi `don` beserta emailnya.
3. Klik baris itu.

Percakapan pribadi terbuka dan langsung muncul di daftar kiri.

> Kalau kamu mengklik user yang sama dua kali, aplikasi **tidak** membuat percakapan ganda — ia membuka percakapan yang sama.

### 2.2 Mengirim pesan

1. Klik kolom **"Tulis pesan…"** di bagian bawah.
2. Ketik pesan, contoh `Halo Don, apa kabar?`
3. Tekan **Enter** atau klik **"Kirim"**.

**Yang harus kamu lihat:**
- Pesan langsung muncul di jendela A dengan tanda 🕘 (sedang mengirim)
- Berubah jadi ✓ (terkirim) hampir seketika
- **Pesan yang sama muncul di jendela B tanpa perlu refresh**

### 2.3 Indikator "sedang mengetik"

Saat kamu mengetik di jendela A, di jendela B bagian atas chat berubah menjadi **"sedang mengetik…"** (±1,5 detik setelah kamu berhenti mengetik, indikator hilang).

### 2.4 Centang dibaca

1. Buka percakapan di jendela **B** (klik `rina` di daftar kiri).
2. Di jendela **A**, centang pada pesanmu berubah menjadi **✓✓ biru**.

> Centang biru hanya ada di **chat pribadi**. Di grup hanya ada ✓, karena server belum melacak siapa saja yang sudah membaca.

### 2.5 Mengirim gambar

1. Klik tombol **📎** di kiri kolom pesan.
2. Pilih file gambar (PNG/JPG/GIF/WebP), maksimal **25 MB**.
3. Tunggu ikon berubah dari ⏳ kembali normal (±1 detik).

Gambar tampil sebagai gelembung dengan pratinjau di kedua jendela.

Tombol 📎 juga bisa mengirim dokumen (PDF, DOCX, ZIP). Dokumen tampil sebagai tautan `📄 nama-file`.

### 2.6 Membaca pesan lama

Kalau percakapan sudah panjang, klik **"Muat pesan lama"** di atas daftar pesan. Riwayat akan bertambah 30 pesan per klik.

---

## Bagian 3 — Telepon Suara

> **Penting:** kamera dan mikrofon hanya aktif di `localhost` atau alamat **HTTPS**. Kalau kamu membuka aplikasi lewat `http://192.168.x.x` dari laptop lain, tombol telepon **tidak akan menyala**. Gunakan tunnel HTTPS (`PANDUAN-TUNNEL.md`) untuk skenario itu.

1. Di jendela **A**, buka percakapan dengan `don`.
2. Klik ikon **📞** di header chat (kanan atas).
3. **Di jendela B** muncul layar panggilan masuk:
   - Avatar dan nama pemanggil (`rina`)
   - Teks **"Telepon masuk"**
   - Nada dering
   - Dua tombol: **✕** (tolak, merah) dan **📞** (terima, hijau)
4. Klik **📞 terima** di jendela B.
5. Browser akan meminta izin — klik **Allow / Izinkan** untuk mikrofon.

**Yang harus kamu lihat:** kedua layar menampilkan nama lawan bicara dan **durasi panggilan** yang berjalan (misal `00.12`).

### Kontrol saat menelepon

| Tombol | Fungsi |
|---|---|
| 🎤 / 🔇 | Matikan/nyalakan mikrofon |
| ✕ (merah) | Tutup panggilan |

Menutup panggilan di salah satu sisi akan menutup di kedua sisi.

### Menolak panggilan

Klik **✕** di layar panggilan masuk. Pemanggil melihat panggilan berakhir, dan di **riwayat panggilan** tercatat **"Tak terjawab"**.

### Membatalkan panggilan sebelum dijawab

Klik **✕** di layar panggilan keluar. Layar di jendela B langsung tertutup — **tidak** berdering sampai 30 detik. Di riwayat tercatat "Keluar · Tak terjawab".

### Kalau tidak dijawab sama sekali

Setelah **30 detik** tanpa jawaban, panggilan berakhir otomatis dan tercatat **"Tak terjawab"** di kedua sisi.

---

## Bagian 4 — Video Call

Langkahnya **sama persis** dengan telepon, hanya berbeda tombolnya:

1. Di jendela **A**, buka percakapan, klik ikon **🎥** di header.
2. Di jendela **B**, layar panggilan masuk menampilkan **"Panggilan video masuk"**.
3. Klik **📞 terima**.
4. Izinkan **kamera DAN mikrofon**.

**Yang harus kamu lihat:**
- Video lawan bicara memenuhi layar
- Video dirimu sendiri kecil di pojok kanan atas
- Nama dan durasi di pojok kiri atas

### Kontrol saat video call

| Tombol | Fungsi |
|---|---|
| 🎤 / 🔇 | Mikrofon |
| 📹 / 🚫 | Kamera |
| ✕ (merah) | Tutup panggilan |

### Tips menguji di satu komputer

Kalau kamu membuka **dua jendela sekaligus**, keduanya memakai kamera yang sama. Kadang satu jendela tampil hitam. Untuk demo, ini bisa dijelaskan sebagai keterbatasan perangkat, atau:

- Matikan kamera di salah satu jendela (klik 🚫) — suara tetap jalan
- Atau demokan dengan dua perangkat (butuh HTTPS/tunnel)

---

## Bagian 5 — Riwayat Panggilan

1. Klik tab **"Panggilan"** di bawah nama pengguna (kiri atas).
2. Kamu akan melihat daftar panggilan dengan keterangan:

| Simbol | Arti |
|---|---|
| ↗ | Panggilan keluar |
| ↙ | Panggilan masuk |
| **Tak terjawab** (merah) | Tidak dijawab atau ditolak |
| `Video` / `Suara` | Jenis panggilan |
| `2 mnt 15 dtk` | Durasi |

3. Klik ikon **📞** atau **🎥** di kanan baris untuk **memanggil ulang** dengan pengaturan yang sama.

---

## Bagian 6 — Chat & Panggilan Grup (opsional)

### Membuat grup

1. Klik ikon **👥** di header sidebar kiri.
2. Isi **Nama grup**, contoh `Rapat Tubes`.
3. Cari username anggota di kolom **"Cari username…"**, klik untuk memilih (bisa lebih dari satu).
4. Klik **"Buat grup"**.

Pembuat grup otomatis menjadi **admin** (ditandai lencana `admin` di Info Grup).

### Chat grup

Buka grup dari daftar kiri, kirim pesan seperti biasa. Nama pengirim tampil di atas setiap gelembung.

### Menambah anggota (admin saja)

1. Klik ikon **ℹ️** di header grup.
2. Di bagian **"Tambah anggota"**, cari username lalu klik **"Tambah"**.
3. Anggota baru **langsung menerima** pesan grup tanpa perlu logout.

### Panggilan grup

1. Buka grup, klik **🎥** di header.
2. Anggota lain **otomatis bergabung** (tanpa layar panggilan masuk).
3. Grid peserta tampil, nama di bawah tiap tile.
4. Klik **✕** untuk keluar. Kalau peserta terakhir keluar, panggilan berakhir.

> Panggilan grup nyaman untuk **2–3 peserta**. Di atas itu, gunakan LiveKit (lihat README) atau CPU akan berat.

---

## Ringkasan urutan demo yang disarankan

| # | Lakukan | Yang ditunjukkan |
|---|---|---|
| 1 | Daftar akun A & B | Form daftar, validasi |
| 2 | A mencari B, klik hasil | Pencarian user, buat chat |
| 3 | A kirim pesan | Realtime, centang |
| 4 | B membuka chat | ✓✓ biru, "dibaca" |
| 5 | A mengetik | Indikator "sedang mengetik" |
| 6 | A kirim gambar | Upload & pratinjau |
| 7 | A telepon B, B terima | WebRTC audio, mute |
| 8 | A video call B | WebRTC video, 2 arah |
| 9 | B tolak panggilan | Riwayat "Tak terjawab" |
| 10 | Buka tab Panggilan | Riwayat + durasi + panggil ulang |

---

## Kalau ada masalah

| Gejala | Penyebab & solusi |
|---|---|
| Kamera/mikrofon tidak menyala | Bukan `localhost`/HTTPS. Pakai `localhost` atau tunnel. |
| Tombol telepon diklik, tidak terjadi apa-apa | Izin mikrofon diblokir. Klik ikon 🔒 di address bar → allow. |
| Layar video hitam di salah satu jendela | Dua jendela memakai satu kamera. Matikan kamera di satu sisi, atau pakai dua perangkat. |
| Pesan tidak sampai ke jendela lain | Pastikan kedua jendela login ke **alamat yang sama**. |
| `ERR_CONNECTION_REFUSED` | Server mati. Jalankan `npm run dev` lagi. |
| "sedang mengetik…" tidak muncul | Normal jika kamu mengetik < 2 karakter atau berhenti > 1,5 detik. |
